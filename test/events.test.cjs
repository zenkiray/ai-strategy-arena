const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'})){
  global[key]=require('../src/'+file+'.js');
}
const {catalog}=require('../src/events.js');
const library=require('../src/library.js');
const one='muster(GUNNER,MID,1);';
const idle=one+'function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}';
function arena(a,b=idle){
  return RTS.create(Geo.battlefield(729),[a,b].map(BattleOps.compile));
}
function until(s,t){
  while(!s.done&&s.tick<=t)RTS.step(s);
  return s.players[0].memory;
}
test('only event handlers are legal entrypoints, with every registered name and no host callbacks',()=>{
  const keys=catalog.all.map(e=>e.name);
  assert.equal(new Set(keys).size,catalog.all.length);
  const script=keys.map(k=>'function '+k+'(e){}').join('');
  assert.equal(BattleOps.compile(script).handlers.size,catalog.all.length);
  for(const bad of ['attack(ALL,BASE)','function decide(){}','function onTypo(){}','function onStart(){}','function onMatchstarted(){}',
    'function onUnitDamaged(x,y){}','function onMatchStarted(){onMatchStarted()}','function onSignalReceived(e){eval(e.data)}','function onMatchStarted(){window.alert()}']){
    assert.throws(()=>BattleOps.compile(bad));
  }
});
test('new library ignores old data and stores only legal event scripts',()=>{
  const previous='ai-strategy-arena.rts.library.events.v3';
  const db=new Map([[previous,'old data']]);
  const storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
  const make=()=>library.create(BattleOps.compile,storage);
  const lib=make();assert.equal(lib.items.length,0);
  assert.equal(lib.warning,'');
  assert.equal(JSON.parse(lib.snapshot()).format,'ai-strategy-arena.rts.library.events.v5');
  assert.throws(()=>lib.add('old.js','attack(ALL,MID)'));
  const a=lib.add('new.js',idle);lib.picks[1]=a;lib.save();
  assert.equal(make().picks[1].source,idle);
  assert.equal(db.get(previous),'old data');
  assert.throws(()=>lib.parse(JSON.stringify({format:'code-arena.rts.library.v1',items:[],picks:[null,null]})));
});
test('timers align to decisions, support cancellation, and cannot duplicate a named job',()=>{
  const s=arena(one+`function onMatchStarted(){
    memory.log=[];after("gone",0.2);cancel("gone");at("clock",2);every("tick",1);
    after("once",1.2);after("once",0.21);
  }
  function onTimerFired(e){memory.log.push(e.name+time);if(e.name==="clock")cancel("tick");}`);
  assert.deepEqual(until(s,130).log,['once0.4','tick1','clock2']);
  for(const src of ['every("spam",0.2)','after("bad",-1)','at("bad",0)','priority(102)','watchGroup("x",0.2,0.3)'])
    assert.throws(()=>until(arena('function onMatchStarted(){'+src+'}'),0));
});
test('delayed signals are isolated, immutable, deduplicated and visible in the decision report',()=>{
  const s=arena(one+`function onMatchStarted(){
    const msg={id:myUnits[0].id,list:[1]};emit(BASE,"援助",msg,0.4);msg.list[0]=2;emit(BASE,"援助",msg,0.4);
  }
  function onSignalReceived(e){memory.x=e.data.list[0];memory.target=e.target;retreatUnit(e.data.id);note("<tag>")}`);
  assert.equal(until(s,11).x,undefined);
  const m=until(s,12);assert.equal(m.x,1);assert.equal(m.target,'BASE');
  const p=s.players[0];
  assert.equal(p.bus.stats.counts.onSignalReceived,1);assert.equal(s.units[0].order.name,'retreatUnit');
  assert.equal(new Set(p.bus.log.map(r=>r.chain)).size,1);
  assert.equal(s.players[1].bus.stats.counts.onSignalReceived,undefined);
  assert.throws(()=>until(arena('function onMatchStarted(){emit(ALL,"x",{a:1})}function onSignalReceived(e){e.data.a=3}'),6),/改写/);
});
test('cycle cutoff is local to the chain, not the player or other tasks',()=>{
  const s=arena(one+`function onMatchStarted(){emit(BASE,"A");at("ok",4)}
    function onSignalReceived(e){emit(ALL,e.name==="A"?"B":"A")}
    function onTimerFired(e){memory.done=e.name;attack(ALL,BASE)}`);
  assert.equal(until(s,140).done,'ok');
  const p=s.players[0];assert.equal(p.bus.stats.counts.onSignalReceived,12);assert.equal(p.bus.stats.stopped,1);
  assert(p.bus.log.some(v=>v.action.includes('中止')));assert.equal(p.bus.pending.length,0);
  assert.equal(s.units[0].order.name,'attack');
});
test('default order channels, emergency override, expiry and stale orders',()=>{
  const s=arena('muster(GUNNER,MID,2);'+`function onMatchStarted(){
    createGroup("A",2);retreatUnit(myUnits[0].id);attack("A",TOP);defend(ALL,MID);
    setStance(ALL,CAUTIOUS);setFireMode(ALL,HOLD);emit(ALL,"late",null,1.6);
    at("urgent",0.2);at("retry",0.6);at("resume",1.2);
  }
  function onTimerFired(e){
    if(e.name==="urgent"){priority(95,1);defend(ALL,BASE)}
    else attack(myUnits[0].id,MID);
  }
  function onSignalReceived(e){retreatUnit(myUnits[0].id)}`);
  until(s,0);const [a,b]=s.units;
  assert.equal(a.order.name,'retreatUnit');assert.equal(b.order.name,'attack');
  assert.equal(a.stance,'CAUTIOUS');assert.equal(a.fireMode,'HOLD');
  until(s,19);assert.equal(a.order.name,'defend');assert.equal(b.order.args[1],'BASE');
  until(s,50);assert.equal(a.order.name,'attack');
});
test('4/12 triggers once, hysteresis rearms, no phantom requests after recovery',()=>{
  const s=arena(`muster(GUNNER,MID,12);
    function onMatchStarted(){createGroup("A",12);watchGroup("A",0.3,0.1);holdPosition(ALL)}
    function onGroupAmmoLow(e){memory.n=(memory.n??0)+1;memory.r=e.ratio;emit(BASE,"求援")}
    function onGroupAmmoRecovered(e){memory.recovered=true}
    function onSignalReceived(e){memory.signal=true}`);
  until(s,0);const guns=s.units.slice(0,12);
  guns.slice(0,3).forEach(u=>u.ammo=12);assert.equal(until(s,24).n,undefined);
  guns[3].ammo=12;assert.equal(until(s,41).n,undefined);assert.equal(until(s,42).n,1);
  assert.equal(until(s,48).signal,true);assert.equal(s.players[0].memory.r,1/3);
  guns[3].ammo=48;until(s,60);guns[3].ammo=12;assert.equal(until(s,84).n,1);
  guns.forEach(u=>u.ammo=48);assert(until(s,102).recovered);
  guns.slice(0,4).forEach(u=>u.ammo=12);assert.equal(until(s,126).n,2);
  guns.forEach(u=>u.ammo=48);until(s,150);
  guns.slice(0,4).forEach(u=>u.ammo=12);until(s,156);
  guns.forEach(u=>u.ammo=48);assert.equal(until(s,180).n,2);
});
test('disband and recreation invalidate old signals and do not count as deaths',()=>{
  const s=arena(one+`function onMatchStarted(){createGroup("A",1);emit("A","late",1,1);after("reset",0.4)}
    function onTimerFired(e){disbandGroup("A");createGroup("A",1)}
    function onGroupWipedOut(e){memory.wiped=true}
    function onSignalReceived(e){memory.stale=true}`);
  const m=until(s,60);assert(!m.stale&&!m.wiped);
  assert.equal(s.players[0].bus.stats.stopped,1);
});
test('damage coalesces, death retains group, no hidden kill message',()=>{
  const a=one+`function onMatchStarted(){createGroup("A",1);holdPosition(ALL)}
    function onUnitDamaged(e){memory.hits=e.count;memory.damage=e.damage}
    function onUnitDied(e){memory.dead=e.group}
    function onGroupWipedOut(e){memory.wiped=e.group}
    function onGroupLossThresholdReached(e){memory.loss=e.lost}`;
  const s=arena(a,idle);until(s,6);
  const u=s.units[0];u.hp=5;
  for(let j=0;j<2;j++)s.shells.push({type:'GUNNER',spec:u.spec,i:1,at:s.tick+1,target:u,end:{x:u.x,y:u.y}});
  const m=until(s,30);
  assert.equal(m.hits,2);assert.equal(m.damage,8);assert.equal(m.dead,'A');assert.equal(m.wiped,'A');assert.equal(m.loss,1);
});
test('terminal callback records outcome only and drops remaining tasks',()=>{
  const s=arena(one+`function onMatchStarted(){at("later",80)}
    function onMatchEnded(e){memory.result=e.result;note("done");deploy(GUNNER,TOP);after("bad",1)}`);
  until(s,0);s.bases[1].hp=0;
  assert.equal(until(s,2).result,1);assert(s.done);
  assert.equal(s.players[0].bus.timers.size,0);assert.equal(s.players[0].queue.length,0);
  assert.equal(s.players[0].bus.log.at(-1).action,'done');
});
test('every subscribed event can share the same 200 v 200 replay, with repeatable results',()=>{
  const tactics=require('../src/tactics.js');
  const decorate=src=>src+'\n'+catalog.all.map(e=>e.name)
    .filter(k=>!src.includes('function '+k+'('))
    .map(k=>'function '+k+'(e){memory.last=e.chainId}').join('\n');
  const scripts=[decorate(tactics.flank),decorate(tactics.line)];
  function simulate(pair){
    const s=RTS.create(Geo.battlefield(729),pair.map(BattleOps.compile),0,200);
    assert.equal(s.units.length,400);
    until(s,300*RTS.hz);
    assert(s.done);
    return s.players.map((p,i)=>{
      assert(p.bus.stats.counts.onUnitDamaged>0);
      assert(p.bus.stats.counts.onMatchEnded===1);
      assert.equal(p.bus.stats.stopped,0);
      assert(p.metrics.maxSteps<120000);
      return {hp:s.bases[i].hp,stats:p.bus.stats,log:p.bus.log};
    });
  }
  const first=simulate(scripts);
  assert.deepEqual(first,simulate(scripts));
  assert.deepEqual(first.map(t=>t.hp),simulate(scripts.slice().reverse()).reverse().map(t=>t.hp));
});
test('signals are cancelled after their lifetime and bounded even when callbacks fan out',()=>{
  const a=one+`function onMatchStarted(){emit(ALL,"lost",0,31);for(let n=0;n<80;n++)emit(BASE,"msg"+n)}
  function onSignalReceived(e){memory.n=(memory.n??0)+1;if(e.name==="lost")memory.lost=true}`;
  const s=arena(a);const m=until(s,950);
  assert.equal(m.n,63);assert(!m.lost);assert.equal(s.players[0].bus.pending.length,0);
  assert(s.players[0].bus.stats.stopped>=17);
});
test('fog transitions use last known positions and never report unseen death',()=>{
  const s=arena(one+`function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}
    function onEnemySpotted(e){memory.x=e.x}
    function onEnemyLost(e){memory.old=e.x}
    function onEnemyRediscovered(e){memory.found=true}
    function onEnemyIntelExpired(e){memory.expired=true}
    function onUnitDied(e){memory.dead=true}`);
  const [a,b]=s.units;
  a.y=405;b.y=405;until(s,5);b.x=a.x+100;b.order.at.x=b.x;
  const last=b.x;until(s,12);const lastKnown=s.players[0].contacts.get(b.id).x;b.x=1111;b.order.at.x=b.x;until(s,48);
  assert.equal(s.players[0].memory.x,last);
  assert.equal(s.players[0].memory.old,lastKnown);
  b.x=last;b.order.at.x=last;until(s,84);assert(s.players[0].memory.found);
  s.units.pop();until(s,490);assert(s.players[0].memory.expired);assert(!s.players[0].memory.dead);
});

