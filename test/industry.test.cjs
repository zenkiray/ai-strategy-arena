const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const scenarioProgram=require('./scenario.cjs');
const idle='muster(GUNNER,MID,1);function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}';
function game(orders,handlers='',other=idle,n=5,seed=729,size=120){
  const script='muster(ENGINEER,MID,'+n+');function onMatchStarted(){setFireMode(ALL,HOLD);'+orders+'}'+handlers;
  const s=RTS.create({seed,walls:[],clearance:12},[script,other].map(scenarioProgram),0,size);
  const workers=s.units.filter(u=>!u.i);
  workers.forEach((u,j)=>Object.assign(u,{x:355+j%3*16,y:390+Math.floor(j/3)*16}));
  const to=t=>{while(s.tick<t&&!s.done)RTS.step(s);return s.players[0];};
  const hit=(target,damage=9999)=>s.shells.push({type:'GUNNER',spec:{damage},i:1,at:s.tick+1,target,end:{x:target.x,y:target.y}});
  return {s,p:s.players[0],workers,to,hit};
}
const build='buildFactory(ENGINEER,380,405);';
test('no initial factories, cash is spent once on arrival, observed construction pauses and resumes without repair',()=>{
  const {s,p,workers,to,hit}=game(build+'at("pause",1);at("resume",2);',`
    function onTimerFired(e){
      if(e.name==="pause")holdPosition(ENGINEER);
      else buildFactory(ENGINEER,myFactories[0].x,myFactories[0].y);
    }`,idle.replace('holdPosition(ALL)','holdPosition(ALL);every("watch",1)')+`
    function onTimerFired(){const f=getCommandState().enemyFactories[0];memory.type=byId(f.id).type;memory.progress=f.progress;}`);
  Object.assign(s.units.at(-1),{x:535,y:405}); // Observe the site without entering tower range.
  const opening=RTS.frame(s);
  assert.equal(s.factories.length,0);
  const before=p.funds;
  p.funds=449;to(1);assert.equal(s.factories.length,0);
  p.funds=before;to(2);
  const f=s.factories[0];
  assert.equal(p.funds,before-450);assert.equal(f.workers,5);
  assert.equal(f.maxHp,1800);assert.equal(p.activeFactories,0);
  hit(f,150);to(31);const progress=f.work;
  assert.equal(s.players[1].memory.type,'FACTORY');
  assert.ok(s.players[1].memory.progress>0);
  assert.equal(f.workers,0);to(60);assert.equal(f.work,progress);
  to(571);assert.equal(f.online,true);assert.equal(p.activeFactories,1);
  assert.equal(f.hp,1650);assert.equal(p.metrics.factorySpent,450);
  assert.equal(p.metrics.factoriesBuilt,1);
  const frame=RTS.frame(s);
  assert.equal(frame.factories[0].progress,1);assert.equal(frame.players[0].activeFactories,1);
  const report=BattleReport.build({state:s,seed:729,frames:[opening,frame]});
  assert.equal(report.teams[0].economy.reinforcements,0);
  assert.equal(report.teams[0].economy.factorySpent,450);
  assert.equal(report.teams[0].economy.remaining,p.funds);
});
test('a focus order can hit and destroy an enemy worksite, without awarding a soldier kill',()=>{
  const enemy='muster(GUNNER,MID,1);function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD);every("focus",1)}function onTimerFired(){if(enemyFactories.length){setFireMode(ALL,AUTO);attackUnit(ALL,enemyFactories[0].id)}}';
  const {s,p,to}=game(build,'',enemy);
  const gun=s.units.find(u=>u.i===1);
  Object.assign(gun,{x:515,y:405});
  to(1);const f=s.factories[0];f.hp=4;
  to(31);
  assert.equal(gun.order.name,'attackUnit');to(60);
  assert.equal(s.factories.length,0);assert.equal(f.hp,0);
  assert.equal(s.players[1].metrics.factoriesDestroyed,1);
  assert.equal(s.players[1].stats.kills,0);
  assert.equal(p.metrics.factorySpent,450);assert.equal(p.activeFactories,0);
  to(120);assert.equal(s.factories.length,0);
});
test('engineer demolition needs proximity, then takes a single simulation step and refunds nothing',()=>{
  const {s,p,workers,to}=game(build+'at("remove",19);',`
    function onTimerFired(){demolishFactory(ENGINEER,myFactories[0].id);}
  `);
  to(540);assert.equal(p.activeFactories,1);
  to(570);
  workers.forEach(u=>{u.x=300;u.y=405;});
  to(571);assert.equal(s.factories.length,1);
  workers[0].x=340;
  const cash=p.funds;
  to(572);assert.equal(s.factories.length,0);assert.equal(p.activeFactories,0);
  assert.equal(p.funds,cash);assert.equal(p.metrics.factoriesDemolished,1);
  assert.equal(s.players[1].metrics.factoriesDestroyed,0);
});
test('production preserves work and prepaid positions across speed changes and destruction',()=>{
  const {s,p,to,hit}=game(build+'at("first",17.6);at("second",17.8);',`
    function onTimerFired(e){produce(e.name==="first"?ENGINEER:SUPPLY,MID);}
  `);
  to(540);
  const training=BattleOps.factory;
  const q=training.snapshot(p,540).queue;
  assert.equal(q[0].refund,18);assert.equal(q[1].refund,16);
  assert.equal(q[0].buildTime,1.2);
  assert.equal(q[0].remaining,.9);
  to(545);hit(s.factories[0]);to(546);
  const next=training.snapshot(p,546).queue;
  assert.equal(next[0].buildTime,1.6);assert.equal(next[0].refund,14);
  assert.equal(next[1].remaining,1.2);
  assert.equal(p.activeFactories,0);assert.equal(p.metrics.production,40);
  to(577);assert.equal(p.stats.built,1);assert.equal(p.queue[0].model,'SUPPLY');
});
test('three sites maximum, expansion and rebuilding respect reserved footprints',()=>{
  const {s,p,workers,to,hit}=game(`
    memory.bad=[canPlaceFactory(home.x,home.y),canPlaceFactory(720,405),canPlaceFactory(235,327),canPlaceFactory(10,100)];
    for(let j=0;j<4;j++)buildFactory(myUnits[j].id,380,255+j*100);
    every("inspect",1);`,`
    function onTimerFired(){memory.full=findFactorySite()===null;memory.space=canPlaceFactory(380,555);}`,idle,4);
  workers.forEach((u,j)=>Object.assign(u,{x:375,y:255+j*100}));
  to(31);assert.deepEqual(p.memory.bad,[false,false,false,false]);
  assert.equal(s.factories.length,3);assert.equal(p.metrics.factorySpent,1350);
  assert.equal(p.memory.full,true);assert.equal(p.memory.space,false);
  hit(s.factories[0]);to(61);assert.equal(p.memory.space,true);
  assert.equal(p.metrics.factorySpent,1350);
});
test('engineers add exactly two paid tower slots after the opening',()=>{
  const {s,p,workers,to}=game(`
    buildTower(myUnits[0].id,325,405);
    buildTower(myUnits[1].id,325,315);
    buildTower(myUnits[2].id,325,495);
    at("check",1);`,`function onTimerFired(){
      memory.slots=myTowerSites.length;
      memory.available=canBuildTower(325,495);
      memory.overlap=canPlaceFactory(325,405);
    }`,idle,3);
  workers.forEach((u,j)=>Object.assign(u,{x:335,y:[405,315,495][j]}));
  assert.equal(p.sites.length,4);to(31);
  assert.equal(p.memory.slots,6);assert.equal(p.metrics.rebuildCost,300);
  assert.equal(p.memory.available,false);assert.equal(p.memory.overlap,false);
  to(901);assert.equal(s.forts.filter(f=>!f.i).length,6);
  assert.equal(new Set(s.forts.map(f=>f.id)).size,10);
});
test('all three map economies exactly sustain uninterrupted mixed queues at three factories',()=>{
  for(const [seed,full] of [[729,30],[732,32],[735,39]]){
    const {s,p,workers,to}=game(`
      for(let i=0;i<3;i++)buildFactory(myUnits[i].id,380,255+i*100);
      every("read",1);`,`
      function onTimerFired(){
        memory.rates=[quote(GUNNER).costPerSecond,quote(SUPPLY).costPerSecond,quote(ENGINEER).costPerSecond];
        memory.peak=economy.maxSpendPerSecond;
        memory.balance=economy.balancePerSecond;
      }`,idle,3,seed,200);
    workers.forEach((u,j)=>Object.assign(u,{x:375,y:255+j*100}));
    s.posts.forEach(o=>o.owner=0);
    to(2701);assert.equal(p.activeFactories,3);
    assert.equal(s.factories[0].hp,3000);assert.equal(p.memory.peak,full);
    assert.equal(p.memory.balance,0);
    for(const rate of p.memory.rates)assert.ok(Math.abs(full-rate)<1e-9);
    const factory=BattleOps.factory;
    let next=0,completed=0;
    const order=()=>factory.enqueue(s,p,3,BattleOps.book[['SUPPLY','GUNNER','ENGINEER'][next++%3]],'MID',1);
    const start=s.tick=2706;
    for(let j=0;j<4;j++)order();
    for(;s.tick<=start+60*30;s.tick+=6){
      factory.advance(s,(_s,i,type)=>{completed+=BattleOps.book[type].cost;return {id:next,x:0,y:0};});
      if(p.queue.length<4)order();
    }
    const head=factory.snapshot(p,s.tick-6).queue[0];
    const work=completed+head.cost*(1-head.remaining/head.buildTime);
    assert.ok(Math.abs(work-60*full)<1e-6,seed+' produced '+work);
  }
});
test('mirrored site search clears terrain and respects factory and tower footprints in both directions',()=>{
  const industry=BattleOps.industry;
  for(const seed of [729,732,735,301,912]){
    const s=RTS.create(Geo.battlefield(seed),[idle,idle].map(scenarioProgram));
    const [a,b]=[0,1].map(i=>industry.query(s,i,'findFactorySite',[]));
    assert.equal(a.x+b.x,1440);assert.equal(a.y,b.y);
    for(const wall of s.map.walls){
      const point=wall.points[0];
      assert.equal(industry.query(s,0,'canPlaceFactory',[point.x,point.y]),false);
    }
  }
  const {s,to}=game('buildFactory(ENGINEER,345,405);');
  to(1);
  assert.equal(s.factories.length,1);
  assert.equal(industry.query(s,0,'canBuildTower',[325,405]),false);
  assert.equal(industry.query(s,1,'canPlaceFactory',[365,405]),true); // Unseen.
  Object.assign(s.units.at(-1),{x:510,y:405});
  BattleOps.observe(s);
  assert.equal(industry.query(s,1,'canPlaceFactory',[365,405]),false);
  assert.equal(industry.target(s,1,{name:'demolishFactory',args:['ENGINEER',s.factories[0].id]}),undefined);
});
test('workers cap at five, demolition frees the site and a replacement needs a fresh payment and ID',()=>{
  const {s,p,to}=game(build+'at("remove",1);at("restart",2);',`
    function onTimerFired(e){
      if(e.name==="remove")demolishFactory(ENGINEER,myFactories[0].id);
      else buildFactory(ENGINEER,380,405);
    }`,idle,6);
  to(30);const f=s.factories[0];
  assert.equal(f.work,150);
  to(31);assert.equal(s.factories.length,0);
  to(90);assert.equal(s.factories.length,1);
  assert.notEqual(s.factories[0].id,f.id);
  assert.equal(p.metrics.factorySpent,900);
  assert.equal(s.factories[0].online,false);
});

