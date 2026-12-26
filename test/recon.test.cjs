const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const scenarioProgram=require('./scenario.cjs');
const Tactics=require('../src/tactics.js');
const gun='muster(GUNNER,MID,1);function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}';
const hold='muster(SCOUT,MID,1);function onMatchStarted(){holdPosition(SCOUT);setFireMode(SCOUT,HOLD)}';
const empty={seed:729,walls:[],clearance:12};
const game=(blue=hold,orange=gun,seed=0,n=120,map=empty)=>RTS.create(map,[blue,orange].map(scenarioProgram),seed,n);
function to(s,t){while(!s.done&&s.tick<t)RTS.step(s);}
function place(u,x,y){Object.assign(u,{x,y,waypoint:null});if(u.order?.name==='holdPosition')u.order.at={x,y};}
test('scouts can neither capture nor contest A, B or C, including during a takeover',()=>{
  for(let j=0;j<3;j++){
    const s=game(),post=s.posts[j];
    place(s.units[0],post.x,post.y);
    to(s,35);
    assert.deepEqual([post.owner,post.progress,post.capturer],[-1,0,-1]);
    post.owner=0;
    place(s.units[1],post.x+10,post.y);
    to(s,50);
    assert.equal(post.capturer,1);
    assert(Math.abs(post.progress-0.5)<1e-8);
    to(s,65);
    assert.equal(post.owner,1);
  }
});
test('a scout accompanying a gunner gives no speed bonus and cannot continue the capture alone',()=>{
  const s=game(gun.replace('function','muster(SCOUT,MID,1);function').replace('holdPosition(ALL)','holdPosition(ALL);holdPosition(SCOUT)'));
  const post=s.posts[1],blue=s.units.filter(u=>!u.i);
  for(const u of blue)place(u,720,405);
  to(s,29);
  assert.equal(post.owner,-1);
  to(s,30);
  assert.equal(post.owner,0);
  post.owner=-1;
  to(s,45);
  place(blue.find(u=>u.type==='GUNNER'),430,180);
  to(s,70);
  assert.deepEqual([post.owner,post.progress,post.capturer],[-1,0,-1]);
});
test('a late arrival is tracked live through the 80-radius trail only, until tick 300',()=>{
  const s=game(hold+`
    function onReconUpdated(e){
      if(e.count>0){
        memory.size=e.count;
        memory.loaded=byId(e.ids[0]).ammo;
        memory.remaining=reconAt(780,405).trailSeconds;
      }
    }
    function onReconAmmoLow(e){memory.dry=e.id}
    function onReconTrailExpired(e){memory.expired=e.lane}
  `);
  const [scout,enemy]=s.units,p=s.players[0];
  place(scout,720,405);
  to(s,1);
  place(scout,400,150);
  to(s,181);
  assert(!s.intel[0].has(enemy.id));
  assert.equal(p.observer.expires({x:800,y:405}),300);
  assert.equal(p.observer.expires({x:801,y:405}),0);
  place(enemy,780,405);
  enemy.ammo=12;
  to(s,215);
  assert.equal(p.memory.size,1);
  assert.equal(p.memory.dry,enemy.id);
  assert.equal(p.memory.loaded,12);
  assert(p.memory.remaining>0&&p.memory.remaining<4);
  enemy.ammo=7;
  to(s,295);
  assert.equal(p.bus.sources.lastRecon[1].ammo,7);
  assert(s.intel[0].has(enemy.id));
  to(s,301);
  assert(!s.intel[0].has(enemy.id));
  assert.equal(p.bus.sources.lastRecon[1].count,0);
  to(s,325);
  assert.equal(p.memory.expired,'MID');
});
test('overlapping scouts report each target once, buildings become stale out of sight',()=>{
  const s=game(hold.replace('MID,1','MID,2').replace('holdPosition','every("check",1);holdPosition')+`
    function onReconStructureFound(e){memory.seen=(memory.seen||0)+1}
    function onReconClusterFormed(e){memory.cluster=e.count}
    function onTimerFired(){
      memory.live=enemyTowers.length;
      memory.base=enemyBaseHP;
      if(memory.live)memory.id=enemyTowers[0].id;
      else if(memory.id){
        memory.hidden=byId(memory.id)===null;
        memory.last=structureContacts[0].hp;
      }
    }
  `,gun.replace('MID,1','MID,5'));
  for(const f of s.forts)f.ready=9999;
  for(const u of s.units)place(u,u.i?970:1060,405);
  const p=s.players[0];
  to(s,38);
  assert.equal(p.memory.cluster,5);
  assert.equal(p.memory.live,2);
  assert.equal(p.memory.seen,3);
  assert.equal(p.memory.base,s.bases[1].hp);
  const tower=s.forts.find(f=>f.id===p.memory.id);
  for(const u of s.units)if(!u.i)place(u,420,405);
  tower.hp-=100;
  to(s,75);
  assert.equal(p.memory.live,0);
  assert.equal(p.memory.base,null);
  assert.equal(p.memory.hidden,true);
  assert.equal(p.memory.last,tower.maxHp);
  assert.equal(p.observer.towerLosses,0);
});
test('a wall blocks direct scout vision and lingering observations',()=>{
  const wall={mirror:-1,points:[{x:710,y:300},{x:730,y:300},{x:730,y:490},{x:710,y:490}]};
  const s=game(hold,gun,0,120,{...empty,walls:[wall]});
  place(s.units[0],690,405);
  place(s.units[1],750,405);
  to(s,1);
  assert(!s.intel[0].has(s.units[1].id));
  assert.equal(s.players[0].observer.expires({x:750,y:405}),0);
});
test('ALL leaves scouts independent, explicit groups take over, autoScout releases',()=>{
  const s=game(`muster(SCOUT,MID,1);
    function onMatchStarted(){
      createGroup("Eyes",1,SCOUT,MID);attack(ALL,BASE);after("take",1);after("free",2)
    }
    function onTimerFired(e){
      if(time<2)moveTo("Eyes",710,150);
      else autoScout(SCOUT)
    }`);
  const u=s.units[0];
  to(s,10);
  assert.equal(u.order.name,'autoScout');
  assert.equal(u.action,'SCANNING');
  to(s,48);
  assert.equal(u.order.name,'moveTo');
  to(s,75);
  assert.equal(u.order.name,'autoScout');
});
test('custom opening and production, independent routes vary reproducibly with the behavior seed',()=>{
  const start=gun.replace('holdPosition','produce(SCOUT,TOP);holdPosition');
  function route(seed){
    const s=game(start,gun,seed);
    to(s,47);
    assert.equal(s.units.length,2);
    to(s,89);
    const u=s.units.find(v=>v.type==='SCOUT');
    assert.equal(u.order.name,'autoScout');
    assert.equal(u.lane,'TOP');
    return [u.x,u.y];
  }
  assert.deepEqual(route(42),route(42));
  assert.notDeepEqual(route(42),route(43));
});
test('the sample diverts a reserve to a lightly held flank on sighting',()=>{
  const s=game(Tactics.recon),p=s.players[0];
  const scout=s.units.find(u=>u.type==='SCOUT'&&u.lane==='BOTTOM');
  place(s.units.at(-1),scout.x+205,scout.y);
  to(s,26);
  assert.equal(p.memory.reserveTarget,'BOTTOM');
  assert.deepEqual(s.units.find(u=>u.group==='Reserve').order.args,['Reserve','BOTTOM']);
  assert.equal(p.bus.stats.stopped,0);
});
test('a fallen scout reports once and its last trail keeps working for exactly ten seconds',()=>{
  const s=game(hold+'function onReconScoutLost(e){memory.id=e.id;memory.n=(memory.n||0)+1}');
  const [target,enemy]=s.units,p=s.players[0];
  place(target,720,405);
  to(s,61);
  target.hp=1;
  s.shells.push({type:'GUNNER',spec:BattleOps.book.GUNNER,i:1,at:62,target,end:{x:target.x,y:target.y}});
  to(s,100);
  assert.equal(p.memory.id,target.id);
  assert.equal(p.memory.n,1);
  place(enemy,740,405);
  to(s,355);
  assert(s.intel[0].has(enemy.id));
  to(s,361);
  assert(!s.intel[0].has(enemy.id));
});
test('a factory started after the scout leaves is identified through the trail',()=>{
  const s=game(hold+`
    function onReconStructureFound(e){
      if(e.type===FACTORY){
        memory.id=e.id;
        memory.x=e.x;
        memory.workers=byId(e.id).workers;
        memory.progress=enemyFactories[0].progress;
      }
    }`,'muster(ENGINEER,MID,1);function onMatchStarted(){after("work",1)}function onTimerFired(){buildFactory(ENGINEER,940,405)}');
  const [scout,engineer]=s.units;
  place(scout,895,405);
  place(engineer,940,400);
  to(s,1);
  place(scout,420,405);
  to(s,85);
  const m=s.players[0].memory;
  assert.equal(m.id,s.factories[0].id);
  assert.equal(m.x,940);
  assert.equal(m.workers,1);
  assert(m.progress>0);
});
test('autonomous scouts evade a nearby loaded gunner instead of initiating a duel',()=>{
  const s=game('muster(SCOUT,MID,1);function onMatchStarted(){attack(ALL,BASE)}');
  place(s.units[0],720,405);
  place(s.units[1],770,405);
  to(s,16);
  const scout=s.units[0];
  assert.equal(scout.action,'EVADE');
  assert.equal(scout.ammo,12);
  assert(scout.x<720);
});