test('catalog is complete, named by domain, and fields are projected without engine metadata',()=>{
  for(const e of catalog.all){
    assert.ok(e.name.startsWith('on'+e.domain));
    assert.equal(e.seconds,e.delay*BattleOps.period/RTS.hz);
    assert.ok(Object.isFrozen(e.fields));
    assert.equal(catalog.keys[e.name.slice(2)],e.name);
  }
  assert.throws(()=>catalog.project('onUnitDied',{id:2,group:''}),/type/);
  assert.deepEqual(catalog.project('onMatchStarted',{internal:true}),{});
});
test('phase notifications keep the parent chain and use the contract delay once',()=>{
  const s=arena(one+`function onMatchStarted(e){
    memory.root=e.chainId;phase("first");
  }
  function onMatchPhaseChanged(e){
    memory.log=[e.name,e.time,e.deliveredAt,e.kind,e.domain,e.chainId,e.depth];
  }`);
  assert.equal(until(s,5).log,undefined);
  const m=until(s,6);
  assert.deepEqual(m.log,['first',0,.2,'onMatchPhaseChanged','Match',m.root,1]);
});
test('both sides of a transfer get the same accounting, and tower hits stay separate',()=>{
  const s=arena(one+'muster(SUPPLY,MID,1);'+`function onMatchStarted(){holdPosition(ALL)}
    function onUnitSupplyReceived(e){memory.receiver=[e.id,e.from,e.amount,e.type]}
    function onUnitSupplyDelivered(e){memory.sender=[e.to,e.id,e.amount,e.type]}
    function onTowerDamaged(e){memory.tower=[e.id,e.count,e.damage,e.ally]}
    function onUnitDamaged(e){memory.falseHit=e.id}`);
  const [u,v]=s.units,f=s.forts.find(t=>!t.i);
  u.ammo=12;Object.assign(u,{x:320,y:405});Object.assign(v,{x:348,y:405});
  for(let i=0;i<2;i++)s.shells.push({type:'GUNNER',spec:u.spec,i:1,at:1,target:f,end:{x:f.x,y:f.y}});
  const m=until(s,30);
  assert.deepEqual(m.receiver,[u.id,v.id,24,'GUNNER']);
  assert.deepEqual(m.sender,[u.id,v.id,24,'SUPPLY']);
  assert.deepEqual(m.tower,[f.id,2,8,true]);
  assert.equal(m.falseHit,undefined);
});
test('a watched cluster crossing down emits once, hiding the internal watch version',()=>{
  const s=arena(one+`function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD);watchArea("A",720,405,50,1)}
    function onAreaClusterDispersed(e){memory.exit=[e.name,e.count,e.ids.length,e.version??0,e.time,e.deliveredAt]}`);
  const [a,b]=s.units;
  Object.assign(a,{x:620,y:405});Object.assign(b,{x:720,y:405});
  until(s,30);
  b.x=b.order.at.x=790;
  const m=until(s,90);
  assert.deepEqual(m.exit,['A',0,0,0,1.2,2]);
  assert.equal(s.players[0].bus.stats.counts.onAreaClusterDispersed,1);
});

