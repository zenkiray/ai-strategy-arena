// A site survives destruction. Its fort never does: old shots keep a reference
// to the dead object, while the replacement starts with a fresh magazine and aim.
const TowerConstruction=(()=>{
  const {hz,period}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const cost=150,seconds=30,range=64,workRequired=seconds*hz;
  const distance=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;

  const defaults=[[70,-78],[70,78],[-70,-78],[-70,78]];
  // Clearance includes the rotating 22 by 8 barrel, independent of the hitbox.
  const rules=Object.freeze({openingTowers:defaults.length,maxTowers:6,minDistance:80,maxDistance:200,minSpacing:60,radius:23});

  function valid(s,i,point,others,visibleOnly=false){
    if(!Number.isFinite(point?.x)||!Number.isFinite(point.y))return false;
    const d=distance(s.bases[i],point);
    return d>=rules.minDistance**2&&d<=rules.maxDistance**2&&
      (s.factories||[]).every(v=>(visibleOnly&&v.i!==i&&!s.intel[i].has(v.id))||distance(point,v)>=rules.minSpacing**2)&&
      others.every(v=>distance(point,v)>=rules.minSpacing**2)&&Geo.fitsCircle(s.map,point,rules.radius);
  }
  // Validate the entire opening before moving any tower. Swapping slots is legal.
  function layout(s,i,points){
    const p=s.players[i];
    if(s.tick||p.layoutSet||points.length!==rules.openingTowers||
      !points.every((v,j)=>valid(s,i,v,points.slice(0,j))))return false;
    p.sites.forEach((site,j)=>{
      Object.assign(site,points[j]);
      Object.assign(s.forts.find(f=>f.id===site.id),points[j]);
    });
    p.layoutSet=true;
    return true;
  }
  function movable(s,i,id){
    const p=s.players[i],site=p.sites.find(v=>v.id===id);
    return site&&(site.destroyed?!site.work:!s.tick&&!p.layoutSet)?site:null;
  }
  function canPlace(s,i,id,point){
    const site=movable(s,i,id);
    return !!site&&valid(s,i,point,s.players[i].sites.filter(v=>v!==site));
  }
  function find(s,i,id,preferred){
    const site=movable(s,i,id);
    if(!site)return null;
    const others=s.players[i].sites.filter(v=>v!==site),base=s.bases[i],forward=i?-1:1;
    const goal=preferred||{x:site.x+forward*36,y:site.y};
    if(!Number.isFinite(goal.x)||!Number.isFinite(goal.y))return null;
    if(valid(s,i,goal,others))return goal;
    // Mirror candidate order as well as coordinates to break ties fairly.
    let best=null,score=Infinity;
    for(const radius of [96,144,192])for(let j=0;j<24;j++){
      const angle=j*Math.PI/12;
      const point={x:base.x+forward*Math.round(radius*Math.cos(angle)),y:base.y+Math.round(radius*Math.sin(angle))};
      const d=distance(point,goal);
      if(d>=score||!preferred&&distance(point,site)<32**2||!valid(s,i,point,others))continue;
      best=point;score=d;
    }
    return best;
  }
  function commission(s,site,spec){
    const {id,i,x,y,slot,maxHp}=site,angle=i?Math.PI:0;
    s.forts.push({id,i,x,y,slot,type:'FORT',spec,hp:maxHp,maxHp,ready:0,ammo:spec.ammo,reloadAt:0,angle,aim:angle});
    site.destroyed=site.planned=false;
    site.work=site.workers=0;
  }
  function init(s,i,spec,scale){
    const base=s.bases[i];
    base.protected=false;
    const sites=s.players[i].sites=[];
    for(const [slot,[dx,dy]] of defaults.entries()){
      const site={id:10001+2*slot+i,i,slot,x:base.x+(i?-dx:dx),y:base.y+dy,
        maxHp:Math.round(spec.hp*scale),count:0};
      sites.push(site);
    }
    // Generated maps leave the default sites open. Also check custom terrain.
    for(const site of sites){
      if(!canPlace(s,i,site.id,site)){
        const alternate=find(s,i,site.id,site);
        if(!alternate)throw Error('No valid position for tower #'+site.id);
        Object.assign(site,alternate);
      }
      commission(s,site,spec);
    }
  }
  function canExpand(s,i,point,visibleOnly=false){
    const {sites}=s.players[i];
    return sites.length<rules.maxTowers&&valid(s,i,point,sites,visibleOnly);
  }
  // Added slots use the same paid work, relocation and destruction as starting towers.
  function expand(s,i,point){
    const p=s.players[i],slot=p.sites.length;
    if(p.funds<cost||!canExpand(s,i,point))return null;
    const site={id:10001+2*slot+i,i,slot,x:point.x,y:point.y,maxHp:p.sites[0].maxHp,
      count:0,destroyed:true,planned:true,work:0,workers:0};
    p.sites.push(site);
    return site;
  }
  function destroy(s,fort){
    const site=s.players[fort.i].sites[fort.slot];
    site.destroyed=true;
    site.planned=false;
    // Do not carry lock, ammo, or partially fired volleys into a new generation.
    s.players[1-fort.i].metrics.facilities++;
  }
  function snapshot(site){
    const {id,i,x,y,destroyed,work,workers,count,maxHp}=site;
    return {id,i,x,y,destroyed,maxHp,count,workers,planned:site.planned,paid:work>0,cost,range,seconds,
      progress:work/workRequired,remaining:destroyed?(workRequired-work)/hz:0};
  }
  function target(s,u){
    const id=u.order.args[1]??'AUTO';
    let best=null;
    for(const site of s.players[u.i].sites){
      if(!site.destroyed||id!=='AUTO'&&id!==site.id)continue;
      if(!best||(!best.work&&site.work)||!!best.work===!!site.work&&distance(u,site)<distance(u,best))best=site;
    }
    if(best&&!best.planned){
      if(id==='AUTO'){
        const next=find(s,u.i,best.id);
        if(next)Object.assign(best,next);
      }
      best.planned=true;
    }
    return best;
  }
  function inReach(s,u,site){
    return distance(u,site)<=range*range&&Geo.clear(s.map,u,site);
  }
  function notice(s,site,action){
    const {id,i,x,y,work,workers}=site;
    s.players[i].inbox.push({kind:'construction',action,tick:s.tick,id,x,y,workers,progress:work/workRequired});
    s.events.push({kind:action,i,id,type:'FORT',point:{x,y}});
  }
  // Settle after combat, counting only surviving engineers in position this tick.
  function advance(s,spec){
    if(s.forts.length===rules.maxTowers*s.players.length||s.bases.some(b=>!b.hp))return;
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
      const enemy=s.players[1-site.i];
      if(enemy.observer.sensors&&enemy.observer.sees(site)){
        enemy.stats.enemyRebuiltHP+=site.maxHp;
        enemy.inbox.push({kind:'construction',action:'Rebuilt',tick:s.tick,id:site.id,x:site.x,y:site.y,enemy:true});
      }
      notice(s,site,'Rebuilt');
      commission(s,site,spec);
      for(const u of s.units)if(u.i===site.i&&u.type==='ENGINEER'){
        if(u.ai.site===site)u.ai.site=null;
        if(u.order.name==='rebuild'&&u.order.args[1]===site.id)
          u.order={name:'defend',args:[u.id,'BASE'],line:u.order.line};
      }
    }
  }
  return {rules,layout,canPlace,canExpand,expand,find,cost,seconds,range,init,destroy,snapshot,target,inReach,advance};
})();
if(typeof module!=='undefined')module.exports=TowerConstruction;
