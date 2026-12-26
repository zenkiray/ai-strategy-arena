const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [k,m] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Strategy:'strategy',Commander:'commander',RTS:'rts',UnitAI:'brain',BattleOps:'ops',BattleReport:'report'}))
  global[k]=require('../src/'+m+'.js');
const scenarioProgram=require('./scenario.cjs');
const Tactics=require('../src/tactics.js');
const one='muster(GUNNER,MID,1);';
const idle=one+'holdPosition(myUnits[0].id);';
// The engine tests below describe actions at ticks 0, 6, 12 etc. Schedule
// those samples explicitly without a second execution mode in production.
function fixture(src){
  if(src.length>43000||src.includes('function onMatchStarted')||src.includes('function decide(context)'))return src;
  let setup='',body='';
  for(const n of acorn.parse(src,{ecmaVersion:2022}).body){
    const text=src.slice(n.start,n.end);
    if(n.type==='FunctionDeclaration')setup+=text.replace('function decide()', 'function sample()');
    else if(['league','muster','design'].includes(n.expression?.callee?.name))setup+=text+';';
    else body+=text;
  }
  if(!setup.includes('function sample()'))setup+='function sample(){'+body+'}';
  return setup+'function onMatchStarted(){sample();at("expiry",12.4);after("test",0.2)}function onTimerFired(){sample();if(tick<66)after("test",0.2)}';
}
function battle(a,b=idle,seed=729,unitLimit=120){
  return RTS.create(Geo.battlefield(seed),[a,b].map(fixture).map(scenarioProgram),0,unitLimit);
}
function run(s,n){while(n-->0&&!s.done)RTS.step(s);return s;}
test('loops, functions, arrays, deterministic randomness and isolated match memory',()=>{
  const src=one+'function sum(a){let n=0; for(const u of a)n+=u.hp;return n;} function decide(){const values=[];for(let i=0;i<3;i++)values.push(i);memory.n=(memory.n??0)+values[1]; memory.hp=sum(myUnits);memory.id=side;memory.r=random();}';
  const p=scenarioProgram(fixture(src));
  const sim=()=>RTS.create(Geo.battlefield(4),[p,p]);
  const a=run(sim(),13),b=run(sim(),13);
  assert.deepEqual(a.players.map(p=>p.memory.n),[3,3]);
  assert.deepEqual(a.players.map(p=>p.memory.id),[0,1]);
  assert.equal(a.players[0].memory.hp,160);
  assert.deepEqual(a.players[0].memory,b.players[0].memory);
  assert.equal(run(sim(),1).players[0].memory.n,1);
});
test('bounds, immutable snapshots, invalid hosts and runtime line numbers',()=>{
  for(const src of ['window.alert(1)','myUnits.constructor','let x = Math.random()','memory.__proto__=2','x=>x','//'+ '测'.repeat(45000)])
    assert.throws(()=>scenarioProgram(fixture(src)));
  for(const src of ['myUnits[0].hp=1','terrain[0].pop()','memory.x=memory','function f(){f()}f()','for(let n=0;n<600;n++)attack(ALL,BASE)'])
    assert.throws(()=>run(battle(src),1),e=>e.side===0&&e.line===1);
  assert.throws(()=>run(battle(idle,'if(tick>1)\nwhile(true){}'),7),e=>e.side===1&&e.line===2&&e.message.includes('120000'));
});
test('standard setup has 105 gunners, 12 couriers, 3 scouts per side, fixed weapons, independent budgets',()=>{
  const s=battle(Tactics.flank,Tactics.line);
  for(const i of [0,1]){
    const a=RTS.sense(s,i);
    assert.deepEqual([a.gunners,a.carriers,a.scouts,a.capacity,a.funds,a.cargo],[105,12,3,0,99,1728]);
    assert.equal(s.bases[i].hp,3150);
  }
  assert.deepEqual(Object.keys(BattleOps.book),['GUNNER','SUPPLY','SCOUT','ENGINEER']);
  assert(Object.isFrozen(BattleOps.book.GUNNER));
  assert.equal(battle('muster(SUPPLY,MID,108)').players[0].stats.initial,93);
  assert.throws(()=>battle('muster(GUNNER,MID,201)'),/上限/);
  assert.throws(()=>battle('league(200);'+one));
  assert.throws(()=>battle('repair(ENGINEER,AUTO)'));
  assert.throws(()=>scenarioProgram('function onCommandRepairPressure(){}'));
  assert.throws(()=>run(battle('watchCommand({repairRatio:0.5})'),1));
  assert.throws(()=>battle('design("B",GUNNER,{damage:2})'),/自定义/);
  for(const model of ['TANK','ARTILLERY','INFANTRY','FIELD_GUN','MGV','FORT']){
    assert.throws(()=>battle('muster('+model+',MID,1)'));
    assert.throws(()=>battle('deploy('+model+',MID)'));
  }
});
test('queued units reserve funds and slots once, deploy on schedule, quick maps shorten production',()=>{
  const src=one+'memory.work=quote(GUNNER).buildTime; if(tick===0){deploy(GUNNER,TOP);deploy(SUPPLY,MID);}';
  const s=run(battle(src),1),p=s.players[0];
  assert.equal(p.funds,1478);assert.equal(p.queue.length,1);
  assert.equal(RTS.sense(s,0).capacity,118);
  const ticks=30*p.memory.work;
  run(s,ticks-1);assert.equal(p.stats.built,0);
  run(s,1);assert.equal(p.stats.built,1);assert.equal(p.queue.length,0);
  assert(run(battle(src,idle,6),1).players[0].memory.work<p.memory.work);
  const q=run(battle(one+'deploy(GUNNER,TOP)'),26).players[0];
  assert.equal(q.queue.length,4);
});
test('fog also covers legacy sensors, automatic target acquisition, ID lookup and reinforcement numbering',()=>{
  const src=idle+'memory.seen=enemyGunners;memory.old=contacts.length;memory.size=enemies.length; if(enemies.length)memory.target=enemies[0].id;memory.can=!!byId(memory.target);';
  const s=battle(src),[a,b]=s.units,m=()=>s.players[0].memory;
  run(s,1);assert.equal(m().size,0);assert.equal(m().seen,0);assert(!a.lock);
  a.y=405;b.x=a.x+120;b.y=a.y;run(s,6);assert.equal(m().seen,1);assert(m().can);
  b.x=1100;run(s,6);assert(!m().can);assert.equal(m().old,1);assert(!a.lock);
  run(s,366);assert.equal(m().old,0);
  assert.equal(b.id,battle('muster(GUNNER,TOP,20)').units.at(-1).id);
});
const pack='muster(SUPPLY,MID,1);';
const squad=one+pack+'defend(ALL,MID);';
test('six separate shots per burst, pistol uses its own 12 rounds, no shooting while dry',()=>{
  for(const [src,gap,count] of [[one,2,6],[pack,30,12]]){
    const s=battle(src+'holdPosition(myUnits[0].id);',idle+'setFireMode(myUnits[0].id,HOLD);');
    const [a,b]=s.units;Object.assign(a,{x:670,y:405});Object.assign(b,{x:735,y:405});
    const fired=[];
    for(let j=0;j<(src===one?24:360);j++){
      RTS.step(s);
      for(const e of s.events)if(e.kind==='shot'&&e.id===a.id)fired.push(s.tick);
    }
    assert.equal(fired.length,count);
    assert(fired.slice(1).every((t,j)=>t-fired[j]===gap));
    assert.equal(a.ammo,a.spec.ammo-count);
    assert.equal(b.hp,b.maxHp-count*a.spec.damage);
    if(src===pack){assert.equal(a.cargo,144);assert.equal(a.action,'RETURN');}
  }
});
test('local delivery spends only cargo, conserves rounds, respects cooldown and exposes friendly events',()=>{
  const s=battle(one+pack+'function onMatchStarted(){defend(ALL,MID)}function onUnitSupplyReceived(e){memory.amount=e.amount;}');
  const [g,u]=s.units;
  Object.assign(g,{x:690,y:405,ammo:0});Object.assign(u,{x:665,y:405});
  run(s,6);
  const saved=RTS.frame(s);
  assert.deepEqual([g.ammo,u.cargo,u.ammo],[24,120,12]);
  assert.equal(s.events.find(e=>e.kind==='supply').to,g.id);
  run(s,7);
  assert.equal(s.players[0].memory.amount,24);
  assert.equal(g.ammo,24);
  run(s,6);
  assert.deepEqual([g.ammo,u.cargo,u.ammo],[48,96,12]);
  assert.equal(saved.units[1].cargo,120);
  assert.deepEqual([s.players[0].metrics.deliveries,s.players[0].metrics.supplies],[2,48]);
});
test('empty courier leaves a standing mission, loads at home and rejoins without a new order',()=>{
  const s=battle(pack+'if(!tick)defend(ALL,MID);'),u=s.units[0];
  Object.assign(u,{cargo:0,ammo:3,x:480,y:405});
  run(s,12);assert.equal(u.action,'RETURN');assert(u.x<480);
  for(let j=0;j<300&&!u.cargo;j++)RTS.step(s);
  assert.equal(u.cargo,144);assert.equal(u.ammo,12);assert.equal(u.ai.home,false);
  assert(Math.hypot(u.x-165,u.y-405)<=96);
  const homeX=u.x;
  run(s,18);assert.equal(u.action,'ESCORT');assert(u.x>homeX);assert.equal(u.order.name,'defend');
});
test('isolated gunner cannot reload on a captured point, requires 45 uninterrupted depot ticks',()=>{
  const s=battle(idle),g=s.units[0];
  Object.assign(g,{x:720,y:405,ammo:0});s.posts[1].owner=0;
  run(s,48);assert.equal(g.action,'RETURN');assert.equal(g.ammo,0);
  g.x=224;g.y=405;
  run(s,44);assert.equal(g.ammo,0);
  g.x=320;run(s,1);assert.equal(g.ai.loading,0);
  g.x=224;run(s,45);assert.equal(g.ammo,48);
  assert.equal(s.players[0].metrics.gunnerLoads,1);
});
test('cover prevents a handoff and blocks both direct-fire weapons',()=>{
  const s=battle(one+pack+'for(const u of myUnits)holdPosition(u.id);');
  const [g,u,b]=s.units;
  const {points}=s.map.walls[0],x=points.reduce((n,p)=>n+p.x,0)/points.length,y=points.reduce((n,p)=>n+p.y,0)/points.length;
  Object.assign(g,{x:x-10,y,ammo:12});Object.assign(u,{x:x+10,y});
  s.tick=6;UnitAI.transfer(s);assert.equal(u.cargo,144);
  for(const a of [g,u]){
    a.x=x-60;a.y=y;b.x=x+60;b.y=y;
    assert(!Geo.clear(s.map,a,b));
  }
  run(s,1);assert(!g.lock&&!u.lock);
});
test('200 vs 200 roster, unique IDs, compact snapshots and symmetric deployment',()=>{
  const s=run(battle(Tactics.flank,Tactics.flank,729,200),36),f=RTS.frame(s);
  assert.equal(f.units.length,400);assert.equal(f.players[1].limit,200);
  assert.equal(s.players[0].stats.initialCost,2342);
  assert.equal(new Set([...f.units,...f.bases,...f.forts].map(u=>u.id)).size,410);
  for(let i=0;i<200;i++)assert(Math.abs(f.units[i].x+f.units[i+200].x-1440)<.001);
});
test('phase markers, supply deliveries, finances and spent ammo survive report export',()=>{
  const sources=[Tactics.flank,Tactics.line],s=battle(...sources),frames=[RTS.frame(s)];
  while(!s.done){RTS.step(s);frames.push(RTS.frame(s));}
  const report=BattleReport.build({game:'rts',state:s,seed:729,frames,sources});
  assert(report.timeline.filter(e=>e.type==='策略切换').length>2);
  assert(report.teams[0].forces.find(u=>u.type==='GUNNER').shots>0);
  assert(BattleReport.html(report).includes('GUNNER'));
  for(const t of report.teams){
    const m=t.stats;
    assert(m['送弹次数']>0 && m['补给兵装填次数']>0);
    assert.equal(m['送达机枪弹'],m['送弹次数']*24);
    assert.equal(m['总支出'],m['开局配兵开销']+m['增援开销']);
    assert.equal(m['剩余资金']+m['总支出'],m['开局预算']+m['新增收入']);
    assert(t.forces.every(u=>u.initial+u.deployed===u.remaining+u.lost));
  }
  const other=battle(...sources.reverse());run(other,s.tick);
  assert.equal(other.tick,s.tick);
  assert.deepEqual(s.bases.map(x=>x.hp),other.bases.map(x=>x.hp).reverse());
});

