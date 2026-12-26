const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'})){
  global[key]=require('../src/'+file+'.js');
}
const scenarioProgram=require('./scenario.cjs');
const one='muster(GUNNER,MID,1);';
const idle=one+'function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}';
function arena(a,b=idle){
  return RTS.create(Geo.battlefield(729),[a,b].map(scenarioProgram));
}
function until(s,t){
  while(!s.done&&s.tick<=t)RTS.step(s);
  return s.players[0].memory;
}
test('intelligence runs in the strategy interpreter and filters unseen opponents',()=>{
  const s=arena(one+`function onMatchStarted(){
    const area=scanArea(720,405,1200);
    memory.counts=[area.allies.length,area.enemies.length,area.enemyTowers.length];
    memory.force=getForceRatio(720,405,1200);
    memory.mid=getFrontLine(MID);
    memory.size=getFrontLine().length;
    memory.pred=predictPosition(myUnits[0],1);
    memory.unknown=predictPosition(9999,0);
    memory.danger=getThreatMap().values[6][24];
    memory.control=getControlMap().values[6][24];
    memory.supply=getSupplyMap().values[6][1];
    memory.path=findSafePath(home,objectives[1],2);
    holdPosition(ALL);
  }`);
  const m=until(s,1);
  assert.deepEqual(m.counts,[1,0,0]);
  assert.equal(m.force.allyPower,30);assert.equal(m.force.ratio,null);
  assert.equal(m.mid.gap,null);assert.equal(m.size,3);
  assert.equal(m.pred.visible,true);assert.equal(m.unknown,null);
  assert.equal(m.danger,0);assert.equal(m.control,0);assert.equal(m.supply,1);
  assert.equal(m.path.at(-1).x,720);
});
test('area notifications debounce, distinguish lost sight and confirmed exits, and predict from stale observations',()=>{
  const s=arena(one+`function onMatchStarted(){
    holdPosition(ALL);setFireMode(ALL,HOLD);
    watchArea("中心",720,405,40,1);
  }
  function onAreaEntered(e){memory.enter=e.ids[0];memory.detected=e.time;memory.handled=time}
  function onAreaClusterFormed(e){memory.cluster=(memory.cluster??0)+1}
  function onAreaExited(e){
    if(e.ids.length)memory.exit=e.ids[0];
    if(e.lost.length)memory.lost=predictPosition(e.lost[0],0);
  }
  function onEnemyIntelExpired(e){memory.expired=predictPosition(e.id,1)}`);
  const [a,b]=s.units;
  Object.assign(a,{x:620,y:405});Object.assign(b,{x:720,y:405});
  assert.equal(until(s,29).enter,undefined);
  let m=until(s,48);
  assert.equal(m.enter,b.id);assert.equal(m.detected,0.2);assert.equal(m.handled,1);assert.equal(m.cluster,1);
  function move(x){b.x=b.order.at.x=x;}
  move(790);m=until(s,84);assert.equal(m.exit,b.id);assert.equal(m.lost,undefined);
  move(720);m=until(s,120);assert.equal(m.cluster,2);
  move(1200);m=until(s,162);assert.equal(m.lost.visible,false);assert(m.lost.age>=.8);assert(m.lost.x<800);
  assert.equal(until(s,550).expired,null);
});
test('unsubscribing cancels already queued alerts',()=>{
  const s=arena(one+`function onMatchStarted(){watchArea("all",720,405,1200,1);after("stop",0.4)}
    function onTimerFired(){watchArea("all")}
    function onAreaClusterFormed(){memory.received=true}`);
  s.units[1].x=s.units[0].x+120;
  assert.equal(until(s,50).received,undefined);
  assert.equal(s.players[0].bus.sources.zones.size,0);
});
test('battle history rolls after 30s and scheduled orders still execute beyond two minutes',()=>{
  const s=arena(one+`function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD);at("late",121)}
    function onTimerFired(){
      const list=getBattleHistory();
      memory.from=list[0].time;memory.to=list[list.length-1].time;
      memory.visible=list[0].enemyUnits;
      memory.short=getBattleHistory(3).length;
      priority(80);note("侦察");advance(ALL,700,405);
    }
    function onMatchEnded(e){note("结果"+e.result)}`);
  s.players[1].score=200000;s.bases[0].hp=1;
  const m=until(s,121*30);
  assert(!s.done);assert.equal(m.from,91);assert.equal(m.to,121);
  assert.equal(m.visible,0);assert.equal(m.short,4);
  const order=RTS.frame(s).units[0].decision;
  assert.equal(order.rank,80);assert.equal(order.note,'侦察');assert.equal(order.kind,'onTimerFired');
  s.bases[1].hp=0;RTS.step(s);
  assert(s.done);assert.equal(s.winner,0);
  assert.equal(s.players[0].bus.log.at(-1).action,'结果1');
});
test('geometry, fire and supply affect grids and route risk',()=>{
  const ctx={charge(){},allocate(){}};
  const env={myUnits:[],myTowers:[],enemyTowers:[],enemies:[{type:'GUNNER',ammo:48,range:164,damage:4,reloadTime:.8,x:695,y:405}],home:{type:'BASE',x:165,y:405}};
  const run=map=>Commander.field.reader(map,env,[]);
  const q=run({walls:[],clearance:12}),a={x:315,y:405},b={x:1100,y:405};
  assert.deepEqual(q('findSafePath',[a,b,0],1,ctx),[b]);
  const path=q('findSafePath',[a,b,10],1,ctx);
  assert(path.some(p=>Math.abs(p.y-405)>130));
  assert.deepEqual(path.at(-1),b);
  const cover=run({walls:[{mirror:-1,points:[{x:720,y:360},{x:770,y:360},{x:770,y:450},{x:720,y:450}]}],clearance:12});
  const row=cover('getThreatMap',[],1,ctx).values[6];
  assert.equal(row[12],30);assert.equal(row[13],null);assert.equal(row[14],0);
});
test('the interpreter enforces immutable observations, parameter limits and the per-round budget',()=>{
  for(const expr of ['getThreatMap().values[0][1]=9','getFrontLine()[0].x=5','scanArea(0,0,-1)',
    'watchArea("a",720,405,100,0)','getBattleHistory(31)','predictPosition(1,6)','findSafePath(home,enemyBase,-1)',
    'for(let i=0;i<6;i++)findSafePath(home,enemyBase)']){
    assert.throws(()=>RTS.step(arena(one+'function onMatchStarted(){'+expr+'}')));
  }
});
test('the sample orders exactly its reserve group to reinforce the northern front',()=>{
  const {aware,groups}=require('../src/tactics.js'),s=arena(aware,groups);
  until(s,141);
  const ordered=RTS.frame(s).units.filter(u=>u.i===0&&u.decision?.kind==='onAreaClusterFormed');
  assert.equal(ordered.length,18);
  assert(ordered.every(u=>u.group==='Reserve'&&u.decision.note.includes('North lane')));
});
