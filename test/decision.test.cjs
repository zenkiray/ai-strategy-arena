const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const Tactics=require('../src/tactics.js');
const map={seed:729,walls:[],clearance:12};
const idle=BattleOps.compile('function decide(context){return []}');
const to=(s,tick)=>{while(!s.done&&s.tick<tick)RTS.step(s);};
const rows=s=>s.players[0].history.flat();
const muster={action:'muster',type:'GUNNER',count:2,lane:'MID'};
const defend={action:'defend',group:'预备队',target:'BASE',id:'task'};
const remember=value=>({action:'setMemory',key:'direction',value,requires:'task'});
const hit=s=>s.players[0].inbox.push({kind:'hit',id:s.bases[0].id,time:s.tick/30,damage:4,x:165,y:405});
const replay=s=>{
  const copy=RTS.replay(s.map,JSON.parse(JSON.stringify(RTS.recording(s))));
  to(copy,s.tick);
  assert.deepEqual(copy.units.map(u=>[u.id,u.x,u.y,u.group,u.hp,u.ammo,u.order?.name]),
    s.units.map(u=>[u.id,u.x,u.y,u.group,u.hp,u.ammo,u.order?.name]));
  assert.equal(copy.players[0].funds,s.players[0].funds);
  assert.deepEqual(copy.players[0].memory,s.players[0].memory);
};
test('normal request pending, urgent defense wins, independent prepaid order still commits',async()=>{
  let normal,urgent;
  const seen=[];
  const provider=BattleOps.provider(c=>{
    seen.push(c);
    if(c.phase==='SETUP')return [muster];
    if(c.phase==='START')return [{action:'createGroup',group:'预备队',count:1,type:'GUNNER'},
      {action:'after',name:'probe',seconds:0.2},{action:'after',name:'next',seconds:0.4}];
    if(c.urgent)return new Promise(resolve=>urgent=resolve);
    if(c.events.some(e=>e.kind==='timer.fired'&&e.data.name==='probe'))return new Promise(resolve=>normal=resolve);
    return [];
  });
  const s=await RTS.createAsync(map,[provider,idle],0,120),p=s.players[0];
  to(s,7);assert.ok(normal);
  hit(s);to(s,13);assert.ok(urgent);
  assert.equal(p.decisions.pending.size,2);
  assert.equal(seen.at(-1).events[0].kind,'base.damaged');
  assert.equal(seen.at(-1).intel.enemies.length,0);
  assert.equal(seen.at(-1).intel.towers.length,0);
  assert.ok(s.players[1].metrics.decisions>0);
  urgent([defend,remember('BASE')]);
  await Promise.resolve();
  assert.equal(p.memory.direction,undefined);
  to(s,16);
  assert.equal(p.memory.direction,'BASE');
  const before=p.funds;
  normal([{...defend,action:'attack',target:'BOTTOM'},remember('BOTTOM'),{action:'produce',type:'GUNNER',lane:'TOP',ifQueueEmpty:true}]);
  await Promise.resolve();
  to(s,17);
  assert.deepEqual(rows(s).slice(-3).map(r=>r.reason||r.status),['STALE_ORDER','DEPENDENCY_FAILED','accepted']);
  assert.equal(p.funds,before-11);
  assert.equal(p.queue.length,1);
  assert.equal(p.memory.direction,'BASE');
  assert.equal(s.units.find(u=>u.group==='预备队').order.name,'defend');
  to(s,19);
  const resumed=seen.at(-1);
  assert.equal(resumed.tick,18);
  assert.ok(resumed.results.some(r=>r.reason==='STALE_ORDER'));
  assert.equal(seen.flatMap(c=>c.events).filter(e=>e.data.name==='next').length,1);
  assert.ok(resumed.events.some(e=>e.data.name==='next'));
  assert.equal(resumed.memory.direction,'BASE');
  const n=seen.length;
  replay(s);assert.equal(n,seen.length);
});
test('timeout cancels provider, close ignores late answers and invalid rows are isolated',async()=>{
  let signal,late;
  const source=BattleOps.provider((c,sig)=>{
    if(c.phase==='SETUP')return [muster];
    if(c.phase==='START'){signal=sig;return new Promise(r=>late=r);}
    return [];
  },0.2);
  for(const close of [false,true]){
    const s=await RTS.createAsync(map,[source,idle]);
    to(s,1);
    if(close)RTS.close(s);else to(s,7);
    assert.ok(signal.aborted);
    late([{action:'setMemory',key:'leak',value:true}]);
    await Promise.resolve();
    assert.equal(s.players[0].decisions.completed.length,0);
    assert.equal(rows(s)[0]?.reason,close?undefined:'TIMEOUT');
  }
  const cycle={};cycle.self=cycle;
  const broken=BattleOps.provider(c=>c.phase==='SETUP'?[muster]:[cycle,{action:'fake'},{action:'setMemory',key:'合法',value:7}]);
  const s=await RTS.createAsync(map,[broken,idle]);to(s,1);
  assert.deepEqual(rows(s).map(r=>r.status),['rejected','rejected','accepted']);
  assert.equal(s.players[0].memory.合法,7);
});
test('isolated offline context, timers, bounded signal chains and replay beyond the rolling window',()=>{
  for(const body of ['context.memory.x=1;return []','return {}','return fetch("x")','return [window]']){
    assert.throws(()=>BattleOps.compile('function decide(context){'+body+'}'));
  }
  const program=BattleOps.compile(`function decide(context){
    if(context.phase==="SETUP")return [{action:"muster",type:"GUNNER",lane:"MID",count:1}];
    if(context.phase==="START")return [{action:"holdPosition",type:"ALL"},{action:"setFireMode",type:"ALL",mode:"HOLD"},
      {action:"emit",target:"BASE",name:"loop"},{action:"every",name:"check",seconds:2}];
    const out=[];
    for(const e of context.events){
      if(e.kind==="signal.received")out.push({action:"emit",target:"BASE",name:"loop",eventId:e.id});
      if(e.kind==="timer.fired")out.push({action:"setMemory",key:"n",value:(context.memory.n??0)+1});
    }
    return out;
  }`);
  const s=RTS.create(map,[program,program],13,120);
  to(s,2800);
  assert.ok(rows(s).some(r=>r.reason==='CHAIN_LIMIT'));
  assert.equal(s.players[0].memory.n,46);
  assert.ok(s.players[0].decisions.history.length<=64);
  replay(s);
});
test('all shipped programs run in both room sizes without interpreter errors',()=>{
  for(const n of [120,200])for(const [name,src] of Object.entries(Tactics)){
    const s=RTS.create(Geo.battlefield(5083),[BattleOps.compile(src),idle],137,n);
    to(s,42);
    assert.ok(!rows(s).some(r=>r.action==='decide'),name);
    assert.ok(rows(s).some(r=>r.status==='accepted'),name);
  }
});