test('different stances can be assigned per lane or single unit, without changing orders',()=>{
  const s=battle(one+'muster(GUNNER,TOP,1);defend(ALL,MID);setStance(ALL,CAUTIOUS,TOP);setStance(myUnits[0].id,ASSAULT);memory.order=myUnits[0].mission;memory.mode=myUnits[1].stance;');
  run(s,7);assert.equal(s.units[0].stance,'ASSAULT');assert.equal(s.players[0].memory.mode,'CAUTIOUS');
  assert.equal(s.players[0].memory.order,'defend');
  assert.throws(()=>run(battle('setStance(ALL,BASE)'),1),/setStance/);
  assert.throws(()=>run(battle('setRepairReserve(-1)'),1),/setRepairReserve/);
});
test('role-based target choices distribute shots on a nearly defeated target',()=>{
  const s=battle('muster(GUNNER,MID,2);defend(ALL,MID);','muster(GUNNER,MID,2);defend(ALL,MID);');
  const [a,b,c,d]=s.units;
  a.y=405;b.y=424;c.x=a.x+92;c.y=a.y;c.hp=3;d.x=b.x+100;d.y=b.y;
  run(s,1);assert.equal(a.lock,c);assert.equal(b.lock,d);
});
test('named groups obey source order and allow single-soldier overrides, independent on either side',()=>{
  const src='muster(GUNNER,TOP,5);muster(SUPPLY,TOP,1);'+
    'createGroup("先锋",3,GUNNER,TOP);joinGroup("先锋",myUnits[5].id);'+
    'createGroup("预备",4);setFormation("先锋",WEDGE);attack("先锋",BASE);defend("预备",MID);'+
    'holdPosition(myUnits[0].id);setFireMode("先锋",HOLD);setFireMode(myUnits[1].id,AUTO);'+
    'memory.count=group("先锋").length;memory.team=myUnits[0].group;';
  const s=run(battle(src,src),1),frame=RTS.frame(s);
  assert.equal(s.players[0].memory.count,0);
  run(s,6);
  for(const [i,p] of s.players.entries()){
    const side=s.units.filter(u=>u.i===i);
    assert.equal(p.memory.count,4);assert.equal(p.memory.team,'先锋');
    assert.deepEqual(side.map(u=>u.group),['先锋','先锋','先锋','预备','预备','先锋']);
    assert.deepEqual(side.map(u=>u.order.name),['holdPosition','attack','attack','defend','defend','attack']);
    assert.equal(side[1].formation.n,4);assert.equal(side[5].fireMode,'HOLD');assert.equal(side[1].fireMode,'AUTO');
  }
  s.units[0].group='changed';assert.equal(frame.units[0].group,'先锋');
});
test('mixed roster by ID, group release, disbanding, replenishment and invalid targets',()=>{
  const src='muster(GUNNER,MID,4);muster(SUPPLY,MID,1);if(!tick){const a=[myUnits[0].id,myUnits[0].id,myUnits[4].id,enemyBase.id];setGroup("甲",a);a.pop();createGroup("乙",2);}'+
    'if(tick===6){leaveGroup(myUnits[0].id);joinGroup("丙",myUnits[4].id);disbandGroup("乙");}'+
    'if(tick>=12)createGroup("甲",2,GUNNER);';
  const s=run(battle(src),1),names=()=>s.units.filter(u=>!u.i).map(u=>u.group||'');
  assert.deepEqual(names(),['甲','乙','乙','','甲']);
  run(s,6);assert.deepEqual(names(),['','','','','丙']);
  run(s,6);assert.deepEqual(names(),['甲','甲','','','丙']);
  s.units.shift();run(s,6);assert.deepEqual(names(),['甲','甲','','丙']);
  for(const invalid of ['createGroup("",1)','createGroup("GUNNER",1)','attack("missing",BASE)','createGroup("A",-2)','group("X").push(1)']){
    assert.throws(()=>run(battle(one+invalid),1),e=>e.line===1&&e.side===0);
  }
});
test('four symmetric towers defend a vulnerable base, and an empty magazine takes four seconds with no supplier',()=>{
  const s=battle(idle+'setFireMode(ALL,HOLD);memory.t=enemyTowers.length;memory.b=enemyBase.protected;');
  assert.equal(s.forts.length,8);
  const f=s.forts.find(u=>u.i===1);
  assert.equal(f.ammo,120);assert.equal(s.bases[1].protected,false);
  Object.assign(s.units[0],{x:f.x-70,y:f.y-70});
  f.ammo=1;f.aim=5*Math.PI/4;RTS.step(s);
  assert.equal(s.players[0].memory.t,1);assert.equal(s.players[0].memory.b,false);
  assert.equal(f.ammo,0);assert.equal(f.reloadAt,s.tick+120);
  const saved=RTS.frame(s);const start=s.tick;
  for(let j=1;j<120;j++){
    RTS.step(s);
    assert.equal(f.ammo,0);assert(!s.events.some(e=>e.kind==='shot'&&(e.id===f.id||e.type==='BASE')));
  }
  s.units[0].x=720;RTS.step(s);
  assert.equal(s.tick,start+120);assert.equal(f.ammo,120);assert.equal(f.reloadAt,0);
  assert.equal(saved.forts.find(t=>t.id===f.id).reloadLeft,120);
  assert.equal(s.players[1].metrics.towerLoads,1);assert.equal(s.players[1].metrics.supplies,0);
});
test('at maximum range a tower fires 15 eight-shot bursts and leaves a four-second opening',()=>{
  const quiet=one+`function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}
    function onTowerReloadStarted(e){
      if(e.ally)return;
      const t=byId(e.id);
      memory.reload=[t.maxAmmo,t.ammo,t.damage,t.range,t.reloading,t.reloadLeft];
    }
    function onTowerReloaded(e){if(!e.ally)memory.ready=e.id}`;
  const plan=scenarioProgram(quiet);
  const s=RTS.create({seed:729,walls:[],clearance:12},[plan,plan],0,120);
  const f=s.forts[0],target=s.units[1];
  // Keep one stationary target alive for a complete magazine and reload.
  target.spec={...target.spec,vision:240}; // Keep the test observer in visual contact during reload.
  Object.assign(target,{x:f.x+221,y:f.y,hp:5000,maxHp:5000});
  run(s,6);
  assert.equal(f.ammo,120);
  target.x=f.x+220;
  const shots=[];
  for(let tick=0;tick<=386;tick++){
    RTS.step(s);
    for(const e of s.events)if(e.kind==='shot'&&e.id===f.id)shots.push(tick);
  }
  assert.equal(shots.length,121);
  for(let j=0;j<120;j++)assert.equal(shots[j],Math.floor(j/8)*18+j%8*2);
  assert.equal(shots[120]-shots[119],4*RTS.hz);
  assert.equal(5000-target.hp,960);
  assert.equal(f.ammo,119);
  const {memory}=s.players[1];
  assert.deepEqual(memory.reload.slice(0,5),[120,0,8,220,true]);
  assert(memory.reload[5]>3&&memory.reload[5]<4);
  run(s,30);
  assert.equal(s.players[1].memory.ready,f.id);
});
test('a ten-gunner squad needs sustained fire to take down a full tower',()=>{
  const rush='muster(GUNNER,MID,10);function onMatchStarted(){attackUnit(ALL,enemyTowers[0].id)}';
  const quiet=one+'function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}';
  for(const size of [120,200]){
    const s=RTS.create({seed:729,walls:[],clearance:12},[rush,quiet].map(scenarioProgram),0,size);
    const tower=s.forts.find(f=>f.i===1);
    // Isolate incoming damage and use real bursts, flight and ammo depletion.
    for(const f of s.forts)f.ready=300;
    s.units.filter(u=>!u.i).forEach((u,j)=>{
      const angle=(j-4.5)*.15;
      Object.assign(u,{x:tower.x-100*Math.cos(angle),y:tower.y+100*Math.sin(angle)});
    });
    run(s,4*RTS.hz);
    assert(tower.hp>0&&tower.hp<tower.maxHp);
    run(s,3*RTS.hz);
    assert.equal(tower.hp,size===120?0:480);
  }
});
test('both assault and focus fire can win with four live enemy towers',()=>{
  for(const order of ['attack(GUNNER,BASE)','attackUnit(myUnits[0].id,enemyBase.id)']){
    const s=battle(one+'function onMatchStarted(){'+order+'}'),a=s.units[0],base=s.bases[1];
    Object.assign(a,{x:base.x-140,y:base.y});
    base.hp=4;
    run(s,30);
    assert.equal(base.hp,0);assert.equal(s.winner,0);
    assert.equal(s.forts.length,8);
    assert(s.forts.some(f=>f.i===1&&f.ammo<f.spec.ammo));
  }
});
test('an assault moves through the tower firing zone before the base is in range',()=>{
  const s=battle(one+'attack(GUNNER,BASE);setCover(GUNNER,OFF);'),a=s.units[0];
  Object.assign(a,{x:1080,y:405});
  run(s,6);
  assert.equal(a.preferred.type,'FORT');assert(a.x>1080);
});
test('opening layouts are mirrored, atomic, immutable after opening and capped at four',()=>{
  for(const size of [120,200]){
    const s=run(battle(Tactics.engineering,Tactics.engineering,732,size),2);
    assert.equal(s.forts.length,8);
    for(const [j,t] of s.forts.slice(0,4).entries()){
      const v=s.forts[4+j];
      assert.equal(t.x+v.x,1440);assert.equal(t.y,v.y);
      assert.equal(t.hp,size===120?1440:2400);
      assert.equal(s.bases[0].hp,size===120?3150:5250);
    }
    assert.equal(s.forts[0].x,273);
  }
  for(const first of ['{x:165,y:405}','{x:366,y:405}','{x:80,y:300}','{x:239,y:475}','{x:260,y:300},{x:320,y:300}']){
    const s=run(battle(one+`function onMatchStarted(){
      setTowerLayout([${first},{x:235,y:483},{x:100,y:300},{x:100,y:500}]);
      after("late",0.2);
    }
    function onTimerFired(){
      setTowerLayout([{x:260,y:300},{x:235,y:483},{x:100,y:300},{x:100,y:500}]);
      memory.allowed=canPlaceTower(myTowerSites[0].id,260,300);
    }`),7);
    assert.equal(s.players[0].memory.allowed,false);
    assert.deepEqual(s.forts.slice(0,4).map(t=>t.x),[235,235,95,95]);
  }
});
test('a new tower layout keeps a 200-unit opening out of tower footprints without extra charges',()=>{
  const code=`muster(GUNNER,MID,200);
    function onMatchStarted(){
      setTowerLayout([{x:300,y:360},{x:300,y:450},{x:100,y:300},{x:100,y:500}]);
      holdPosition(ALL);
    }`;
  const s=run(battle(code,idle,729,200),1);
  assert.equal(s.forts[0].x,300);
  for(const u of s.units.filter(v=>!v.i)){
    assert(s.forts.every(f=>Math.hypot(f.x-u.x,f.y-u.y)>=32));
    assert.equal(u.x,u.order.at.x);assert.equal(u.y,u.order.at.y);
  }
  assert.equal(s.players[0].funds,300);
});
test('group example is legal and every soldier belongs to at most one group',()=>{
  const s=run(battle(Tactics.groups,Tactics.groups),15);
  for(const i of [0,1])assert.deepEqual(['North','Center','South'].map(g=>s.units.filter(u=>u.i===i&&u.group===g).length),[39,39,39]);
});
test('dense fields allow 200 soldiers in a single lane without overlap or a spawn in cover',()=>{
  for(const [seed,lane] of [[5541,'MID'],[584,'TOP'],[3442,'BOTTOM']]){
    const code='muster(GUNNER,'+lane+',200);function onMatchStarted(){attack(ALL,BASE)}';
    const s=battle(code,code,seed,200);
    assert.equal(s.units.length,400);
    for(const [j,u] of s.units.slice(0,200).entries()){
      const opposite=s.units[j+200];
      assert.equal(u.x+opposite.x,1440);assert.equal(u.y,opposite.y);
      assert(Geo.passable(s.map,u,u));
      for(const v of s.units.slice(0,j))assert(Math.hypot(u.x-v.x,u.y-v.y)>=12);
    }
  }
});

