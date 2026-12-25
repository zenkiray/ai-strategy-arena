// Temporary assignments are independent of standing orders and sensor history.
const GroupSupport=(()=>{
  const {hz,period}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  class Support {
    static commands={assistGroup:[2,3,4],cancelAssist:1};
    constructor(){
      this.plans=new Map();
      this.recalls=new Map();
      this.active=false;
    }
    disband(name){
      this.recalls.delete(name);
      for(const [helper,plan] of this.plans)if(helper===name||plan.target===name)this.plans.delete(helper);
    }
    expire(tick,units){
      for(const [helper,recall] of this.recalls)if(tick>=recall.until)this.recalls.delete(helper);
      if(!this.plans.size)return;
      const alive=new Set(units.map(u=>u.group));
      for(const [helper,plan] of this.plans){
        if(tick>=plan.deadline||!alive.has(helper)||!alive.has(plan.target))this.plans.delete(helper);
      }
      for(const u of units)if(u.ai?.support&&!this.plans.has(u.group))u.ai.support=null;
    }
    order(p,o,tick){
      const [helper,target,seconds=12,count=200]=o.args,cancel=o.name==='cancelAssist';
      if(typeof helper!=='string'||!cancel&&(typeof target!=='string'||target===helper||
        !Number.isFinite(seconds)||seconds<1||seconds>60||!Number.isInteger(count)||count<1||count>200))
        throw Object.assign(Error('Invalid '+o.name+' groups or limits'),{line:o.line});
      if(!p.groups.has(helper)||!cancel&&!p.groups.has(target))return;
      const prior=this.plans.get(helper)||this.recalls.get(helper),rank=o.rank??40,stamp=o.source.origin;
      if(prior&&(prior.until>tick&&rank<prior.rank||stamp<prior.stamp&&rank<=prior.rank))return;
      const until=tick+(o.lease||period);
      if(cancel){
        this.plans.delete(helper);
        this.recalls.set(helper,{rank,stamp,until});
      }else{
        this.recalls.delete(helper);
        const data=o.source.data;
        const decision={kind:data.kind,chain:o.source.chain.id,subject:data.group||data.name||'',
          line:o.line,at:tick/hz,rank,note:o.source.note||'',target:helper+' → '+target};
        this.plans.set(helper,{target,count,rank,stamp,decision,until,
          deadline:tick+Math.ceil(seconds*hz/period)*period});
      }
      p.bus.trace(o.source,o.name+'('+o.args.join(', ')+')',o.line);
      return true;
    }
    apply(tick,units,history){
      if(!this.plans.size&&!this.active)return;
      const members=new Map(),assigned=new Set();
      for(const u of units){
        if(u.ai.support&&u.ai.support===this.plans.get(u.group))assigned.add(u);
        u.ai.support=null;
        if(!u.group)continue;
        if(!members.has(u.group))members.set(u.group,[]);
        members.get(u.group).push(u);
      }
      this.active=false;
      for(const [helper,plan] of this.plans){
        const allies=members.get(plan.target),list=members.get(helper);
        if(!allies||!list||tick>=plan.deadline){
          this.plans.delete(helper);
          continue;
        }
        // Converge on a recent impact, then track the surviving formation.
        const h=history.get(plan.target);
        if(h?.lastHitAt!=null&&tick/hz-h.lastHitAt<=4){
          plan.x=h.hitX;plan.y=h.hitY;
        }else{
          plan.x=allies.reduce((n,u)=>n+u.x,0)/allies.length;
          plan.y=allies.reduce((n,u)=>n+u.y,0)/allies.length;
        }
        const ready=list.filter(u=>{
          const task=u.ranks?.task;
          return u.type==='GUNNER'&&u.ammo>0&&!u.ai.home&&!u.ai.request&&u.ai.drySince==null&&
            u.stance!=='MANUAL'&&!(task?.until>tick&&task.level>plan.rank)&&
            (assigned.has(u)||u.ammo>24&&!(u.lock?.hp>0));
        });
        ready.sort((a,b)=>assigned.has(b)-assigned.has(a)||distance2(a,plan)-distance2(b,plan)||a.id-b.id);
        for(const u of ready.slice(0,plan.count)){
          u.ai.support=plan;
          this.active=true;
        }
      }
    }
  }
  return Support;
})();
if(typeof module!=='undefined')module.exports=GroupSupport;
