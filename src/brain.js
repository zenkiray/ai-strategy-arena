// Local tactics and logistics. The standing order survives a depot trip.
const UnitAI=(()=>{
  const stateLabels=()=>({MARCH:'执行调动',CAPTURE:'争夺据点',GUARD:'据点布防',ENGAGE:'机枪压制',COVER:'移向掩体',HIDDEN:'隐蔽避火',PEEK:'探身射击',
    FLANK:'寻找射界',SIEGE:'攻击基地',BREACH:'拆除机枪塔',DIRECT:'直接指挥',AMBUSH:'隐蔽待命',ESCORT:'随队补给',
    DELIVER:'前送弹药',REFILL:'接取弹药',RETURN:'回撤取弹',LOAD:'基地装填',PISTOL:'手枪自卫',REBUILD:'重建机枪塔',APPROACH:'前往塔址',WAIT_FUNDS:'等待重建资金',STANDBY:'驻守待建',CONSTRUCT:'施工中',DISMANTLE:'拆除兵工厂',APPROACH_SITE:'前往工地',INDUSTRY:'攻击兵工厂',SCANNING:'自主侦察',EVADE:'隐蔽撤离'});
  const states=stateLabels();
  const actions=Object.keys(states),stances=['BALANCED','ASSAULT','CAUTIOUS','MANUAL'];
  const taskLabels=()=>['待命','进攻 A','进攻 B','进攻 C','攻击基地','追击敌军','防守 A','防守 B','防守 C','守卫基地','拦截敌军','集结','撤退','移动','定点攻击','原地守卫','跟随','撤退','补给','重建','强制回基地','协防','建造兵工厂','拆除兵工厂','增建机枪塔','自主侦察'];
  const tasks=taskLabels();
  function refreshLanguage(){
    Object.assign(states,stateLabels());
    tasks.splice(0,tasks.length,...taskLabels());
  }
  const verbs=['advance','retreat','moveTo','attackUnit','holdPosition','follow','retreatUnit','resupply','rebuild','returnToBase','assistGroup','buildFactory','demolishFactory','buildTower','autoScout'];
  const sq=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  const sign=u=>u.i?-1:1;
  const automatic=u=>u.stance!=='MANUAL'&&(u.ai.support||['attack','defend','advance'].includes(u.order.name));
  // Stable per soldier, independent of script random(), frame rate, and
  // which units happened to act earlier. Zero preserves the reference run.
  function mix(n){
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return (n^(n>>>16))>>>0;
  }
  function variation(seed,side,serial){
    if(!seed)return null;
    const army=mix(seed*2+side);
    const key=mix(army^Math.imul(serial,0x9e3779b1));
    // Permute adjacent opening slots in threes. A complete cycle still
    // contains one of every delay from 0 to 11, with at most two frames of drift.
    const slot=serial*7%12,block=slot-slot%3;
    const shift=mix(army^(Math.floor((serial-1)/12)*4+block/3))%3;
    return {key,phase:key%60,first:block+(slot+shift)%3,
      offsetX:((key>>>8&255)/255-.5)*8,offsetY:((key>>>16&255)/255-.5)*8};
  }
  function task({name,args}){
    if(name==='attack'||name==='defend')return (name==='attack'?1:6)+['TOP','MID','BOTTOM','BASE','ENEMY'].indexOf(args[1]);
    return verbs.indexOf(name)+11;
  }
  function goto(u,x,y){
    u.dest.x=Math.min(1375,Math.max(65,x));u.dest.y=Math.min(728,Math.max(82,y));u.holdFirePosition=false;
  }
  // Keep the commanded formation and precise movement orders intact.
  function destination(s,u,post){
    const {name,args}=u.order,slot=u.slot,side=sign(u);
    const v=!u.formation&&automatic(u)?u.ai.variation:null;
    const dx=v?v.offsetX:0,dy=v?v.offsetY:0;
    if(post&&(name==='defend'||post.owner!==u.i)){
      const n=slot%11;
      goto(u,post.x+side*(31-13*Math.floor(slot/11)+dx),post.y+dy+(n%2?1:-1)*Math.ceil(n/2)*13);
      return true;
    }
    if(name==='advance'&&!u.formation){
      const n=slot%13;
      goto(u,args[1]+side*(dx-13*Math.floor(slot/13)),args[2]+dy+(n%2?1:-1)*Math.ceil(n/2)*13);
      return true;
    }
    return false;
  }
  function picture(s,i){
    const own=s.armies[i],guns=[],pack=[],engineers=[],scouts=[],seen=s.armies[1-i].filter(v=>s.intel[i].has(v.id));
    for(const f of s.forts)if(f.i!==i&&s.intel[i].has(f.id))seen.push(f);
    for(const f of s.factories)if(f.i!==i&&s.intel[i].has(f.id))seen.push(f);
    for(const u of own)(u.type==='SUPPLY'?pack:u.type==='ENGINEER'?engineers:u.type==='SCOUT'?scouts:guns).push(u);
    const reserved=own.filter(u=>u.ai.hide).map(u=>u.ai.hide);
    return {guns,pack,engineers,scouts,seen,reserved,visible:new Map(seen.map(v=>[v.id,v])),claimed:new Map(),served:new Map(),base:s.bases[1-i]};
  }
  function choose(s,u,g){
    const a=u.spec;
    if(!u.ammo||u.fireMode==='HOLD'||u.fireMode==='RETURN_FIRE'&&!(u.alertUntil>s.tick))return null;
    const base=sq(u,g.base)<=a.range**2&&Geo.clear(s.map,u,g.base);
    if(base&&u.direct&&u.type==='GUNNER')return g.base;
    let target=null,blocked=null,best=-Infinity,closest=a.range**2;
    for(const v of g.seen){
      const dd=sq(u,v);
      if(dd>a.range**2)continue;
      const left=v.hp-(g.claimed.get(v.id)||0);
      // A small, stable preference breaks near ties without jittering between targets.
      const preference=u.ai.variation&&automatic(u)?mix(u.ai.variation.key^v.id)/2147483648-1:0;
      const score=preference+40*(1-dd/a.range**2)+20*(1-v.hp/v.maxHp)+(v===u.lock?15:0)+
        (left<=0?-90:left<=a.damage*(a.burst||1)?30:0)+(v.type==='SUPPLY'?10:0)+(u.direct&&v.type==='FORT'?150:0);
      if(score<=best)continue;
      if(!Geo.clear(s.map,u,v)){
        if(dd<closest){blocked=v;closest=dd;}
        continue;
      }
      best=score;target=v;
    }
    u.ai.blocked=blocked;
    if(target&&u.ready<=s.tick+5)g.claimed.set(target.id,(g.claimed.get(target.id)||0)+a.damage*(a.burst||1));
    return target||(base?g.base:null);
  }
  // Cover and its firing position must both be walkable. Test each ray
  // against actual terrain, using only the observer's known threat position.
  function findCover(map,u,v,radius,side,reserved=[]){
    const range=u.spec?.range??u.range,pack=u.type==='SUPPLY'||u.type==='SCOUT';
    let best=Infinity,result=null;
    for(const p of Geo.coverPoints(map)){
      const dist=sq(u,p);
      if(dist>radius*radius||dist>best||!Geo.passable(map,u,p)||Geo.clear(map,p,v))continue;
      if(reserved.some(a=>sq(a,p)<14**2))continue;
      const back=Math.max(0,(u.x-p.x)*(side?-1:1));
      const cost=dist+back*back*.6;
      if(cost>best)continue;
      if(pack){
        if(cost<best){best=cost;result={x:p.x,y:p.y,peek:null};}
        continue;
      }
      // Sidestep around either end. Check the muzzle ray, not just proximity
      // to a wall. Tie-breaking is in each army's local coordinate system.
      const d=Math.sqrt(sq(v,p));
      if(!d||d>range+42)continue;
      const dx=(v.x-p.x)/d,dy=(v.y-p.y)/d;
      for(const width of [16,28,42,56]){
        if(cost+width*width*.65>best)break;
        for(const direction of [1,-1]){
          const offset=(side?-1:1)*direction*width;
          const q={x:p.x-dy*offset+dx*width*.32,y:p.y+dx*offset+dy*width*.32};
          if(sq(q,v)>(range-2)**2||!Geo.passable(map,p,q)||!Geo.clear(map,q,v))continue;
          const score=cost+width*width*.65;
          if(score<best-1e-6||Math.abs(score-best)<1e-6&&p.y<result.y){
            best=score;result={x:p.x,y:p.y,peek:q};
          }
        }
      }
    }
    return result;
  }
  function seekCover(s,u,g){
    const ai=u.ai,pack=u.type==='SUPPLY',prefer=u.coverMode==='PREFER'||u.stance==='CAUTIOUS';
    if(u.coverMode==='OFF'||u.stance==='ASSAULT'&&u.coverMode!=='PREFER'||u.preferred?.type==='BASE'){
      ai.hide=null;return false;
    }
    let h=ai.hide;
    if(!h){
      if(s.tick<(ai.retry||0))return false;
      const hit=u.alertUntil>s.tick;
      if(!prefer&&!hit&&!pack&&!u.preferred)return false;
      ai.retry=s.tick+12+(ai.serial%3)*6;
      let threat=null,nearest=Infinity,exposed=0;
      for(const v of g.seen){
        const d=sq(u,v);
        if(!v.ammo||v.reloadAt||v.fireMode==='HOLD'||d>(v.spec.range+(prefer?22:0))**2)continue;
        if(!Geo.clear(s.map,u,v))continue;
        exposed++;
        if(d<nearest){threat=v;nearest=d;}
      }
      if(!threat||!prefer&&!pack&&!hit&&exposed<2)return false;
      const spot=findCover(s.map,u,threat,prefer?96:pack?66:58,u.i,g.reserved);
      if(!spot)return false;
      // Remember coordinates, never a live reference through the fog.
      const travel=Math.ceil(Math.sqrt(sq(u,spot))/u.spec.pace*30);
      h=ai.hide={...spot,id:threat.id,last:{x:threat.x,y:threat.y},deadline:s.tick+travel+21};
      g.reserved.push(h);
      u.waypoint=null;
    }
    const seen=g.visible.get(h.id);
    if(seen)h.last={x:seen.x,y:seen.y};
    const leave=()=>{ai.hide=null;ai.retry=s.tick+(prefer?60:108);u.waypoint=null;return false;};
    if(s.tick>=h.deadline||Geo.clear(s.map,h,h.last))return leave();
    if(h.out){
      if(!Geo.passable(s.map,u,h.peek))return leave();
      if(sq(u,h.peek)<6**2){
        if(!h.arrived)h.arrived=s.tick;
        if(s.tick-h.arrived>=24)return leave();
      }
      goto(u,h.peek.x,h.peek.y);u.action='PEEK';return true;
    }
    if(sq(u,h)<7**2&&!Geo.clear(s.map,u,h.last)){
      if(!h.hidden){
        h.hidden=s.tick;h.deadline=s.tick+45;
        ai.stats.coverUses++;
      }
      if(s.tick-h.hidden>=(pack?30:prefer?18:12)){
        if(!h.peek||u.fireMode==='HOLD'||!Geo.passable(s.map,u,h.peek))return leave();
        h.out=true;h.deadline=s.tick+Math.ceil(Math.sqrt(sq(u,h.peek))/u.spec.pace*30)+39;
        u.waypoint=null;goto(u,h.peek.x,h.peek.y);u.action='PEEK';return true;
      }
      goto(u,h.x,h.y);u.action='HIDDEN';return true;
    }
    goto(u,h.x,h.y);u.action='COVER';return true;
  }

  function reposition(s,u,v){
    const ai=u.ai;
    if(ai.flank?.id!==v.id||ai.flank.until<=s.tick){
      if((ai.retryAngle||0)>s.tick)return false;
      ai.retryAngle=s.tick+24;
      const dy=u.slot%2?54:-54;
      for(const offset of [dy,-dy,dy*1.5,-dy*1.5]){
        const p=Geo.resolve(s.map,{x:u.x+sign(u)*23,y:u.y+offset});
        if(!Geo.clear(s.map,u,p)||!Geo.clear(s.map,p,v))continue;
        ai.flank={...p,until:s.tick+36,id:v.id};ai.stats.flanks++;break;
      }
    }
    if(ai.flank?.id!==v.id||ai.flank.until<=s.tick)return false;
    goto(u,ai.flank.x,ai.flank.y);return true;
  }
  const box=24,reach=48,baseRadius=96,seekRadius=185,dispatchRadius=275;
  const forced=u=>u.ai.request?.name==='returnToBase';
  const atBase=(s,u)=>sq(u,s.bases[u.i])<=baseRadius**2;
  const available=u=>u.cargo>0&&u.ammo>0&&!u.ai.home&&!u.ai.request;
  function needsDelivery(s,u){
    if(forced(u)||u.ai.home&&atBase(s,u))return false;
    return u.ammo<=box||u.ai.request?.name==='resupply'&&u.ammo<u.spec.ammo;
  }
  // Use the same empty-first rule for routing and for the actual handoff.
  function higherNeed(a,score,current,best){
    if(!current)return true;
    if((a.ammo===0)!==(current.ammo===0))return a.ammo===0;
    return score<best;
  }
  function finishSupply(u){
    const ai=u.ai;
    ai.home=false;ai.loading=0;ai.drySince=null;ai.request=null;ai.courier=0;
    u.waypoint=null;
  }
  function depot(s,u){
    if(!u.ai.home)u.ai.stats.supplyRuns++;
    u.ai.hide=null;u.ai.home=true;u.ai.client=0;u.preferred=null;u.focus=null;u.direct=false;u.volley=null;
    const b=s.bases[u.i];
    if(atBase(s,u)){
      goto(u,u.x,u.y);u.action='LOAD';
    }else{
      goto(u,b.x+sign(u)*48,b.y+(u.ai.serial%7-3)*14);u.action='RETURN';
    }
  }
  function dispatch(s,u,g){
    const ai=u.ai,prior=ai.client;
    ai.client=0;
    if(!available(u))return depot(s,u);
    if(!automatic(u)){ai.hide=null;u.action='DIRECT';return;}
    let patient=null,escort=null,best=Infinity,near=Infinity;
    for(const a of g.guns){
      const dd=sq(u,a);
      if(dd>dispatchRadius**2)continue;
      const lane=a.lane===u.lane,score=dd+(lane?0:9500);
      if(needsDelivery(s,a)&&!g.served.has(a.id)){
        // Empty weapons outrank top-ups. Among peers prefer a nearby,
        // exposed soldier or an assignment already in progress.
        const need=score+a.ammo*540-(a.id===prior?7500:0)-(a.alertUntil>s.tick?5000:0);
        if(higherNeed(a,need,patient,best)){
          best=need;patient=a;
        }
      }
      if(a.ai.home||forced(a))continue;
      const route=score+sq(a,u.dest)*.09;
      if(route<near){near=route;escort=a;}
    }
    if(patient){
      ai.hide=null;g.served.set(patient.id,u);ai.client=patient.id;
      if(sq(u,patient)<=37**2&&Geo.clear(s.map,u,patient))goto(u,u.x,u.y);
      else goto(u,patient.x-sign(u)*12,patient.y);
      u.action='DELIVER';
    }else{
      if(seekCover(s,u,g))return;
      if(escort&&Math.abs(escort.y-u.dest.y)<185)
        goto(u,escort.x-sign(u)*45,escort.y+(u.slot%5-2)*12);
      else goto(u,u.dest.x-sign(u)*80,u.dest.y);
      u.action=u.preferred?'PISTOL':'ESCORT';
    }
  }
  function engineer(s,u){
    const {ai,order}=u,construction=BattleOps.construction;
    ai.site=null;
    if(ai.home||!u.ammo||ai.request)return depot(s,u);
    u.action=u.preferred?'PISTOL':'DIRECT';
    const industry=BattleOps.industry;
    if(Object.hasOwn(industry.commands,order.name)){
      const point=industry.target(s,u.i,order);
      if(!point)return;
      if(!construction.inReach(s,u,point)){
        goto(u,point.x,point.y);u.action='APPROACH_SITE';
      }else{
        goto(u,u.x,u.y);
        const cost=order.name==='buildTower'?construction.cost:industry.rules.cost;
        u.action=order.name==='demolishFactory'?'DISMANTLE':
          !point.type&&s.players[u.i].funds<cost?'WAIT_FUNDS':'CONSTRUCT';
      }
      return;
    }
    if(order.name!=='rebuild')return;
    const site=construction.target(s,u);
    if(!site){if(!u.preferred)u.action='STANDBY';return;}
    ai.site=site;
    if(!construction.inReach(s,u,site)){
      goto(u,site.x,site.y);u.action='APPROACH';
    }else{
      goto(u,u.x,u.y);
      u.action=!site.work&&s.players[u.i].funds<construction.cost?'WAIT_FUNDS':'REBUILD';
    }
  }
  function findCourier(s,u,g){
    let best=Infinity,chosen=null,immediate=false;
    for(const v of g.pack){
      if(!available(v))continue;
      const dd=sq(u,v);
      if(dd>seekRadius**2)continue;
      const clear=Geo.clear(s.map,u,v);
      const ready=clear&&dd<=reach**2&&!(v.ai.nextDrop>s.tick);
      if(ready){
        if(!immediate||dd<best){chosen=v;best=dd;immediate=true;}
        continue;
      }
      if(immediate)continue;
      // Predict half a second of travel. Do not pursue a fleeing or
      // exposed courier if another one can meet us sooner.
      const dx=v.x-u.x+RTS.hz*.5*(v.dx||0),dy=v.y-u.y+RTS.hz*.5*(v.dy||0);
      const score=Math.sqrt(dx*dx+dy*dy)+(clear?0:70)+(v.alertUntil>s.tick?40:0)+
        (v.cargo<box?24:0)+(v.ai.client&&v.ai.client!==u.id?35:0)+
        Math.max(0,(v.ai.nextDrop||0)-s.tick)-(g.served.get(u.id)===v?20:0);
      if(score<best){best=score;chosen=v;}
    }
    return chosen;
  }
  function gunner(s,u,g){
    const ai=u.ai;
    ai.courier=0;
    if(forced(u)||ai.home&&atBase(s,u))return depot(s,u);
    if(!u.ammo||ai.request||ai.home||ai.drySince!=null){
      // The four-second pursuit budget is shared across changes of courier.
      // After timeout, keep walking home but still accept a passing delivery.
      ai.hide=null;
      if(ai.drySince!=null&&s.tick-ai.drySince>=4*RTS.hz)return depot(s,u);
      const pack=findCourier(s,u,g);
      if(!pack)return depot(s,u);
      ai.drySince??=s.tick;
      ai.courier=pack.id;ai.home=false;ai.loading=0;
      u.focus=null;u.direct=false;u.preferred=null;u.volley=null;
      if(sq(u,pack)<=reach**2&&Geo.clear(s.map,u,pack))goto(u,u.x,u.y);
      else goto(u,pack.x,pack.y);
      u.action='REFILL';return;
    }
    if(!automatic(u)){ai.hide=null;u.action='DIRECT';return;}
    const {name,args}=ai.support?{name:'advance',args:[]}:u.order,target=u.preferred,assault=u.stance==='ASSAULT';
    const post=s.posts.find(p=>p.lane===args[1]),station=post&&!u.direct;
    if(seekCover(s,u,g))return;
    if(target){
      const distance=sq(u,u.dest),siege=target.type==='BASE'||target.type==='FORT'||target.type==='FACTORY';
      const advance=u.direct||station&&post.owner!==u.i&&sq(u,post)>72**2||name==='advance'&&distance>90**2;
      const holdSiege=siege&&(!u.direct||target.type==='BASE');
      if(holdSiege||!advance&&(!assault||distance<24**2)){
        goto(u,u.x,u.y);u.holdFirePosition=true;
      }
      u.action=target.type==='FACTORY'?'INDUSTRY':target.type==='FORT'?'BREACH':siege?'SIEGE':'ENGAGE';return;
    }
    if(ai.blocked&&!assault&&!u.formation&&reposition(s,u,ai.blocked)){u.action='FLANK';return;}
    u.action=u.fireMode==='HOLD'?'AMBUSH':station?(post.owner===u.i?'GUARD':'CAPTURE'):name==='defend'?'GUARD':'MARCH';
  }
  // Pick a waypoint in local coordinates. Vary only near-equivalent choices,
  // using a soldier's own stream so scripted random() and replay stay stable.
  function patrol(s,u,g){
    const ai=u.ai,dir=sign(u),forward=dir>0?u.x:1440-u.x;
    const turn=ai.turn=(ai.turn||0)+1;
    const seed=mix((ai.variation?.key??ai.serial)^Math.imul(turn,0x9e3779b1));
    const lane=s.posts.find(p=>p.lane===u.lane);
    const view=s.players[u.i].observer;
    let best=Infinity,goal;
    for(let j=0;j<9;j++){
      const k=mix(seed+j),y=88+(k%635);
      const x=forward<980?Math.min(1180,forward+185+((k>>>12)%170)):820+((k>>>12)%460);
      const p=Geo.resolve(s.map,{x:dir>0?x:1440-x,y});
      let cost=Math.abs(y-(forward<590?lane.y:u.y))*.45+(k>>>24)*.36;
      if(view.expires(p))cost+=170;
      for(const v of g.scouts)if(v!==u&&v.ai.patrol&&sq(v.ai.patrol,p)<115**2)cost+=130;
      for(const v of g.seen)if(v.ammo&&sq(v,p)<(v.spec.range+28)**2)cost+=180;
      if(cost<best){best=cost;goal=p;}
    }
    return {...goal,until:s.tick+240};
  }
  function scout(s,u,g){
    const ai=u.ai;
    if(ai.home||!u.ammo||ai.request){ai.patrol=null;return depot(s,u);}
    if(u.order.name!=='autoScout'){
      u.action=u.preferred?'PISTOL':'DIRECT';
      return;
    }
    let danger=null,nearest=Infinity;
    for(const v of g.seen){
      const d=sq(v,u);
      if(d<nearest&&v.ammo&&d<(v.spec.range+35)**2&&Geo.clear(s.map,u,v)){
        nearest=d;danger=v;
      }
    }
    if(danger&&(!ai.patrol?.escape||s.tick>=ai.patrol.until)){
      const cover=u.coverMode!=='OFF'&&findCover(s.map,u,danger,115,u.i,g.reserved);
      if(cover)g.reserved.push(cover);
      const dy=mix(ai.serial+s.tick)&1?1:-1;
      const p=cover||Geo.resolve(s.map,{x:u.x-sign(u)*95,y:u.y+(u.y<175?110:u.y>635?-110:dy*108)});
      ai.patrol={...p,escape:true,until:s.tick+66};
      u.waypoint=null;
    }
    if(!ai.patrol||s.tick>=ai.patrol.until||!ai.patrol.escape&&sq(u,ai.patrol)<22**2){
      ai.patrol=patrol(s,u,g);
      u.waypoint=null;
    }
    goto(u,ai.patrol.x,ai.patrol.y);
    u.action=ai.patrol.escape?'EVADE':'SCANNING';
  }
  function plan(s){
    for(const i of [0,1]){
      const g=picture(s,i);
      for(const u of s.armies[i]){
        const ai=u.ai,mission=ai.support?'assistGroup|'+ai.support.target:u.order.name+'|'+u.order.args.join('|');
        if(ai.mission!==mission){
          ai.mission=mission;ai.patrol=null;ai.hide=null;ai.retry=0;ai.flank=null;u.waypoint=null;
        }
        // A 12-second stride cycle averages to the nominal speed. It changes
        // smoothly across decisions and never alters manual movement.
        if(ai.variation){
          const cycle=(ai.variation.phase+Math.floor(s.tick/6))%60;
          ai.stride=automatic(u)&&!ai.home?1+.025*(Math.abs(cycle-30)/15-1):1;
        }
        u.task=task(ai.request||(ai.support?{name:'assistGroup'}:u.order));ai.blocked=null;
        u.preferred=u.focus||ai.home||ai.request||u.order.name==='autoScout'&&!(u.alertUntil>s.tick)?null:choose(s,u,g);
      }
      for(const u of g.scouts)scout(s,u,g);
      for(const u of g.engineers)engineer(s,u);
      for(const u of g.pack)dispatch(s,u,g);
      for(const u of g.guns)gunner(s,u,g);
    }
  }
  // Inventory changes only after damage resolves. A dead runner cannot
  // deliver, and a single box cannot serve multiple units on the same tick.
  function transfer(s){
    const guns=[[],[]];
    for(const u of s.units){
      const m=u.ai.stats;
      if(u.ai.home){
        u.ai.loading=atBase(s,u)?(u.ai.loading||0)+1:0;
        if(u.ai.loading>=45){
          if(u.type==='SUPPLY'){m.depotLoads++;m.pistolLoads+=u.spec.ammo-u.ammo;}
          else if(u.type==='ENGINEER'||u.type==='SCOUT')m.pistolLoads+=u.spec.ammo-u.ammo;
          else m.gunnerLoads++;
          u.ammo=u.spec.ammo;u.cargo=u.spec.cargo||0;
          finishSupply(u);
          s.events.push({kind:'restock',i:u.i,type:u.type,id:u.id,point:{x:u.x,y:u.y}});
        }
      }
      if(u.type==='GUNNER'&&needsDelivery(s,u))guns[u.i].push(u);
    }
    if(s.tick%BattleOps.period)return;
    for(const u of s.units){
      if(u.type!=='SUPPLY'||!available(u)||u.ai.nextDrop>s.tick)continue;
      let target=null,best=Infinity;
      for(const a of guns[u.i]){
        if(a.ai.lastDrop===s.tick)continue;
        const dd=sq(u,a);
        if(dd>reach**2||!Geo.clear(s.map,u,a))continue;
        const score=dd+a.ammo*120-(a.id===u.ai.client?600:0);
        if(higherNeed(a,score,target,best)){target=a;best=score;}
      }
      if(!target)continue;
      const amount=Math.min(box,u.cargo,target.spec.ammo-target.ammo);
      u.cargo-=amount;
      if(!u.cargo)s.players[u.i].inbox.push({kind:'cargoEmpty',id:u.id,type:u.type,time:s.tick/30});
      target.ammo+=amount;target.ai.lastDrop=s.tick;
      if(target.ammo>=box&&(target.ai.home||target.ai.request||target.ai.drySince!=null))finishSupply(target);
      u.ai.stats.supplies+=amount;u.ai.stats.deliveries++;u.ai.nextDrop=s.tick+12;
      s.events.push({kind:'supply',i:u.i,id:u.id,type:u.type,to:target.id,amount,
        point:{x:u.x,y:u.y},end:{x:target.x,y:target.y}});
    }
  }
  return {states,stances,actions,tasks,refreshLanguage,variation,findCover,plan,transfer,destination};
})();
if(typeof module!=='undefined')module.exports=UnitAI;
