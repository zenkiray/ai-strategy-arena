const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const scenarioProgram=require('./scenario.cjs');
const catalog=require('../src/event-catalog.js');
const {Monitor}=require('../src/command.js');
const tactics=require('../src/tactics.js');
const idle='muster(GUNNER,MID,1);function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}';
function battle(code,other=idle){
  return RTS.create(Geo.battlefield(729),[code,other].map(scenarioProgram));
}
function to(s,tick){
  while(!s.done&&s.tick<=tick)RTS.step(s);
  return s.players[0].memory;
}
const one='muster(GUNNER,MID,1);';
const count=(p,event)=>p.bus.stats.counts['onCommand'+event]||0;

test('review cadence, independent observers, delayed alerts, cooldowns and signal chains',()=>{
  const s=battle(one+`function onMatchStarted(){
    holdPosition(ALL);watchCommand({interval:3,window:3,cooldown:6,stalemate:5,idleFunds:100,idleSeconds:2});
  }
  function onCommandReview(e){
    const report=getStrategicReport();
    memory.at=e.time;memory.window=report.window;memory.seen=report.enemyUnits;
  }
  function onCommandFundsIdle(e){memory.idle=e.seconds;}
  function onCommandStalemate(e){
    memory.delay=e.deliveredAt-e.time;memory.chain=e.chainId;
    emit(BASE,"reroute",{duration:e.seconds});
  }
  function onSignalReceived(e){memory.signal=e.data.duration;memory.same=e.chainId===memory.chain;attack(ALL,TOP);}`,
    idle+'function onCommandReview(e){memory.at=e.time;}');
  const [a,b]=s.players;
  assert.equal(to(s,89).at,undefined);
  assert.equal(to(s,90).at,3);assert.equal(a.memory.window,3);assert.equal(a.memory.seen,0);
  assert.equal(to(s,108).idle,3);
  to(s,180);assert.equal(b.memory.at,5);assert.equal(a.memory.delay,undefined);
  assert.ok(Math.abs(to(s,198).delay-.6)<1e-6);
  assert.equal(to(s,204).signal,6);assert.equal(a.memory.same,true);
  assert.equal(s.units[0].order.args[1],'TOP');
  to(s,377);assert.equal(count(a,'Stalemate'),1);
  to(s,378);assert.equal(count(a,'Stalemate'),2);
  assert.equal(count(b,'Stalemate'),0);
});

test('army depletion can rebuild without soldiers or timers and cancels stale warnings',()=>{
  const code=one+`function onCommandArmyDepleted(e){memory.queue=e.queued;deploy(GUNNER,MID);}`;
  const s=battle(code);
  to(s,0);s.units=s.units.filter(u=>u.i===1);
  to(s,24);assert.equal(s.players[0].memory.queue,0);assert.equal(s.players[0].queue.length,1);
  to(s,90);assert.equal(RTS.sense(s,0).gunners,1);assert.equal(count(s.players[0],'ArmyDepleted'),1);
  const other=battle(code);to(other,0);
  const unit=other.units.shift();to(other,6);other.units.push(unit);
  to(other,40);assert.equal(count(other.players[0],'ArmyDepleted'),0);
});

test('strategic goals expire once, complete early or cancel before delivery',()=>{
  const play=(goal,extra='')=>battle(one+`function onMatchStarted(){holdPosition(ALL);${goal}}
    function onCommandStrategyFailed(e){memory.name=e.name;memory.actual=e.actual;memory.lane=e.lane;}
    ${extra}`);
  const miss=play('setCommandGoal("wing","ADVANCE",100,2,MID);');
  assert.equal(to(miss,77).name,undefined);assert.equal(to(miss,78).lane,'MID');
  assert.equal(miss.players[0].memory.actual,0);to(miss,360);
  assert.equal(count(miss.players[0],'StrategyFailed'),1);
  const done=play('setCommandGoal("post","POSTS",1,2);');
  to(done,0);done.posts[0].owner=0;to(done,6);done.posts[0].owner=-1;
  assert.equal(to(done,90).name,undefined);
  const canceled=play('setCommandGoal("tower","TOWERS",1,1);at("stop",1.2);','function onTimerFired(){cancelCommandGoal();}');
  assert.equal(to(canceled,90).name,undefined);
  const replaced=play('setCommandGoal("old","POSTS",2,1);setCommandGoal("new","DAMAGE",20,2);');
  assert.equal(to(replaced,90).name,'new');assert.equal(count(replaced.players[0],'StrategyFailed'),1);
});

test('command input is bounded and snapshots cannot be mutated by strategies',()=>{
  for(const invalid of ['watchCommand({interval:2})','watchCommand({interval:3.1})','watchCommand({typo:1})',
    'watchCommand({cooldown:0})','watchCommand({supply:2})','watchCommand(null)','getStrategicReport(61)',
    'getStrategicReport(0)','setCommandGoal("","TOWERS",3,10)','setCommandGoal("a","ADVANCE",10,5)',
    'setCommandGoal("a","POSTS",4,5)','setCommandGoal("a","DAMAGE",30,0)','getStrategicReport().fronts.MID.allies=10']){
    assert.throws(()=>to(battle(one+'function onMatchStarted(){'+invalid+';}'),0),e=>e.side===0&&e.line===1,invalid);
  }
  const s=battle(one+'function onMatchStarted(){memory.initial=getStrategicReport();}');
  const r=to(s,0).initial;
  assert.equal(r.forceRatio,null);assert.equal(r.fronts.TOP.progress,null);assert.equal(r.window,0);
  assert.equal(r.economicUtilization,11/1500);
});

