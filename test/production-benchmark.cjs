// Optional economy comparison. Run in the game checkout being measured.
// The 90-second observation window is a benchmark boundary, never a match rule.
const path=require('node:path');
const src=name=>require(path.resolve('src',name+'.js'));
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',RTS:'rts',UnitAI:'brain',BattleOps:'ops'}))
  global[key]=src(file);
const tactics=src('tactics');
function measure(size,seed){
  // Use the equivalent size-specific templates in a pre-1.1 checkout.
  const pair=size===200&&tactics.mass?[tactics.mass,tactics.reserve]:[tactics.flank,tactics.line];
  const s=RTS.create(Geo.battlefield(seed),pair.map(BattleOps.compile),1234,size);
  if(s.rule.limit!==size)throw Error('Incorrect test size');
  const traces=s.players.map(()=>({first:null,times:[],low:0}));
  while(!s.done&&s.tick<RTS.hz*90){
    RTS.step(s);
    traces.forEach((trace,i)=>{
      const team=s.players[i],time=s.tick/RTS.hz;
      if(s.players[1-i].stats.kills>0)trace.first??=time;
      if(team.stats.built>trace.times.length)trace.times.push(time);
      if(s.tick%RTS.hz===0&&team.funds<BattleOps.book.GUNNER.cost)trace.low++;
    });
  }
  return traces.map(({first,times,low},side)=>{
    if(first===null||s.tick/RTS.hz<first+30)throw Error('Incomplete observation window');
    const window=times.filter(t=>t>=first&&t<=first+30);
    const gaps=[...window,first+30].map((t,j)=>t-(window[j-1]??first));
    return [size,seed,side,first.toFixed(1),window.length,Math.max(...gaps).toFixed(1),low,s.players[side].funds,(s.tick/RTS.hz).toFixed(1)];
  });
}
console.log('unitLimit,seed,side,firstLossSeconds,builtIn30s,maxGapSeconds,lowBalanceSamples,remaining,observedSeconds');
for(const size of [120,200])for(const seed of [729,732,735]){
  for(const row of measure(size,seed))console.log(row.join(','));
}
