// One private sensor history per side. Only the current and previous observations
// feed the interpreter. Replay frames share immutable batches, never live units.
const Recon=(()=>{
  const {hz,keys:K}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const field=typeof FieldIntel==='undefined'?require('./intel.js'):FieldIntel;
  const radius=80,duration=10*hz;
  const sq=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  const cell=p=>Math.floor(p.x/radius)+32*Math.floor(p.y/radius);
  class Observer{
    constructor(){
      this.trail=[];this.index=new Map();this.buildings=new Map();
      this.confirmed=new Set();this.towerLosses=0;
    }
    sample(s,allies){
      this.map=s.map;this.tick=s.tick;
      this.sensors=allies.filter(u=>u.spec.vision).sort((a,b)=>b.spec.vision-a.spec.vision);
      const scouts=allies.filter(u=>u.type==='SCOUT');
      this.scouts=scouts;
      // Index by location, not by scout. A second observer only refreshes a point.
      for(const [key,points] of this.index){
        while(points.length&&points[0].until<=s.tick)points.shift();
        if(!points.length)this.index.delete(key);
      }
      const batch=[];
      for(const {x,y} of scouts){
        const key=cell({x,y});
        if(!this.index.has(key))this.index.set(key,[]);
        const group=this.index.get(key),p={x,y,until:s.tick+duration};
        const same=group.findIndex(v=>v.x===x&&v.y===y);
        if(same>=0)group.splice(same,1);
        group.push(p);batch.push(p);
      }
      this.trail=this.trail.filter(b=>b[0].until>s.tick);
      if(batch.length)this.trail.push(batch);
    }
    expires(q){
      const k=cell(q);
      let until=0;
      for(let row=k-32;row<=k+32;row+=32)for(let j=row-1;j<=row+1;j++){
        const points=this.index.get(j);
        if(!points)continue;
        for(let a=points.length-1;a>=0;a--){
          const p=points[a];
          if(p.until<=until)break;
          if(sq(p,q)<=radius**2&&Geo.clear(this.map,p,q)){until=p.until;break;}
        }
      }
      return until;
    }
    sees(q,sensors=this.sensors){
      return sensors.some(u=>sq(u,q)<=u.spec.vision**2&&(u.type==='BASE'||Geo.clear(this.map,u,q)))||
        (this.index.size>0&&this.expires(q)>this.tick);
    }
    // Never consult a missing building's live location. Revisit its last
    // observed point or witness its destruction before discarding the record.
    remember(env){
      const current=[...env.enemyTowers,...env.enemyFactories];
      if(env.enemyBase.visible)current.push(env.enemyBase);
      const live=new Set(current.map(v=>v.id));
      this.confirmed.clear();
      const stale=[];
      for(const [id,record] of this.buildings){
        if(live.has(id))continue;
        if(record.type!=='BASE'&&this.sees(record)){
          this.buildings.delete(id);this.confirmed.add(id);
          if(record.type==='FORT')this.towerLosses++;
        }else stale.push({...record});
      }
      for(const v of current)this.buildings.set(v.id,{...v,time:env.time,visible:false});
      env.structureContacts=stale;
      env.confirmedTowers=this.towerLosses;
    }
    reports(env){
      const rows=env.objectives.map(({lane})=>({lane,count:0,ammo:0,maxAmmo:0,lowAmmo:0,
        ids:[],structureIds:[],scouts:0,trailUntil:0,observedAt:env.time}));
      const row=u=>rows[field.laneIndex(u.y)];
      for(const u of this.scouts)row(u).scouts++;
      for(const points of this.index.values())for(const p of points){
        const r=row(p);r.trailUntil=Math.max(r.trailUntil,p.until/hz);
      }
      for(const u of env.enemies){
        if(!this.sees(u,this.scouts))continue;
        const r=row(u);r.ids.push(u.id);r.count++;r.ammo+=u.ammo;r.maxAmmo+=u.maxAmmo;
        if(u.ammo<=u.maxAmmo/4)r.lowAmmo++;
      }
      for(const u of [...env.enemyTowers,...env.enemyFactories,env.enemyBase]){
        if(u.visible!==false&&this.sees(u,this.scouts))row(u).structureIds.push(u.id);
      }
      return rows;
    }
  }
  function events(source,env){
    const prev=source.lastRecon,fire=source.system;
    for(const [i,r] of env.recon.entries()){
      const before=prev?.[i];
      const changed=!before?r.scouts||r.count||r.structureIds.length:
        r.scouts!==before.scouts||!!r.trailUntil!==!!before.trailUntil||
        r.lowAmmo!==before.lowAmmo||r.ids.join()!==before.ids.join()||
        r.structureIds.join()!==before.structureIds.join();
      if(changed)fire(K.ReconUpdated,r);
      if(r.count>=5&&!(before?.count>=5))fire(K.ReconClusterFormed,r);
      if(before?.trailUntil&&!r.trailUntil)fire(K.ReconTrailExpired,r);
    }
    const ids=new Set(env.recon.flatMap(r=>r.structureIds));
    for(const u of [...env.enemyTowers,...env.enemyFactories,env.enemyBase]){
      if(ids.has(u.id)&&!source.structures?.has(u.id))fire(K.ReconStructureFound,u);
    }
    source.structures=ids;
    const tracked=new Set(env.recon.flatMap(r=>r.ids));
    const dry=new Set();
    for(const u of [...env.enemies,...env.enemyTowers]){
      if((tracked.has(u.id)||ids.has(u.id))&&u.ammo<=u.maxAmmo/4){
        dry.add(u.id);
        if(!source.lowAmmoIds?.has(u.id))fire(K.ReconAmmoLow,u);
      }
    }
    source.lowAmmoIds=dry;
    source.lastRecon=env.recon;
  }
  return {Observer,events,radius,duration};
})();
if(typeof module!=='undefined')module.exports=Recon;
