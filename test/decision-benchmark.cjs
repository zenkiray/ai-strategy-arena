// Run with node --expose-gc test/decision-benchmark.cjs.
// Measure the ordinary offline path separately from snapshot serialization.
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const assert=require('node:assert/strict');
const ModelContext=require('../src/model-context.js');
global.DecisionContract=require('../src/decision-contract.js');
const Tactics=require('../src/tactics.js');
const map=Geo.battlefield(5083);
const start=()=>RTS.create(map,[Tactics.recon,Tactics.line].map(BattleOps.compile),137,200);
function measure(sampleSize){
  const s=start();
  const data=s.players.map(()=>({bytes:0,peakBytes:0,compact:0,peakCompact:0,batches:0,events:0,inFlight:0,backlog:0}));
  if(sampleSize)s.programs.forEach((program,i)=>{
    const evaluate=program.evaluate,d=data[i];
    program.evaluate=(ctx,query)=>{
      const bytes=Buffer.byteLength(JSON.stringify(ctx));
      const messages=ModelContext.messages(ctx,'');
      const current=JSON.parse(messages.at(-1).content);
      const compact=Buffer.byteLength(JSON.stringify(messages));
      assert.deepEqual(current.units.rows.map(r=>r[0]),ctx.units.map(r=>r.id));
      assert.deepEqual(current.intel.enemies.rows.map(r=>r[0]),ctx.intel.enemies.map(r=>r.id));
      assert.deepEqual(current.intel.towers.map(t=>t.id),ctx.intel.towers.map(t=>t.id));
      assert.deepEqual(current.intel.factories.map(t=>t.id),ctx.intel.factories.map(t=>t.id));
      d.compact+=compact;d.peakCompact=Math.max(d.peakCompact,compact);
      d.bytes+=bytes;
      d.peakBytes=Math.max(d.peakBytes,bytes);
      d.batches++;d.events+=ctx.events.length;
      d.inFlight=Math.max(d.inFlight,s.players[i].decisions.pending.size);
      return evaluate(ctx,query);
    };
  });
  global.gc?.();
  const before=process.memoryUsage().heapUsed;
  const begin=performance.now();
  while(s.tick<RTS.hz*30&&!s.done){
    RTS.step(s);
    if(sampleSize)s.players.forEach((p,i)=>{
      const d=data[i];
      d.backlog=Math.max(d.backlog,...p.decisions.batches.map(b=>b.events.length));
    });
  }
  const elapsedMs=Math.round(performance.now()-begin);
  global.gc?.();
  if(!sampleSize)return {ticks:s.tick,elapsedMs,heapDeltaBytes:process.memoryUsage().heapUsed-before};
  return data.map((d,i)=>({
    side:i,events:Object.values(s.players[i].bus.stats.counts).reduce((a,b)=>a+b,0),
    eventsAfterMerge:d.events,batches:d.batches,peakInFlight:d.inFlight,peakWaitingEvents:d.backlog,
    averageBytes:Math.round(d.bytes/d.batches),peakBytes:d.peakBytes,
    averageMessageBytes:Math.round(d.compact/d.batches),peakMessageBytes:d.peakCompact
  }));
}
console.log({seed:5083,behaviorSeed:137,perSide:200,seconds:30,offline:measure(false),sides:measure(true)});
