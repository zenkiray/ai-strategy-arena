const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const idle='muster(GUNNER,TOP,1);function onMatchStarted(){holdPosition(ALL)}';
const play=(code,limit=120,seed=729)=>RTS.create(Geo.battlefield(seed),[code,idle].map(BattleOps.compile),0,limit);
function until(s,t){
  while(s.tick<=t)RTS.step(s);
  return s.players[0];
}
test('one compiled strategy follows the room in opening formulas, events and reports',()=>{
  const source='league(200);muster(ENGINEER,MID,floor(unitLimit/30));muster(GUNNER,TOP,unitLimit-floor(unitLimit/30));function onMatchStarted(){memory.n=unitLimit}';
  const pair=[source,'function onMatchStarted(){}'].map(BattleOps.compile);
  for(const size of [200,120,200]){
    const s=RTS.create(Geo.battlefield(729),pair,0,size);
    const opening=RTS.frame(s),p=until(s,0);
    assert.equal(p.memory.n,size);
    assert.equal(RTS.sense(s,0).engineers,Math.floor(size/30));
    for(const team of s.players)assert.equal(team.stats.initial,size);
    const report=BattleReport.build({state:s,seed:729,frames:[opening,RTS.frame(s)]});
    assert.equal(report.rule.limit,size);
    assert.equal(report.rule.budget,size===120?1500:2500);
  }
});
test('fixed rosters adapt to seats and budget without creating free troops',()=>{
  const rows='muster(GUNNER,TOP,108);muster(SUPPLY,MID,12);';
  const s=play(rows+idle.slice(idle.indexOf('function')),200);
  assert.equal(RTS.sense(s,0).gunners,180);
  assert.equal(RTS.sense(s,0).carriers,20);
  assert.equal(s.players[0].funds,200);
  assert.equal(s.players[1].stats.initial,1);
  const small=play('muster(ENGINEER,MID,120);function onMatchStarted(){}');
  assert.equal(small.players[0].stats.initial,62);
  assert.equal(small.players[0].funds,12);
  for(const value of ['funds','random()','produce(GUNNER,MID)','unitLimit/3','unitLimit+1','unitLimit/0'])
    assert.throws(()=>BattleOps.compile('muster(GUNNER,MID,'+value+');function onMatchStarted(){}'));
  assert.throws(()=>play('function onMatchStarted(){ unitLimit=999 }'));
});
test('mixed factory orders prepay, execute one at a time, and notify only their owner',()=>{
  const code=idle.replace('holdPosition(ALL)',`
    produce(SUPPLY,MID);produce(ENGINEER,MID);
    after("start",0.2);after("next",0.4);memory.log=[];memory.starts=[];memory.accepted=[]
  `)+`
    function onTimerFired(){
      if(tick===6)deploy(GUNNER,TOP);
      if(tick===12)produce(ENGINEER,BOTTOM);
    }
    function onFactoryQueued(e){memory.accepted.push(e.position)}
    function onFactoryStarted(e){memory.starts.push(e.time)}
    function onFactoryCompleted(e){memory.log.push([tick,e.type,e.orderId,e.id]);holdPosition(e.id)}
    function onFactoryReady(){memory.ready=(memory.ready??0)+1}
    function onUnitDeployed(){memory.arrivals=(memory.arrivals??0)+1}`;
  const s=play(code),p=until(s,12);
  assert.equal(p.funds,1500-11-16-11-24);
  assert.equal(RTS.sense(s,0).capacity,116);
  assert.deepEqual(p.queue.map(q=>q.at),[36,null,null]);
  until(s,35);assert.equal(p.stats.built,0);
  until(s,36);assert.equal(p.stats.built,1);
  assert.equal(p.queue[0].at,60);
  until(s,114);
  assert.deepEqual(p.memory.log.map(row=>row.slice(0,3)),[[36,'SUPPLY',1],[60,'GUNNER',2],[108,'ENGINEER',3]]);
  assert.deepEqual(p.memory.starts,[0,1.2,2]);
  assert.deepEqual(p.memory.accepted,[1,2,3]);
  assert.equal(p.memory.ready,2);
  assert.equal(p.memory.arrivals,3);
  assert.equal(new Set(p.memory.log.map(row=>row[3])).size,3);
  assert.equal(s.players[1].stats.built,0);
  assert.equal(p.bus.stats.stopped,0);
});
test('refund waiting orders once, prorate the active one and promote the next immediately',()=>{
  const s=play(idle.replace('holdPosition(ALL)','produce(ENGINEER,MID);after("a",0.2);after("b",0.4);after("c",0.6);after("d",0.8);memory.refunds=[]')+`
    function onTimerFired(){
      if(tick===6)produce(SUPPLY,MID);
      if(tick===12)produce(GUNNER,TOP);
      if(tick===18){memory.preview=queue[1].refund;cancelProduction(queue[1].id);cancelProduction(2)}
      if(tick===24){memory.partial=queue[0].refund;cancelProduction(factory.orderId);cancelProduction(100)}
    }
    function onFactoryCancelled(e){memory.refunds.push([e.orderId,e.active,e.refund])}
  `);
  const opening=RTS.frame(s),p=until(s,24);
  assert.equal(p.queue[0].at,48);
  assert.equal(p.funds,1500-11-12-11);
  assert.equal(p.memory.preview,16);
  assert.equal(p.memory.partial,12);
  assert.equal(p.stats.spent,34);
  assert.equal(p.metrics.production,23);
  assert.equal(RTS.sense(s,0).capacity,118);
  until(s,48);
  assert.equal(p.stats.built,1);
  assert.deepEqual(p.memory.refunds,[[2,false,16],[1,true,12]]);
  const r=BattleReport.build({state:s,seed:729,frames:[opening,RTS.frame(s)]}).teams[0];
  assert.equal(r.stats['退还资金'],28);
  assert.equal(r.economy.remaining,p.funds);
  assert.equal(r.economy.reinforcements,23);
});
test('prices, income and normal and accelerated durations constrain sustained recruitment',()=>{
  for(const seed of [729,732,735]){
    const s=play(idle,120,seed);
    assert.equal(s.rule.income,seed===732?7:6);
    assert.equal(s.rule.postIncome,1);
    const specs=Object.values(BattleOps.book);
    assert.deepEqual(specs.map(v=>v.cost),[11,16,24]);
    assert.deepEqual(specs.map(v=>BattleOps.price(s,v)),seed===735?[18,24,36]:[24,36,48]);
    for(const spec of specs)assert.ok(spec.cost*30/BattleOps.price(s,spec)>s.rule.income+3*s.rule.postIncome);
  }
  const s=play(idle.replace('holdPosition(ALL)','produce(ENGINEER,MID)'));
  s.players[0].funds=23;
  const p=until(s,6);
  assert.equal(p.funds,23);
  assert.equal(p.queue.length,0);
});
