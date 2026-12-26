// Destructible field factories. The base queue is independent of their lifetime.
const FieldIndustry=(()=>{
  const {hz,period}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const production=typeof UnitFactory==='undefined'?require('./factory.js'):UnitFactory;
  const towers=typeof TowerConstruction==='undefined'?require('./construction.js'):TowerConstruction;
  const commands={buildFactory:3,demolishFactory:2,buildTower:3};
  const queries={canPlaceFactory:2,findFactorySite:[0,2],canBuildTower:2};
  const rules=Object.freeze({maxFactories:production.maxFactories,cost:450,seconds:90,maxWorkers:5,
    range:towers.range,radius:26,minSpacing:60,baseDistance:84,postDistance:80});
  const required=rules.seconds*hz;
  const spec=Object.freeze({type:'FACTORY',armor:0,radius:rules.radius,vision:0,range:0,damage:0,reload:0});
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const same=(a,b)=>a.x===b.x&&a.y===b.y;
  const at=(s,i,point)=>s.factories.find(f=>f.i===i&&same(f,point));
  function valid(s,i,point,commit=false){
    return Number.isFinite(point.x)&&Number.isFinite(point.y)&&
      s.factories.filter(f=>f.i===i).length<rules.maxFactories&&
      s.bases.every(b=>distance(point,b)>=rules.baseDistance)&&
      s.posts.every(b=>distance(point,b)>=rules.postDistance)&&
      s.factories.every(f=>!commit&&f.i!==i&&!s.intel[i].has(f.id)||distance(f,point)>=rules.minSpacing)&&
      s.players.every((p,j)=>p.sites.every(t=>!commit&&i!==j&&!s.intel[i].has(t.id)||distance(t,point)>=rules.minSpacing))&&
      Geo.fitsCircle(s.map,point,rules.radius);
  }
  function query(s,i,name,args){
    const [x,y]=args,point={x,y};
    if(name==='canBuildTower')return towers.canExpand(s,i,point,true);
    if(name==='canPlaceFactory')return valid(s,i,point);
    if(s.factories.filter(f=>f.i===i).length>=rules.maxFactories)return null;
    const goal=args.length?point:s.bases[i];
    if(!Number.isFinite(goal.x)||!Number.isFinite(goal.y))return null;
    if(valid(s,i,goal))return goal;
    const direction=i?-1:1;
    for(let r=60;r<=360;r+=60)for(let j=0;j<16;j++){
      const a=j*Math.PI/8;
      const candidate={x:goal.x+direction*Math.round(r*Math.cos(a)),y:goal.y+Math.round(r*Math.sin(a))};
      if(valid(s,i,candidate))return candidate;
    }
    return null;
  }
  function target(s,i,order){
    const [,x,y]=order.args;
    if(order.name==='demolishFactory')return s.factories.find(f=>f.i===i&&f.id===x);
    const point={x,y};
    if(order.name==='buildTower')return towers.canExpand(s,i,point)?point:null;
    const f=at(s,i,point);
    if(f)return f.online?null:f;
    return valid(s,i,point)?point:null;
  }
  function snapshot(f){
    const {id,i,type,x,y,hp,maxHp,online,workers,work}=f;
    return {id,i,type,x,y,hp,maxHp,online,workers,progress:work/required,remaining:(required-work)/hz};
  }
  function notice(s,f,kind){
    s.events.push({kind,i:f.i,id:f.id,type:f.type,point:{x:f.x,y:f.y}});
  }
  function finish(s,f){
    for(const u of s.units){
      if(u.i!==f.i||u.type!=='ENGINEER')continue;
      const {name,args,line}=u.order;
      if(name==='buildFactory'&&args[1]===f.x&&args[2]===f.y||name==='demolishFactory'&&args[1]===f.id){
        u.order={name:'defend',args:[u.id,'BASE'],line};
      }
    }
  }
  function remove(s,f,demolished=false){
    const p=s.players[f.i];
    f.hp=0;
    s.factories.splice(s.factories.indexOf(f),1);
    if(f.online)production.setActive(p,s.tick,p.activeFactories-1);
    if(demolished){
      p.metrics.factoriesDemolished++;
      notice(s,f,'factoryDemolished');
    }else s.players[1-f.i].metrics.factoriesDestroyed++;
    finish(s,f);
  }
  function start(s,i,point){
    const p=s.players[i];
    if(p.funds<rules.cost||!valid(s,i,point,true))return null;
    p.funds-=rules.cost;p.stats.spent+=rules.cost;p.metrics.factorySpent+=rules.cost;
    const maxHp=p.factoryRules.hp;
    // IDs never collide with the positive soldier and tower streams, even after demolition.
    const f={id:-(++p.factorySerial*2+i),i,type:'FACTORY',spec,x:point.x,y:point.y,
      maxHp,hp:maxHp,online:false,work:0,workers:0,ready:0};
    s.factories.push(f);
    notice(s,f,'factoryStarted');
    return f;
  }
  function addTower(s,i,point){
    const site=towers.expand(s,i,point);
    if(!site)return;
    for(const u of s.units){
      const {name,args}=u.order;
      if(u.i!==i||name!=='buildTower'||args[1]!==site.x||args[2]!==site.y)continue;
      u.order={...u.order,name:'rebuild',args:[args[0],site.id]};
      u.ai.site=site;
    }
  }
  // Resolve only surviving, supplied workers after impact. A site is charged
  // once upon arrival. An interrupted build remains an attackable structure.
  function advance(s){
    if(s.bases.some(b=>!b.hp))return;
    for(const f of s.factories)f.workers=0;
    for(const u of s.units){
      if(u.type!=='ENGINEER'||!Object.hasOwn(commands,u.order.name)||u.ai.home||u.ai.request||!u.ammo)continue;
      const point=target(s,u.i,u.order);
      if(!point){u.order={name:'defend',args:[u.id,'BASE'],line:u.order.line};continue;}
      if(!towers.inReach(s,u,point))continue;
      if(u.order.name==='demolishFactory'){remove(s,point,true);continue;}
      if(u.order.name==='buildTower'){addTower(s,u.i,point);continue;}
      const f=point.type?point:start(s,u.i,point);
      if(!f||f.workers>=rules.maxWorkers)continue;
      f.workers++;
      if(s.tick%period===0)s.events.push({kind:'build',type:u.type,id:u.id,i:u.i,to:f.id,
        point:{x:u.x,y:u.y},end:{x:f.x,y:f.y}});
    }
    for(const f of s.factories){
      if(f.online||!f.workers)continue;
      f.work=Math.min(required,f.work+f.workers);
      if(f.work<required)continue;
      const p=s.players[f.i];
      f.online=true;f.workers=0;p.metrics.factoriesBuilt++;
      production.setActive(p,s.tick,p.activeFactories+1);
      notice(s,f,'factoryOnline');
      finish(s,f);
    }
  }
  return {commands,queries,rules,target,query,snapshot,advance,remove};
})();
if(typeof module!=='undefined')module.exports=FieldIndustry;
