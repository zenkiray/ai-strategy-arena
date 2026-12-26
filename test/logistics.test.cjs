const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops'}))
  global[key]=require('../src/'+file+'.js');
const scenarioProgram=require('./scenario.cjs');

const idle='muster(GUNNER,MID,1);function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}';
function scenario({orders='',handlers='',guns=1,packs=1,walls=[]}={}){
  const src='muster(GUNNER,MID,'+guns+');muster(SUPPLY,MID,'+packs+');'+
    'function onMatchStarted(){setFireMode(ALL,HOLD);holdPosition(ALL);'+orders+'}'+handlers;
  const s=RTS.create({seed:729,walls,clearance:12},[src,idle].map(scenarioProgram),0,120);
  const troops=s.units.filter(u=>!u.i);
  troops.forEach((u,j)=>Object.assign(u,{x:650+j*20,y:405}));
  return {s,troops,p:s.players[0],run(n){while(n-->0)RTS.step(s);}};
}
function place(u,x,y=405){
  Object.assign(u,{x,y,waypoint:null});
  if(u.order.name==='holdPosition')u.order.at={x,y};
}
test('an empty gunner returning home takes a passing box and rejoins the advance',()=>{
  const {troops:[g,v],run,p}=scenario({orders:'advance(GUNNER,880,405);',
    handlers:'function onUnitSupplyReceived(e){memory.amount=e.amount}'});
  g.ammo=0;place(v,360);run(7);
  assert.equal(g.action,'RETURN');assert(g.ai.home);
  place(v,g.x-25);run(5);
  assert.equal(g.ammo,24);assert.equal(v.cargo,120);
  assert.equal(g.ai.home,false);assert.equal(g.ai.loading,0);
  const x=g.x;run(7);
  assert(g.x>x);assert.equal(g.order.name,'advance');
  assert.equal(p.memory.amount,24);assert.equal(p.metrics.gunnerLoads,0);
});
test('a returning gunner can intercept a new courier and gives up the chase after four seconds',()=>{
  const {troops:[g,v],run,s}=scenario();
  g.ammo=0;place(v,375);run(6);place(v,g.x+120);run(1);
  assert.equal(g.action,'REFILL');assert.equal(g.ai.courier,v.id);
  while(s.tick<127){place(v,g.x+120);run(1);}
  assert.equal(g.action,'RETURN');assert(g.ai.home);
  place(v,g.x+25);run(5);
  assert.equal(g.ammo,24);assert(!g.ai.home);
});
test('resupply uses a separate priority channel, accepts top-ups and resumes the latest task',()=>{
  const {troops:[g,v],p,run}=scenario({
    orders:'moveTo(GUNNER,940,405);resupply(myUnits[0].id);returnToBase(GUNNER);after("change",0.2);',
    handlers:'function onTimerFired(){const a=myUnits[0];memory.state=[a.mission,a.supplyOrder,a.supplyId];moveTo(GUNNER,400,405)}'
  });
  g.ammo=33;place(v,765);
  run(7);
  assert.deepEqual(p.memory.state,['moveTo','resupply',v.id]);
  place(v,g.x+26);run(5);
  assert.equal(g.ammo,48);assert.equal(v.cargo,129);
  const x=g.x;run(1);
  assert.equal(g.ai.request,null);assert(g.x<x);
});
test('a forced depot trip ignores passing suppliers and ends after 45 consecutive ticks at home',()=>{
  const {troops:[g,v],run,p}=scenario({orders:'attack(GUNNER,BASE);returnToBase(GUNNER);'});
  g.ammo=0;run(12);
  assert.equal(g.ammo,0);assert.equal(v.cargo,144);assert.equal(g.action,'RETURN');
  place(g,210);place(v,231);run(44);
  assert.equal(g.ammo,0);assert.equal(p.metrics.deliveries,0);
  run(1);assert.equal(g.ammo,48);assert(!g.ai.home);assert.equal(g.ai.request,null);
  assert.equal(p.metrics.gunnerLoads,1);assert.equal(g.order.name,'attack');
});
test('a supplier prioritizes the empty weapon over a closer half-full one',()=>{
  const {troops:[a,b,v],run}=scenario({guns:2,orders:'defend(SUPPLY,MID);'});
  a.ammo=24;b.ammo=0;place(a,665);place(b,625);place(v,665,425);
  run(1);assert.equal(v.ai.client,b.id);
  run(5);assert.equal(b.ammo,24);assert.equal(a.ammo,24);assert.equal(v.cargo,120);
});
test('two couriers split assignments, and a single gunner takes at most one box per round',()=>{
  const a=scenario({guns:2,packs:2,orders:'defend(SUPPLY,MID);'});
  const [g,h,v,w]=a.troops;
  g.ammo=0;h.ammo=12;a.run(1);
  assert.equal(v.ai.client,g.id);assert.equal(w.ai.client,h.id);
  const b=scenario({packs:2});
  b.troops[0].ammo=0;b.run(6);
  assert.equal(b.troops[0].ammo,24);assert.equal(b.p.metrics.deliveries,1);
});
test('a wall blocks an en-route delivery even inside 48 and the depot never double bills cargo',()=>{
  const walls=[{mirror:-1,points:[{x:664,y:325},{x:670,y:325},{x:670,y:485},{x:664,y:485}]}];
  const {troops:[g,v],run,s}=scenario({walls});
  g.ammo=0;place(v,689);g.ai.home=true;g.ai.drySince=-120;
  run(6);assert(g.ai.home);assert(!Geo.clear(s.map,g,v));assert.equal(v.cargo,144);
  place(g,210);place(v,234);run(45);
  assert.equal(g.ammo,48);assert.equal(v.cargo,144);
});
test('a courier killed on the delivery tick cannot supply a box',()=>{
  const {troops:[g,v],s,run}=scenario();
  g.ammo=0;run(5);v.hp=1;
  s.shells.push({type:'GUNNER',spec:g.spec,i:1,at:6,target:v,end:{x:v.x,y:v.y}});
  run(2);assert(!s.units.includes(v));assert.equal(g.ammo,0);assert.equal(g.action,'RETURN');
});

