// Each side owns a prepaid FIFO. Only the head has a completion tick.
const UnitFactory=(()=>{
  const {hz,period}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const capacity=4;
  const duration=(s,spec)=>period*Math.ceil(spec.buildTicks*(s.rule.mod===2?2/3:1)/period);
  const remaining=(q,tick)=>q.at===null?q.ticks:Math.max(0,q.at-tick);
  const refund=(q,tick)=>Math.floor(q.cost*remaining(q,tick)/q.ticks);

  function publish(p,tick,action,q,extra={}){
    p.inbox.push({kind:'factory',tick,action,fields:{orderId:q.id,type:q.model,lane:q.lane,
      cost:q.cost,buildTime:q.ticks/hz,...extra}});
  }
  function start(p,tick){
    const next=p.queue[0];
    if(!next)return;
    next.at=tick+next.ticks;
    publish(p,tick,'Started',next);
  }
  function enqueue(s,p,count,spec,lane,line){
    if(p.queue.length>=capacity||count+p.queue.length>=s.rule.limit||p.funds<spec.cost)return false;
    const q={id:++p.lastOrderId,model:spec.type,lane,line,cost:spec.cost,ticks:duration(s,spec),at:null};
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
      if(!q||s.tick<q.at)continue;
      const u=reinforce(s,i,q.model,q.lane,q.line);
      if(!u)continue; // Keep the prepaid order until a spawn position is free.
      p.queue.shift();
      p.stats.built++;
      p.stats.peak=Math.max(p.stats.peak,s.units.filter(v=>v.i===i).length);
      publish(p,s.tick,'Completed',q,{id:u.id});
      p.inbox.push({kind:'deploy',id:u.id,type:u.type,time:s.tick/hz});
      s.events.push({kind:'deploy',i,type:u.type,model:u.model,lane:u.lane,point:{x:u.x,y:u.y},line:q.line,id:u.id});
      start(p,s.tick);
    }
  }
  function snapshot(p,tick){
    const queue=p.queue.map(q=>({id:q.id,model:q.model,type:q.model,lane:q.lane,cost:q.cost,
      active:q.at!==null,buildTime:q.ticks/hz,remaining:remaining(q,tick)/hz,refund:refund(q,tick)}));
    const head=queue[0];
    const factory={busy:!!head,orderId:head?.id??0,type:head?.type??'',lane:head?.lane??'',
      remaining:head?.remaining??0,capacity,freeSlots:capacity-queue.length};
    return {factory,queue};
  }
  return {capacity,duration,enqueue,cancel,advance,snapshot};
})();
if(typeof module!=='undefined')module.exports=UnitFactory;