function builders(size=2,orders='rebuild(ENGINEER,AUTO);',handlers=''){
  const s=battle(`muster(ENGINEER,MID,${size}); function onMatchStarted(){${orders}}${handlers}`);
  const crew=s.units.filter(u=>u.i===0),p=s.players[0],tower=s.forts[0],base=s.bases[0];
  function place(target){
    crew.forEach((u,j)=>{u.x=target.x+20;u.y=target.y+j*14;u.waypoint=null;});
  }
  return {s,p,crew,tower,base,place};
}
function demolish(s,...targets){
  for(const target of targets){
    target.hp=1;
    s.shells.push({type:'GUNNER',spec:BattleOps.book.GUNNER,i:1,at:s.tick+1,target,end:{x:target.x,y:target.y}});
  }
  run(s,1);
  for(const target of targets)assert.ok(!s.forts.includes(target));
}
test('neither bases nor standing towers accept repairs or incur costs',()=>{
  for(const order of ['defend(ENGINEER,BASE);','rebuild(ENGINEER,AUTO);','rebuild(ENGINEER,myTowers[0].id);']){
    const {s,p,base,tower,place}=builders(2,order);
    base.hp-=40;tower.hp-=30;
    place(base);run(s,30);place(tower);run(s,30);
    assert.equal(base.hp,base.maxHp-40);
    assert.equal(tower.hp,tower.maxHp-30);
    assert.equal(p.stats.spent,48);
  }
  const {s,p,tower,place}=builders(1,'holdPosition(ENGINEER);rebuild(ENGINEER,10002);');
  place(tower);demolish(s,tower);run(s,60);
  assert.equal(p.metrics.rebuildCost,0);
});
test('each living engineer adds one work tick, with one payment per site and no overdraft',()=>{
  for(const size of [1,3]){
    const {s,p,crew,place,tower}=builders(size,'rebuild(ENGINEER,AUTO);at("sample",3);',`
      function onTimerFired(){
        memory.progress=myTowerSites[0].progress;
        memory.workers=myTowerSites[0].workers;
        memory.id=myUnits[0].rebuildId;
      }`);
    place(tower);p.funds=145;
    demolish(s,tower);run(s,28);
    assert.equal(p.metrics.rebuildCost,0);
    run(s,1);assert.equal(p.funds,4);
    run(s,59);
    assert.equal(p.sites[0].work,60*size);
    assert.equal(p.metrics.rebuildCost,150);
    run(s,2);
    assert.equal(p.memory.progress,61*size/900);
    assert.equal(p.memory.workers,size);
    assert.equal(p.memory.id,tower.id);
    assert.equal(crew[0].spec.ammo,12);
    assert.equal(crew[0].spec.damage,7);
  }
});
test('destroyed site ID, group rebuild order, pause, resume and completion events agree with the report',()=>{
  const {s,p,tower,place}=builders(2,'createGroup("crew",2,ENGINEER);produce(ENGINEER,MID);',`
    function onTowerDestroyed(e){if(e.ally) rebuild("crew",e.id)}
    function onTowerRebuildStarted(e){memory.start=e.workers;holdPosition("crew")}
    function onTowerRebuildPaused(e){memory.paused=e.progress;rebuild("crew",e.id)}
    function onTowerRebuildResumed(e){memory.resume=e.progress}
    function onTowerRebuilt(e){memory.id=e.id;memory.cost=quote(ENGINEER).rebuildCost}
  `);
  const opening=RTS.frame(s);place(tower);demolish(s,tower);run(s,600);
  assert.equal(p.memory.start,2);
  assert.ok(p.memory.paused>0);
  assert.equal(p.memory.resume,p.memory.paused);
  assert.equal(p.memory.id,tower.id);assert.equal(p.memory.cost,150);
  assert.equal(p.metrics.towersRebuilt,1);
  assert.equal(s.players[1].stats.enemyRebuiltHP,0);
  const r=BattleReport.build({state:s,seed:729,frames:[opening,RTS.frame(s)]});
  const {economy,stats}=r.teams[0];
  assert.equal(economy.rebuilding,150);assert.equal(economy.reinforcements,24);
  assert.equal(stats['总支出'],48+24+150);assert.equal(economy.remaining,p.funds);
  assert.match(BattleReport.html(r),/重建开销/);
});
test('repeatable full replacements do not re-shield an exposed base',()=>{
  const {s,p,tower,place,base}=builders(3,'','function onTowerDestroyed(e){if(e.id===10001)rebuild(ENGINEER,e.id)}');
  place(tower);demolish(s,...s.forts.filter(f=>!f.i));
  let old=tower;
  for(let n=1;n<=3;n++){
    if(n>1)demolish(s,old);
    run(s,400);
    const rebuilt=s.forts.find(f=>f.id===tower.id);
    assert.ok(rebuilt&&rebuilt!==old);
    assert.equal(rebuilt.hp,tower.maxHp);assert.equal(rebuilt.ammo,120);
    assert.equal(base.protected,false);assert.equal(p.metrics.rebuildCost,n*150);
    assert.equal(p.sites[0].count,n);old=rebuilt;
  }
  demolish(s,base);assert.equal(s.winner,1);
});