test('preflight distinguishes possible timer renewal from one-way handoffs',()=>{
  const inspect=body=>BattleOps.compile('function onTimerFired(job){\n'+body+'\n}').warnings;
  assert.deepEqual(inspect('if(job.name==="开工")after("开工",0.2)'),[
    {code:'TIMER_RENEWAL',api:'after',task:'开工',line:2}
  ]);
  assert.equal(inspect('if(job.name!=="retry")return;\nat(job.name,time+2)')[0].task,'retry');
  assert.equal(inspect('after(job.name,1)')[0].task,'job.name');
  assert.deepEqual(inspect('if(job.name==="A")after("B",1);else if(job.name==="B")after("C",1)'),[]);
  assert.deepEqual(inspect('if(job.name!=="A")return;after("B",1)'),[]);
  assert.deepEqual(inspect('job.name==="A" && after("B",1); // after("A",1)'),[]);
  assert.deepEqual(inspect('if(job.name==="A")every("A",1)'),[]);
  const helper=BattleOps.compile('function onTimerFired(e){if(e.name==="abc")schedule()}\nfunction schedule(){after("abc",0.2)}');
  assert.equal(helper.warnings[0].line,2);
  for(const source of Object.values(require('../src/tactics.js')))assert.deepEqual(BattleOps.compile(source).warnings,[]);
});