test('courier selection accounts for movement, danger, stock and a delivery available now',()=>{
  for(const [change,nearWins] of [
    [{},true],[{dx:1.5},false],[{alertUntil:90},false],[{cargo:10},false],
    [{x:680,alertUntil:90,dx:1.5},true],[{ammo:0},false]
  ]){
    const {troops:[g,a,b],run}=scenario({packs:2});
    g.ammo=0;place(a,730);place(b,745);Object.assign(a,change);
    run(1);assert.equal(g.ai.courier,nearWins?a.id:b.id);
  }
});
test('an explicit smart refill does not insist on reaching base, even if the first box is short',()=>{
  const {troops:[g,a,b],run,p}=scenario({packs:2,orders:'resupply(GUNNER);'});
  g.ammo=0;a.cargo=8;
  run(6);assert.equal(g.ammo,8);assert.equal(g.ai.request.name,'resupply');
  assert.equal(a.cargo,0);assert.equal(b.cargo,144);
  run(6);assert.equal(g.ammo,32);assert.equal(b.cargo,120);
  assert.equal(g.ai.request,null);assert.equal(p.metrics.supplies,32);
});
test('a courier uses its pistol and cargo depot without losing its escort orders',()=>{
  const {troops:[g,v],run}=scenario({orders:'follow(SUPPLY,myUnits[0].id);resupply(SUPPLY);'});
  place(v,230);v.cargo=120;v.ammo=6;
  run(45);assert.equal(v.cargo,144);assert.equal(v.ammo,12);
  assert.equal(v.order.name,'follow');assert.equal(v.order.args[1],g.id);
  assert(!v.ai.request&&!v.ai.home);
});
test('a full gunner ignores smart refills, but follows an explicit group recall',()=>{
  const {troops:[a,b],run}=scenario({guns:2,orders:'setGroup("后卫",[myUnits[1].id]);resupply(GUNNER);returnToBase("后卫");'});
  run(6);assert(!a.ai.home&&!a.ai.request);
  assert.equal(b.ai.request.name,'returnToBase');assert(b.ai.home);
});