const cover={mirror:-1,points:[{x:300,y:300},{x:320,y:300},{x:320,y:380},{x:300,y:380}]};
const coveredMap={seed:729,walls:[cover],clearance:12};
test('walls block placement at center, edge and corner, including automatic relocation',()=>{
  const program=one+`function onMatchStarted(){
    const id=myTowerSites[0].id;
    memory.valid=[canPlaceTower(id,310,327),canPlaceTower(id,280,327),canPlaceTower(id,277,327)];
    const p=findTowerSite(id,310,327);
    memory.fallback=canPlaceTower(id,p.x,p.y);
    setTowerLayout([{x:280,y:327},{x:235,y:483},{x:100,y:300},{x:100,y:500}]);
  }`;
  const s=RTS.create(coveredMap,[program,fixture(idle)].map(scenarioProgram));
  run(s,1);
  assert.deepEqual(s.players[0].memory.valid,[false,false,true]);
  assert.equal(s.players[0].memory.fallback,true);assert.equal(s.forts[0].x,235);
  assert.equal(Geo.fitsCircle(coveredMap,{x:285,y:285},23),false);
  assert.equal(Geo.fitsCircle(coveredMap,{x:283,y:283},23),true);
  const tower=s.forts[0];
  demolish(s,tower);
  assert.equal(BattleOps.construction.canPlace(s,0,tower.id,{x:280,y:327}),false);
  const point=BattleOps.construction.find(s,0,tower.id,{x:310,y:327});
  assert(Geo.fitsCircle(s.map,point,23));
});
test('cover blocks real tower and gunner fire in both directions and stops an active burst',()=>{
  const plans=[fixture(idle+'setFireMode(ALL,HOLD);'),one+'function onMatchStarted(){holdPosition(ALL)}'].map(scenarioProgram);
  const s=RTS.create(coveredMap,plans),tower=s.forts[0],gun=s.units[1];
  for(const f of s.forts)if(f!==tower)f.ready=9999; // Isolate the tested line of fire.
  Object.assign(s.units[0],{x:160,y:405}); // Keep the friendly gunner out of range.
  Object.assign(gun,{x:365,y:327});
  run(s,18);
  assert.equal(tower.ammo,tower.spec.ammo);assert.equal(gun.ammo,48);
  assert.equal(tower.hp,tower.maxHp);assert.equal(gun.hp,160);
  Object.assign(gun,{x:282,y:327});
  run(s,9);
  assert(tower.volley);
  assert(tower.ammo<tower.spec.ammo&&gun.ammo<48);
  const ammo=tower.ammo;
  Object.assign(gun,{x:365,y:327});
  run(s,8);
  assert.equal(tower.ammo,ammo);
});
test('AUTO relocates once, explicit paid sites cannot move, and no fifth tower is created',()=>{
  for(const auto of [true,false]){
    const {s,p,tower,place}=builders(3,auto?'rebuild(ENGINEER,AUTO);':'',`
      function onTowerDestroyed(e){
        memory.lost=[e.x,e.y];
        if(!${auto}){
          const p=findTowerSite(e.id,265,327);
          rebuild(ENGINEER,e.id,p.x,p.y);
        }
      }
      function onTowerRebuildStarted(e){
        memory.start=[e.x,e.y];
        memory.allowed=canPlaceTower(e.id,245,327);
        rebuild(ENGINEER,e.id,245,327);
      }
      function onTowerRebuilt(e){memory.finish=[e.x,e.y]}`);
    place(tower);demolish(s,tower);run(s,390);
    const replacement=s.forts.find(t=>t.id===tower.id);
    assert.deepEqual(p.memory.lost,[235,327]);
    assert.deepEqual(p.memory.start,[auto?271:265,327]);
    assert.equal(p.memory.allowed,false);
    assert.deepEqual(p.memory.finish,p.memory.start);
    assert.equal(replacement.x,p.memory.finish[0]);
    assert.equal(s.forts.length,8);assert.equal(p.metrics.rebuildCost,150);
  }
});
test('last tower notifications stay private and rearm after a rebuild',()=>{
  const code=`muster(ENGINEER,MID,3);
    function onMatchStarted(){holdPosition(ALL)}
    function onBaseExposed(e){memory.side=e.ally;memory.n=(memory.n??0)+1}
    function onTowerDestroyed(e){if(e.ally&&e.id===10001)rebuild(ENGINEER,e.id)}`;
  const s=battle(code,code);
  for(const u of s.units.filter(u=>!u.i))Object.assign(u,{x:255,y:327});
  for(let j=1;j<=2;j++){
    demolish(s,...s.forts.filter(t=>!t.i));run(s,370);
    assert.deepEqual(s.players.map(p=>p.memory.n),[j,undefined]);
    assert.deepEqual(s.players.map(p=>p.memory.side),[true,undefined]);
    assert.equal(s.bases[0].protected,false);
  }
});