test('self-renewal hits the depth limit at the actual call site while every and factory callbacks continue',()=>{
  const s=arena(one+`function onMatchStarted(){
    memory.count=0;memory.pulses=[];memory.ready=0;after("开工",0.2);every("巡检",1)
  }
  function onTimerFired(e){
    if(e.name==="开工"){
      memory.count++;
      after("开工",0.2);
    }else memory.pulses.push([e.depth,e.chainId]);
  }
  function onFactoryReady(){if(deployReady)produce(GUNNER,MID);memory.ready++}`);
  const opening=RTS.frame(s),p=s.players[0];
  until(s,71);
  assert.equal(p.bus.stats.stopped,0);
  until(s,72);
  assert.equal(p.bus.stats.stopped,1);
  const m=until(s,150);
  assert.equal(m.count,12);
  assert.equal(m.pulses.length,5);
  assert.ok(m.pulses.every(([d])=>d===0));
  assert.equal(new Set(m.pulses.map(([,id])=>id)).size,5);
  assert.ok(m.ready>=5);
  const report=BattleReport.build({state:s,seed:729,frames:[opening,RTS.frame(s)]});
  const stopped=report.teams[0].events.decisions.filter(e=>e.stopped);
  assert.equal(stopped.length,1);
  const w=stopped[0];
  assert.deepEqual([w.time,w.depth,w.chain,w.api,w.task,w.line],[2.4,12,1,'after','开工',7]);
  assert.match(w.action,/深度.*12/);
  assert.match(report.teams[0].advice[0],/L7.*开工/);
  assert.match(BattleReport.html(report),/L7.*开工/);
  assert.equal(s.players[1].bus.timerWarning,undefined);
});