function scenario(side=0){
  const fired=[];
  const m=new Monitor((kind,data)=>fired.push({kind,...catalog.project(kind,data)}));
  m.configure({interval:3,window:3,cooldown:3,minForce:1,advance:50,stalemate:5,idleSeconds:1},0,1);
  const unit=(x,y=405)=>({x,y,hp:160,maxHp:160,type:'GUNNER',ammo:48,damage:4,reloadTime:.8});
  const env={side,home:{x:side?1275:165},enemyBase:{x:side?165:1275,y:405,id:2},funds:1000,income:9,capacity:118,deployReady:true,
    baseHP:2400,enemyBaseHP:2400,posts:0,gunners:2,lowAmmo:0,queue:[],objectives:['TOP','MID','BOTTOM'].map(lane=>({lane,owner:0})),
    myUnits:[unit(350),unit(390)],enemies:[unit(495)],myTowers:[{hp:300}],enemyTowers:[{hp:300}]};
  const stats={spent:500,initial:2,built:0,damageDealt:0,damageReceived:0,structureDamage:0};
  const metrics={production:0,rebuildCost:0};
  function sample(second){
    Object.assign(env,{time:second,tick:second*30,units:env.myUnits.length,enemyUnits:env.enemies.length});
    m.observe(env,stats,metrics);
  }
  const events=name=>fired.filter(e=>e.kind==='onCommand'+name);
  return {m,env,unit,stats,metrics,sample,events};
}
test('windowed intelligence distinguishes reconstruction pressure, net damage, attrition and supply',()=>{
  const {m,env,stats,metrics,sample,events}=scenario();
  sample(0);sample(1);sample(2);
  env.myUnits.pop();env.gunners=1;env.lowAmmo=1;
  stats.damageDealt=80;stats.damageReceived=160;stats.structureDamage=305;stats.enemyRebuiltHP=300;
  env.enemyTowers[0].hp=295;metrics.rebuildCost=150;
  sample(3);
  const r=m.history.report(3);
  assert.equal(r.enemyRebuiltHP,300);assert.equal(r.ownRebuildCost,150);
  assert.equal(r.casualties,1);assert.equal(r.damageDealt,80);assert.equal(r.damageReceived,160);
  assert.equal(events('SiegeIneffective')[0].net,5);
  assert.equal(events('RebuildPressure')[0].enemyRebuiltHP,300);
  assert.equal(events('AttritionHigh')[0].ratio,.5);
  assert.equal(events('SupplyCrisis')[0].ratio,1);
  for(let i=4;i<=65;i++)sample(i);
  assert.equal(m.history.samples.length,61);
  assert.equal(m.history.report(60).casualties,0);
  assert.equal(m.history.report(60).ownRebuildCost,0);
  assert.equal(events('RebuildPressure').length,1);
});
test('advantage changes require contact, weak lanes and opportunities use visible power',()=>{
  const {env,unit,sample,events}=scenario();
  for(let t=0;t<=3;t++)sample(t);
  assert.equal(events('FrontStalled')[0].lane,'MID');
  assert.equal(events('Opportunity')[0].ratio,2);
  assert.equal(events('AdvantageGained').length,1);
  env.enemies=[];
  for(let t=4;t<=6;t++)sample(t);
  assert.equal(events('AdvantageLost').length,0);
  env.enemies=[unit(400),unit(405),unit(410),unit(415)];
  for(let t=7;t<=9;t++)sample(t);
  assert.equal(events('AdvantageLost')[0].ratio,.5);
  assert.equal(events('DefenseWeak')[0].enemies,4);
});
test('advancing fronts use side-relative signs and actual progress resets stalemate',()=>{
  for(const side of [0,1]){
    const {env,sample,events,m}=scenario(side);
    sample(0);
    for(const u of env.myUnits)u.x+=side?-80:80;
    for(let t=1;t<=5;t++)sample(t);
    assert.equal(events('Breakthrough')[0].progress,80);
    env.enemyTowers[0].hp-=30;sample(6);assert.equal(m.history.report(3).stalemateSeconds,0);
    env.objectives[1].owner=1;sample(7);assert.equal(m.history.report(3).stalemateSeconds,0);
    assert.equal(events('Stalemate').length,0);
  }
});
test('adaptive command template handles both sizes and exports the decision chain',()=>{
  for(const size of [120,200]){
    const s=RTS.create(Geo.battlefield(729),[tactics.headquarters,tactics.engineering].map(scenarioProgram),0,size);
    const stream=BattleReport.stream({state:s,seed:729,opening:RTS.frame(s)});
    while(s.tick<=330){RTS.step(s);stream.record(RTS.frame(s));}
    const r=stream.finish();
    assert.equal(r.teams[0].events.counts['command.review'],2);
    assert.match(BattleReport.html(r),/command\.review/);
  }
});