test('command state distinguishes unfunded, working, resupplying and lost crews on the same factory',()=>{
  const {s,p,workers,to,hit}=game(build,'',idle,1);
  const read=()=>p.commandState.read(p.observation,Commander.sensors).construction[0];
  p.funds=100;
  to(13);
  assert.equal(read().status,'WAITING_FUNDS');
  assert.equal(read().fundingGap,350);
  assert.equal(read().assigned,1);
  assert.equal(read().workers,0);
  p.funds=450;to(25);
  assert.equal(read().status,'BUILDING');
  assert.ok(read().etaSeconds>89&&read().etaSeconds<90);
  assert.equal(read().workers,1);
  assert.equal(p.metrics.factorySpent,450);
  workers[0].ammo=0;to(37);
  assert.equal(read().status,'PAUSED');
  assert.equal(read().reason,'RESUPPLYING');
  assert.equal(read().assigned,1);
  assert.equal(read().resume,undefined);
  hit(workers[0]);to(49);
  assert.equal(read().reason,'NO_ENGINEERS');
  assert.equal(read().assigned,0);
  assert.equal(read().resume,undefined);
  assert.equal(s.players[1].commandState.read(s.players[1].observation,Commander.sensors).construction.length,0);
  hit(s.factories[0]);to(61);
  assert.equal(read(),undefined);
  assert.equal(p.commandState.pausedAt.size,0);
});
