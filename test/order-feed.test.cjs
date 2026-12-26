const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const scenarioProgram=require('./scenario.cjs');
const OrderPanels=require('../src/order-panel.js');
const idle='muster(GUNNER,MID,1);function onMatchStarted(){holdPosition(ALL)}';
function match(script){
  return RTS.create(Geo.battlefield(729),[script,idle].map(scenarioProgram));
}
function frameAt(s,tick){
  while(s.tick<tick)RTS.step(s);
  return RTS.frame(s).players;
}
test('order clocks use elapsed simulation time without wrapping at an hour',()=>{
  for(const [tick,expected] of [[0,'00:00:00'],[29,'00:00:00'],[30,'00:00:01'],[1799,'00:00:59'],[1800,'00:01:00'],[109890,'01:01:03'],[10800000,'100:00:00']])
    assert.equal(OrderPanels.timestamp(tick,30),expected);
});
test('only accepted orders are shown, interleaved with goals and messages in issuance order',()=>{
  const s=match(`muster(GUNNER,TOP,3);
    function onMatchStarted(){
      note("First");
      createGroup("先锋",1,GUNNER);
      createGroup("Guard",2,GUNNER);
      attack(ALL,TOP);
      priority(90);defend(ALL,MID);
      priority(10);attack(ALL,BOTTOM);
      setCommandGoal("Win A","POSTS",1,20);
      assistGroup("Guard","先锋",8,1);
      produce(SUPPLY,TOP);produce(GUNNER,MID);
      buildFactory(ENGINEER,home.x,home.y);
      note("Last");
    }`);
  const [a,b]=frameAt(s,1);
  assert.deepEqual(a.orders.map(o=>o.name),['note','produce','assistGroup','setCommandGoal','defend','createGroup','createGroup','note']);
  assert.equal(a.orders[0].args[0],'Last');
  assert.equal(a.orders[4].count,3);
  assert.ok(a.orders.every(o=>o.tick===0));
  assert.deepEqual(b.orders.map(o=>o.name),['holdPosition']);
});
test('rolling snapshots are immutable across updates and independent of the report size cap',()=>{
  const s=match(`muster(GUNNER,TOP,2);
    function onMatchStarted(){
      for(let i=0;i<25;i++)note("start "+i);
      every("monitor",1);
    }
    function onTimerFired(){note("step "+time);}`);
  const [first]=frameAt(s,1);
  assert.equal(first.orders.length,20);
  assert.equal(first.orders[0].args[0],'start 24');
  assert.equal(first.orders[19].args[0],'start 5');
  assert.equal(frameAt(s,30)[0].orders,first.orders);
  s.players[0].bus.log.length=1800;
  const [next,other]=frameAt(s,61);
  assert.equal(next.orders.length,20);
  assert.deepEqual(next.orders.slice(0,2).map(o=>o.tick),[60,30]);
  assert.equal(next.orders[19].args[0],'start 7');
  assert.equal(next.orders[2],first.orders[0]);
  assert.equal(first.orders[0].args[0],'start 24');
  assert.equal(other.orders.length,1);
  assert.equal(frameAt(match(idle),0)[0].orders.length,0);
});