test('blocked timer names are resolved at runtime, independently of the triggering signal and name',()=>{
  const s=arena(one+`function onMatchStarted(){
    for(let i=0;i<32;i++)after("task"+i,10);
    after("extra"+side,10);
  }`);
  until(s,0);
  const stop=s.players[0].bus.log.find(e=>e.stopped);
  assert.deepEqual([stop.line,stop.task,stop.event],[3,'extra0','onMatchStarted']);
  assert.match(stop.action,/32/);
  const fan=arena(one+`function onMatchStarted(){
    for(let i=0;i<65;i++)emit(BASE,"task"+i);
    after("end",1);
  }`);
  until(fan,0);
  const child=fan.players[0].bus.log.find(e=>e.stopped&&e.task);
  assert.deepEqual([child.line,child.task], [3,'end']);
  assert.match(child.action,/64/);
  assert.doesNotMatch(child.action,/12/);
});

test('English API keys carry custom Chinese names, orders, payloads and notes verbatim',()=>{
  const s=arena(one+`
    function onMatchStarted(){
      createGroup("先锋一营",1,GUNNER);
      holdPosition("先锋一营");
      phase("集结待命");
      after("检查战线",0.2);
      setCommandGoal("夺回中路","POSTS",1,1);
    }
    function onMatchPhaseChanged(e){memory.phase=e.name}
    function onTimerFired(e){
      memory.timer=e.name;
      memory.group=group("先锋一营")[0].group;
      emit("先锋一营","下达命令",{order:"沿北侧推进",目标:"据点甲"});
    }
    function onSignalReceived(e){
      memory.signal=[e.target,e.name,e.data.order,e.data.目标];
      memory.type=quote(GUNNER).name;
      attack(e.target,TOP);
      note("收到命令，向北转移");
    }
    function onCommandStrategyFailed(e){memory.goal=e.name;memory.metric=e.metric}
  `);
  const opening=RTS.frame(s),m=until(s,65);
  assert.deepEqual([m.group,m.timer,m.phase,m.goal,m.metric,m.type],
    ['先锋一营','检查战线','集结待命','夺回中路','POSTS','GUNNER']);
  assert.deepEqual(m.signal,['先锋一营','下达命令','沿北侧推进','据点甲']);
  assert.equal(s.units[0].order.name,'attack');
  assert.equal(s.units[0].order.args[1],'TOP');
  const report=BattleReport.build({state:s,seed:729,frames:[opening,RTS.frame(s)]});
  assert.ok(report.teams[0].events.decisions.some(e=>e.event==='onSignalReceived'&&e.subject==='下达命令'&&e.action==='收到命令，向北转移'));
  assert.match(BattleReport.html(report),/收到命令，向北转移/);
});