test('conflicting rebuild locations cannot charge for an unintended second project',()=>{
  const {s,p,crew,tower}=builders(2,'holdPosition(ENGINEER);after("build",0.4);',`
    function onTimerFired(){
      rebuild(myUnits[0].id,myTowerSites[0].id,260,405);
      rebuild(myUnits[1].id,myTowerSites[1].id,260,405);
    }`);
  Object.assign(crew[0],{x:265,y:400});
  Object.assign(crew[1],{x:250,y:483});
  demolish(s,tower,s.forts[1]);run(s,50);
  assert.equal(p.sites[0].x,260);assert(p.sites[0].work>0);
  assert.equal(p.sites[1].x,235);assert.equal(p.sites[1].work,0);
  assert.equal(crew[1].order.name,'holdPosition');
  assert.equal(p.metrics.rebuildCost,150);
});
test('automatic relocation and legal openings clear walls on mirrored procedural maps',()=>{
  const construction=BattleOps.construction;
  for(let seed=0;seed<120;seed++){
    const s={players:[{},{}],bases:[{x:165,y:405},{x:1275,y:405}],tick:0,map:Geo.battlefield(seed),forts:[]};
    for(const i of [0,1])construction.init(s,i,BattleOps.tower,1);
    for(let k=0;k<4;k++){
      const points=s.players.map((p,i)=>{
        const site=p.sites[k];
        assert(construction.canPlace(s,i,site.id,site));
        const candidate=construction.find(s,i,site.id,{x:i?1100:340,y:405});
        assert(construction.canPlace(s,i,site.id,candidate));
        assert(Geo.fitsCircle(s.map,candidate,23));
        return candidate;
      });
      assert.equal(points[0].x+points[1].x,1440);
      assert.equal(points[0].y,points[1].y);
    }
  }
});