test('late commands filter reassigned units, reject replaced groups and preserve newer memory',async()=>{
  for(const replace of [true,false]){
    let resolve;
    const group={action:'createGroup',group:'预备队',count:2};
    const provider=BattleOps.provider(c=>{
      if(c.phase==='SETUP')return [muster];
      if(c.phase==='START')return [group,{action:'after',name:'plan',seconds:0.2}];
      if(c.urgent)return [
        ...(replace?[{action:'disbandGroup',group:'预备队'},group]:[{action:'leaveGroup',unitId:c.units[0].id}]),
        {action:'defend',unitId:c.units[0].id,target:'BASE'},
        {action:'setMemory',key:'direction',value:'BASE'}
      ];
      if(c.events.some(e=>e.kind==='timer.fired'))return new Promise(r=>resolve=r);
      return [];
    });
    const s=await RTS.createAsync(map,[provider,idle]);
    to(s,7);hit(s);to(s,13);
    resolve([{...defend,action:'attack',target:'TOP',priority:100},
      {action:'setMemory',key:'direction',value:'TOP'},
      {action:'setMemory',key:'other',value:true}]);
    await Promise.resolve();to(s,15);
    const [a,b,c]=rows(s).slice(-3);
    if(replace)assert.equal(a.reason,'GROUP_REPLACED');
    else assert.deepEqual(a.targets,[s.units[1].id]);
    assert.equal(b.reason,'STALE_ORDER');
    assert.equal(c.status,'accepted');
    assert.equal(s.units[0].order.name,'defend');
    assert.equal(s.players[0].memory.direction,'BASE');
    replay(s);
  }
});

