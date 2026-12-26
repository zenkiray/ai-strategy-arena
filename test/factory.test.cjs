const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const scenarioProgram=require('./scenario.cjs');
const idle='muster(GUNNER,TOP,1);function onMatchStarted(){holdPosition(ALL)}';
const play=(code,limit=120,seed=729)=>RTS.create(Geo.battlefield(seed),[code,idle].map(scenarioProgram),0,limit);
function until(s,t){
  while(s.tick<=t)RTS.step(s);
  return s.players[0];
}
test('one compiled strategy follows the room in opening formulas, events and reports',()=>{
  const source='muster(ENGINEER,MID,floor(unitLimit/30));muster(GUNNER,TOP,unitLimit-floor(unitLimit/30));function onMatchStarted(){memory.n=unitLimit}';
  const pair=[source,'function onMatchStarted(){}'].map(scenarioProgram);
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
    assert.throws(()=>scenarioProgram('muster(GUNNER,MID,'+value+');function onMatchStarted(){}'));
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
  for(const [seed,base,bonus] of [[729,9,7],[732,11,7],[735,12,9]]){
    const s=play(idle,120,seed);
    assert.equal(s.rule.income,base);
    assert.equal(s.rule.postIncome,bonus);
    const specs=Object.values(BattleOps.book);
    assert.deepEqual(specs.map(v=>v.cost),[11,16,18,24]);
    assert.deepEqual(specs.map(v=>BattleOps.price(s,v)),seed===735?[18,24,36,36]:[24,36,48,48]);
    for(const spec of specs){
      const burn=spec.cost*RTS.hz/BattleOps.price(s,spec);
      assert.ok(base<burn&&burn<base+bonus);
    }
    const p=s.players[0];
    for(const held of [0,1,2,3,0]){
      s.posts.forEach((point,j)=>point.owner=j<held?0:1);
      const before=p.funds,earned=p.stats.postIncome;
      assert.equal(RTS.sense(s,0).income,base+bonus*held);
      assert.equal(RTS.frame(s).players[1].income,base+bonus*(3-held));
      until(s,s.tick+RTS.hz-1);
      assert.equal(p.funds-before,base+bonus*held);
      assert.equal(p.stats.postIncome-earned,bonus*held);
    }
  }
  const s=play(idle.replace('holdPosition(ALL)','produce(ENGINEER,MID)'));
  s.players[0].funds=23;
  const p=until(s,6);
  assert.equal(p.funds,23);
  assert.equal(p.queue.length,0);
});
test('a full prepaid queue loses cash, gains it with one post, then loses it again',()=>{
  // 24 seconds covers whole training cycles for every unit on every map.
  for(const seed of [729,732,735])for(const spec of Object.values(BattleOps.book)){
    const s=play(`
      muster(GUNNER,MID,1);
      function fill(){produce(${spec.type},MID)}
      function onMatchStarted(){
        holdPosition(ALL);fill();
        after("second",0.2);after("third",0.4);after("fourth",0.6);after("topUp",0.8);
      }
      function onTimerFired(){fill()}
      function onFactoryCompleted(){fill()}
      function onUnitDeployed(e){moveTo(e.id,425,100+(e.id*37)%600)}
    `,200,seed);
    const p=until(s,42);
    assert.equal(p.queue.length,4);
    const cycles=24*RTS.hz/BattleOps.price(s,spec);
    for(const owner of [-1,0,1]){
      s.posts[0].owner=owner;
      const {funds,stats:{built}}=p;
      until(s,s.tick+24*RTS.hz-1);
      assert.equal(p.stats.built-built,cycles);
      assert.equal(p.queue.length,4);
      assert.equal(p.funds-funds,24*RTS.sense(s,0).income-cycles*spec.cost);
      assert.ok(owner===0?p.funds>funds:p.funds<funds);
    }
  }
});
test('API reports the opening economy, prepaid work and changes of income only to the affected side',()=>{
  const code=`
    muster(GUNNER,TOP,1);
    function onMatchStarted(){
      holdPosition(ALL);
      memory.rates=[economy.baseIncome,economy.perPost,economy.maxSpendPerSecond,quote(GUNNER).costPerSecond];
      memory.changes=[];
      memory.reserve=economy.reserveSeconds;
      produce(ENGINEER,MID);
    }
    function onMatchIncomeChanged(e){
      memory.changes.push([e.previous,e.income,e.posts,e.canSustain,economy.incomeAfterLoss,economy.balancePerSecond,economy.reserveSeconds]);
      memory.queue=economy.queueSeconds;
      memory.income=[economy.earned,economy.postEarned,economy.postIncome,economy.rebuildSpent];
    }
  `;
  for(const [seed,base,bonus,peak,gunner] of [[729,9,7,15,13.75],[732,11,7,15,13.75],[735,12,9,20,11/.6]]){
    const s=RTS.create(Geo.battlefield(seed),[code,code].map(scenarioProgram));
    const p=until(s,0);
    assert.deepEqual(p.memory.rates,[base,bonus,peak,gunner]);
    assert.equal(p.memory.reserve,(s.rule.budget-p.stats.initialCost)/(peak-base));
    s.posts[0].owner=0;
    until(s,12);
    assert.ok(p.memory.queue>0);
    assert.deepEqual(p.memory.changes,[[base,base+bonus,1,true,base,base+bonus-peak,null]]);
    assert.deepEqual(s.players[1].memory.changes,[]);
    until(s,30);
    s.posts[0].owner=1;
    until(s,48);
    assert.equal(p.memory.changes.length,2);
    assert.deepEqual(p.memory.changes[1],[base+bonus,base,0,false,base,base-peak,p.funds/(peak-base)]);
    assert.deepEqual(p.memory.income,[base+bonus,bonus,0,0]);
    assert.equal(s.players[1].memory.changes.length,1);
  }
});