test('default sites also avoid cover, and a blocked rebuild order never starts work',()=>{
  const map={...coveredMap,walls:[{...cover,points:cover.points.map(({x,y})=>({x:x-75,y}))}]};
  const plans=[`muster(ENGINEER,MID,1);
    function onMatchStarted(){holdPosition(ENGINEER)}
    function onTowerDestroyed(e){if(e.ally)rebuild(ENGINEER,e.id,235,327)}`,fixture(idle)].map(scenarioProgram);
  const s=RTS.create(map,plans),tower=s.forts[0];
  assert(s.forts.every(f=>Geo.fitsCircle(map,f,23)));
  Object.assign(s.units[0],{x:tower.x,y:tower.y+10});
  demolish(s,tower);run(s,60);
  assert.equal(s.players[0].metrics.rebuildCost,0);
  assert.equal(s.units[0].order.name,'holdPosition');
});
test('a gunner rounding a wall during bullet flight escapes the tower hit',()=>{
  const hold=scenarioProgram(fixture(idle+'setFireMode(ALL,HOLD);'));
  const s=RTS.create(coveredMap,[hold,hold]),tower=s.forts[0],u=s.units[1];
  Object.assign(u,{x:365,y:270});
  tower.aim=Math.atan2(u.y-tower.y,u.x-tower.x);
  run(s,1);
  const shot=s.shells.find(e=>e.type==='FORT'&&e.target===u);
  assert(shot&&shot.at>s.tick);
  assert(Geo.clear(s.map,shot.from,u));
  u.y+=12;
  assert(!Geo.clear(s.map,shot.from,u));
  run(s,shot.at-s.tick);
  assert.equal(u.hp,u.maxHp);
});
