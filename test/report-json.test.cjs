const {test}=require('node:test');
const assert=require('node:assert/strict');
const compact=require('../src/report-json.js');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const tactics=require('../src/tactics.js');

test('AI export keeps the actual production plan, order outcomes and economics without duplicating frame logs',()=>{
  const sources=[tactics.production,tactics.line];
  const s=RTS.create(Geo.battlefield(729),sources.map(BattleOps.compile),246802,120);
  const recorder=BattleReport.stream({state:s,opening:RTS.frame(s),sources,seed:729,names:['同名','同名']});
  while(s.tick<615){RTS.step(s);recorder.record(RTS.frame(s));}
  const report=recorder.finish();
  const old=JSON.stringify(report);
  const text=compact.stringify(report),data=JSON.parse(text);
  assert.equal(JSON.stringify(report),old);
  assert.ok(text.length<old.length/2);
  assert.equal(data.format,'arena.timeline.v1');
  assert.ok(!data.baseCurve&&!data.curve&&!data.budgets);
  assert.ok(data.teams.every(t=>!t.decisions.history));
  assert.deepEqual(data.teams.map(t=>t.economy),report.teams.map(t=>t.economy));
  const plan=data.timeline.flatMap(e=>e.orders||[]).find(o=>o.action==='setProductionPlan');
  assert.equal(plan.status,'accepted');
  assert.equal(plan.reserve,35);
  assert.equal(plan.cycle[0].count,4);
  assert.equal(data.timeline.find(e=>e.time==='00:00:10'&&e.event==='summary').blue.funds,report.budgets[0].teams[0].funds);
  const times=data.timeline.map(e=>e.time);
  assert.deepEqual(times,[...times].sort());
  for(const [i,side] of ['blue','orange'].entries()){
    const rows=data.timeline.filter(e=>e.side===side&&e.orders);
    const expected=report.teams[i].decisions.history.filter(o=>o.status!=='accepted'||!['setMemory','deleteMemory'].includes(o.action));
    assert.equal(rows.reduce((n,e)=>n+e.orders.length*(e.repeats||1),0),expected.length);
    for(const f of data.teams[i].forces)for(const field of ['lost','deployed']){
      const total=data.timeline.reduce((n,e)=>n+(e[side]?.[field]?.[f.type]||0),0);
      assert.equal(total,f[field]);
    }
  }
});

test('chronology preserves destruction time, failed orders, delayed replies and tower or post changes',()=>{
  const receipt={action:'attack',trigger:'command.review',line:5,status:'accepted',command:{group:'先遣队',target:'MID'}};
  const history=[1,2,3].map(requestId=>({...receipt,tick:requestId*30,requestId}));
  history.push({...receipt,tick:120,requestId:4,observedTick:105,status:'rejected',reason:'STALE_ORDER'});
  history.push({action:'decide',tick:121,requestId:5,trigger:'base.damaged',urgent:true,status:'rejected',reason:'TIMEOUT'});
  const r={ticks:108120,hz:30,teams:[{decisions:{history}},{}],
    baseCurve:[{tick:0,hp:[100,100]},{tick:10,hp:[92,100]},{tick:25,hp:[91,99]},
      {tick:108100,hp:[0,99]},{tick:108120,hp:[0,99]}],
    timeline:[{tick:3,fact:{event:'postCaptured',side:0,lane:'MID',previousOwner:1}},
      {tick:5,fact:{event:'towerDestroyed',side:1,id:102}}]};
  const rows=JSON.parse(compact.stringify(r)).timeline;
  assert.equal(rows[0].previousOwner,'orange');
  assert.equal(rows[1].id,102);
  const hits=rows.filter(r=>r.event==='baseDamage');
  assert.deepEqual(hits.map(r=>r.damage),[9,1,91]);
  assert.equal(hits[0].until,'00:00:00.83');
  assert.deepEqual(rows.at(-1),{side:'blue',event:'baseDestroyed',time:'01:00:03.33'});
  const orders=rows.filter(r=>r.orders);
  assert.equal(orders.length,3);
  assert.equal(orders[0].repeats,3);
  assert.equal(orders[0].orders[0].group,'先遣队');
  assert.equal(orders[1].delaySeconds,0.5);
  assert.equal(orders[1].orders[0].reason,'STALE_ORDER');
  assert.equal(orders[2].orders[0].reason,'TIMEOUT');
  assert.ok(orders[2].urgent);
});
