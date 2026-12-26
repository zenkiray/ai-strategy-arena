// Strategy-level observations only. This monitor has no access to the order queue.
const CommandMonitor=(()=>{
  const {keys:K,hz}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const Intel=typeof StrategicIntel==='undefined'?require('./strategic-intel.js'):StrategicIntel;
  const field=typeof FieldIntel==='undefined'?require('./intel.js'):FieldIntel;
  const api={watchCommand:1,setCommandGoal:[4,5],cancelCommandGoal:0};
  // [default, minimum, maximum, fractional]. Durations use simulation seconds.
  const limits={
    interval:[5,3,10],window:[15,3,Intel.maxWindow],cooldown:[15,3,120],
    stalemate:[30,5,300],idleFunds:[300,10,1000000],idleSeconds:[10,1,120],
    advance:[80,1,1440],damage:[20,1,10000],minForce:[5,1,200],
    advantage:[1.5,1.1,10,true],attrition:[.35,.01,1,true],supply:[.5,.01,1,true],rebuildRatio:[.5,.01,1,true]
  };
  const defaults=Object.fromEntries(Object.entries(limits).map(([key,[value]])=>[key,value]));
  const fail=(line,message)=>{throw Object.assign(Error(message),{line});};
  const integrity=e=>-e.observedDamage;
  function measure(metric,env,lane){
    switch(metric){
      case 'POSTS':return env.posts;
      case 'TOWERS':return -env.confirmedTowers;
      case 'DAMAGE':return integrity(env);
      case 'ADVANCE':return field.fronts(env).find(f=>f.lane===lane).allyX;
    }
  }
  class Monitor{
    constructor(publish){
      this.publish=publish;
      this.history=new Intel.History();
      this.config={...defaults};
      this.nextReview=defaults.interval*hz;
      this.lastAlert=new Map();
      this.goalVersion=0;
    }
    configure(options,tick,line){
      if(!options||typeof options!=='object'||Array.isArray(options))fail(line,'请提供司令部配置对象');
      const next={...this.config};
      for(const [key,value] of Object.entries(options)){
        if(!Object.hasOwn(limits,key))fail(line,'未知司令部参数 '+key);
        const [,min,max,fractional]=limits[key];
        if(!Number.isFinite(value)||value<min||value>max||!fractional&&!Number.isInteger(value))
          fail(line,'司令部参数超出范围 '+key);
        next[key]=value;
      }
      if(next.interval!==this.config.interval)this.nextReview=tick+next.interval*hz;
      if(next.idleFunds!==this.config.idleFunds)this.history.resetIdle(next.idleFunds);
      this.config=next;
    }
    read(args,line,c){
      const seconds=args.length?args[0]:this.config.window;
      if(!Number.isInteger(seconds)||seconds<1||seconds>Intel.maxWindow)fail(line,'战略报告窗口须为一至六十的整数秒');
      c.charge(120,line);c.allocate(80,line);
      return this.history.report(seconds);
    }
    call(c,fn,args,line){
      const e=c.env;
      if(fn==='watchCommand')return this.configure(args[0],e.tick,line);
      if(fn==='cancelCommandGoal'){
        this.goal=null;this.goalVersion++;return;
      }
      const [name,metric,target,seconds,lane]=args;
      const max={POSTS:3,TOWERS:6,DAMAGE:10000,ADVANCE:1440};
      if(typeof name!=='string'||!name.trim()||name.length>32||
        typeof metric!=='string'||!Object.hasOwn(max,metric)||!Number.isInteger(target)||target<1||target>max[metric]||
        !Number.isInteger(seconds)||seconds<1||seconds>300||
        (metric==='ADVANCE'?!['TOP','MID','BOTTOM'].includes(lane):args.length!==4))
        fail(line,'请检查战略目标名称、类型、数值、期限和路线');
      c.charge(metric==='ADVANCE'?e.units+e.enemyUnits+10:10,line);
      const start=measure(metric,e,lane);
      this.goal=metric==='POSTS'&&start>=target?null:{name,metric,target,lane:lane||'',deadline:e.tick+seconds*hz,start};
      this.goalVersion++;
    }
    checkGoal(env){
      const g=this.goal;
      if(!g)return;
      const {name,metric,lane,start,target,deadline}=g;
      const current=measure(metric,env,lane);
      if(metric==='ADVANCE'&&start==null&&current!=null)g.start=current;
      const actual=metric==='POSTS'?current:metric==='ADVANCE'?Intel.advance(start,current,env.side)??0:start-current;
      if(actual>=target){this.goal=null;return;}
      if(env.tick>=deadline){
        this.goal=null;
        this.publish(K.CommandStrategyFailed,{name,metric,lane,target,actual,version:this.goalVersion});
      }
    }
    valid(event){
      if(event.kind===K.CommandArmyDepleted)return this.empty;
      if(event.kind===K.CommandStrategyFailed)return event.version===this.goalVersion;
      return true;
    }
    observe(env,stats,metrics,fronts){
      const empty=env.units===0;
      if(empty&&!this.empty)this.publish(K.CommandArmyDepleted,{funds:env.funds,queued:env.queue.length});
      this.empty=empty;
      this.checkGoal(env);
      if(env.tick%hz===0)this.history.record(env,stats,metrics,this.config,fronts);
      if(env.tick<this.nextReview)return;
      const {interval,window}=this.config;
      this.nextReview=env.tick+interval*hz;
      const r=this.history.report(window);
      this.publish(K.CommandReview,{interval,window:r.window,funds:env.funds,income:env.income,
        freeSlots:env.capacity,queued:env.queue.length,idleSeconds:r.idleSeconds});
      this.assess(r);
    }
    assess(r){
      const cfg=this.config;
      const alert=(kind,data)=>{
        const key=kind+':'+(data.lane||'');
        if(r.time-(this.lastAlert.get(key)??-Infinity)<cfg.cooldown)return;
        this.lastAlert.set(key,r.time);
        this.publish(kind,data);
      };
      if(r.stalemateSeconds>=cfg.stalemate)alert(K.CommandStalemate,{seconds:r.stalemateSeconds});
      if(r.idleSeconds>=cfg.idleSeconds)alert(K.CommandFundsIdle,{funds:r.idleFunds,seconds:r.idleSeconds});
      if(r.supplyPressure>=cfg.supply)alert(K.CommandSupplyCrisis,{ratio:r.supplyPressure});
      // Loss of vision alone is not evidence that the force balance flipped.
      if(r.enemyUnits>=cfg.minForce&&r.forceRatio!=null){
        if(!this.ahead&&r.forceRatio>=cfg.advantage){
          this.ahead=true;this.publish(K.CommandAdvantageGained,{ratio:r.forceRatio});
        }else if(this.ahead&&r.forceRatio<=1){
          this.ahead=false;this.publish(K.CommandAdvantageLost,{ratio:r.forceRatio});
        }
      }
      const full=r.window>=cfg.window;
      if(full&&r.attrition>=cfg.attrition)
        alert(K.CommandAttritionHigh,{ratio:r.attrition,casualties:r.casualties,window:r.window});
      const net=r.enemyTowerNetDamage+r.enemyBaseNetDamage;
      if(full&&(r.structureDamage>=cfg.damage||r.siegeSeconds>=r.window/2)){
        const damage={dealt:r.structureDamage,net,window:r.window};
        if(net<cfg.damage)alert(K.CommandSiegeIneffective,damage);
        if(r.structureDamage>=cfg.damage&&r.enemyRebuiltHP>=cfg.rebuildRatio*r.structureDamage)
          alert(K.CommandRebuildPressure,{...damage,enemyRebuiltHP:r.enemyRebuiltHP});
      }
      for(const f of Object.values(r.fronts)){
        const {lane,progress,allies,enemies,forceRatio,threats}=f;
        const info={lane,allies,enemies};
        if(full&&progress!=null&&allies>=cfg.minForce){
          if(progress>=cfg.advance)alert(K.CommandBreakthrough,{...info,progress});
          else if(enemies>=cfg.minForce&&progress<=cfg.advance/4)alert(K.CommandFrontStalled,{...info,progress});
        }
        if(threats>=cfg.minForce&&f.enemyPower>cfg.advantage*f.allyPower)alert(K.CommandDefenseWeak,info);
        if(allies>=cfg.minForce&&forceRatio!=null&&forceRatio>=cfg.advantage)
          alert(K.CommandOpportunity,{...info,ratio:forceRatio});
      }
    }
  }
  return {Monitor,api,limits};
})();
if(typeof module!=='undefined')module.exports=CommandMonitor;
