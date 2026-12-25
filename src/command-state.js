// One observer per side. Maintain bounded history at decision time, and
// assemble the public tables only when a strategy actually asks for them.
const CommandState=(()=>{
  const Support=typeof GroupSupport==='undefined'?require('./group-support.js'):GroupSupport;
  const {hz}=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const radius=220;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const fresh=()=>({lastHitAt:null,hitX:null,hitY:null,hits:0,damage:0,losses:0});
  function groupRow(name,history,plan){
    return {name,...history,size:0,gunners:0,carriers:0,engineers:0,scouts:0,hp:0,maxHp:0,ammo:0,maxAmmo:0,cargo:0,
      x:0,y:0,readyIds:[],lowAmmo:0,returning:0,engaged:0,atHome:0,nearbyEnemies:0,
      assistTarget:plan?.target||'',assistUntil:plan?plan.deadline/hz:null,assisting:0,arrived:0};
  }
  function addMember(row,u,plan){
    row.size++;row.x+=u.x;row.y+=u.y;
    row.hp+=u.hp;row.maxHp+=u.maxHp;row.cargo+=u.cargo;
    if(u.type==='GUNNER'){
      row.gunners++;row.ammo+=u.ammo;row.maxAmmo+=u.maxAmmo;
      if(u.ammo<=24)row.lowAmmo++;
    }else if(u.type==='SUPPLY')row.carriers++;
    else if(u.type==='ENGINEER')row.engineers++;
    else if(u.type==='SCOUT')row.scouts++;
    if(u.ready)row.readyIds.push(u.id);
    if(u.returning)row.returning++;
    if(u.targetId)row.engaged++;
    if(u.homeDistance<=radius)row.atHome++;
    if(plan&&u.supportGroup===plan.target){
      row.assisting++;
      if(distance(u,plan)<=90)row.arrived++;
    }
  }
  // Collectors run in order on a single public snapshot. They never issue orders.
  function soldiers(table,state){
    const elapsed=tick=>tick==null?0:(table.tick-tick)/hz;
    table.myUnits=table.myUnits.map(u=>{
      const a=state.units.get(u.id);
      return {...u,homeDistance:a.homeDistance,ready:a.ready,lastHitAt:a.lastHitAt,
        homeSeconds:elapsed(a.homeSince),idleHomeSeconds:elapsed(a.idleSince),missionSeconds:elapsed(a.missionSince)};
    });
  }
  function defense(table,{lastHitAt,lastThreatAt}){
    const ids=[],readyIds=[];
    for(const u of table.myUnits)if(u.homeDistance<=radius){
      ids.push(u.id);
      if(u.ready)readyIds.push(u.id);
    }
    table.defense={radius,ids,readyIds,lastHitAt,lastThreatAt,
      safeSeconds:(table.tick-Math.round((lastThreatAt??0)*hz))/hz,
      nearbyEnemies:table.enemies.filter(v=>distance(table.home,v)<300).length};
  }
  function groups(table,state){
    const rows=new Map(),plans=state.support.plans;
    for(const [name,h] of state.history)rows.set(name,groupRow(name,h,plans.get(name)));
    for(const u of table.myUnits)if(rows.has(u.group))addMember(rows.get(u.group),u,plans.get(u.group));
    table.groups=[...rows.values()];
    for(const row of table.groups){
      if(!row.size){row.x=row.y=null;continue;}
      row.x/=row.size;row.y/=row.size;
      for(const v of table.enemies)if(distance(row,v)<=radius)row.nearbyEnemies++;
    }
  }
  const collectors=[soldiers,defense,groups];
  class State {
    static commands=Support.commands;
    constructor(){
      this.support=new Support();
      this.history=new Map();
      this.units=new Map();
      this.lastThreatAt=null;
      this.lastHitAt=null;
    }
    disband(name){
      this.history.delete(name);
      this.support.disband(name);
    }
    begin(tick,units){this.support.expire(tick,units);}
    order(p,order,tick){return this.support.order(p,order,tick);}
    apply(tick,units){this.support.apply(tick,units,this.history);}
    observe(e,names){
      this.table=null;
      for(const name of names)if(!this.history.has(name))this.history.set(name,fresh());
      const hits=new Map();
      for(const v of e.events){
        const h=this.history.get(v.group);
        if(v.kind==='boom'&&h)h.losses++;
        if(v.kind!=='hit')continue;
        hits.set(v.id,v.time);
        if(v.id===e.home.id||e.myTowers.some(t=>t.id===v.id)||distance(e.home,v)<=radius)
          this.lastThreatAt=this.lastHitAt=v.time;
        if(!h)continue;
        h.hits++;h.damage+=v.damage;h.lastHitAt=v.time;h.hitX=v.x;h.hitY=v.y;
      }
      if(e.enemyNearBase)this.lastThreatAt=e.time;
      const current=new Map();
      for(const u of e.myUnits){
        const prev=this.units.get(u.id);
        const homeDistance=distance(u,e.home),atHome=homeDistance<=radius;
        const ready=u.type==='GUNNER'&&u.ammo>24&&!u.returning&&!u.supplyOrder&&!u.supportGroup&&
          u.stance!=='MANUAL'&&!u.targetId&&u.action!=='REFILL'&&u.action!=='LOAD';
        const idle=ready&&atHome&&!e.enemyNearBase&&!hits.has(u.id);
        const same=prev?.mission===u.mission&&prev.target===u.missionTarget&&prev.y===u.missionY;
        current.set(u.id,{homeDistance,ready,mission:u.mission,target:u.missionTarget,y:u.missionY,lastHitAt:hits.get(u.id)??prev?.lastHitAt??null,
          homeSince:atHome?prev?.homeSince??e.tick:null,idleSince:idle?prev?.idleSince??e.tick:null,
          missionSince:same?prev.missionSince:e.tick});
      }
      this.units=current;
    }
    read(e,sensors){
      if(this.table)return this.table;
      // Use the interpreter's allowlist. Never expose internal events or another side's state.
      const table={};
      for(const key of sensors)if(key!=='memory')table[key]=e[key];
      for(const collect of collectors)collect(table,this);
      return this.table=table;
    }
  }
  return State;
})();
if(typeof module!=='undefined')module.exports=CommandState;
