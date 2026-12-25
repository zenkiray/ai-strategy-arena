// A site survives destruction. Its fort never does: old shots keep a reference
// to the dead object, while the replacement starts with a fresh magazine and aim.
const TowerConstruction=(()=>{
  const {hz,period}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const cost=150,seconds=30,range=64,workRequired=seconds*hz;
  const distance=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;

  function commission(s,site,spec){
    const {id,i,x,y,slot,maxHp}=site,angle=i?Math.PI:0;
    s.forts.push({id,i,x,y,slot,type:'FORT',spec,hp:maxHp,maxHp,ready:0,ammo:spec.ammo,reloadAt:0,angle,aim:angle});
    site.destroyed=false;
    site.work=site.workers=0;
  }
  function init(s,i,spec,scale){
    const base=s.bases[i];
    base.protected=true;
    const sites=s.players[i].sites=[];
    for(const [slot,[dx,dy]] of [[70,-78],[70,78],[-70,-78],[-70,78]].entries()){
      const site={id:10001+2*slot+i,i,slot,x:base.x+(i?-dx:dx),y:base.y+dy,
        maxHp:Math.round(spec.hp*scale),count:0};
      sites.push(site);
      commission(s,site,spec);
    }
  }
  function destroy(s,fort){
    const site=s.players[fort.i].sites[fort.slot];
    site.destroyed=true;
    // Do not carry lock, ammo, or partially fired volleys into a new generation.
    s.players[1-fort.i].metrics.facilities++;
  }
  function snapshot(site){
    const {id,i,x,y,destroyed,work,workers,count,maxHp}=site;
    return {id,i,x,y,destroyed,maxHp,count,workers,paid:work>0,cost,range,seconds,
      progress:work/workRequired,remaining:destroyed?(workRequired-work)/hz:0};
  }
  function target(s,u){
    const id=u.order.args[1]??'AUTO';
    let best=null;
    for(const site of s.players[u.i].sites){
      if(!site.destroyed||id!=='AUTO'&&id!==site.id)continue;
      if(!best||(!best.work&&site.work)||!!best.work===!!site.work&&distance(u,site)<distance(u,best))best=site;
    }
    return best;
  }
  function inReach(s,u,site){
    return distance(u,site)<=range*range&&Geo.clear(s.map,u,site);
  }
  function notice(s,site,action){
    const {id,i,x,y,work,workers}=site;
    s.players[i].inbox.push({kind:'construction',action,tick:s.tick,id,workers,progress:work/workRequired});
    if(action==='Rebuilt')s.players[1-i].inbox.push({kind:'construction',action,tick:s.tick,id,enemy:true});
    s.events.push({kind:action,i,id,type:'FORT',point:{x,y}});
  }
  // Settle after combat, counting only surviving engineers in position this tick.
  function advance(s,spec){
    if(s.forts.length===8||s.bases.some(b=>!b.hp))return;
    for(const p of s.players)for(const site of p.sites)site.present=0;
    for(const u of s.units){
      if(u.type!=='ENGINEER')continue;
      const site=u.ai.site;
      if(!site?.destroyed||u.ai.home||!u.ammo||!inReach(s,u,site))continue;
      site.present++;
      if(site.work&&s.tick%period===0)
        s.events.push({kind:'build',type:u.type,id:u.id,i:u.i,to:site.id,point:{x:u.x,y:u.y},end:{x:site.x,y:site.y}});
    }
    for(const p of s.players)for(const site of p.sites){
      if(!site.destroyed)continue;
      const previous=site.workers;
      site.workers=site.present;
      if(!site.workers){
        if(previous&&site.work)notice(s,site,'RebuildPaused');
        continue;
      }
      if(!site.work){
        if(p.funds<cost){site.workers=0;continue;}
        p.funds-=cost;p.stats.spent+=cost;p.metrics.rebuildCost+=cost;
        notice(s,site,'RebuildStarted');
      }else if(!previous)notice(s,site,'RebuildResumed');
      site.work=Math.min(workRequired,site.work+site.workers);
      if(site.work<workRequired)continue;
      site.count++;p.metrics.towersRebuilt++;
      s.players[1-site.i].stats.enemyRebuiltHP+=site.maxHp;
      notice(s,site,'Rebuilt');
      // Exposure is permanent once the original defense line has fallen.
      commission(s,site,spec);
      for(const u of s.units)if(u.i===site.i&&u.type==='ENGINEER'){
        if(u.ai.site===site)u.ai.site=null;
        if(u.order.name==='rebuild'&&u.order.args[1]===site.id)
          u.order={name:'defend',args:[u.id,'BASE'],line:u.order.line};
      }
    }
  }
  return {cost,seconds,range,init,destroy,snapshot,target,inReach,advance};
})();
if(typeof module!=='undefined')module.exports=TowerConstruction;