test('malformed setup falls back locally, invalid targets reveal no enemy information, overspending is refused',async()=>{
  const bad=BattleOps.provider(c=>{
    if(c.phase==='SETUP')return [muster,{action:'setTowerLayout',points:Array(4).fill({x:165,y:405})}];
    return [];
  });
  const s=await RTS.createAsync(map,[bad,idle]);
  assert.equal(s.players[0].setupError,'INVALID_LAYOUT');
  assert.equal(s.players[0].stats.initial,120);
  const provider=BattleOps.provider(c=>{
    if(c.phase==='SETUP')return [muster];
    if(c.phase!=='START')return [];
    assert.equal(c.intel.enemyBase.hp,null);
    const attack={action:'attackUnit',type:'ALL',targetId:c.intel.enemyBase.id};
    const buy={action:'produce',type:'GUNNER',lane:'TOP'};
    return [attack,{...attack,targetId:999999},buy,buy,{action:'note',text:'still alive'}];
  });
  const game=await RTS.createAsync(map,[provider,idle]);
  game.players[0].funds=11;
  to(game,1);
  assert.deepEqual(rows(game).map(c=>c.reason||c.status),['TARGET_UNAVAILABLE','TARGET_UNAVAILABLE','accepted','INSUFFICIENT_FUNDS','accepted']);
  assert.equal(game.players[0].queue.length,1);
  assert.equal(game.players[0].funds,0);
});

test('combat replay reaches identical objectives, budget, damage and winner without executing either strategy',()=>{
  const programs=[Tactics.flank,Tactics.line].map(BattleOps.compile);
  const s=RTS.create(Geo.battlefield(729),programs,0,120);
  to(s,6000);assert.ok(s.done);
  for(const program of programs)program.evaluate=()=>assert.fail('replay invoked a strategy');
  const copy=RTS.replay(s.map,JSON.parse(JSON.stringify(RTS.recording(s))));
  to(copy,s.tick);
  assert.equal(copy.winner,s.winner);
  assert.deepEqual(copy.posts,s.posts);
  assert.deepEqual(copy.bases.map(b=>b.hp),s.bases.map(b=>b.hp));
  assert.deepEqual(copy.players.map(p=>p.funds),s.players.map(p=>p.funds));
  assert.deepEqual(copy.players.map(p=>p.bus.feed.rows),s.players.map(p=>p.bus.feed.rows));
  assert.throws(()=>RTS.replay(Geo.battlefield(730),RTS.recording(s)),/REPLAY_MISMATCH/);
});

test('async decisions that arrive during pause or after victory cannot change the finished battle',async()=>{
  let release,aborted;
  const provider=BattleOps.provider((c,signal)=>{
    if(c.phase==='SETUP')return [muster];
    if(c.phase==='END')return [{action:'note',text:'done'},{action:'produce',type:'GUNNER',lane:'TOP'}];
    aborted=signal;return new Promise(r=>release=r);
  });
  const s=await RTS.createAsync(map,[provider,idle]);
  to(s,1);s.bases[1].hp=0;RTS.step(s);
  assert.ok(s.done&&aborted.aborted);
  release([{action:'setMemory',key:'leak',value:1}]);await Promise.resolve();
  assert.equal(s.players[0].decisions.completed.length,0);
  assert.deepEqual(rows(s).map(r=>r.reason||r.status),['accepted','WRONG_PHASE']);
});

test('offline casualties use actual position and expire at exactly ten seconds without resetting totals',()=>{
  const program=BattleOps.compile(`function decide(c){
    if(c.phase==="SETUP")return [{action:"muster",type:"SUPPLY",lane:"TOP",count:2}];
    if(c.phase==="START")return [{action:"holdPosition",type:"ALL"},{action:"every",name:"observe",seconds:1}];
    const loss=c.battlefield.casualties;
    return [{action:"setMemory",key:"total",value:loss.total},
      {action:"setMemory",key:"supply",value:getCommandState().casualties.byType.SUPPLY},
      {action:"setMemory",key:"mid",value:loss.last10s.byLane.MID}];
  }`);
  const s=RTS.create(map,[program,program],0,120);
  to(s,29);
  const target=s.units.find(u=>!u.i);
  Object.assign(target,{x:300,y:405});
  s.shells.push({type:'GUNNER',spec:{damage:9999},i:1,at:30,target,end:{x:300,y:405}});
  to(s,330);
  assert.deepEqual({...s.players[0].memory},{total:1,supply:1,mid:1});
  assert.deepEqual({...s.players[1].memory},{total:0,supply:0,mid:0});
  to(s,331);
  assert.deepEqual({...s.players[0].memory},{total:1,supply:1,mid:0});
});
