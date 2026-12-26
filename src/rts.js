// Fixed-step formation battles. Orders are sampled simultaneously, and damage
// from all projectiles landing on a tick is applied in one batch.
const RTS = (() => {
  const hz = 30, postRadius = 80, limit = 72, budget = 1500;
  const lanes = ['TOP','MID','BOTTOM'];
  // The original low-level engine remains available for historical fixtures.
  // Uploaded strategies always use the two fixed profiles from BattleOps.
  const types = ['TANK','INFANTRY','SCOUT','ARTILLERY','MGV','FIELD_GUN'];
  // speed is the nominal top speed in km/h. pace, range and splash use
  // arena units; reload is in seconds. Infantry gets more time compression.
  const stats = {
    TANK: {name:'坦克',hp:460,cost:40,speed:68,range:146,reload:2,armor:9,damage:43,radius:11,traverse:120,muzzle:16},
    INFANTRY: {name:'步兵',hp:170,cost:12,speed:4,range:86,reload:.9,armor:2,damage:16,radius:8,traverse:360,muzzle:10,light:true},
    SCOUT: {name:'侦察车',hp:205,cost:18,speed:97,range:105,reload:.6,armor:3,damage:13,radius:9,traverse:210,muzzle:8},
    ARTILLERY: {name:'高炮车',hp:250,cost:50,speed:61,range:250,reload:3.2,armor:4,damage:63,radius:11,traverse:75,muzzle:12,minRange:98,indirect:true,splash:44,splashDamage:48,velocity:380},
    MGV: {name:'机枪战车',hp:230,cost:20,speed:80,range:128,reload:1.2,armor:2,damage:10,radius:10,traverse:230,muzzle:13,light:true,burst:4,burstGap:2,velocity:980},
    FIELD_GUN: {name:'平炮车',hp:270,cost:31,speed:58,range:178,reload:2.2,armor:5,damage:52,radius:11,traverse:95,muzzle:21,splash:36,splashDamage:32,velocity:650}
  };
  for (const type of types) stats[type].pace = stats[type].speed * (type === 'INFANTRY' ? 5.5 : .72);
  const baseStats = {hp:2400,armor:5,range:260,damage:86,reload:2.4,radius:48,
    traverse:240,indirect:true,guided:true,velocity:300};
  const objective=()=>'摧毁敌方基地是唯一胜利条件。对战不限时，计时从零开始。只有双方基地同帧被摧毁才判平局。';
  const characteristics = type => type === 'BASE' ? baseStats : stats[type];
  const specOf=u=>u.spec||characteristics(u.type);
  const xy = p => ({x:p.x,y:p.y});
  const distance = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);
  const angle = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);

  function rules(seed) {
    const mode = seed % 3, mod = Math.floor(seed/3) % 3;
    const kill = [4,7,3][mode], control = [1,1,2][mode];
    const income = mod===1 ? 20 : 14, interval = mod===2 ? 16 : 24;
    return {
      mode,mod,kill,control,income,interval,postIncome:1,budget,limit,
      name:['三线争夺','歼灭竞赛','据点拉锯'][mode],
      extra:['标准补给','加速补给','快速动员'][mod],
      desc:'单独驻留 1 秒占领据点，每座每 2 秒得 '+control+' 分。击毁敌军得 '+kill+' 分。积分只供复盘，不决定胜负。',
      effect:'每秒收入 '+income+'，每个据点每秒额外提供 1 资金。每 '+(interval/hz).toFixed(2)+' 秒最多增援 1 个单位，每方同时在场上限 '+limit+'。'
    };
  }
  function make(s,i,type,x,y) {
    const facing = i ? Math.PI : 0;
    const spec=s.v2&&type!=='BASE'?s.programs[i].book[type]:characteristics(type),hp=spec.hp;
    if(s.v2 && type!=='BASE'){
      const id=BattleOps.allocateId(s,i);
      s.profile.set(id,spec);
      return {id,x,y,i,type:spec.type,model:type,spec,ammo:spec.ammo,cargo:spec.cargo||0,hp,maxHp:hp,angle:facing,aim:facing,ready:0};
    }
    return {id:s.nextId++,x,y,i,type,hp,maxHp:hp,angle:facing,aim:facing,ready:0};
  }
  const standard = lanes.flatMap(lane =>
    [['SCOUT',1],['TANK',2],['MGV',3],['INFANTRY',8],['FIELD_GUN',2],['ARTILLERY',2]].map(([type,count])=>({type,count,lane})));
  function roster(program,rule) {
    if(program.v2)return BattleOps.roster(program,rule);
    const groups = program.roster?.length ? program.roster : standard;
    const maxUnits=limit,maxCost=budget;
    let total=0, cost=0;
    for (const row of groups) {
      total+=row.count;
      cost+=(program.book||stats)[row.type].cost*row.count;
      const problem = total>maxUnits ? '开局部队超出上限 '+maxUnits :
        cost>maxCost ? '开局配兵需要 '+cost+'，超出预算 '+maxCost : '';
      if(problem) throw Object.assign(new Error(problem),{line:row.line});
    }
    return {groups,total,cost};
  }
  function spawn(s,i,type,lane,x,y,line=0) {
    const u=make(s,i,type,i ? 1440-x : x,y);
    u.lane=lane;
    if(s.v2){
      const {metrics,serial}=s.players[i];
      u.ai={stats:metrics,serial,variation:UnitAI.variation(s.behaviorSeed,i,serial)};u.action='MARCH';u.stance='BALANCED';
    }
    u.order=s.v2&&type==='SCOUT'?{name:'autoScout',args:[type],line}:type==='ENGINEER'?{name:'defend',args:[type,'BASE'],line}:{name:'attack',args:[type,lane],line};
    s.units.push(u);
    return u;
  }
  // Reserve disjoint bands per lane. Skip slots inside cover and behind the base.
  const distToFort=(f,i,x,y)=>Math.hypot(f.x-(i?1440-x:x),f.y-y);
  function stage(s,i,plan,existing) {
    const p=s.players[i], cursors={TOP:0,MID:0,BOTTOM:0};
    // Dense cover and the home base share the middle deployment band. Fold
    // large central columns into tighter ranks without changing the front x.
    const compactMid=s.v2&&plan.groups.reduce((n,g)=>n+(g.lane==='MID'?g.count:0),0)>120;
    let index=0;
    if(!existing){
      p.funds=s.rule.budget-plan.cost;
      p.stats.initial=p.stats.peak=plan.total;
      p.stats.initialCost=p.stats.spent=plan.cost;
    }
    for(const {type,lane,count,line} of plan.groups) {
      const cy=s.posts[lanes.indexOf(lane)].y;
      const compact=compactMid&&lane==='MID';
      const rows=compact?17:13,spacing=compact?12:14,columns=compact?34:29;
      for(let j=0;j<count;j++) {
        let x,y;
        do {
          const k=cursors[lane]++;
          if(s.v2){
            if(k>=rows*columns)throw Object.assign(Error('单路空间不足，请将部队分路部署'),{line});
            x=468-spacing*Math.floor(k/rows);
            y=cy+(k%rows-(rows-1)/2)*spacing;
          }else{
            if(k>=119)throw Object.assign(Error('单路空间不足，请将部队分路部署'),{line});
            x=468-25*Math.floor(k/7);
            y=cy+[0,-28,28,-56,56,-84,84][k%7];
          }
          if(x<65) throw new Error('部署区不足');
        } while ((s.v2&&s.forts.some(f=>distToFort(f,i,x,y)<32))||Math.hypot(x-165,y-405)<69 || distance({x,y},Geo.resolve(s.map,{x,y}))>.01);
        if(existing){
          const u=existing[index++];
          u.x=i?1440-x:x;u.y=y;
          if(u.order.name==='holdPosition')u.order.at=xy(u);
        }else spawn(s,i,type,lane,x,y,line);
      }
    }
  }
  function reinforce(s,i,type,lane,line) {
    const cy=s.posts[lanes.indexOf(lane)].y;
    for(const x of [246,218,274,190,302,162]) {
      for(const shift of [0,-28,28,-56,56,-84,84]) {
        const at={x:i?1440-x:x,y:cy+shift};
        if (distance(at,s.bases[i])<77 || distance(at,Geo.resolve(s.map,at))>.01) continue;
        if(s.v2&&(s.forts.some(f=>distance(f,at)<32)||s.factories.some(f=>distance(f,at)<36)))continue;
        if(s.units.every(u=>distance(u,at)>=(s.programs[i].book||stats)[type].radius+specOf(u).radius+3))
          return spawn(s,i,type,lane,x,at.y,line);
      }
    }
    return null;
  }
  async function createAsync(map,programs,behaviorSeed=0,unitLimit){
    const prepared=await BattleOps.prepare(programs,map,BattleOps.rules(map.seed,unitLimit));
    return create(map,prepared,behaviorSeed,unitLimit);
  }
  function recording(s){
    return {apiVersion:Commander.catalog.version,gameVersion:typeof GameVersion==='undefined'?null:GameVersion,
      seed:s.map.seed,behaviorSeed:s.behaviorSeed,limit:s.rule.limit,
      sides:s.players.map(p=>({opening:p.opening,commands:p.tape}))};
  }
  function replay(map,tape){
    if(tape.apiVersion!==Commander.catalog.version||tape.seed!==map.seed||
       typeof GameVersion!=='undefined'&&tape.gameVersion!==GameVersion)throw Error('REPLAY_MISMATCH');
    const programs=tape.sides.map(row=>({...BattleOps.provider(()=>{throw Error('Replay cannot invoke a provider');}),opening:row.opening}));
    const s=create(map,programs,tape.behaviorSeed,tape.limit);
    s.players.forEach((p,i)=>p.playback=tape.sides[i].commands);
    return s;
  }
  function close(s){if(s?.v2)for(const p of s.players)p.decisions.clear();}
  function create(map,programs,behaviorSeed=0,unitLimit) {
    const s = {
      map,programs,behaviorSeed,tick:0,nextId:1,rule:rules(map.seed),done:false,winner:-1,
      players:[0,1].map(() => ({score:0,funds:0,line:0,nextDeploy:0,
        stats:{kills:0,built:0,control:0,initial:0,initialCost:0,spent:0,income:0,postIncome:0,peak:0}})),
      posts:[182,405,628].map((y,j) => ({x:720,y,lane:lanes[j],owner:-1,capturer:-1,progress:0})),
      units:[],shells:[],events:[]
    };
    s.v2=!!programs[0].v2;
    if(programs.some(p=>!!p.v2!==s.v2))
      throw Object.assign(Error('双方策略接口不一致'),{side:1,line:1});
    if(s.v2){
      s.rule=BattleOps.rules(map.seed,unitLimit);
      s.terrain=map.walls.map(w=>w.points.map(xy));
    }
    s.bases = [make(s,0,'BASE',165,405),make(s,1,'BASE',1275,405)];
    if(s.v2)BattleOps.init(s);
    for (const i of [0,1]) {
      try { stage(s,i,s.v2?BattleOps.deploy(s,i):roster(programs[i],s.rule)); }
      catch(err) { err.side=i;throw err; }
    }
    return s;
  }
  function revenue(s,i) {
    return s.rule.income+s.posts.reduce((n,p)=>n+(p.owner===i?s.rule.postIncome:0),0);
  }
  function census(s,i,viewer=i) {
    const own = s.units.filter(u => u.i===i&&(!s.v2||viewer===i||s.intel[viewer].has(u.id)));
    const numbers = types.map(type => own.filter(u => u.type===type).length);
    const front = own.reduce((p,u) => (i ? u.x<p.x : u.x>p.x) ? u : p,own[0]||s.bases[i]);
    return {own,numbers,front,total:own.length,posts:s.posts.filter(p => p.owner===i).length};
  }
  function sense(s,i) {
    const a=census(s,i), b=census(s,1-i,i);
    const pending=s.players[i].queue?.length||0,free=s.rule.limit-a.total-pending;
    const result={
      time:s.tick/hz,funds:s.players[i].funds,capacity:free,income:revenue(s,i),
      deployReady:s.tick>=s.players[i].nextDeploy && free>0&&(!s.v2||pending<BattleOps.factory.capacity),baseHP:s.bases[i].hp,enemyBaseHP:s.bases[1-i].hp,
      units:a.total,enemyUnits:b.total,posts:a.posts,enemyPosts:b.posts,
      frontX:a.front.x,frontY:a.front.y,enemyNearBase:s.units.some(u => u.i!==i && (!s.v2||s.intel[i].has(u.id)) && distance(u,s.bases[i])<300)
    };
    if(s.v2){
      const g=a.own.filter(u=>u.type==='GUNNER'),h=b.own.filter(u=>u.type==='GUNNER');
      return {...result,enemyBaseHP:s.intel[i].has(s.bases[1-i].id)?s.bases[1-i].hp:null,scouts:a.own.filter(u=>u.type==='SCOUT').length,enemyScouts:b.own.filter(u=>u.type==='SCOUT').length,gunners:g.length,carriers:a.own.filter(u=>u.type==='SUPPLY').length,enemyGunners:h.length,enemyCarriers:b.own.filter(u=>u.type==='SUPPLY').length,
        engineers:a.own.filter(u=>u.type==='ENGINEER').length,enemyEngineers:b.own.filter(u=>u.type==='ENGINEER').length,
        lowAmmo:g.filter(u=>u.ammo<=24).length,emptyAmmo:g.filter(u=>!u.ammo).length,
        cargo:a.own.reduce((n,u)=>n+u.cargo,0),returning:a.own.filter(u=>u.ai.home).length};
    }
    return {...result,tanks:a.numbers[0],enemyTanks:b.numbers[0],infantry:a.numbers[1],enemyInfantry:b.numbers[1],
      scouts:a.numbers[2],enemyScouts:b.numbers[2],artillery:a.numbers[3],enemyArtillery:b.numbers[3],
      mgvs:a.numbers[4],enemyMgvs:b.numbers[4],fieldGuns:a.numbers[5],enemyFieldGuns:b.numbers[5]};
  }
  function decide(s) {
    if(s.v2)BattleOps.observe(s);
    const envs = [sense(s,0),sense(s,1)];
    const plans = envs.map((env,i) => {
      try { return s.v2?BattleOps.plan(s,i,env):s.programs[i](env).orders; }
      catch (err) { err.side=i; throw err; }
    });
    plans.forEach((orders,i) => {
      const p = s.players[i];
      if(s.v2){
        try {
          BattleOps.commit(s,i,orders);
          if(!s.tick&&p.layoutSet){
            const troops=s.units.filter(u=>u.i===i);
            if(troops.some(u=>p.sites.some(t=>distance(u,t)<32)))
              stage(s,i,BattleOps.roster(p.opening,s.rule),troops);
          }
        }catch(err){err.side=i;throw err;}
      }else {
      if (s.tick>=p.nextDeploy && envs[i].units<limit) {
        const build = orders.find(o => o.name==='deploy' && stats[o.args[0]].cost<=p.funds);
        if (build) {
          const [type,lane] = build.args;
          const deployed=reinforce(s,i,type,lane,build.line);
          if(deployed) {
            s.events.push({kind:'deploy',i,type,lane,point:xy(deployed),line:build.line,id:deployed.id});
            p.nextDeploy=s.tick+s.rule.interval;
            p.funds-=stats[type].cost;
            p.stats.spent+=stats[type].cost;
            p.stats.built++;
            p.stats.peak=Math.max(p.stats.peak,envs[i].units+1);
            p.line=build.line;
            p.showUntil=s.tick+16;
          }
        }
      }
      // Orders are persistent. A later, more specific instruction can override ALL.
      for (const order of orders) {
        if (order.name==='deploy') continue;
        const laneFilter=order.name==='attack' || order.name==='defend' ? order.args[2] : null;
        const [type] = order.args;
        for (const u of s.units) {
          if (u.i!==i || (type!=='ALL' && type!==u.type) || (laneFilter && laneFilter!==u.lane)) continue;
          u.order=order;
          if (!(p.showUntil>s.tick)) p.line=order.line;
        }
      }
      }
      const counts = new Map();
      for (const u of s.units) if (u.i===i) {
        const key = u.order.name==='retreat' ? 'BASE' : s.v2&&typeof u.order.args[1]==='number'
          ? u.order.name+':'+u.order.args[1] : u.order.args[1];
        u.slot = counts.get(key)||0;
        counts.set(key,u.slot+1);
      }
    });
  }
  function nearest(s,i,point,max=Infinity,spec=null,lightOnly=spec?.light) {
    let best=null, limit2=max*max;
    const minimum=spec?.minRange || 0;
    for (const other of s.armies[1-i]) {
      const dx=point.x-other.x, dy=point.y-other.y, d2=dx*dx+dy*dy;
      if (d2>limit2 || d2<minimum*minimum) continue;
      if (s.v2 && !s.intel[i].has(other.id))continue;
      if (lightOnly && !specOf(other).light) continue;
      if (spec && !spec.indirect && !Geo.clear(s.map,point,other)) continue;
      best=other;
      limit2=d2;
    }
    return best;
  }
  function inRange(u,other,spec) {
    const dx=u.x-other.x, dy=u.y-other.y,d2=dx*dx+dy*dy;
    return other.hp>0 && d2<=spec.range*spec.range && (!spec.minRange || d2>=spec.minRange*spec.minRange);
  }
  function acquire(s,u) {
    const spec=specOf(u), base=s.bases[1-u.i];
    if(s.v2){
      if(u.type==='FORT'){
        if(u.reloadAt&&s.tick>=u.reloadAt){
          u.ammo=spec.ammo;u.reloadAt=0;s.players[u.i].metrics.towerLoads++;
        }
        if(!u.ammo){u.lock=null;return;}
        if(!u.lock||!inRange(u,u.lock,spec)||!Geo.clear(s.map,u,u.lock))
          u.lock=nearest(s,u.i,u,spec.range,spec);
        return;
      }
      if(u.ai?.home||u.ammo===0||u.fireMode==='HOLD'||(u.fireMode==='RETURN_FIRE'&&!(u.alertUntil>s.tick))){
        u.lock=null;u.volley=null;return;
      }
      if(u.focus) {
        const v=u.focus;
        u.lock=inRange(u,v,spec)&&(spec.indirect||Geo.clear(s.map,u,v))?v:null;
        return;
      }
      if(u.lane){
        u.lock=u.preferred?.hp>0?u.preferred:null;
        return;
      }
      if(u.lock&&(!s.intel[u.i].has(u.lock.id)||u.lock.type==='GROUND')){u.lock=null;u.scanned=false;}
    }
    // Stagger re-targeting across troops, but recheck line of sight at every shot.
    if ((s.tick+(u.slot||0))%4!==1 && u.scanned && (!u.lock || inRange(u,u.lock,spec))) return;
    u.scanned=true;
    const baseInRange=!spec.light && inRange(u,base,spec) && (spec.indirect || Geo.clear(s.map,u,base));
    u.lock=baseInRange && u.direct ? base : nearest(s,u.i,u,spec.range,spec) || (baseInRange ? base : null);
  }

  const files=[0,-24,24,-48,48,-72,72];
  // Assign compact rows at a post,
  // four defensive arcs around home, or a separate approach along each flank.
  function assign(s,u) {
    const {name,args}=u.order, goal=args[1], attacking=name==='attack';
    const spec=specOf(u);
    const side=u.i ? -1 : 1, slot=u.slot, home=s.bases[u.i], enemy=s.bases[1-u.i];
    const post=s.posts[lanes.indexOf(goal)];
    const dest=u.dest ||= {};
    u.direct=false;
    u.holdFirePosition=false;
    if(s.v2&&BattleOps.assign(s,u)){
      if(u.focus && spec.minRange && distance(u,u.focus)<spec.minRange){
        // Back out of the indirect weapon's blind zone before attempting the shot.
        const dx=u.x-u.focus.x,dy=u.y-u.focus.y,d=Math.hypot(dx,dy);
        dest.x=u.focus.x+(d?dx/d:-side)*(spec.minRange+15);
        dest.y=u.focus.y+(d?dy/d:0)*(spec.minRange+15);
      }
      return;
    }
    if(s.v2&&UnitAI.destination(s,u,post))return;
    if (name==='advance') {
      const ring=u.formation?0:Math.ceil((Math.sqrt(slot+1)-1)/2);
      const a=ring ? slot*Math.PI/(4*ring) : 0;
      dest.x=goal+side*ring*27*Math.cos(a);
      dest.y=args[2]+ring*27*Math.sin(a);
    } else if (post && (!attacking || post.owner!==u.i || spec.light)) {
      dest.x=post.x+side*(20-23*Math.floor(slot/files.length));
      dest.y=post.y+files[slot%files.length];
      // Machine guns and supporting guns fire from stand-off range.
      u.holdFirePosition=!!(spec.splash || spec.burst);
    } else {
      const target=goal==='ENEMY' && (attacking ? nearest(s,u.i,u,Infinity,null,spec.light) :
        (spec.light ? s.lightThreats : s.threats)[u.i]);
      if (target) {
        dest.x=target.x; dest.y=target.y;
        u.holdFirePosition=true;
      } else if (!attacking) {
        const ring=slot<11 ? 0 : slot<27 ? 1 : slot<47 ? 2 : 3;
        const count=[11,16,20,25][ring], r=72+27*ring;
        const k=slot-[0,11,27,47][ring];
        const a=(k%2===0 ? k : -k-1)*2.04/count;
        dest.x=home.x+side*r*Math.cos(a);
        dest.y=home.y+r*Math.sin(a);
      } else {
        u.direct=true;
        // Siege orders push through screens until a weapon can engage the base.
        u.holdFirePosition=!!spec.light;
        const lane=post || s.posts[lanes.indexOf(u.lane)];
        if ((enemy.x-u.x)*side>295 && lane) {
          dest.x=enemy.x-side*190;
          dest.y=lane.y+files[slot%files.length]*.75;
        } else {
          dest.x=enemy.x-side*62;
          dest.y=enemy.y+files[slot%files.length]*.7;
        }
      }
    }
  }
  function steer(s,u) {
    u.dx=u.dy=0;
    if (u.lock && (u.holdFirePosition || (u.direct && u.lock.type==='BASE' && !u.ai?.home))) return;
    const d=u.dest;
    if (Math.abs(u.x-d.x)<3 && Math.abs(u.y-d.y)<3) return;
    // Cache the next visibility-graph corner. Recompute after a turn or
    // a change of orders, distributing routine refreshes across frames.
    if (!u.waypoint || (s.tick+u.slot)%14===0 ||
        Math.abs(d.x-u.goalX)+Math.abs(d.y-u.goalY)>18 ||
        Math.abs(u.x-u.waypoint.x)+Math.abs(u.y-u.waypoint.y)<3) {
      if (u.i) {
        const q=Geo.next(s.map,{x:1440-u.x,y:u.y},{x:1440-d.x,y:d.y});
        u.waypoint={x:1440-q.x,y:q.y};
      } else u.waypoint=Geo.next(s.map,u,d);
      u.goalX=d.x; u.goalY=d.y;
    }
    const dx=u.waypoint.x-u.x, dy=u.waypoint.y-u.y;
    const len=Math.sqrt(dx*dx+dy*dy);
    // Reach a corner exactly so the visibility graph can advance its path.
    if (len<1e-7) return;
    const speed=Math.min(specOf(u).pace*(u.ai?.stride??1)/hz,len)/len;
    u.dx=dx*speed; u.dy=dy*speed;
    u.angle=Math.atan2(dy,dx);
  }
  // Cell width exceeds the maximum contact distance. Each pair sees the
  // same pre-movement positions and receives opposite separation impulses.
  function separate(s) {
    const cells=s.cells ||= Array.from({length:40*23},()=>[]);
    const active=s.activeCells ||= [];
    for (const a of s.units) {
      const cell=Math.floor(a.x/36)+40*Math.floor(a.y/36);
      const radius=specOf(a).radius+2;
      for (let row=cell-40;row<=cell+40;row+=40) for(let j=row-1;j<=row+1;j++) {
        for (const b of cells[j]) {
          const min=radius+specOf(b).radius;
          const x=a.x-b.x, y=a.y-b.y, d2=x*x+y*y;
          if (d2>=min*min) continue;
          const d=Math.sqrt(d2), f=(min-d)*.43;
          const dx=d ? x*f/d : 0, dy=d ? y*f/d : f;
          a.dx+=dx; a.dy+=dy; b.dx-=dx; b.dy-=dy;
        }
      }
      if (!cells[cell].length) active.push(cells[cell]);
      cells[cell].push(a);
    }
    for (const bucket of active) bucket.length=0;
    active.length=0;
  }
  function move(s) {
    const armies=s.armies ||= [[],[]];
    armies[0].length=armies[1].length=0;
    for (const u of s.units) armies[u.i].push(u);
    if (s.tick%(s.v2?BattleOps.period:8)===1 || !s.threats) {
      s.threats=s.bases.map((base,i)=>nearest(s,i,base,300));
      s.lightThreats=s.bases.map((base,i)=>nearest(s,i,base,300,null,true));
      for (const u of s.units) {
        assign(s,u);
        if(s.v2){
          u.scanned=false;
          BattleOps.formation(u);
          u.dest.x=Math.max(65,Math.min(1375,u.dest.x));
          u.dest.y=Math.max(82,Math.min(728,u.dest.y));
        }
      }
      if(s.v2)UnitAI.plan(s);
    }
    for (const u of s.units) {
      acquire(s,u);
      steer(s,u);
    }
    if(s.v2)for(const f of s.forts)acquire(s,f);
    else for (const base of s.bases) acquire(s,base);
    separate(s);
    // Resolve both sides in their own left-to-right coordinate system.
    // This keeps a half-subpixel roundoff from cascading into a different
    // formation (and eventually a different winner) after a side swap.
    const scale=2**24;
    for (const u of s.units) {
      if (!u.dx && !u.dy) continue;
      const p=Geo.resolve(s.map,{x:u.i ? 1440-u.x-u.dx : u.x+u.dx,y:u.y+u.dy});
      const x=Math.round(p.x*scale)/scale;
      u.x=u.i ? 1440-x : x;
      u.y=Math.round(p.y*scale)/scale;
    }
  }
  // Two launch rails alternate. Flight samples belong to individual replay
  // frames, so a later course correction cannot change an earlier frame.
  function launch(s,u,target) {
    const side=u.i ? -1 : 1;
    u.rail=-(u.rail || 1);
    const point={x:u.x+side*36,y:u.y+u.rail*34};
    const flight=Math.max(13,Math.ceil(hz*distance(point,target)/baseStats.velocity));
    const {i,id,type}=u;
    const end=xy(target);
    s.events.push({kind:'shot',i,id,type,point,end,flight,rail:u.rail,line:0});
    s.shells.push({i,type,target,point,end,flight,at:s.tick+flight});
    u.ready=s.tick+Math.round(specOf(u).reload*hz);
  }
  function guide(s,shell) {
    const {i,target,point,flight,at}=shell;
    const left=at-s.tick;
    if (left===flight) return;
    // Keep the last known destination after a kill. Never transfer the
    // missile to an unrelated target or damage a second unit on arrival.
    if(target.hp>0) shell.end=xy(target);
    if (!left) return;
    const next={x:point.x+(shell.end.x-point.x)/(left+1),y:point.y+(shell.end.y-point.y)/(left+1)};
    const lift=t=>Math.sin(Math.PI*t/flight)*Math.min(64,flight*2.6);
    s.events.push({kind:'missile',i,point:next,from:point,lift:lift(left),previousLift:lift(left+1),
      target:target.hp>0?shell.end:null});
    shell.point=next;
  }
  function fire(s,u) {
    const {type,i,volley}=u, spec=specOf(u);
    // A burst stays on its original target, even if a closer unit moves in.
    const target=volley ? volley.target : u.lock;
    if(s.v2&&volley&&!s.intel[i].has(target.id)){u.volley=null;return;}
    const diff = (target ? angle(u,target) : u.angle)-u.aim;
    // Turning exactly back on a retreat has two equally short solutions.
    // Pick the same side in local coordinates even across the +/- pi seam.
    let turn = Math.atan2(Math.sin(diff),Math.cos(diff));
    if(s.v2&&Math.abs(Math.abs(turn)-Math.PI)<1e-8)turn=(i?-1:1)*Math.PI;
    const limit = spec.traverse*Math.PI/(180*hz);
    u.aim+=Math.max(-limit,Math.min(limit,turn));
    if(s.v2&&target&&type==='GUNNER'&&!u.opened){
      const first=u.ai.variation?.first??(u.ai.serial*7)%12;
      u.ready=s.tick+first;u.opened=true;
    }
    if (!target || s.tick<(volley ? volley.next : u.ready)) return;
    if (!inRange(u,target,spec) || (!spec.indirect && !Geo.clear(s.map,u,target))) {
      if (u.lock===target) u.lock=null;
      u.volley=null;
      return;
    }
    if (Math.abs(turn)>limit+.01) { u.volley=null; return; }
    if (spec.guided) { launch(s,u,target); return; }
    const muzzle=Math.min(spec.muzzle,distance(u,target)*.5);
    const point={x:u.x+muzzle*Math.cos(u.aim),y:u.y+muzzle*Math.sin(u.aim)};
    const flight=Math.max(1,Math.ceil(hz*distance(point,target)/(spec.velocity||920)));
    const end=xy(target), round=volley?.round||0;
    if(s.v2&&(u.lane||type==='FORT')){
      if(!u.ammo||u.ai?.home){u.volley=null;return;}
      u.ammo--;
      if(u.lane&&(u.ammo===0||u.ammo===spec.ammo/2))s.players[i].inbox.push({
        kind:u.ammo?'ammoLow':'ammoEmpty',id:u.id,type,time:s.tick/hz});
      if(type==='FORT'&&!u.ammo)u.reloadAt=s.tick+spec.reloadTicks;
    }
    s.events.push({kind:'shot',i,type,model:u.model,point,end,flight,round,line:u.order?.line||0,id:u.id});
    s.shells.push({i,type,model:u.model,spec,end,target,at:s.tick+flight,origin:spec.burst?point:null,from:s.v2?point:null});
    if (!volley) u.ready=s.tick+Math.round(spec.reload*hz);
    if (spec.burst && (!s.v2 || u.ammo)) {
      const count=s.v2||target.type==='INFANTRY' ? spec.burst : spec.burst/2;
      u.volley=round+1<count ? {target,round:round+1,next:s.tick+spec.burstGap} : null;
    }else if(s.v2)u.volley=null;
  }

  function impact(s) {
    const damage=new Map();
    function hit(event,target,raw,splash=false) {
      let factor=event.type==='INFANTRY' && target.type==='MGV' ? .5 : 1;
      if(s.v2){
        if(target.type==='BASE'){
          const held=s.posts.filter(p=>p.owner===event.i).length;
          factor*=Math.min(1,.58+.2*held);
        }
        target.alertUntil=s.tick+hz*3;
      }
      const effective=Math.max(1,Math.round((raw-specOf(target).armor)*factor));
      damage.set(target,(damage.get(target)||0)+effective);
      event.hits.push({id:target.id,type:target.type,x:target.x,y:target.y,damage:effective,splash});
    }
    let pending=0;
    for (const shell of s.shells) {
      if (shell.type==='BASE') guide(s,shell);
      if (shell.at>s.tick) { s.shells[pending++]=shell; continue; }
      const {i,type,end,target}=shell, spec=shell.spec||characteristics(type);
      const event={kind:'impact',i,type,model:shell.model,point:end,hits:[]};
      if (shell.origin) event.origin=shell.origin;
      s.events.push(event);
      if (!spec.splash) {
        // A moving soldier can round a corner while the bullet is in flight.
        if (target.hp>0 && distance(target,end)<=specOf(target).radius+8 &&
            (!shell.from || Geo.clear(s.map,shell.from,target)))
          hit(event,target,spec.damage);
        continue;
      }
      // Both shells detonate where aimed. Only one hull can take the impact.
      // A different unit can move onto the landing point while the shell flies.
      const victims=s.armies[1-i], base=s.bases[1-i];
      let direct=target.type!=='GROUND' && target.hp>0 && distance(target,end)<=specOf(target).radius ? target : null;
      if (!direct) {
        direct=victims.find(v=>distance(v,end)<=specOf(v).radius);
        if (!direct && distance(base,end)<=baseStats.radius) direct=base;
      }
      if (direct) hit(event,direct,spec.damage);
      // A high arc clears cover on the way in. Fragments still travel at ground level.
      for (const victim of victims) {
        if (victim===direct || victim.type!=='INFANTRY') continue;
        const d=distance(end,victim);
        if (d<spec.splash && Geo.clear(s.map,end,victim))
          hit(event,victim,spec.splashDamage*(1-.85*d/spec.splash),true);
      }
    }
    s.shells.length=pending;
    for (const [u,total] of damage) {
      if(s.v2){
        // Cap simultaneous hits at remaining HP. Private hits never confirm an unseen soldier.
        const loss=Math.min(u.hp,total),attacker=1-u.i,publicTarget=u.type==='BASE'||u.type==='FORT'||u.type==='FACTORY';
        s.players[u.i].stats.damageReceived+=loss;
        if(s.intel[attacker].has(u.id)){
          const stats=s.players[attacker].stats;
          stats.damageDealt+=loss;
          if(publicTarget)stats.structureDamage+=loss;
          if(u.type==='FORT')stats.towerDamage=(stats.towerDamage||0)+loss;
          if(u.type==='BASE')stats.baseDamage=(stats.baseDamage||0)+loss;
        }
      }
      u.hp=Math.max(0,u.hp-total);
      if (u.hp) continue;
      s.events.push({kind:'boom',i:u.i,type:u.type,model:u.model,point:xy(u),line:u.order?.line||0,id:u.id});
      if (u.type==='BASE') continue;
      if(s.v2){
        if(u.type==='FACTORY'){BattleOps.industry.remove(s,u);continue;}
        if(u.type==='FORT'){BattleOps.construction.destroy(s,u);continue;}
      }
      const winner=s.players[1-u.i];
      winner.score+=s.rule.kill;
      winner.stats.kills++;
    }
    if (damage.size) {
      s.units=s.units.filter(u=>u.hp>0);
      if(s.v2){
        s.forts=s.forts.filter(u=>u.hp>0);
        for(const base of s.bases)if(!s.forts.some(f=>f.i===base.i)&&
          s.events.some(e=>e.kind==='boom'&&e.type==='FORT'&&e.i===base.i)){
          s.events.push({kind:'exposed',type:'BASE',i:base.i,id:base.id,point:xy(base)});
        }
      }
    }
  }
  function control(s) {
    for (const post of s.posts) {
      let mask=0;
      for (const u of s.units) if ((!s.v2||u.type!=='SCOUT')&&distance(u,post)<=postRadius) mask|=1<<u.i;
      const side=mask===1 ? 0 : mask===2 ? 1 : -1;
      const capturer=side===post.owner ? -1 : side;
      if (capturer!==post.capturer) post.progress=0;
      post.capturer=capturer;
      if (capturer>=0) {
        post.progress+=1/hz;
        if (post.progress>=1-1e-8) {
          post.owner=capturer; post.capturer=-1; post.progress=0;
        }
      }
      if (post.owner>=0 && s.tick%(2*hz)===0) {
        const p=s.players[post.owner];
        p.stats.control+=s.rule.control;
        p.score+=s.rule.control;
      }
    }
    if (s.tick%hz===0) s.players.forEach((p,i)=>{
      const n=revenue(s,i);p.funds+=n;p.stats.income+=n;p.stats.postIncome+=n-s.rule.income;
    });
  }
  function step(s) {
    if (s.done) return;
    s.events=[];
    if(s.v2 && s.tick%BattleOps.period===0)BattleOps.production(s,reinforce);
    if (s.tick%(s.v2?BattleOps.period:8)===0) decide(s);
    else if(s.v2&&BattleOps.ready(s)){
      // Commit returned commands between observations without delivering more events.
      BattleOps.refresh(s);
      for(const i of [0,1])BattleOps.commit(s,i);
    }
    s.tick++;
    move(s);
    for (const u of s.units) fire(s,u);
    if(s.v2)for(const f of s.forts)fire(s,f);
    else for(const b of s.bases)fire(s,b);
    impact(s);
    control(s);
    if(s.v2){
      UnitAI.transfer(s);
      BattleOps.industry.advance(s);
      BattleOps.construction.advance(s,BattleOps.tower);
      for(const e of s.events){
        if(e.kind==='impact')for(const h of e.hits)s.players[1-e.i].inbox.push({kind:'hit',id:h.id,x:h.x,y:h.y,group:s.identities.get(h.id)?.group,damage:h.damage,type:e.type,time:s.tick/hz});
        if(e.kind==='supply')s.players[e.i].inbox.push({kind:e.kind,id:e.id,to:e.to,amount:e.amount,type:e.type,time:s.tick/hz});
        if(e.kind==='boom'||e.kind==='restock'||e.kind==='exposed')s.players[e.i].inbox.push({kind:e.kind,id:e.id,x:e.point?.x,y:e.point?.y,group:s.identities.get(e.id)?.group,type:e.type,time:s.tick/hz});
      }
    }
    const [blue,orange]=s.bases;
    if (!blue.hp || !orange.hp) {
      s.done=true;
      s.winner=blue.hp===orange.hp ? -1 : blue.hp ? 0 : 1;
    }
    if(s.done&&s.v2){
      BattleOps.observe(s);
      for(const i of [0,1]){
        try{
          BattleOps.commit(s,i,BattleOps.plan(s,i,sense(s,i),s.winner===-1?0:s.winner===i?1:-1));
          // A finished match has no later commit boundary, including for END.
          s.players[i].decisions.clear();
        }
        catch(err){err.side=i;throw err;}
      }
    }
  }
  function snapshot({x,y,i,angle,aim,type,hp,maxHp,id}) {
    return {x,y,i,angle,aim,type,hp,maxHp,id};
  }
  // The rolling replay holds over a million positions. Store seven scalars per
  // unit, decode only the visible frame and never feed rounding back into play.
  let lastData, lastUnits;
  function unitSnapshot(units,s,goals) {
    const data=new Float32Array(units.length*7);
    let k=0;
    for(const u of units) {
      data[k++]=u.x;data[k++]=u.y;data[k++]=u.angle;data[k++]=u.aim;
      data[k++]=u.hp;data[k++]=u.id;
      if(s.v2){
        // Extra replay data: the two coordinates and order fit in 26 bits.
        goals[(k-6)/7]=Math.round(u.dest?.x??u.x)|(Math.round(u.dest?.y??u.y)<<11)|((u.task||0)<<21);
        data[k++]=u.i|(s.intel[1-u.i].has(u.id)?2:0)|(u.ammo<<2)|
          (UnitAI.stances.indexOf(u.stance)<<10)|(UnitAI.actions.indexOf(u.action)<<12);
      }else data[k++]=types.indexOf(u.type)*2+u.i;
    }
    return data;
  }
  function unpack(data,profile,goals,cargo,groups,orders) {
    if(data===lastData) return lastUnits;
    const units=[];
    for(let k=0;k<data.length;k+=7) {
      const goal=goals?.[k/7],code=data[k+6],spec=profile?.get(data[k+5]),type=spec?.type||types[code>>1];
      units.push({x:data[k],y:data[k+1],angle:data[k+2],aim:data[k+3],hp:data[k+4],
        id:data[k+5],i:code%2,type,maxHp:spec?.hp||stats[type].hp,
        ...(spec?{spec,model:spec.model,group:groups?.[k/7]||'',decision:orders[k/7],ammo:(code>>2)&255,cargo:cargo[k/7],spotted:!!(code&2),goalX:goal&2047,goalY:(goal>>11)&1023,task:goal>>21,action:UnitAI.actions[code>>12],stance:UnitAI.stances[(code>>10)&3]}:{})});
    }
    lastData=data;lastUnits=units;
    return units;
  }
  function frame(s) {
    const goals=s.v2?new Uint32Array(s.units.length):null;
    const cargo=s.v2?Uint8Array.from(s.units,u=>u.cargo):null;
    const groups=s.v2&&s.players.some(p=>p.groups.size)?s.units.map(u=>u.group):null;
    const orders=s.v2?s.units.map(u=>u.ai.request?.decision||u.ai.support?.decision||u.decision):null;
    const data=unitSnapshot(s.units,s,goals),profile=s.profile;
    const sites=s.v2&&s.forts.length<BattleOps.construction.rules.maxTowers*s.players.length?s.players.flatMap(p=>p.sites.filter(site=>site.destroyed).map(BattleOps.construction.snapshot)):[];
    const factories=s.factories?.map(f=>({...BattleOps.industry.snapshot(f),spec:f.spec,spotted:s.intel[1-f.i].has(f.id)}));
    const forts=s.forts?.map(f=>({...snapshot(f),spec:f.spec,ammo:f.ammo,reloadLeft:Math.max(0,f.reloadAt-s.tick),spotted:s.intel[1-f.i].has(f.id)}));
    return {
      tick:s.tick,events:s.v2?s.events.map(e=>({...e,spotted:s.intel[1-e.i]?.has(e.id)})):s.events,sites,factories,get units(){return unpack(data,profile,goals,cargo,groups,orders);},bases:s.bases.map(b=>({...snapshot(b),spec:b.spec,protected:b.protected,spotted:s.v2&&s.intel[1-b.i].has(b.id)})),forts,
      posts:s.posts.map(p => ({...p})),
      players:s.players.map((p,i) => ({
        score:p.score,line:p.line,funds:p.funds,income:revenue(s,i),baseHP:s.bases[i].hp,baseMax:s.bases[i].maxHp,
        ...(s.v2?{orders:p.bus.feed.rows,trail:p.observer.trail,scouts:s.units.filter(u=>u.i===i&&u.type==='SCOUT').length,engineers:s.units.filter(u=>u.i===i&&u.type==='ENGINEER').length,carriers:s.units.filter(u=>u.i===i&&u.type==='SUPPLY').length,
          lowAmmo:s.units.filter(u=>u.i===i&&u.type==='GUNNER'&&u.ammo<=24).length,
          cargo:s.units.reduce((n,u)=>n+(u.i===i?u.cargo:0),0),activeFactories:p.activeFactories,queue:p.queue.length,training:p.queue[0]?.model,trainingTime:p.queue.length?Math.max(0,p.queue[0].at-s.tick)/hz:0,phase:p.phase,limit:s.rule.limit,visible:s.units.filter(u=>u.i!==i&&s.intel[i].has(u.id)).length,towers:s.forts.filter(f=>f.i===i).length}:{}),units:s.units.filter(u => u.i===i).length
      }))
    };
  }
  return {createAsync,recording,replay,close,create,step,frame,rules,stats,baseStats,hz,get objective(){return objective();},sense,limit,postRadius,budget,roster};
})();
if (typeof module !== 'undefined') module.exports = RTS;
