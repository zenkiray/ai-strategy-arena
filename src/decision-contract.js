// Shared wire contract for player scripts, trusted providers, docs and preflight.
// A selector is exactly one of unitId, group, type or (for formations) unitIds.
const DecisionContract=(()=>{
  const actions=Object.create(null);
  function define(names,signature,category='world'){
    for(const name of names.split(' '))actions[name]={category,signature,fields:signature?signature.split(' '):[]};
  }
  define('muster','type lane count','setup');
  define('setTowerLayout','points','setup');
  define('createGroup','group count type? lane?');
  define('setGroup','group unitIds');
  define('joinGroup','group unitId');
  define('leaveGroup','unitId');
  define('disbandGroup cancelAssist','group');
  define('assistGroup','group target seconds? count?');
  define('attack defend','selector target lane?');
  define('setStance','selector stance lane?');
  define('setCover setFireMode','selector mode');
  define('setFormation','selector shape');
  define('follow attackUnit','selector targetId');
  define('autoScout retreat retreatUnit holdPosition resupply returnToBase','selector');
  define('moveTo advance buildTower buildFactory','selector x y');
  define('demolishFactory','selector factoryId');
  define('rebuild','selector towerId? x? y?');
  define('setProductionPlan','planId cycle reserve maxCount duration');
  define('cancelProductionPlan','planId');
  define('produce','type lane');
  define('cancelProduction','orderId');
  define('phase','name');
  define('watchCommand','options','control');
  define('setCommandGoal','name metric target seconds lane?','control');
  define('cancelCommandGoal','','control');
  define('watchGroup','group low recover? loss? ready? radius?','control');
  define('watchFunds','amount','control');
  define('watchArea','name x? y? radius? threshold?','control');
  define('after every at','name seconds','control');
  define('cancel','name','control');
  define('emit','target name data? delay?','control');
  define('note','text','control');
  define('setMemory','key value','memory');
  define('deleteMemory','key','memory');

  const selectors=['unitId','group','type','unitIds'];
  const invalid=code=>{throw Error(code);};
  const validKey=k=>typeof k==='string'&&k.length>0&&k.length<=96&&!['__proto__','constructor','prototype'].includes(k);
  // Bound the expanded representation too. A local object may reference itself.
  function copy(value,limit=8192){
    function walk(v,depth){
      if(depth>16||(limit-=1+(typeof v==='string'?v.length:0))<0)invalid('DATA_LIMIT');
      if(v===null||typeof v==='boolean'||typeof v==='string'||Number.isFinite(v))return v;
      if(typeof v!=='object')invalid('INVALID_DATA');
      if(Array.isArray(v))return v.map(x=>walk(x,depth+1));
      const out=Object.create(null);
      for(const key of Object.keys(v)){
        if(!validKey(key))invalid('INVALID_KEY');
        limit-=key.length;out[key]=walk(v[key],depth+1);
      }
      return out;
    }
    return walk(value,0);
  }
  function parse(input,index){
    if(!input||Array.isArray(input)||typeof input!=='object')invalid('INVALID_COMMAND');
    const item=copy(input),name=item.action;
    if(typeof name!=='string'||!Object.hasOwn(actions,name))invalid('UNKNOWN_ACTION');
    const {category,fields}=actions[name];
    const id=item.id===undefined?String(index):item.id;
    if(!validKey(id)||item.requires!==undefined&&!validKey(item.requires))invalid('INVALID_ID');
    const args=[],allowed=new Set(['id','action','requires','eventId','note']);
    if(item.note!==undefined&&(typeof item.note!=='string'||item.note.length>96))invalid('INVALID_NOTE');
    if(category==='world'){
      allowed.add('priority');allowed.add('lease');
      if(item.priority!==undefined&&(!Number.isInteger(item.priority)||item.priority<0||item.priority>100))invalid('INVALID_PRIORITY');
      if(item.lease!==undefined&&(!Number.isFinite(item.lease)||item.lease<0||item.lease>300))invalid('INVALID_LEASE');
    }
    let omitted=false;
    for(const key of fields){
      let k=key.replace('?','');
      if(k==='selector'){
        const keys=selectors.filter(s=>Object.hasOwn(item,s));
        if(keys.length!==1||keys[0]==='unitIds'&&name!=='setFormation')invalid('INVALID_SELECTOR');
        k=keys[0];
      }
      allowed.add(k);
      if(!Object.hasOwn(item,k)){
        if(!key.endsWith('?'))invalid('MISSING_'+k);
        omitted=true;continue;
      }
      if(omitted)invalid('MISSING_ARGUMENT');
      const v=item[k];
      if(k==='cycle'){
        if(!Array.isArray(v))invalid('INVALID_PLAN');
      }else if(k==='planId'){
        if(!validKey(v))invalid('INVALID_PLAN_ID');
      }else if(k==='unitIds'){
        if(!Array.isArray(v)||v.length>200||!v.every(Number.isSafeInteger))invalid('INVALID_UNITS');
      }else if(['x','y','seconds','delay','radius','threshold','low','recover','loss','ready','amount'].includes(k)&&!Number.isFinite(v))invalid('INVALID_'+k);
      else if(k==='key'&&!validKey(v))invalid('INVALID_KEY');
      else if(k==='type'&&!['GUNNER','SUPPLY','ENGINEER','SCOUT','ALL'].includes(v))invalid('INVALID_TYPE');
      else if(k==='lane'&&!['TOP','MID','BOTTOM'].includes(v))invalid('INVALID_LANE');
      else if(k==='group'&&(typeof v!=='string'||!v.trim()||v.length>24||v!==v.trim()||Commander.constants.includes(v)))invalid('INVALID_GROUP');
      else if((k.endsWith('Id')&&!(k==='towerId'&&v==='AUTO')||k==='count')&&!Number.isSafeInteger(v))invalid('INVALID_'+k);
      else if(!['options','points','unitIds','data','value'].includes(k)&&typeof v!=='string'&&!Number.isFinite(v))invalid('INVALID_'+k);
      args.push(v);
    }
    if(item.eventId!==undefined&&!Number.isSafeInteger(item.eventId))invalid('INVALID_EVENT');
    if(name==='setProductionPlan'||name==='cancelProductionPlan'){
      const plans=typeof ProductionPlan==='undefined'?require('./production-plan.js'):ProductionPlan;
      plans.validate(item);
    }
    if(name==='produce'){
      allowed.add('ifQueueEmpty');
      if(item.ifQueueEmpty!==undefined&&typeof item.ifQueueEmpty!=='boolean')invalid('INVALID_CONDITION');
    }
    if(Object.keys(item).some(k=>!allowed.has(k)))invalid('UNKNOWN_FIELD');
    if(name==='rebuild'&&args.length===3||name==='watchArea'&&[2,3].includes(args.length))invalid('MISSING_ARGUMENT');
    if(name==='createGroup'&&(item.count<0||item.count>200))invalid('INVALID_COUNT');
    return {name,id,category,args,item};
  }
  return {actions,parse,copy,limit:512};
})();
if(typeof module!=='undefined')module.exports=DecisionContract;
