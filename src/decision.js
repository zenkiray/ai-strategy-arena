// No promise is awaited on the combat clock. Each side owns its scheduler.
// Asynchronous completions enter a mailbox, never the mutable simulation.
const DecisionRuntime=(()=>{
  const contract=typeof DecisionContract==='undefined'?require('./decision-contract.js'):DecisionContract;
  const catalog=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const {hz}=catalog;
  const {laneIndex}=typeof FieldIntel==='undefined'?require('./intel.js'):FieldIntel;
  const fault=reason=>{throw Error(reason);};
  const clone=value=>JSON.parse(JSON.stringify(value));
  const rosterTypes=['GUNNER','SUPPLY','ENGINEER','SCOUT'];
  function rules(rule,book){
    const units={};
    for(const type of rosterTypes){
      const {name,...spec}=book[type];
      units[type]={...spec,buildTime:BattleOps.price({rule},spec)/hz};
    }
    return {unitLimit:rule.limit,budget:rule.budget,income:rule.income,postIncome:rule.postIncome,
      queueCapacity:BattleOps.factory.capacity,units,towers:BattleOps.construction.rules,
      factories:BattleOps.industry.rules,postRadius:80,width:1440,height:810};
  }
  function opening(map,rule,book,side){
    return {phase:'SETUP',side,tick:0,time:0,requestId:0,seed:map.seed,events:[],
      rules:rules(rule,book),terrain:map.walls.map(w=>w.points.map(({x,y})=>({x,y}))),
      battlefield:{base:{x:side?1275:165,y:405},construction:[]},economy:{funds:rule.budget,freeSlots:rule.limit,queue:[]},
      memory:{},history:[],results:[],units:[],groups:[],intel:{lanes:[]}};
  }
  function deployment(list,lines=[]){
    if(!Array.isArray(list)||list.length>contract.limit)fault('INVALID_SETUP');
    const roster=[],ids=new Set();
    let layout=null;
    for(const [index,row] of list.entries()){
      const {name,category,item,id}=contract.parse(row,index);
      if(ids.has(id))fault('DUPLICATE_ID');
      ids.add(id);
      if(category!=='setup'||item.requires!==undefined||item.eventId!==undefined)fault('SETUP_ONLY_MUSTER_OR_LAYOUT');
      if(name==='muster'){
        const {type,lane,count}=item;
        if(!rosterTypes.includes(type)||count<0||count>200)fault('INVALID_ROSTER');
        if(count)roster.push({type,lane,count,line:lines[index]||1});
      }else{
        if(layout||!Array.isArray(item.points)||item.points.length!==4)fault('INVALID_LAYOUT');
        layout=item.points.map(v=>{
          if(!Number.isFinite(v?.x)||!Number.isFinite(v?.y))fault('INVALID_LAYOUT');
          return {x:v.x,y:v.y};
        });
      }
    }
    return {roster,layout};
  }
  function setup(program,map,rule,i){
    const c=opening(map,rule,program.book,i);
    const r=program.evaluate(c,()=>fault('Queries require a deployed army'));
    return deployment(r.list,r.lines);
  }
  // Only the host supplies providers. Player scripts never receive network access.
  async function prepare(program,map,rule,i){
    if(!program.provider)return program;
    const controller=new AbortController();
    let timer;
    try{
      const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('TIMEOUT')),program.timeout*1000);});
      const reply=await Promise.race([program.provider(clone(opening(map,rule,program.book,i)),controller.signal),deadline]);
      return {...program,opening:deployment(reply)};
    }catch(err){
      return {...program,opening:{roster:[],error:err.message||'SETUP_FAILED'}};
    }finally{clearTimeout(timer);controller.abort();}
  }
  const wireKind=k=>catalog.byName[k]?.kind??k;
  // Summarise repeated hits without erasing transitions (losses, deployments, ownership).
  function batch(){
    return {events:[],sources:new Map(),hits:new Map()};
  }
  function append(b,s,data,id){
    const {kind,time,deliveredAt,chainId,domain,depth,...fields}=data;
    const hit=kind===catalog.keys.BaseDamaged||kind===catalog.keys.UnitDamaged||kind===catalog.keys.TowerDamaged;
    const key=kind+'#'+fields.id;
    if(hit&&b.hits.has(key)){
      const e=b.hits.get(key);
      e.data.damage+=fields.damage;e.data.count+=fields.count;
      e.lastTick=Math.round(time*hz);return;
    }
    const entry={id,kind:wireKind(kind),observedTick:Math.round(time*hz),chainId,depth,data:fields};
    if(hit)b.hits.set(key,entry);
    b.events.push(entry);b.sources.set(id,s);
  }
  // A disconnected provider must not retain a whole match of event sources.
  function trimBatch(b){
    if(b.events.length<=512)return;
    b.events=b.events.slice(-512);
    b.sources=new Map(b.events.map(e=>[e.id,b.sources.get(e.id)]));
    for(const [k,e] of b.hits)if(!b.sources.has(e.id))b.hits.delete(k);
  }
  function context(s,i,e,job,p){
    const state=p.commandState.read(e,Commander.sensors);
    const lanes=e.recon.map((r,j)=>({...r,owner:e.objectives[j].owner,
      visibleTowers:e.enemyTowers.filter(t=>laneIndex(t.y)===j).length}));
    return {phase:job.phase,requestId:job.id,urgent:job.urgent,tick:s.tick,time:e.time,side:i,seed:e.seed,
      rules:p.decisions.rules,terrain:e.terrain,events:job.batch.events,
      battlefield:{base:{...e.home,underAttack:p.decisions.attackUntil>s.tick},
        casualties:state.casualties,defense:state.defense,objectives:e.objectives,towers:e.myTowers,towerSites:e.myTowerSites,
        factories:e.myFactories,construction:state.construction,enemyNearBase:e.enemyNearBase,phase:p.phase,posts:e.posts,enemyPosts:e.enemyPosts},
      economy:{...e.economy,productionPlan:e.productionPlan,funds:e.funds,freeSlots:e.capacity,queue:e.queue,factory:e.factory,deployReady:e.deployReady},
      intel:{lanes,enemies:e.enemies,enemyBase:e.enemyBase,towers:e.enemyTowers,factories:e.enemyFactories,
        contacts:e.contacts,structureContacts:e.structureContacts},units:state.myUnits,groups:state.groups,
      memory:p.memory,history:p.decisions.history.slice(),results:job.receipts??p.decisions.results.splice(0)};
  }
  function resource(command){
    const {name,args:[a],category}=command;
    if(name==='setProductionPlan'||name==='cancelProductionPlan')return 'productionPlan';
    if(category==='memory')return 'memory:'+a;
    if(['after','every','at','cancel'].includes(name))return 'timer:'+a;
    if(['assistGroup','cancelAssist'].includes(name))return 'support:'+a;
    if(['setCommandGoal','cancelCommandGoal'].includes(name))return 'goal';
    if(['watchGroup','watchArea'].includes(name))return name+':'+a;
    if(['watchFunds','watchCommand','phase'].includes(name))return name;
    return null;
  }
  const groupWrites=new Set(['createGroup','setGroup','joinGroup','leaveGroup','disbandGroup']);
  const groupControls=new Set(['assistGroup','cancelAssist','watchGroup']);
  class Scheduler{
    constructor(s,i){
      this.policy=s.programs[i].policy;
      this.rules=rules(s.rule,s.programs[i].book);
      this.seq=0;this.event=0;this.pending=new Map();this.completed=[];
      this.batches=[batch(),batch()];this.history=[];this.results=[];
      this.versions=new Map();this.attackUntil=0;
    }
    clear(){
      for(const j of this.pending.values())j.controller?.abort();
      this.pending.clear();this.completed=[];this.batches=[batch(),batch()];
    }
    collect(s,i,e,query,end){
      const p=s.players[i],program=s.programs[i],bus=p.bus;
      if(end){
        this.clear();
        if(this.policy)return;
      }
      const c={};
      bus.dispatch(c,(kind,data)=>{
        const base=kind===catalog.keys.BaseDamaged;
        const urgent=catalog.byName[kind].urgent&&(!base||this.attackUntil<=s.tick);
        if(base)this.attackUntil=s.tick+hz;
        append(this.batches[urgent?1:0],c.current,data,++this.event);
      });
      for(const slot of [1,0]){
        const b=this.batches[slot];
        if(this.policy)trimBatch(b);
        if(!b.events.length||this.pending.has(slot)||this.policy&&!this.policy.allowed(s.tick,!!slot))continue;
        this.batches[slot]=batch();
        const phase=end?'END':s.tick?'BATTLE':'START';
        const j={id:++this.seq,slot,urgent:!!slot,phase,batch:b,tick:s.tick,stamp:s.tick*2+slot,
          groups:new Map(p.bus.gen),names:new Set(p.groups),members:new Map(e.myUnits.map(u=>[u.id,u.group])),
          visible:new Set(s.intel[i]),deadline:program.provider?s.tick+Math.ceil(program.timeout*hz):Infinity};
        if(this.policy){
          this.policy.started(j);
          j.receipts=this.results.slice();
        }
        this.pending.set(slot,j);
        const ctx=context(s,i,e,j,p);
        const finish=result=>{
          if(this.pending.get(slot)!==j||j.finished)return;
          j.finished=true;this.completed.push({job:j,...result});
        };
        p.metrics.decisions++;
        try{
          if(program.provider){
            if(this.policy){
              const monitor=p.bus.command;
              ctx.trends=monitor.history.trends();
              if(monitor.goal){
                const {name,metric,target,lane,deadline}=monitor.goal;
                ctx.goal={name,metric,target,lane,secondsLeft:(deadline-s.tick)/hz};
              }
              // Local placement hints use the same filtered queries as offline commanders.
              const meter={charge(){},allocate(){}};
              ctx.sites=this.policy.sites(ctx,(name,x,y)=>query(name,[x,y],0,meter));
            }
            j.controller=new AbortController();
            const accept=list=>{
              try{
                if(!Array.isArray(list)||list.length>contract.limit)fault('INVALID_LIST');
                finish({list:list.map(x=>{try{return contract.copy(x);}catch{return null;}})});
              }catch{finish({error:'INVALID_RESPONSE'});}
            };
            const reply=program.provider(clone(ctx),j.controller.signal);
            if(reply&&typeof reply.then==='function')Promise.resolve(reply).then(accept,err=>finish({error:this.policy?this.policy.errorCode(err):'PROVIDER_ERROR',failure:err}));
            else accept(reply);
          }else{
            const r=program.evaluate(ctx,query);
            p.metrics.steps+=r.ops;p.metrics.maxSteps=Math.max(p.metrics.maxSteps,r.ops);
            finish(r);
          }
        }catch(err){finish({error:program.provider?'PROVIDER_ERROR':err.message,line:err.line});}
      }
    }
    take(tick){
      for(const job of this.pending.values())if(!job.finished&&tick>=job.deadline){
        job.finished=true;job.controller.abort('TIMEOUT');
        this.completed.push({job,error:'TIMEOUT'});
      }
      const ready=this.completed.sort((a,b)=>b.job.stamp-a.job.stamp);
      this.completed=[];
      for(const {job,error,failure} of ready){
        this.pending.delete(job.slot);
        if(!this.policy)continue;
        this.policy.settled(tick,job,error?(failure||Error(error)):null);
        if(error){
          // Retry with a fresh snapshot even if no further event arrives.
          const next=this.batches[job.slot];
          next.events=job.batch.events.concat(next.events);
          for(const [id,source] of job.batch.sources)next.sources.set(id,source);
          trimBatch(next);
        }else{
          const acknowledged=new Set(job.receipts);
          this.results=this.results.filter(r=>!acknowledged.has(r));
        }
      }
      return ready;
    }
    remember(p,row){
      if(!p.history.length||p.history.at(-1).length>=256)p.history.push([]);
      p.history.at(-1).push(row);
      this.results.push(row);
      if(this.results.length>1024)this.results.shift();
      this.history.push(row);
      if(this.history.length>64)this.history.shift();
      p.metrics[row.status]=(p.metrics[row.status]||0)+1;
      if(row.status==='rejected'||row.status==='skipped'){
        if(p.bus.log.length<1800)p.bus.log.push({time:row.tick/hz,chain:row.chainId??row.requestId,depth:row.depth??0,
          trigger:row.observedTick/hz,event:row.trigger,subject:row.action,action:row.reason,line:row.line});
      }
    }
    apply(s,i,packet,execute){
      const p=s.players[i],bus=p.bus,{job,list,error,lines=[]}=packet;
      const meta={tick:s.tick,requestId:job.id,observedTick:job.tick,phase:job.phase,urgent:job.urgent,trigger:job.batch.events[0].kind};
      const done=new Map();
      const record=row=>{
        const entry={...meta,...row};
        this.remember(p,entry);
        return entry;
      };
      if(error){
        record({id:'',action:'decide',status:'rejected',reason:error,line:packet.line||0});
        return;
      }
      if(!list.length)return;
      p.metrics.orders+=list.length;
      // Attribute follow-ups to the active chain even if unrelated root events were batched.
      const fallback=job.batch.events.reduce((a,b)=>b.depth>a.depth?b:a);
      for(const [index,raw] of list.entries()){
        const line=lines[index]||0;
        let item,id=String(index),action='unknown',status='rejected',reason;
        let detail={},duplicate=false;
        try{
          const cmd=contract.parse(raw,index);
          ({id,item,name:action}=cmd);
          if(done.has(id)){duplicate=true;fault('DUPLICATE_ID');}
          if(item.requires!==undefined&&done.get(item.requires)!=='accepted'){
            status='skipped';fault('DEPENDENCY_FAILED');
          }
          if(cmd.category==='setup'||job.phase==='END'&&action!=='note')fault('WRONG_PHASE');
          const eventId=item.eventId??fallback.id;
          const parent=job.batch.sources.get(eventId);
          if(!parent)fault('INVALID_EVENT');
          detail.trigger=wireKind(parent.data.kind);
          detail.eventId=eventId;detail.chainId=parent.chain.id;detail.depth=parent.depth;
          const source={...parent,origin:job.stamp,note:item.note};
          const key=resource(cmd);
          if(key&&this.versions.get(key)>job.stamp)fault('STALE_ORDER');
          const {name,args,category}=cmd;
          const checkGroup=group=>{
            if((job.groups.get(group)||0)!==(bus.gen.get(group)||0))fault('GROUP_REPLACED');
            if(!job.names.has(group)||!p.groups.has(group))fault('GROUP_UNAVAILABLE');
          };
          if(name==='watchGroup')checkGroup(item.group);
          if(category==='memory'){
            const next=Object.assign(Object.create(null),p.memory);
            if(name==='setMemory')next[args[0]]=args[1];else delete next[args[0]];
            p.memory=contract.copy(next);
          }else if(category==='control'){
            const before=bus.stats.stopped;
            const call={env:p.observation,current:source,orders:[],charge(){}};
            const result=bus.call(call,name,args,line);
            if(name==='cancel'&&result===false)fault('TIMER_UNAVAILABLE');
            if(bus.stats.stopped>before)fault('CHAIN_LIMIT');
            bus.feed.commit(s.tick);
          }else{
            const rank=item.priority,lease=Math.ceil((item.lease||0)*hz);
            const o={name,args,line,source,version:job.stamp,rank,lease};
            if(name==='produce'){
              if(item.ifQueueEmpty&&p.queue.length)fault('QUEUE_BUSY');
              if(!s.programs[i].book[args[0]])fault('INVALID_TYPE');
              if(p.funds<s.programs[i].book[args[0]].cost)fault('INSUFFICIENT_FUNDS');
              if(p.queue.length>=BattleOps.factory.capacity)fault('QUEUE_FULL');
              if(s.sides[i].filter(u=>u.lane).length+p.queue.length>=s.rule.limit)fault('UNIT_LIMIT');
            }
            if(name==='attackUnit'){
              const target=s.identities.get(args[1]);
              if(!job.visible.has(args[1])||!target||!s.intel[i].has(target.id)||target.hp<=0)fault('TARGET_UNAVAILABLE');
            }
            if(name==='follow'&&!job.members.has(args[1]))fault('UNIT_UNAVAILABLE');
            if(item.group){
              if((job.groups.get(item.group)||0)!==(bus.gen.get(item.group)||0))fault('GROUP_REPLACED');
              if(!['createGroup','setGroup','joinGroup'].includes(name))checkGroup(item.group);
            }
            if(name==='assistGroup')checkGroup(item.target);
            if(groupWrites.has(name)){
              if(item.group&&this.versions.get('group:'+item.group)>job.stamp)fault('STALE_GROUP');
              const ids=item.unitIds??(item.unitId!==undefined?[item.unitId]:[]);
              if(ids.some(id=>this.versions.get('member:'+id)>job.stamp))fault('STALE_GROUP');
            }
            if(item.unitId!==undefined&&!job.members.has(item.unitId))fault('UNIT_UNAVAILABLE');
            if(item.unitIds?.some(uid=>!job.members.has(uid)))fault('UNIT_UNAVAILABLE');
            if(!groupControls.has(name)){
              o.eligible=u=>job.members.has(u.id)&&job.members.get(u.id)===(u.group||'')&&
                !(this.versions.get('member:'+u.id)>job.stamp);
            }
            Object.assign(detail,execute([o]));
            if(!detail.count)fault(o.stale?'STALE_ORDER':o.rejection||'NOT_APPLICABLE');
            if(groupWrites.has(name)){
              for(const {id,from,to} of o.changed||[]){
                job.members.set(id,to);
                this.versions.set('member:'+id,job.stamp);
                if(from)this.versions.set('group:'+from,job.stamp);
              }
              if(item.group){
                this.versions.set('group:'+item.group,job.stamp);
                job.groups.set(item.group,bus.gen.get(item.group)||0);
                if(name==='disbandGroup')job.names.delete(item.group);
                else job.names.add(item.group);
              }
              if(name==='createGroup')detail.members=s.sides[i].filter(u=>u.group===item.group).map(u=>u.id);
            }
            if(name==='produce')detail.orderId=p.lastOrderId;
          }
          if(key)this.versions.set(key,job.stamp);
          status='accepted';
          if(category==='world'||category==='memory'||['note','setCommandGoal','cancelCommandGoal'].includes(name)){
            const {data,chain,depth,origin}=source;
            const event={data:{kind:data.kind,group:data.group,name:data.name,lane:data.lane},chain:{id:chain.id},depth,origin,note:source.note};
            p.tape.push({tick:s.tick,name,args,line,source:event,targets:detail.targets,members:detail.members,
              rank:item.priority,lease:Math.ceil((item.lease||0)*hz)});
          }
        }catch(err){reason=err.message||'INVALID_COMMAND';}
        if(!duplicate)done.set(id,status);
        record({id,action,line,status,...detail,...(reason?{reason}:{}),command:item});
      }
    }
  }
  return {Scheduler,setup,opening,prepare,wireKind,deployment};
})();
if(typeof module!=='undefined')module.exports=DecisionRuntime;
