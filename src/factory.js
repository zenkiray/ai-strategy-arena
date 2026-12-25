// One prepaid FIFO per side. Buildings change throughput, never the order or capacity.
const UnitFactory=(()=>{
  const {hz,period}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const capacity=4;
  const duration=(s,spec)=>period*Math.ceil(spec.buildTicks*(s.rule.mod===2?2/3:1)/period);
  // Measure work in fixed-point credits. 144 is divisible by all six base
  // training durations. At full capacity every mix consumes exactly fullIncome.
  const maxFactories=3,scale=144,perCredit=hz*maxFactories*scale;
  const rate=(base,full,count)=>Math.round(((maxFactories-count)*base+count*full)*scale);
  const remaining=(q,tick)=>q.at===null?q.total:q.at<=tick?0:Math.max(0,q.work-(tick-q.since)*q.rate);
  const refund=(q,tick)=>Math.floor((remaining(q,tick)+1e-7)/perCredit);
  function schedule(q,tick,work){
    q.work=work;q.since=tick;
    q.at=tick+work/q.rate;
  }
  function setActive(p,tick,count){
    if(count===p.activeFactories)return;
    p.activeFactories=count;
    for(const q of p.queue){
      const work=remaining(q,tick);
      q.rate=rate(q.baseRate,p.fullIncome,count);
      q.ticks=q.total/q.rate;
      if(q.at!==null&&q.at>tick)schedule(q,tick,work);
    }
  }
  const throughput=(p,base)=>p.activeFactories?rate(base,p.fullIncome,p.activeFactories)/(maxFactories*scale):base;

  function publish(p,tick,action,q,extra={}){
    p.inbox.push({kind:'factory',tick,action,fields:{orderId:q.id,type:q.model,lane:q.lane,
      cost:q.cost,buildTime:q.ticks/hz,...extra}});
  }
  function start(p,tick,carry=0){
    const next=p.queue[0];
    if(!next)return;
    // Carry fractional time only across an uninterrupted queue. Rounding
    // each individual order up to a decision round would tax faster factories.
    schedule(next,tick,next.total-carry*next.rate);
    publish(p,tick,'Started',next);
  }
  function enqueue(s,p,count,spec,lane,line){
    if(p.queue.length>=capacity||count+p.queue.length>=s.rule.limit||p.funds<spec.cost)return false;
    const baseRate=spec.cost*hz/duration(s,spec),total=spec.cost*perCredit;
    const speed=rate(baseRate,p.fullIncome,p.activeFactories);
    const q={id:++p.lastOrderId,model:spec.type,lane,line,cost:spec.cost,baseRate,total,rate:speed,ticks:total/speed,at:null};
    p.funds-=q.cost;
    p.stats.spent+=q.cost;
    p.metrics.production+=q.cost;
    p.queue.push(q);
    publish(p,s.tick,'Queued',q,{position:p.queue.length});
    if(p.queue.length===1)start(p,s.tick);
    return true;
  }
  function cancel(p,tick,id){
    const index=p.queue.findIndex(q=>q.id===id);
    if(index<0)return false;
    const [q]=p.queue.splice(index,1);
    const amount=refund(q,tick);
    p.funds+=amount;
    p.stats.spent-=amount;
    p.metrics.production-=amount;
    p.metrics.refunds+=amount;
    p.metrics.cancelled++;
    publish(p,tick,'Cancelled',q,{refund:amount,active:index===0});
    if(index===0)start(p,tick);
    return true;
  }
  function advance(s,reinforce){
    for(const [i,p] of s.players.entries()){
      const q=p.queue[0];
      if(!q||s.tick+1e-9<q.at)continue;
      const u=reinforce(s,i,q.model,q.lane,q.line);
      if(!u){schedule(q,s.tick,0);q.blocked=true;continue;}
      p.queue.shift();
      p.stats.built++;
      p.stats.peak=Math.max(p.stats.peak,s.units.filter(v=>v.i===i).length);
      publish(p,s.tick,'Completed',q,{id:u.id});
      p.inbox.push({kind:'deploy',id:u.id,type:u.type,time:s.tick/hz});
      s.events.push({kind:'deploy',i,type:u.type,model:u.model,lane:u.lane,point:{x:u.x,y:u.y},line:q.line,id:u.id});
      start(p,s.tick,q.blocked?0:Math.max(0,s.tick-q.at));
    }
  }
  function snapshot(p,tick){
    const queue=p.queue.map(q=>({id:q.id,model:q.model,type:q.model,lane:q.lane,cost:q.cost,
      active:q.at!==null,buildTime:q.ticks/hz,remaining:remaining(q,tick)/q.rate/hz,refund:refund(q,tick)}));
    const head=queue[0];
    const factory={activeCount:p.activeFactories,fullIncome:p.fullIncome,busy:!!head,orderId:head?.id??0,type:head?.type??'',lane:head?.lane??'',
      remaining:head?.remaining??0,capacity,freeSlots:capacity-queue.length};
    return {factory,queue};
  }
  return {capacity,maxFactories,throughput,setActive,duration,enqueue,cancel,advance,snapshot};
})();
if(typeof module!=='undefined')module.exports=UnitFactory;
