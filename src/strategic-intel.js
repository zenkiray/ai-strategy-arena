// One player's one-second samples. No enemy economy, orders or unseen soldiers.
const StrategicIntel=(()=>{
  const field=typeof FieldIntel==='undefined'?require('./intel.js'):FieldIntel;
  const maxWindow=60;
  const sumHP=rows=>rows.reduce((n,u)=>n+u.hp,0);
  const ratio=(n,d)=>d?n/d:null;
  const lanes=['TOP','MID','BOTTOM'];
  const laneOf=y=>lanes[field.laneIndex(y)];
  function strength(env,positions){
    const fronts=Object.create(null);
    for(const row of positions){
      fronts[row.lane]={...row,allyPower:0,enemyPower:0,threats:0};
    }
    let allyPower=0,enemyPower=0,besieging=false;
    for(const u of env.myUnits){
      const power=field.power(u)*u.hp/u.maxHp;
      fronts[laneOf(u.y)].allyPower+=power;
      allyPower+=power;
      if(u.type==='GUNNER'&&power>0&&Math.hypot(u.x-env.enemyBase.x,u.y-env.enemyBase.y)<=260&&
         (u.mission==='attack'&&u.missionTarget==='BASE'||u.mission==='attackUnit'&&
          (u.missionTarget===env.enemyBase.id||env.enemyTowers.some(t=>t.id===u.missionTarget))))besieging=true;
    }
    for(const u of env.enemies){
      const power=field.power(u)*u.hp/u.maxHp,row=fronts[laneOf(u.y)];
      row.enemyPower+=power;
      if(Math.abs(u.x-env.home.x)<=360)row.threats++;
      enemyPower+=power;
    }
    return {fronts,allyPower,enemyPower,besieging};
  }
  // Positive distance always means toward the opposing base, on either side.
  function advance(start,end,side){
    if(start==null||end==null)return null;
    return (end-start)*(side?-1:1);
  }
  function capture(env,stats,metrics,positions){
    const towerHP=sumHP(env.enemyTowers),available=env.funds+stats.spent;
    return {
      time:env.time,side:env.side,units:env.units,enemyUnits:env.enemyUnits,
      funds:env.funds,deployReady:env.deployReady,posts:env.posts,owners:env.objectives.map(o=>o.owner).join(','),
      baseHP:env.baseHP,ownTowerHP:sumHP(env.myTowers),ownTowers:env.myTowers.length,
      enemyBaseHP:env.enemyBaseHP,enemyTowerHP:towerHP,enemyTowers:env.enemyTowers.length,
      confirmedTowers:env.confirmedTowers,towerDamage:stats.towerDamage||0,baseDamage:stats.baseDamage||0,
      economicUtilization:ratio(stats.spent,available)??0,supplyPressure:env.gunners?env.lowAmmo/env.gunners:0,
      casualties:stats.initial+stats.built-env.units,reinforcements:stats.built,
      damageDealt:stats.damageDealt,damageReceived:stats.damageReceived,structureDamage:stats.structureDamage,
      ownFactoryCost:metrics.factorySpent??0,activeFactories:env.factory?.activeCount??0,
      enemyFactories:(env.enemyFactories||[]).filter(f=>f.online).length,
      ownRebuildCost:metrics.rebuildCost,enemyRebuiltHP:stats.enemyRebuiltHP??0,production:metrics.production,...strength(env,positions)
    };
  }
  class History{
    constructor(){
      this.samples=[];this.cache=new Map();
      this.lastProgress=0;this.idleSince=0;
    }
    resetIdle(threshold){
      if(!this.latest)return;
      this.idle=this.latest.deployReady&&this.latest.funds>=threshold;
      this.idleSince=this.latest.time;
      this.cache.clear();
    }
    record(env,stats,metrics,config,positions=field.fronts(env)){
      const current=capture(env,stats,metrics,positions),last=this.latest;
      current.siegeSeconds=(last?.siegeSeconds||0)+(last&&current.besieging?1:0);
      const observed=current.confirmedTowers!=null;
      const integrity=current.baseHP+current.ownTowerHP+(observed?
        current.enemyRebuiltHP-current.towerDamage-current.baseDamage:current.enemyBaseHP+current.enemyTowerHP);
      // Repeated damage to a single position only counts after a new low or a tower change.
      if(!last||last.owners!==current.owners||last.ownTowers!==current.ownTowers||
         (observed?last.confirmedTowers!==current.confirmedTowers:last.enemyTowers!==current.enemyTowers)||this.low-integrity>=config.damage){
        this.low=integrity;this.lastProgress=env.time;
      }
      const idle=current.deployReady&&current.funds>=config.idleFunds;
      if(!idle||!this.idle||last.production!==current.production)this.idleSince=env.time;
      this.idle=idle;
      this.latest=current;
      this.samples.push(current);
      if(this.samples.length>maxWindow+1)this.samples.shift();
      this.cache.clear();
    }
    // Compare completed windows using only the observing side's samples.
    trends(){
      const rows=[],now=this.latest;
      for(const seconds of [10,30,60]){
        const before=this.samples.at(-1-seconds);
        if(!before)break;
        const delta=k=>now[k]-before[k];
        rows.push({seconds,fundsDelta:delta('funds'),postsDelta:delta('posts'),baseHPDelta:delta('baseHP'),
          lost:delta('casualties'),reinforced:delta('reinforcements'),structureDamage:delta('structureDamage')});
      }
      return rows;
    }
    report(seconds){
      if(this.cache.has(seconds))return this.cache.get(seconds);
      const now=this.latest,prev=this.samples[Math.max(0,this.samples.length-1-seconds)];
      const diff=key=>now[key]-prev[key],fronts={};
      for(const [lane,row] of Object.entries(now.fronts)){
        const before=prev.fronts[lane];
        fronts[lane]={...row,progress:advance(before.allyX,row.allyX,now.side),
          forceRatio:ratio(row.allyPower,row.enemyPower)};
      }
      const enemyTowerNetDamage=now.confirmedTowers!=null?diff('towerDamage')-diff('enemyRebuiltHP'):prev.enemyTowerHP-now.enemyTowerHP;
      const enemyBaseNetDamage=now.confirmedTowers!=null?diff('baseDamage'):prev.enemyBaseHP-now.enemyBaseHP;
      const report={
        time:now.time,window:diff('time'),stalemateSeconds:now.time-this.lastProgress,
        economicUtilization:now.economicUtilization,funds:now.funds,idleFunds:this.idle?now.funds:0,
        idleSeconds:this.idle?now.time-this.idleSince:0,ownRebuildCost:diff('ownRebuildCost'),
        casualties:diff('casualties'),reinforcements:diff('reinforcements'),units:now.units,enemyUnits:now.enemyUnits,
        attrition:ratio(diff('casualties'),prev.units+diff('reinforcements'))??0,supplyPressure:now.supplyPressure,
        damageDealt:diff('damageDealt'),damageReceived:diff('damageReceived'),structureDamage:diff('structureDamage'),siegeSeconds:diff('siegeSeconds'),
        ownFactoryCost:diff('ownFactoryCost'),activeFactories:now.activeFactories,enemyFactories:now.enemyFactories,
        enemyTowerNetDamage,enemyBaseNetDamage,enemyRebuiltHP:diff('enemyRebuiltHP'),
        forceRatio:ratio(now.allyPower,now.enemyPower),posts:now.posts,fronts
      };
      this.cache.set(seconds,report);
      return report;
    }
  }
  return {History,advance,maxWindow};
})();
if(typeof module!=='undefined')module.exports=StrategicIntel;
