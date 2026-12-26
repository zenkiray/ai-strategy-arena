// Production, tactical orders and observation for the RTS programming arena.
const BattleOps=(()=>{
  const decision=typeof DecisionRuntime==='undefined'?require('./decision.js'):DecisionRuntime;
  const recon=typeof Recon==='undefined'?require('./recon.js'):Recon;
  const industry=typeof FieldIndustry==='undefined'?require('./industry.js'):FieldIndustry;
  const State=typeof CommandState==='undefined'?require('./command-state.js'):CommandState;
  const construction=typeof TowerConstruction==='undefined'?require('./construction.js'):TowerConstruction;
  const plans=()=>typeof ProductionPlan==='undefined'?require('./production-plan.js'):ProductionPlan;
  const factory=typeof UnitFactory==='undefined'?require('./factory.js'):UnitFactory;
  const lanes=['TOP','MID','BOTTOM'],hz=30,period=6;
  const limit=120,budget=1500,maxLimit=200,maxBudget=2500;
  const book=Object.freeze(Object.assign(Object.create(null),{
    GUNNER:Object.freeze({type:'GUNNER',model:'GUNNER',get name(){return '机枪兵';},cost:11,hp:160,armor:0,damage:4,range:164,vision:212,
      pace:39,radius:5,reload:.8,burst:6,burstGap:2,velocity:810,traverse:480,muzzle:7,ammo:48,buildTicks:24}),
    SUPPLY:Object.freeze({type:'SUPPLY',model:'SUPPLY',get name(){return '补给兵';},cost:16,hp:130,armor:0,damage:7,range:76,vision:152,
      pace:55,radius:5,reload:1,velocity:720,traverse:420,muzzle:6,ammo:12,cargo:144,buildTicks:36}),
    SCOUT:Object.freeze({type:'SCOUT',model:'SCOUT',get name(){return '侦察兵';},cost:18,hp:100,armor:0,damage:7,range:76,vision:240,
      pace:65,radius:5,reload:1,velocity:720,traverse:480,muzzle:6,ammo:12,buildTicks:48}),
    ENGINEER:Object.freeze({type:'ENGINEER',model:'ENGINEER',get name(){return '工兵';},cost:24,hp:140,armor:0,damage:7,range:76,vision:152,
      pace:48,radius:5,reload:1,velocity:720,traverse:420,muzzle:6,ammo:12,buildTicks:48,rebuildRange:construction.range,rebuildCost:construction.cost,rebuildTime:construction.seconds})
  }));
  const tower=Object.freeze({type:'FORT',get name(){return '机枪塔';},hp:1440,armor:0,damage:8,range:220,vision:235,
    radius:15,reload:.6,burst:8,burstGap:2,velocity:810,traverse:360,muzzle:19,ammo:120,reloadTicks:4*hz});
  const models=Object.keys(book);
  function opening(large){
    return lanes.flatMap((lane,j)=>[
      {type:'GUNNER',lane,count:large?58:35},
      {type:'SUPPLY',lane,count:large?(j===1?6:7):4},
      {type:'SCOUT',lane,count:large?2:1}
    ]);
  }
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const point=(x,y)=>({x,y});
  const bad=(line,msg)=>{throw Object.assign(Error(msg),{line});};
  const bounded=(v,a,b)=>Math.max(a,Math.min(b,v));
  function provider(decide,timeout=10){
    if(typeof decide!=='function'||!Number.isFinite(timeout)||timeout<=0)throw Error('Invalid decision provider');
    return Commander.program({provider:decide,timeout,book});
  }
  function compile(source){
    const program=Commander.compile(source);
    program.book=book;
    // No script is run against an opponent during preflight.
    const map=Geo.battlefield(729);
    try{
      for(const n of [limit,maxLimit])for(const side of [0,1]){
        const rule=rules(map.seed,n);
        const start=decision.setup(program,map,rule,side);
        roster(start,rule);
      }
    }catch(err){err.line??=1;throw err;}
    return program;
  }
  function roster(program,rule,side=0,map){
    const custom=program.roster??program.opening?.roster??decision.setup(program,
      map??Geo.battlefield(rule.seed),rule,side).roster;
    const rows=[];
    let total=0,cost=0,adaptive=false;
    for(const row of custom.length?custom:opening(rule.limit===maxLimit)){
      const dynamic=typeof row.count==='function';
      const count=dynamic?row.count(rule.limit):row.count;
      if(!Number.isInteger(count)||count<0)bad(row.line,'开局人数必须是非负整数');
      if(dynamic)adaptive=true;
      if(count===0)continue;
      rows.push({...row,count});
      total+=count;
      cost+=count*book[row.type].cost;
      if(total>maxLimit)bad(row.line,'开局部队超出上限 '+maxLimit);
    }
    // Expand only fixed full armies. Respect a formula or an intentionally smaller reserve.
    const target=!adaptive&&total===limit?rule.limit:Math.min(total,rule.limit);
    if(total===target&&cost<=rule.budget)return {groups:rows,total,cost};
    const scale=Math.min(target/total,rule.budget/cost);
    const groups=rows.map(row=>({...row,count:Math.floor(row.count*scale)}));
    let used=groups.reduce((n,row)=>n+row.count,0);
    let spent=groups.reduce((n,row)=>n+row.count*book[row.type].cost,0);
    // Largest remainders first, ties in declaration order. Check the price of each seat.
    const order=rows.map((row,i)=>({i,remainder:row.count*scale-groups[i].count}));
    order.sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
    for(const {i,remainder} of order){
      if(used>=Math.round(total*scale)||remainder<=0)break;
      const price=book[groups[i].type].cost;
      if(spent+price>rule.budget)continue;
      groups[i].count++;
      used++;
      spent+=price;
    }
    return {groups:groups.filter(row=>row.count),total:used,cost:spent,adjusted:true};
  }
  function rules(seed,unitLimit=limit){
    if(unitLimit!==limit&&unitLimit!==maxLimit)throw Error('无效的每方人数上限');
    const rule=RTS.rules(seed);
    // One post covers even the most expensive continuous production mix.
    // Use actual rounded training ticks, including accelerated mobilization.
    const peak=Math.max(...Object.values(book).map(spec=>spec.cost*hz/factory.duration({rule},spec)));
    const standard=rule.mod===2?12:9;
    rule.seed=seed;rule.maxSpendPerSecond=peak;
    rule.income=standard+(rule.mod===1?2:0);
    rule.postIncome=Math.floor(peak)+1-standard;
    rule.limit=unitLimit;rule.budget=unitLimit===maxLimit?maxBudget:budget;
    rule.effect='每秒收入 '+rule.income+'，每个据点额外提供 '+rule.postIncome+' 资金/秒。据点不补弹。增援依次训练'+(rule.mod===2?'，快速动员工期乘 2/3':'')+'。';
    return rule;
  }
  const price=factory.duration;
  function config(s,i,name){
    const t=s.programs[i].book[name];
    if(!t)return null;
    const baseTime=price(s,t)/hz;
    const costPerSecond=factory.throughput(s.players[i],t.cost/baseTime);
    return {...t,name:t.type,buildTime:t.cost/costPerSecond,costPerSecond,reloadTime:t.reload};
  }
  // Snapshot rates are credits per second. Prepaid orders are already absent
  // from funds. Training runway is a separate quantity from cash runway.
  function economy(s,p,{income,posts,funds},queue){
    const {income:baseIncome,postIncome:perPost}=s.rule;
    const maxSpendPerSecond=factory.throughput(p,s.rule.maxSpendPerSecond);
    const balancePerSecond=income-maxSpendPerSecond;
    return {
      baseIncome,perPost,postIncome:perPost*posts,income,
      incomeAfterLoss:income-(posts?perPost:0),maxSpendPerSecond,balancePerSecond,
      canSustain:balancePerSecond>=0,reserveSeconds:balancePerSecond<0?funds/-balancePerSecond:null,
      queueSeconds:queue.reduce((sum,q)=>sum+q.remaining,0),
      earned:p.stats.income,postEarned:p.stats.postIncome,rebuildSpent:p.metrics.rebuildCost,factorySpent:p.metrics.factorySpent
    };
  }
  // Separate ID streams prevent inferring hidden production from allied IDs.
  function allocateId(s,i){
    const serial=s.players[i].serial++;
    // Later waves get fresh IDs outside the fixed building range.
    return serial<4096?3+i+2*((serial*547+s.map.seed)%4096):20000+(serial-4096)*2+i;
  }
  function init(s){
    s.factories=[];s.forts=[];s.intel=[new Set(),new Set()];s.profile=new Map();
    s.players.forEach((p,i)=>{
      Object.assign(p.stats,{damageReceived:0,damageDealt:0,structureDamage:0,enemyRebuiltHP:0});
      Object.assign(p,{observer:new recon.Observer(),bus:s.programs[i].createBus(),commandState:new State(models),serial:0,memory:Object.create(null),queue:[],lastOrderId:0,contacts:new Map(),inbox:[],random:s.map.seed+12481,phase:'',
        factorySerial:0,activeFactories:0,fullIncome:s.rule.income+3*s.rule.postIncome,
        factoryRules:Object.freeze({...industry.rules,hp:s.rule.limit>limit?3000:1800}),
        groups:new Set(),metrics:{factorySpent:0,factoriesBuilt:0,factoriesDestroyed:0,factoriesDemolished:0,coverUses:0,facilities:0,towerLoads:0,deliveries:0,supplyRuns:0,flanks:0,depotLoads:0,gunnerLoads:0,pistolLoads:0,
          steps:0,maxSteps:0,decisions:0,orders:0,supplies:0,production:0,refunds:0,cancelled:0,rebuildCost:0,towersRebuilt:0}});
      const b=s.bases[i],scale=s.rule.limit>limit?5/3:1;
      b.hp=b.maxHp=Math.round(3150*scale);
      b.spec={type:'BASE',name:'基地',hp:b.hp,radius:48,armor:1,vision:300,damage:0,range:0,reload:0};
      construction.init(s,i,tower,scale);
      p.decisions=s.programs[i].createScheduler?.(s,i)??new decision.Scheduler(s,i);
      p.tape=[];p.history=[];p.cursor=0;

    });
  }
  // Visibility is shared by ALL scripts including legacy orders and automatic
  // target selection. Observe at the same instant for both sides.
  function refresh(s){
    s.identities=new Map();
    const army=[[],[]];
    for(const u of [...s.units,...s.forts,...s.factories,...s.bases]){
      army[u.i].push(u);s.identities.set(u.id,u);
    }
    s.sides=army;
  }
  function observe(s){
    refresh(s);
    const army=s.sides;
    for(const i of [0,1]){
      const observer=s.players[i].observer,seen=s.intel[i];
      seen.clear();
      observer.sample(s,army[i]);
      for(const u of army[1-i])if(observer.sees(u))seen.add(u.id);
    }
  }
  function unit(s,u,i){
    const a=u.spec;
    return {id:u.id,type:u.type,model:u.model||u.type,x:u.x,y:u.y,vx:(u.dx||0)*hz,vy:(u.dy||0)*hz,
      ...(u.type==='BASE'?{protected:u.protected}:{}),
      ...(u.type==='FORT'?{reloadLeft:Math.max(0,(u.reloadAt-s.tick)/hz),reloading:!!u.reloadAt}:{}),
      ...(u.i===i&&u.lane?{group:u.group||'',stance:u.stance,coverMode:u.coverMode||'AUTO',coverPoint:u.ai.hide?point(u.dest.x,u.dest.y):null,action:u.action,mission:u.order.name,missionTarget:u.order.args[1]??null,missionY:u.order.args[2]??null,returning:!!u.ai.home,supportGroup:u.ai.support?.target||'',supplyOrder:u.ai.request?.name||'',supplyId:u.ai.client||u.ai.courier||0,rebuildId:u.ai.site?.destroyed?u.ai.site.id:0}:{}),
      lane:u.lane||'MID',hp:u.hp,maxHp:u.maxHp,speed:a.pace||0,armor:a.armor,damage:a.damage,
      vision:a.vision,range:a.range,minRange:a.minRange||0,reloadTime:a.reload,cooldown:Math.max(0,(u.ready-s.tick)/hz),
      ammo:u.ammo??-1,maxAmmo:a.ammo??-1,cargo:u.cargo||0,maxCargo:a.cargo||0,direction:u.angle,aim:u.aim,fireMode:u.fireMode||'AUTO',
      targetId:u.lock&&u.lock.hp>0&&(u.lock.i===i||s.intel[i].has(u.lock.id))?u.lock.id:0};
  }
  function snapshot(s,i,basic){
    const p=s.players[i],allies=s.sides[i],seen=s.intel[i];
    const myUnits=[],enemies=[];
    for(const u of allies)if(u.lane)myUnits.push(unit(s,u,i));
    for(const u of s.sides[1-i])if(u.lane&&seen.has(u.id)){
      const a=unit(s,u,i);enemies.push(a);
      p.contacts.set(u.id,{id:u.id,type:u.type,x:u.x,y:u.y,vx:a.vx,vy:a.vy,hp:u.hp,time:basic.time});
    }
    const contacts=[];
    for(const [id,v] of p.contacts){
      if(basic.time-v.time>12)p.contacts.delete(id);
      else if(!seen.has(id))contacts.push({...v});
    }
    const objectives=s.posts.map(b=>({x:b.x,y:b.y,lane:b.lane,owner:b.owner===-1?0:b.owner===i?1:-1,
      progress:b.progress,capturer:b.capturer===-1?0:b.capturer===i?1:-1}));
    const base=s.bases[1-i],visible=seen.has(base.id);
    const enemyBase=visible?{...unit(s,base,i),visible}:{id:base.id,type:'BASE',x:base.x,y:base.y,maxHp:base.maxHp,protected:false,hp:null,visible};
    const env={...basic,seed:s.map.seed,tick:s.tick,side:i,unitLimit:s.rule.limit,
      ...factory.snapshot(p,s.tick),events:p.inbox,contacts,objectives,
      terrain:s.terrain,home:unit(s,s.bases[i],i),enemyBase,enemyBaseHP:enemyBase.hp,
      factoryRules:p.factoryRules,myFactories:s.factories.filter(f=>f.i===i).map(industry.snapshot),
      enemyFactories:s.factories.filter(f=>f.i!==i&&seen.has(f.id)).map(industry.snapshot),
      towerRules:construction.rules,myTowerSites:p.sites.map(construction.snapshot),
      myTowers:s.forts.filter(f=>f.i===i).map(f=>unit(s,f,i)),enemyTowers:s.forts.filter(f=>f.i!==i&&seen.has(f.id)).map(f=>unit(s,f,i)),
      myUnits,enemies,memory:p.memory};
    env.productionPlan=p.productionPlan?plans().snapshot(p,s.tick,hz):null;
    p.observer.remember(env);
    env.confirmedLost=p.observer.confirmed;
    env.observedDamage=p.stats.structureDamage;
    env.recon=p.observer.reports(env);
    env.economy=economy(s,p,basic,env.queue);
    env.factory.ready=!env.factory.busy&&env.capacity>0&&env.funds>=book.GUNNER.cost;
    p.inbox=[];
    return env;
  }
  function query(s,i,e){
    const list=[...e.myUnits,...e.enemies,...e.myTowers,...e.enemyTowers,...e.myFactories,...e.enemyFactories,e.home,e.enemyBase];
    const ids=new Map(list.map(v=>[v.id,v]));
    const intel=Commander.field.reader(s.map,e,s.players[i].bus.history);
    return (name,a,l,c)=>{
      if(name==='getStrategicReport')return s.players[i].bus.command.read(a,l,c);
      if(Object.hasOwn(Commander.field.api,name))return intel(name,a,l,c);
      const [x,y,z,w]=a;
      const pos=v=>{if(!v||!Number.isFinite(v.x)||!Number.isFinite(v.y)||Math.abs(v.x)>100000||Math.abs(v.y)>100000)bad(l,'需要带 x,y 的对象');return v;};
      if(name==='reconAt'){
        if(!Number.isFinite(x)||!Number.isFinite(y))bad(l,'坐标必须是有限数值');
        const observer=s.players[i].observer,q=point(x,y);
        c.charge(100+observer.sensors.length,l);
        return {visible:observer.sees(q),scouted:observer.sees(q,observer.scouts),
          trailSeconds:Math.max(0,observer.expires(q)-s.tick)/hz};
      }
      if(name==='getCommandState'){
        c.charge(120+e.myUnits.length*2+s.players[i].groups.size*4,l);
        return s.players[i].commandState.read(e,Commander.sensors);
      }
      if(Object.hasOwn(industry.queries,name)){
        c.charge(name==='findFactorySite'?3000:60,l);
        return industry.query(s,i,name,a);
      }
      if(name==='canPlaceTower'){
        c.charge(50,l);
        return construction.canPlace(s,i,x,point(y,z));
      }
      if(name==='findTowerSite'){
        c.charge(2500,l);
        return construction.find(s,i,x,a.length===3?point(y,z):null);
      }
      if(name==='findCover'){
        const id=v=>v&&typeof v==='object'?v.id:v;
        const from=ids.get(id(x)),threat=ids.get(id(y)),radius=z===undefined?96:z;
        if(!Number.isFinite(radius)||radius<=0||radius>160)bad(l,'掩体搜索距离应大于 0 且不超过 160');
        c.charge(3000,l);
        if(!e.myUnits.includes(from)||!e.enemies.includes(threat)&&!e.enemyTowers.includes(threat))return null;
        return UnitAI.findCover(s.map,from,threat,radius,i);
      }
      if(name==='random'){
        const p=s.players[i];p.random=(Math.imul(p.random,1664525)+1013904223)>>>0;return p.random/4294967296;
      }
      if(name==='quote'){if(typeof x!=='string'||!s.programs[i].book[x])bad(l,'仅支持 GUNNER、SUPPLY、ENGINEER 和 SCOUT');return config(s,i,x);}
      if(name==='group'){
        if(typeof x!=='string'||!x.trim())bad(l,'group 需要组名');
        c.charge(e.myUnits.length,l);
        return e.myUnits.filter(u=>u.group===x);
      }
      if(name==='byId')return ids.get(x)||null;
      if(name==='distance')return dist(pos(x),pos(y));
      if(name==='nearest'){
        if(!Array.isArray(y))bad(l,'nearest 第二项必须是数组');
        c.charge(y.length*2,l);let best=null,d=Infinity;
        for(const obj of y){const r=dist(pos(x),pos(obj));if(r<d){best=obj;d=r;}}
        return best;
      }
      if(!a.every(v=>Number.isFinite(v)&&Math.abs(v)<100000))bad(l,'坐标必须是有限数值');
      c.charge(name==='nextStep'?300:12,l);
      if(name==='clearLine')return Geo.clear(s.map,point(x,y),point(z,w));
      if(!i)return {...Geo.next(s.map,point(x,y),point(z,w))};
      const q=Geo.next(s.map,point(1440-x,y),point(1440-z,w));
      return point(1440-q.x,q.y);
    };
  }
  function prepare(programs,map,rule){
    return Promise.all(programs.map((program,i)=>decision.prepare(program,map,rule,i)));
  }
  function deploy(s,i){
    const program=s.programs[i],p=s.players[i];
    let start=program.opening;
    if(program.provider&&!start)throw Error('Use RTS.createAsync for providers');
    // Resolve both armies before spawning. No match-specific data on a reusable script.
    try{
      start??=program.roster?{roster:program.roster}:decision.setup(program,s.map,s.rule,i);
      const plan=roster(start,s.rule);
      if(start.layout&&!construction.layout(s,i,start.layout))throw Error('INVALID_LAYOUT');
      p.opening=start;
      if(start.error)p.setupError=start.error;
      return plan;
    }catch(err){
      p.setupError=err.message;p.opening={roster:[]};
      return roster(p.opening,s.rule);
    }
  }
  function plan(s,i,base,endResult){
    const p=s.players[i],end=endResult!==undefined;
    p.commandState.begin(s.tick,s.sides[i]);
    const e=p.observation=snapshot(s,i,base);
    p.commandState.observe(e,p.groups);
    if(p.playback)return [];
    p.bus.prepare(p,e,endResult);
    p.decisions.collect(s,i,e,query(s,i,e),end);
    return p.decisions.take(s.tick);
  }
  function ready(s){
    return s.players.some(p=>p.playback?p.playback[p.cursor]?.tick===s.tick:
      p.decisions.completed.length||[...p.decisions.pending.values()].some(j=>j.deadline<=s.tick));
  }
  function commit(s,i,packets){
    const p=s.players[i];
    p.bus.now=s.tick;
    if(p.playback){
      while(p.playback[p.cursor]?.tick===s.tick){
        const o=p.playback[p.cursor++];
        if(o.name==='setMemory')p.memory[o.args[0]]=o.args[1];
        else if(o.name==='deleteMemory')delete p.memory[o.args[0]];
        else if(['note','setCommandGoal','cancelCommandGoal'].includes(o.name)){
          p.bus.feed.message(0,o.name,o.args);p.bus.feed.commit(s.tick);
        }else orders(s,i,[{...o,args:o.args.slice(),version:o.source.origin,
          eligible:o.members?u=>o.members.includes(u.id):undefined}]);
      }
    }else{
      for(const packet of packets??p.decisions.take(s.tick)){
        p.decisions.apply(s,i,packet,list=>orders(s,i,list));
      }
    }
    if(p.productionPlan&&!s.done&&s.tick%period===0)plans().fill(s,i,factory);
    p.commandState.apply(s.tick,s.sides[i].filter(u=>u.lane));
  }
  function orders(s,i,commands){
    const p=s.players[i],ownUnits=s.sides[i].filter(u=>u.lane),book=s.programs[i].book;
    const lookup=id=>{const u=s.identities.get(id);return u?.i===i&&u.lane?u:null;};
    const validModel=t=>typeof t==='string'&&book[t];
    // Each channel competes separately. Priority normally lasts one decision.
    // A lease can protect a mission longer, or let a temporary order expire.
    const winners=new Map(),previousTasks=new Map();
    function accept(u,channel,o){
      const ranks=u.ranks??=Object.create(null);
      const prior=ranks[channel],a=o.args[0],stamp=o.source.origin;
      const level=o.rank??(typeof a==='number'?60:p.groups.has(a)?40:20);
      const key=u.id+'-'+channel;
      if(o.version!==undefined&&prior&&prior.stamp>stamp){o.stale=true;return false;}
      if(prior&&(prior.until>s.tick&&level<prior.level||stamp<prior.stamp&&level<=prior.level))return false;
      if(channel==='task'&&o.name==='rebuild'&&o.args.length===4&&!previousTasks.has(u)){
        previousTasks.set(u,{order:u.order,decision:u.decision,rank:prior});
      }
      ranks[channel]={level,stamp,until:s.tick+(o.lease||period)};
      if(channel==='task'||channel==='supply'){
        const source=o.source,info=source.data;
        // Snapshot only the winning order, not the full event or player data.
        const decision=o.decision??={line:o.line,at:s.tick/hz,rank:level,kind:info.kind,chain:source.chain.id,
          subject:info.name||info.group||info.lane||'',note:source.note||'',
          target:typeof a==='number'?'单兵':p.groups.has(a)?a:a==='ALL'?'全军':book[a]?.name||'编队'};
        if(channel==='supply')u.ai.request={name:o.name,decision};
        else u.decision=decision;
      }
      (o.affected??=[]).push(u.id);
      winners.set(key,o);
      return true;
    }
    const counts=new Map(),accepted=new Set();
    let build=false,tagged=false;
    for(const order of commands){
      const {name,args,line}=order,[a,b,c]=args;
      const error=()=>bad(line,'检查 '+name+' 的单位、兵种或参数');
      if(Object.hasOwn(State.commands,name)){
        if(p.commandState.order(p,order,s.tick))accepted.add(order);
        continue;
      }
      if(name==='setTowerLayout'){
        const ok=order.source.data.kind==='onMatchStarted'&&construction.layout(s,i,a);
        if(ok)accepted.add(order);
        p.bus.trace(order.source,ok?'setTowerLayout':'setTowerLayout rejected',line);
        continue;
      }
      if(name==='phase'){
        if(typeof a!=='string'||a.length>32)error();
        if(tagged)continue;tagged=true;
        if(p.phase!==a){accepted.add(order);p.bus.phaseChanged(order.source,a);p.phase=a;s.events.push({kind:'phase',i,label:a,line});}continue;
      }
      if(name==='setProductionPlan'||name==='cancelProductionPlan'){
        if(plans().apply(p,s.tick,order,hz))accepted.add(order);
        continue;
      }
      if(name==='cancelProduction'){
        if(!Number.isInteger(a))error();
        if(factory.cancel(p,s.tick,a))counts.set(order,1);
        continue;
      }
      if(name==='deploy'||name==='produce'){
        if(!validModel(a)||!lanes.includes(b))error();
        if(!build&&factory.enqueue(s,p,ownUnits.length,book[a],b,line)){
          p.line=line;counts.set(order,1);build=true;
        }
        continue;
      }
      // Membership is per player and applied in source order. A soldier has
      // at most one group. A member's standing mission survives regrouping.
      if(['createGroup','setGroup','joinGroup','disbandGroup','leaveGroup'].includes(name)){
        const move=(u,value)=>{
          if(u&&u.group!==value){
            accepted.add(order);
            (order.changed??=[]).push({id:u.id,from:u.group||'',to:value});
            u.group=value;u.formation=null;
          }
        };
        if(name==='leaveGroup'){
          if(!Number.isInteger(a))error();
          move(lookup(a),'');continue;
        }
        if(typeof a!=='string'||!a.trim()||a!==a.trim()||a.length>24||Commander.constants.includes(a))
          bad(line,'组名须为 1–24 个字符，不能有首尾空格或使用常量名');
        if(name==='disbandGroup'){
          for(const u of ownUnits)if(u.group===a)move(u,'');
          if(p.groups.has(a))accepted.add(order);
          p.groups.delete(a);p.bus.disband(a);p.commandState.disband(a);continue;
        }
        if(!p.groups.has(a)&&p.groups.size>=s.rule.limit)bad(line,'分组数量不能超过人数上限');
        if(name==='joinGroup'&&!lookup(b))continue;
        if(!p.groups.has(a))accepted.add(order);
        p.groups.add(a);
        if(name==='joinGroup'){
          if(!Number.isInteger(b))error();
          move(lookup(b),a);
        }else if(name==='setGroup'){
          const ids=new Set(b);
          for(const u of ownUnits){
            if(ids.has(u.id))move(u,a);
            else if(u.group===a)move(u,'');
          }
        }else{
          const type=args.length>2?c:'ALL',lane=args[3];
          if(!Number.isInteger(b)||b<0||b>maxLimit||type!=='ALL'&&!validModel(type)||args.length>3&&!lanes.includes(lane))error();
          const match=u=>(type==='ALL'?u.type!=='SCOUT':u.type===type)&&(!lane||u.lane===lane);
          let needed=b;
          for(const u of ownUnits)if(u.group===a){
            if(needed&&match(u))needed--;
            else move(u,'');
          }
          for(const u of ownUnits)if(needed&&!u.group&&match(u)&&(!order.eligible||order.eligible(u))){move(u,a);needed--;}
        }
        continue;
      }
      let selected;
      if(Number.isInteger(a))selected=[lookup(a)].filter(Boolean);
      else if(name==='setFormation'&&Array.isArray(a))selected=[...new Set(a)].map(lookup).filter(Boolean);
      else if(a==='ALL')selected=ownUnits.filter(u=>u.type!=='SCOUT'||name==='autoScout');
      else if(validModel(a))selected=ownUnits.filter(u=>u.type===a);
      else if(p.groups.has(a))selected=ownUnits.filter(u=>u.group===a);
      else error();
      if(order.targets)selected=selected.filter(u=>order.targets.includes(u.id));
      if(order.eligible){selected=selected.filter(order.eligible);delete order.eligible;}
      if(name==='autoScout')selected=selected.filter(u=>u.type==='SCOUT');
      // Logistics temporarily overrides movement without replacing the mission.
      if(name==='resupply'||name==='returnToBase'){
        for(const u of selected){
          if(name==='resupply'&&u.ammo===u.spec.ammo&&(!u.spec.cargo||u.cargo===u.spec.cargo))continue;
          accept(u,'supply',order);
        }
        continue;
      }
      if(Object.hasOwn(industry.commands,name)){
        selected=selected.filter(u=>u.type==='ENGINEER');
        if(!selected.length){order.rejection='NO_ELIGIBLE_ENGINEER';continue;}
        if(name==='demolishFactory'?!Number.isInteger(b):![b,c].every(Number.isFinite))error();
        if(!industry.target(s,i,order)){
          if(name==='buildTower')order.rejection=p.sites.length>=construction.rules.maxTowers?'TOWER_LIMIT':'INVALID_TOWER_SITE';
          if(name==='buildFactory')order.rejection=s.factories.filter(f=>f.i===i).length>=industry.rules.maxFactories?'FACTORY_LIMIT':'INVALID_FACTORY_SITE';
          if(name==='demolishFactory')order.rejection='FACTORY_UNAVAILABLE';
          p.bus.trace(order.source,name+' rejected',line);
          continue;
        }
      }
      if(name==='rebuild'){
        selected=selected.filter(u=>u.type==='ENGINEER');
        if(!selected.length){order.rejection='NO_ELIGIBLE_ENGINEER';continue;}
        if(args.length===4||args.length===2&&b!=='AUTO'){
          if(!Number.isInteger(b))error();
          const site=p.sites.find(v=>v.id===b&&v.destroyed);
          if(!site){order.rejection='TOWER_UNAVAILABLE';continue;}
          if(args.length===4){
            const pos=point(c,args[3]);
            if((site.x!==pos.x||site.y!==pos.y)&&!construction.canPlace(s,i,b,pos)){
              order.rejection='INVALID_TOWER_SITE';
              p.bus.trace(order.source,'rebuild rejected #'+b,line);
              continue;
            }
          }
        }
      }
      if(name==='setFormation'){
        if(!['LINE','COLUMN','WEDGE','SPREAD'].includes(b))error();
        selected.forEach((u,j)=>{if(accept(u,'formation',order))u.formation={shape:b,j,n:selected.length};});
        continue;
      }
      if(name==='setStance'||name==='attack'||name==='defend'){
        if(args.length===3&&!lanes.includes(c))error();
        if(c)selected=selected.filter(u=>u.lane===c);
        if(name==='setStance'){
          if(!UnitAI.stances.includes(b))error();
          for(const u of selected)if(accept(u,'stance',order))u.stance=b;
          continue;
        }
        if(![...lanes,'BASE','ENEMY'].includes(b))error();
      }
      if(name==='setCover'){
        if(!['AUTO','PREFER','OFF'].includes(b))error();
        for(const u of selected)if(accept(u,'cover',order)&&u.coverMode!==b){
          u.coverMode=b;u.ai.hide=null;u.ai.retry=0;u.waypoint=null;
        }
        continue;
      }
      if(name==='setFireMode'){
        if(!['HOLD','AUTO','RETURN_FIRE'].includes(b))error();
        for(const u of selected)if(accept(u,'fire',order))u.fireMode=b;
        continue;
      }
      let v;
      if(name==='attackUnit'||name==='follow'){
        if(!Number.isInteger(b))error();
        v=s.identities.get(b);
        if(!v||(name==='attackUnit'?v.i===i||!s.intel[i].has(b):v.i!==i))continue;
      }
      if(name==='moveTo'||name==='advance'){
        if(![b,c].every(Number.isFinite))error();
        order.args=[a,bounded(b,65,1375),bounded(c,82,728)];
      }
      for(const u of selected)if(v!==u&&accept(u,'task',order)){
        u.order=name==='holdPosition'?{...order,at:point(u.x,u.y)}:order;
      }
    }

    for(const o of winners.values())counts.set(o,(counts.get(o)||0)+1);
    // Only winning tasks may reserve a site. Recheck spacing against other
    // orders accepted in this decision and lock one destination per slot.
    const reserved=new Set();
    for(const o of commands){
      if(o.name!=='rebuild'||!counts.has(o)||o.args.length!==4)continue;
      const [,id,x,y]=o.args,site=p.sites.find(v=>v.id===id);
      if(site.x===x&&site.y===y||!reserved.has(id)&&construction.canPlace(s,i,id,{x,y})){
        Object.assign(site,{x,y,planned:true});
        reserved.add(id);
      }else{
        // A rejected placement must not spend funds on the old coordinates.
        for(const [u,prev] of previousTasks)if(u.order===o){
          u.order=prev.order;u.decision=prev.decision;u.ranks.task=prev.rank;
        }
        counts.delete(o);
        p.bus.trace(o.source,'rebuild location conflict #'+id,o.line);
      }
    }
    p.bus.feed.commit(s.tick,commands,counts,accepted);
    for(const [o,count] of counts)p.bus.trace(o.source,o.name+'('+o.args.map(a=>Array.isArray(a)?'名单':a).join(', ')+') × '+count,o.line);
    const o=commands[0];
    if(!o)return {count:0};
    const count=counts.get(o)||(accepted.has(o)?1:0);
    if(count)p.line=o.line;
    return {count,targets:o.affected};
  }
  function assign(s,u){
    const {name,args,at}=u.order,[,b,c]=args,d=u.dest,ally=s.bases[u.i],v=s.identities.get(b);
    u.focus=null;
    if(name==='autoScout'){d.x=u.x;d.y=u.y;}
    else if(u.ai.support){
      const {x,y}=u.ai.support;
      d.x=x;d.y=y;
    }else if(Object.hasOwn(industry.commands,name)){
      const point=industry.target(s,u.i,u.order)||u;
      d.x=point.x;d.y=point.y;
    }else if(name==='rebuild'){
      // Stay close to home while waiting for a ruined site.
      const angle=u.ai.serial*2.4;
      d.x=ally.x+(u.i?-1:1)*Math.cos(angle)*67;
      d.y=ally.y+Math.sin(angle)*67;
    }else if(name==='moveTo'){
      d.x=b;d.y=c;
    }else if(name==='holdPosition')Object.assign(d,at);
    else if(name==='retreatUnit'){
      d.x=ally.x+(u.i?-1:1)*65;d.y=ally.y+(u.slot%5-2)*19;
    }else if(['attackUnit','follow'].includes(name)){
      if(!v||name==='attackUnit'&&!s.intel[u.i].has(b)){
        u.decision={...u.decision,reason:name==='follow'?'跟随目标失效':'攻击目标失联'};
        u.order={name:'holdPosition',args:[u.id],at:point(u.x,u.y),line:u.order.line};
        Object.assign(d,u.order.at);
      }else{
        d.x=v.x;d.y=v.y;
        if(name==='attackUnit'){u.focus=v;u.holdFirePosition=true;}
        else if(dist(u,v)<35)Object.assign(d,point(u.x,u.y));
      }
    }else return false;
    return true;
  }
  function formation(u){
    const f=u.formation;if(u.ai.support||!f||!['moveTo','follow','advance','defend','attack'].includes(u.order.name))return;
    const j=f.j,side=u.i?-1:1;
    const col=f.shape==='COLUMN'?0:f.shape==='WEDGE'?Math.ceil(j/2)*(j%2?1:-1):j%9-Math.min(8,f.n-1)/2;
    const row=f.shape==='COLUMN'?j:f.shape==='WEDGE'?Math.ceil(j/2):Math.floor(j/9);
    const gap=f.shape==='SPREAD'?31:15;
    u.dest.x=bounded(u.dest.x-side*row*gap,65,1375);u.dest.y=bounded(u.dest.y+col*gap,82,728);
  }
  return {refresh,prepare,provider,deploy,ready,commit,tower,allocateId,price,compile,rules,init,observe,plan,orders,factory,construction,industry,production:factory.advance,assign,formation,period,models,book,opening,roster,limit,budget};
})();
if(typeof module!=='undefined')module.exports=BattleOps;
