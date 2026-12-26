// Intent is separate from the paid FIFO. Replays drive this same state machine.
const ProductionPlan=(()=>{
  const validCount=n=>Number.isSafeInteger(n)&&n>0;
  function validate(item){
    const {planId,cycle,reserve,maxCount,duration}=item;
    if(typeof planId!=='string'||!planId.trim()||planId.length>64)throw Error('INVALID_PLAN_ID');
    if(item.action==='cancelProductionPlan')return;
    if(!Number.isSafeInteger(reserve)||reserve<0||!validCount(maxCount)||
      !Number.isFinite(duration)||duration<=0||duration>Number.MAX_SAFE_INTEGER/60||
      !Array.isArray(cycle)||!cycle.length||cycle.length>32||
      cycle.some(r=>!r||Object.keys(r).length!==3||!validCount(r.count)||
        !['TOP','MID','BOTTOM'].includes(r.lane)||!['GUNNER','ENGINEER','SCOUT','SUPPLY'].includes(r.type)))
      throw Error('INVALID_PLAN');
  }
  function apply(p,tick,order,hz){
    const [planId,cycle,reserve,maxCount,duration]=order.args;
    const current=p.productionPlan;
    if(order.name==='cancelProductionPlan'){
      if(current?.planId!==planId||current.done)return false;
      current.done='CANCELLED';return true;
    }
    if(current?.planId===planId){
      return !current.done&&current.reserve===reserve&&current.maxCount===maxCount&&current.duration===duration&&
        current.cycle.length===cycle.length&&cycle.every(({type,lane,count},i)=>{
          const r=current.cycle[i];return r.type===type&&r.count===count&&r.lane===lane;
        });
    }
    const ids=p.planIds??=new Set();
    if(ids.has(planId))return false;
    ids.add(planId);
    p.productionPlan={planId,cycle,reserve,maxCount,duration,until:tick+Math.ceil(duration*hz),
      queued:0,index:0,inRow:0,line:order.line,waiting:null,done:null};
    return true;
  }
  function snapshot(p,tick,hz){
    const q=p.productionPlan;
    if(!q)return null;
    const {planId,cycle,reserve,maxCount,duration,queued,index,inRow,done,waiting}=q;
    return {planId,cycle:cycle.map(r=>({...r})),reserve,maxCount,duration,queued,index,inRow,
      remaining:Math.max(0,q.until-tick)/hz,status:done||(q.until<=tick?'EXPIRED':waiting||'ACTIVE')};
  }
  function fill(s,i,factory){
    const p=s.players[i],q=p.productionPlan;
    if(!q||q.done)return;
    if(s.tick>=q.until){q.done='EXPIRED';return;}
    const count=s.sides[i].filter(u=>u.lane).length;
    while(p.queue.length<factory.capacity){
      const row=q.cycle[q.index],spec=s.programs[i].book[row.type];
      if(count+p.queue.length>=s.rule.limit){q.waiting='UNIT_LIMIT';return;}
      if(p.funds-spec.cost<q.reserve){q.waiting='FUNDS';return;}
      if(!factory.enqueue(s,p,count,spec,row.lane,q.line))return;
      if(++q.inRow===row.count){q.index=(q.index+1)%q.cycle.length;q.inRow=0;}
      if(++q.queued===q.maxCount){q.done='COMPLETE';return;}
    }
    q.waiting='QUEUE_FULL';
  }
  return {validate,apply,snapshot,fill};
})();
if(typeof module!=='undefined')module.exports=ProductionPlan;
