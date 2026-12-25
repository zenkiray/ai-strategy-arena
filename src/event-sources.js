// Convert successive snapshots and the private combat inbox into facts.
// Detectors cannot invoke scripts. They publish only through the dispatcher.
const EventSources=(()=>{
  const {keys:K,hz}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const recon=typeof Recon==='undefined'?require('./recon.js'):Recon;
  const field=typeof FieldIntel==='undefined'?require('./intel.js'):FieldIntel;
  const command=typeof CommandMonitor==='undefined'?require('./command.js'):CommandMonitor;
  class Sources{
    static commandAPI=command.api;
    constructor(handlers,publish){
      this.command=new command.Monitor(publish);
      this.handlers=handlers;this.system=publish;
      this.zones=new Map();this.areaSeq=0;this.history=[];
      this.watch=new Map();this.groups=new Map();this.moves=new Map();this.prev=null;
    }
    observe(p,env){
      this.now=env.tick;
      const mine=new Map(env.myUnits.map(u=>[u.id,u])),visible=new Map(env.enemies.map(u=>[u.id,u]));
      const lost=new Map(env.contacts.map(u=>[u.id,u])),dead=new Set();
      const positions=this.record(env);
      this.areas(env,visible);
      this.factory(env);
      this.units(env,mine,dead);
      this.measure(p,env,dead);
      const {towers,critical}=this.buildings(env);
      this.intelligence(visible,lost);
      if(env.recon)recon.events(this,env);
      this.posts(env);
      this.economy(env);
      this.command.observe(env,p.stats,p.metrics,positions);
      this.prev={mine,visible,lost,towers,own:new Set(env.myTowers.map(v=>v.id)),alert:env.enemyNearBase,
        defended:[env.myTowers.length,env.enemyTowers.length],critical,income:env.income,posts:env.objectives};
    }
    record(env){
      if(env.tick%hz===0){
        const fronts=field.fronts(env);
        this.history.push({time:env.time,units:env.units,enemyUnits:env.enemyUnits,lowAmmo:env.lowAmmo,cargo:env.cargo,
          funds:env.funds,posts:env.posts,enemyPosts:env.enemyPosts,baseHP:env.baseHP,enemyBaseHP:env.enemyBaseHP,
          towers:env.myTowers.length,enemyTowers:env.enemyTowers.length,
          fronts});
        if(this.history.length>31)this.history.shift();
        return fronts;
      }
    }
    areas(env,visible){
      const fire=this.system;
      for(const [name,z] of this.zones){
        const ids=env.enemies.filter(v=>(v.x-z.x)**2+(v.y-z.y)**2<=z.radius**2).map(v=>v.id);
        const present=new Set(ids),enter=ids.filter(id=>!z.seen.has(id)),exit=[],missing=[];
        for(const id of z.seen)if(!present.has(id))(visible.has(id)?exit:missing).push(id);
        const info={name,x:z.x,y:z.y,radius:z.radius,count:ids.length,threshold:z.threshold,version:z.version};
        if(enter.length)fire(K.AreaEntered,{...info,ids:enter});
        if(exit.length||missing.length)fire(K.AreaExited,{...info,ids:exit,lost:missing});
        if(ids.length>=z.threshold&&z.seen.size<z.threshold)fire(K.AreaClusterFormed,{...info,ids});
        if(ids.length<z.threshold&&z.seen.size>=z.threshold)fire(K.AreaClusterDispersed,{...info,ids});
        z.seen=present;
      }
    }
    factory(env){
      for(const event of env.events)if(event.kind==='factory'){
        this.system(K['Factory'+event.action],event.fields,event.tick);
      }
      const ready=env.factory.ready;
      if(ready&&!this.wasReady)this.system(K.FactoryReady,{funds:env.funds,capacity:env.capacity});
      this.wasReady=ready;
    }
    units(env,mine,dead){
      const fire=this.system,old=this.prev,hits=new Map();
      for(const x of env.events){
        if(x.kind==='factory'||x.kind==='construction')continue;
        const id=x.id,unit=mine.get(id)||old?.mine.get(id);
        const info={id,group:unit?.group||'',type:unit?.type||x.type};
        if(x.kind==='hit'){
          const h=hits.get(id)||{count:0,damage:0};
          h.count++;h.damage+=x.damage;hits.set(id,h);
        }else if(x.kind==='boom'&&unit){
          if(unit.type==='SCOUT')fire(K.ReconScoutLost,{id,x:x.x??unit.x,y:x.y??unit.y});
          dead.add(id);this.moves.delete(id);fire(K.UnitDied,info);
        }else if(x.kind==='deploy')fire(K.UnitDeployed,{...info,lane:unit?.lane});
        else if(x.kind==='supply'){
          fire(K.UnitSupplyReceived,{id:x.to,type:'GUNNER',from:id,amount:x.amount,group:mine.get(x.to)?.group||''});
          fire(K.UnitSupplyDelivered,{...info,to:x.to,amount:x.amount});
        }
        else if(x.kind==='restock')fire(K.UnitRestocked,info);
        else if(x.kind==='ammoLow')fire(K.UnitAmmoLow,info);
        else if(x.kind==='ammoEmpty')fire(K.UnitAmmoDepleted,info);
        else if(x.kind==='cargoEmpty')fire(K.UnitCargoDepleted,info);
      }
      // Classify by known entity membership, never by a numeric ID range.
      for(const [id,h] of hits){
        const u=mine.get(id)||old?.mine.get(id);
        if(id===env.home.id)fire(K.BaseDamaged,{id,ally:true,...h});
        else if(u)fire(K.UnitDamaged,{id,type:u.type,group:u.group,...h});
        else if(old?.own.has(id)||env.myTowers.some(t=>t.id===id))fire(K.TowerDamaged,{id,ally:true,...h});
      }
      for(const [id,u] of mine){
        const prior=old?.mine.get(id),info={id,group:u.group,type:u.type};
        if(u.hp<=u.maxHp*.3&&(!prior||prior.hp>u.maxHp*.3))fire(K.UnitHealthLow,info);
        if(u.returning&&!prior?.returning)fire(K.UnitReturnStarted,info);
        if(u.action==='HIDDEN'&&prior?.action!=='HIDDEN')fire(K.UnitCoverReached,{...info,x:u.x,y:u.y});
        if(u.action==='PEEK'&&prior?.action!=='PEEK'&&u.coverPoint)fire(K.UnitPeekStarted,{...info,x:u.coverPoint.x,y:u.coverPoint.y});
        if(!this.handlers.has(K.UnitArrived)&&!this.handlers.has(K.UnitMovementBlocked))continue;
        if(u.mission!=='moveTo'&&u.mission!=='advance'){this.moves.delete(id);continue;}
        const x=u.missionTarget,y=u.missionY;
        let m=this.moves.get(id);
        if(!m||m.x!==x||m.y!==y){m={x,y,px:u.x,py:u.y,since:this.now};this.moves.set(id,m);}
        const near=Math.hypot(u.x-x,u.y-y)<=(u.mission==='advance'?65:18);
        if(near&&!m.near)fire(K.UnitArrived,{...info,x,y});
        m.near=near;
        if(near||u.action==='HIDDEN'||Math.hypot(u.x-m.px,u.y-m.py)>6||u.returning){
          m.since=this.now;m.px=u.x;m.py=u.y;m.blocked=false;
        }else if(this.now-m.since>=2*hz&&!m.blocked){fire(K.UnitMovementBlocked,{...info,x,y});m.blocked=true;}
      }
    }
    disband(name){
      this.watch.delete(name);this.groups.delete(name);
    }
    measure(p,env,dead){
      const byGroup=new Map();
      for(const u of env.myUnits)if(u.group){
        if(!byGroup.has(u.group))byGroup.set(u.group,[]);
        byGroup.get(u.group).push(u);
      }
      for(const name of p.groups){
        const list=byGroup.get(name)||[],ids=new Set(list.map(u=>u.id));
        const size=list.length,guns=list.filter(v=>v.type==='GUNNER'),low=guns.filter(v=>v.ammo<=24).length;
        const old=this.groups.get(name),s=old||{ids:new Set(),lost:0};
        const info={group:name,size,gunners:guns.length,lowAmmo:low,ratio:low/(guns.length||1)};
        const emit=(kind,extra)=>this.system(kind,{...info,...extra});
        if(!old)emit(K.GroupCreated);
        let killed=0;
        for(const id of s.ids)if(!ids.has(id)){
          if(dead.has(id))killed++;
          if(this.handlers.has(K.GroupMemberLeft))emit(K.GroupMemberLeft,{id,dead:dead.has(id)});
        }
        if(this.handlers.has(K.GroupMemberJoined))for(const id of ids)if(!s.ids.has(id))emit(K.GroupMemberJoined,{id});
        const cfg=this.watch.get(name)||{low:.3,recover:.1,loss:.5,ready:.8,radius:90};
        s.lost+=killed;
        if(killed&&s.lost/(s.lost+size)>=cfg.loss){emit(K.GroupLossThresholdReached,{lost:s.lost});s.lost=0;}
        if(!size&&killed&&killed===s.ids.size)emit(K.GroupWipedOut);
        if(size&&info.ratio>cfg.low&&!s.low){s.low=true;emit(K.GroupAmmoLow);}
        if(s.low&&info.ratio<=cfg.recover){s.low=false;if(size)emit(K.GroupAmmoRecovered);}
        if(this.handlers.has(K.GroupRallied)){
          const x=list.reduce((n,u)=>n+u.x,0)/(size||1),y=list.reduce((n,u)=>n+u.y,0)/(size||1);
          const ready=size>0&&list.filter(u=>(u.x-x)**2+(u.y-y)**2<=cfg.radius**2).length/size>=cfg.ready;
          if(ready&&!s.ready)emit(K.GroupRallied,{x,y});
          s.ready=ready;
        }
        if(!size)s.lost=0;
        s.ids=ids;this.groups.set(name,s);
      }
    }
    buildings(env){
      const fire=this.system,old=this.prev;
      if(env.enemyNearBase&&!old?.alert)fire(K.BaseThreatDetected,{id:env.home.id,ally:true});
      if(!env.enemyNearBase&&old?.alert)fire(K.BaseThreatCleared,{id:env.home.id,ally:true});
      for(const e of env.events)if(e.kind==='construction'){
        fire(K['Tower'+e.action],{id:e.id,x:e.x,y:e.y,ally:!e.enemy,workers:e.workers,progress:e.progress},e.tick);
      }
      const towers=new Map([...env.myTowers,...env.enemyTowers].map(u=>[u.id,u]));
      if(old)for(const [id,u] of old.towers){
        const t=towers.get(id),info={id,ally:old.own.has(id)};
        if(!t){if(info.ally||env.confirmedLost?.has(id))fire(K.TowerDestroyed,{...info,x:u.x,y:u.y});}
        else if(t.reloading!==u.reloading)fire(t.reloading?K.TowerReloadStarted:K.TowerReloaded,info);
      }
      for(const [j,base] of [env.home].entries()){
        if(old?.defended[j]&&!(j?env.enemyTowers:env.myTowers).length)fire(K.BaseExposed,{id:base.id,ally:base===env.home});
      }
      const critical=env.baseHP<=env.home.maxHp*.3;
      if(critical&&!old?.critical)fire(K.BaseHealthLow,{id:env.home.id,ally:true});
      return {towers,critical};
    }
    intelligence(visible,lost){
      const fire=this.system,old=this.prev;
      for(const [id,u] of visible)if(!old?.visible.has(id))fire(old?.lost.has(id)?K.EnemyRediscovered:K.EnemySpotted,{id,x:u.x,y:u.y,type:u.type});
      if(old){
        for(const [id,u] of old.visible)if(!visible.has(id))fire(K.EnemyLost,{id,x:u.x,y:u.y,type:u.type});
        for(const [id,u] of old.lost)if(!visible.has(id)&&!lost.has(id))fire(K.EnemyIntelExpired,{id,x:u.x,y:u.y,type:u.type});
      }
    }
    posts(env){
      const fire=this.system,old=this.prev;
      for(const [j,v] of env.objectives.entries()){
        const prev=old?.posts[j],a=prev?.capturer||0;
        if(a!==v.capturer){
          if(a&&v.owner!==a)fire(K.PostCaptureInterrupted,{...v,capturer:a});
          if(v.capturer)fire(K.PostCaptureStarted,v);
        }
        if(prev&&v.owner!==prev.owner)fire(K.PostOwnerChanged,{...v,previous:prev.owner});
      }
    }
    economy(env){
      const fire=this.system;
      if(this.prev&&this.prev.income!==env.income){
        fire(K.MatchIncomeChanged,{previous:this.prev.income,income:env.income,posts:env.posts,canSustain:env.economy.canSustain});
      }
      if(this.fund!==undefined&&env.funds>=this.fund&&(!this.rich||this.lastFund!==this.fund))fire(K.MatchFundsReached,{funds:env.funds});
      this.rich=env.funds>=this.fund;this.lastFund=this.fund;
    }
  }
  return Sources;
})();
if(typeof module!=='undefined')module.exports=EventSources;
