const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [name,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',
  DecisionContract:'decision-contract',DecisionRuntime:'decision',EventCatalog:'event-catalog',ModelContext:'model-context',ModelClient:'model-client',ModelProvider:'model-provider'}))
  global[name]=require('../src/'+file+'.js');
const cfg={url:'https://arena.invalid/v1',key:'example',model:'test',prompt:''};
const idle=BattleOps.compile('function decide(c){return []}');
const map=Geo.battlefield(729);
const tick=(s,n)=>{while(s.tick<n&&!s.done)RTS.step(s);};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const reply=(list,usage)=>Response.json({choices:[{message:{content:JSON.stringify(list)}}],usage});
const model=()=>ModelProvider.program(cfg,5,ModelClient.metrics());
const plan={action:'setProductionPlan',planId:'P',cycle:[{type:'GUNNER',lane:'MID',count:2},{type:'SUPPLY',lane:'TOP',count:1}],reserve:150,maxCount:8,duration:30};
const roster=[{action:'muster',type:'GUNNER',count:2,lane:'MID'}];
const script=list=>BattleOps.compile('function decide(c){if(c.phase==="SETUP")return '+JSON.stringify(roster)+'; if(c.phase==="START")return '+JSON.stringify(list)+';return []}');
test('prepaid production resumes at reserve threshold, honors ratio and replays once',()=>{
  const sim=RTS.create(map,[script([plan,plan]),idle],0,120),p=sim.players[0];
  p.funds=160;tick(sim,1);
  assert.equal(p.productionPlan.waiting,'FUNDS');
  p.funds=161;tick(sim,7);
  assert.equal(p.funds,150);assert.equal(p.queue.length,1);
  for(const factories of [0,3]){
    const s=RTS.create(map,[script([plan,plan]),idle],0,120),a=s.players[0];
    a.activeFactories=factories;
    tick(s,1);
    assert.deepEqual(a.queue.map(o=>o.model+o.lane),['GUNNERMID','GUNNERMID','SUPPLYTOP','GUNNERMID']);
    assert.equal(a.metrics.production,49);
    tick(s,210);
    assert.equal(a.productionPlan.done,'COMPLETE');
    assert.equal(a.metrics.production,6*11+2*16);
    const played=RTS.replay(map,JSON.parse(JSON.stringify(RTS.recording(s))));
    played.players[0].activeFactories=factories;
    tick(played,210);
    assert.equal(played.players[0].funds,a.funds);
    assert.deepEqual(played.units.map(u=>[u.id,u.x,u.y,u.hp]),s.units.map(u=>[u.id,u.x,u.y,u.hp]));
  }
});
test('plan cancellation, expiry, replacement, bad input and unit cap preserve the FIFO',()=>{
  const cancel={action:'cancelProductionPlan',planId:'P'};
  const cases=[
    [[plan,cancel,plan],0,'CANCELLED'],
    [[plan,{...plan,planId:'Q',maxCount:1}],1,'COMPLETE'],
    [[{...plan,duration:0.2}],4,'EXPIRED'],
    [[plan,{...plan,cycle:[],planId:'Q'}],4,'QUEUE_FULL'],
    [[{action:'produce',type:'ENGINEER',lane:'MID'},plan],4,'QUEUE_FULL']
  ];
  for(const [cmd,n,status] of cases){
    const s=RTS.create(map,[script(cmd),idle],0,120);
    tick(s,8);
    assert.equal(s.players[0].queue.length,n);
    assert.equal(s.players[0].observation.productionPlan.status,status);
  }
  const full=BattleOps.compile('function decide(c){if(c.phase==="START")return '+JSON.stringify([{...plan,reserve:0}])+';return []}');
  const s=RTS.create(map,[full,idle],0,120);tick(s,1);
  assert.equal(s.players[0].productionPlan.waiting,'UNIT_LIMIT');
  for(const patch of [{maxCount:-1},{duration:0},{reserve:0.1},{cycle:[{type:'ALL',count:1,lane:'TOP'}]}])
    assert.throws(()=>DecisionContract.parse({...plan,...patch},0),/INVALID_PLAN/);
});
test('provider is concurrent on urgent events, coalesces ordinary events, ignores stale orders and preserves independent commands',async t=>{
  const calls=[];
  t.mock.method(global,'fetch',(_,o)=>new Promise(resolve=>{
    const body=JSON.parse(o.body);
    const c=JSON.parse(body.messages.at(-1).content);
    calls.push({c,resolve,body});
  }));
  const m=ModelProvider.program({...cfg,thinkingMode:'deepseek',extra:'{"temperature":0.3}'},5,ModelClient.metrics());
  const s=RTS.create(map,[m,idle],0,120),p=s.players[0];
  tick(s,7);assert.equal(calls.length,1);
  const unitId=calls[0].c.units.rows[0][0];
  p.inbox.push({kind:'hit',id:s.bases[0].id,time:s.tick/30,damage:4,x:165,y:405});
  tick(s,19);assert.equal(calls.length,2);assert.ok(calls[1].c.urgent);
  calls[1].resolve(reply([{action:'defend',unitId,target:'BASE'}]));await flush();tick(s,21);
  calls[0].resolve(reply([{action:'attack',unitId,target:'MID'},plan]));await flush();tick(s,24);
  assert.equal(s.identities.get(unitId).order.name,'defend');
  assert.ok(p.history.flat().some(r=>r.reason==='STALE_ORDER'));
  assert.equal(p.productionPlan.planId,'P');
  tick(s,150);assert.equal(calls.length,2);
  tick(s,157);assert.equal(calls.length,3);
  assert.ok(calls[2].c.results.some(r=>r.reason==='STALE_ORDER'));
  for(const {body} of calls){
    assert.deepEqual(body.thinking,{type:'disabled'});
    assert.equal(body.temperature,0.3);
  }
  calls[2].resolve(reply([]));await flush();RTS.close(s);
});
test('failure holds tasks, backs off and retries with a fresh snapshot and unacknowledged receipts',async t=>{
  const seen=[];
  t.mock.method(global,'fetch',async(_,o)=>{
    seen.push(JSON.parse(JSON.parse(o.body).messages.at(-1).content));
    if(seen.length===2)return new Response('no',{status:429,headers:{'Retry-After':'7'}});
    return reply(seen.length===1?[{action:'setMemory',key:'mission',value:1}]:[],{prompt_tokens:8,completion_tokens:2});
  });
  const m=model(),s=RTS.create(map,[m,idle],0,120);
  for(let n=0;n<80;n++){tick(s,s.tick+6);await flush();}
  assert.equal(seen.length,3);
  assert.ok(seen[2].tick>=seen[1].tick+210);
  assert.equal(seen[2].memory.mission,1);
  assert.ok(seen[2].results.some(r=>r.action==='setMemory'));
  assert.ok(seen[2].results.some(r=>r.reason==='LIMIT'));
  assert.equal(m.policy.usage.totalTokens,20);assert.equal(m.policy.usage.unknown,1);
  assert.equal(m.policy.retryAt,0);
  RTS.close(s);
});
test('client normalizes URLs, omits optional auth, tracks malformed replies and sanitizes errors',async t=>{
  assert.equal(ModelClient.endpoint('http://localhost:11434'),'http://localhost:11434/v1/chat/completions');
  assert.equal(ModelClient.endpoint('https://a/custom/chat/completions/'),'https://a/custom/chat/completions');
  assert.throws(()=>ModelClient.endpoint('file:///tmp'));
  const m=ModelClient.metrics();
  t.mock.method(global,'fetch',async(url,opts)=>{
    assert.equal(opts.headers.Authorization,undefined);
    assert.equal(opts.redirect,'error');
    return reply('not a list',{prompt_tokens:8,completion_tokens:4,total_tokens:12});
  });
  await assert.rejects(ModelClient.request({...cfg,key:''},[],'BATTLE',m),/FORMAT/);
  assert.equal(m.failed,1);assert.equal(m.totalTokens,12);
  assert.equal(ModelClient.errorCode(Error('sensitive payload')),'NETWORK');
});
test('aborting a pending request distinguishes timeout from leaving a match',async t=>{
  const m=ModelClient.metrics();
  t.mock.method(global,'fetch',async(_,o)=>new Promise((resolve,reject)=>{
    o.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});
  }));
  await assert.rejects(ModelClient.request(cfg,[],'START',m,undefined,10),/TIMEOUT/);
  const c=new AbortController();
  const pending=ModelClient.request(cfg,[],'BATTLE',m,c.signal);
  c.abort();await assert.rejects(pending,/CANCELLED/);
  assert.deepEqual([m.timeouts,m.failed,m.cancelled,m.pending],[1,1,1,0]);
});
test('setup errors stay local and guest data never discloses hidden soldiers',async t=>{
  t.mock.method(global,'fetch',async()=>reply([{action:'setTowerLayout',points:Array(4).fill({x:0,y:0})}]));
  const usage=ModelClient.metrics();
  await assert.rejects(ModelProvider.setup(cfg,map,BattleOps.rules(729,120),0,usage),/SETUP/);
  assert.equal(usage.failed,1);
  const s=RTS.create({seed:729,walls:[]},[script([]),script([])],0,120);
  const ours=s.units.filter(u=>u.i===0),enemy=s.units.find(u=>u.i===1);
  const scout=ours[0];
  scout.spec=BattleOps.book.SCOUT;scout.type='SCOUT';scout.x=640;scout.y=405;
  BattleOps.observe(s);
  scout.x=180;ours[1].x=200;
  enemy.x=650;enemy.y=405;
  const visible=()=>{BattleOps.observe(s);return s.intel[0].has(enemy.id);};
  s.tick=299;assert.ok(visible());
  s.tick=300;assert.equal(visible(),false);
  const c=JSON.parse(ModelContext.messages(DecisionRuntime.opening(map,s.rule,BattleOps.book,0),'').at(-1).content);
  assert.equal(c.phase,'SETUP');assert.equal(c.units,undefined);
});
test('thinking presets follow the service host and respect custom JSON on gateways',()=>{
  const body=(url,thinkingMode='auto',extra='')=>ModelClient.resolveParameters({url,thinkingMode,extra}).body;
  const deep='https://api.deepseek.com/v1',proxy='https://example.test/openai';
  assert.deepEqual(body(deep),{thinking:{type:'disabled'}});
  assert.deepEqual(body('https://dashscope-intl.aliyuncs.com/compatible-mode/v1'),{enable_thinking:false});
  assert.deepEqual(body('https://api.deepseek.com.example.org'),{});
  assert.deepEqual(body(deep,'default'),{});
  assert.deepEqual(body(deep,'auto','{"reasoning_effort":"none"}'),{reasoning_effort:'none'});
  assert.deepEqual(body(proxy,'vllm','{"chat_template_kwargs":{"other":1}}'),
    {chat_template_kwargs:{other:1,enable_thinking:false}});
  assert.deepEqual(body(proxy,'effort'),{reasoning_effort:'none'});
  assert.deepEqual(body(proxy,'think'),{think:false});
  assert.throws(()=>body(proxy,'qwen','{"thinking":true}'),/CONFLICT/);
});
test('malformed or reserved model parameters are rejected before sending or counting requests',async t=>{
  const fetch=t.mock.method(global,'fetch',()=>{throw Error('unexpected request');});
  const usage=ModelClient.metrics();
  for(const extra of ['{','[]','true','null','{"model":"other"}','{"messages":[]}','{"stream":true}',
    '{"Authorization":"bad"}','{"__proto__":{}}','{"extra_body":{"enable_thinking":false}}','{"temperature":1e999}']){
    await assert.rejects(ModelClient.request({...cfg,extra},[],'TEST',usage),/PARAMS|RESERVED|WRAPPER/);
  }
  assert.equal(fetch.mock.callCount(),0);assert.equal(usage.requests,0);
});

test('quiet model turns get fresh review funds and per-type queue capacity without extra calls',async t=>{
  const calls=[];
  t.mock.method(global,'fetch',async(_,o)=>{
    calls.push(JSON.parse(JSON.parse(o.body).messages.at(-1).content));
    return reply([]);
  });
  const m=model();
  m.opening=DecisionRuntime.deployment(roster);
  const s=RTS.create(map,[m,script([{action:'holdPosition',type:'ALL'}])],0,120);
  for(let n=0;n<52;n++){tick(s,s.tick+6);await flush();}
  assert.equal(calls.length,3);
  assert.deepEqual(calls.map(c=>c.tick),[0,150,300]);
  for(const c of calls.slice(1)){
    const review=c.events.find(e=>e.kind==='command.review');
    const {funds,income,freeSlots,queued}=review.data;
    assert.equal(funds,c.economy.funds);
    assert.equal(income,c.economy.income);
    assert.equal(freeSlots,c.rules.unitLimit-c.units.rows.length-queued);
    assert.equal(queued,0);
    assert.equal(c.economy.maxQueueNow.GUNNER,4);
  }
  assert.ok(calls[2].economy.funds>calls[1].economy.funds);
  const c=calls[2];
  const ctx={...c,units:[],groups:[],intel:{...c.intel,enemies:[],contacts:[],lanes:[]},
    terrain:[],trends:[],
    events:c.events.concat(Array.from({length:30},(_,id)=>({id:1000+id,kind:'unit.damaged'})))};
  ctx.economy.funds=33;
  ctx.economy.factory.freeSlots=2;
  const snapshot=ModelContext.compact(ctx);
  assert.equal(snapshot.eventCounts['unit.damaged'],30);
  assert.ok(snapshot.events.length<=12 && !snapshot.events.some(e=>e.kind==='unit.damaged'));
  assert.ok(snapshot.events.some(e=>e.kind==='command.review'));
  for(const [type,spec] of Object.entries(c.rules.units)){
    assert.equal(snapshot.economy.maxQueueNow[type],Math.min(2,Math.floor(33/spec.cost)));
  }
  ctx.economy.freeSlots=0;
  assert.equal(ModelContext.compact(ctx).economy.maxQueueNow.GUNNER,0);
  RTS.close(s);
});

test('compact briefs preserve troop IDs, fog and all actions with valid optional orders on both sides',async t=>{
  const calls=[];
  t.mock.method(global,'fetch',async(_,opts)=>{
    const {messages}=JSON.parse(opts.body);
    calls.push({c:JSON.parse(messages[1].content),prompt:messages[0].content});
    return reply([]);
  });
  for(const seed of [729,5083,9643]){
    const s=RTS.create(Geo.battlefield(seed),[model(),model()],0,200);
    tick(s,1);await flush();
    for(const {c,prompt} of calls.splice(0)){
      const i=c.side;
      for(const [key,a] of Object.entries(DecisionContract.actions)){
        if(a.category!=='setup')assert.ok(prompt.includes(key),key);
      }
      assert.equal(c.units.rows.length,200);
      assert.equal(c.battlefield.engineers,0);
      assert.equal(c.intel.enemyBase.hp,null);
      assert.equal(c.intel.enemies.rows.length,0);
      assert.ok(!JSON.stringify(c).includes('buildTicks'));
      for(const [id,idx,x,y,hp,ammo] of c.units.rows){
        const u=s.identities.get(id);
        assert.equal(u.i,i);
        assert.equal(c.units.profiles[idx][0],u.type);
        assert.equal(c.units.profiles[idx][1],u.lane);
        assert.ok(Number.isInteger(x)&&Number.isInteger(y));
        assert.equal(hp,u.hp);assert.equal(ammo,u.ammo);
      }
      for(const [action,options] of Object.entries(c.battlefield.sites)){
        assert.ok(options.length>0&&options.length<=3);
        for(const o of options){
          assert.equal(DecisionContract.parse(o,0).name,action);
          assert.ok(BattleOps.industry.target(s,i,{name:action,args:[o.type,o.x,o.y]}));
        }
      }
      assert.equal(s.players[i].metrics.factorySpent,0);
    }
    RTS.close(s);
  }
  assert.equal(global.fetch.mock.callCount(),6);
});

test('model can use example sites, correct a rejected coordinate and track its goal without full logs',async t=>{
  const seen=[];
  t.mock.method(global,'fetch',async(_,opts)=>{
    const c=JSON.parse(JSON.parse(opts.body).messages[1].content);
    seen.push(c);
    if(c.phase==='START')return reply([
      {action:'buildTower',type:'ENGINEER',x:165,y:405},
      {action:'setCommandGoal',name:'north',metric:'POSTS',target:2,seconds:80},
      {action:'setMemory',key:'plan',value:'industry'}
    ]);
    if(c.time===5)return reply([c.battlefield.sites.buildFactory[0]]);
    if(c.time===35)return reply([c.battlefield.sites.buildTower[0]]);
    return reply([]);
  });
  const m=model();
  m.opening=DecisionRuntime.deployment([{action:'muster',type:'ENGINEER',lane:'MID',count:5}]);
  const s=RTS.create(map,[m,script([{action:'holdPosition',type:'ALL'}])],246802,120);
  while(s.tick<1806&&!s.done){tick(s,s.tick+6);await flush();}
  const review=seen.find(c=>c.time===5);
  const failure=review.results.find(r=>r.action==='buildTower');
  assert.deepEqual([failure.reason,failure.x,failure.y],['INVALID_TOWER_SITE',165,405]);
  assert.equal(review.goal.name,'north');
  assert.equal(review.memory.plan,'industry');
  assert.deepEqual(review.history,[]);
  const end=seen.at(-1);
  assert.deepEqual(end.trends.rows.map(r=>r[0]),[10,30,60]);
  assert.equal(end.battlefield.factories[0].online,true);
  assert.equal(end.battlefield.towers.length,5);
  assert.equal(end.trends.rows[2][1],end.economy.funds-seen[0].economy.funds);
  assert.ok(end.history.some(r=>r.reason==='INVALID_TOWER_SITE'));
  RTS.close(s);
});

test('paused projects surface every review and resume with distinct workers and no second charge',async t=>{
  const requests=[];
  const buildFactory={action:'buildFactory',x:285.12567,y:405};
  const buildTower={action:'buildTower',x:345.5,y:405};
  t.mock.method(global,'fetch',async(_,opts)=>{
    const [system,user]=JSON.parse(opts.body).messages;
    const c=JSON.parse(user.content);
    requests.push({c,system:system.content});
    if(c.phase==='START')return reply(c.units.rows.map(([unitId],i)=>({...(i<3?buildFactory:buildTower),unitId})));
    if(c.time===5)return reply([{action:'holdPosition',type:'ALL'}]);
    if(c.time===15)return reply(c.battlefield.construction.map(r=>r.resume));
    return reply([]);
  });
  const m=model();
  m.opening=DecisionRuntime.deployment([{action:'muster',type:'ENGINEER',lane:'MID',count:6}]);
  const s=RTS.create(map,[m,script([{action:'holdPosition',type:'ALL'}])],246802,120);
  while(s.tick<3306&&!s.done){tick(s,s.tick+6);await flush();}
  const at=time=>requests.find(r=>r.c.time===time);
  const projects=time=>at(time).c.battlefield.construction;
  assert.equal(requests.length,23);
  assert.equal(projects(0),undefined);
  assert.equal(projects(5).length,2);
  assert.ok(projects(5).every(p=>p.status==='BUILDING'&&p.workers>0&&p.progressPct>0&&p.etaSeconds>0));
  assert.match(at(10).system,/PAUSED/);
  assert.equal(new Set(projects(15).map(p=>p.resume.unitId)).size,2);
  for(const p of projects(15)){
    const previous=projects(10).find(r=>r.id===p.id);
    assert.equal(p.status,'PAUSED');assert.equal(p.reason,'UNASSIGNED');
    assert.equal(p.workers,0);assert.equal(p.assigned,0);
    assert.ok(p.pausedSeconds>previous.pausedSeconds);
    assert.equal(p.etaSeconds,undefined);
    assert.equal(p.progressPct,previous.progressPct);
    if(p.type==='FACTORY'){
      assert.equal(p.resume.action,'buildFactory');
      assert.equal(p.resume.x,buildFactory.x);
    }else{
      assert.equal(p.resume.action,'rebuild');assert.equal(p.resume.towerId,p.id);
    }
    const resumed=projects(20).find(r=>r.id===p.id);
    assert.equal(resumed.status,'BUILDING');assert.ok(resumed.progressPct>p.progressPct);
    assert.equal(resumed.workers,1);assert.equal(resumed.pausedSeconds,undefined);
  }
  assert.equal(projects(110),undefined);
  assert.equal(s.players[0].metrics.factorySpent,450);assert.equal(s.players[0].metrics.rebuildCost,150);
  assert.equal(s.players[0].activeFactories,1);assert.equal(s.forts.filter(f=>f.i===0).length,5);
  RTS.close(s);
});

test('reinforcements do not hide losses in model requests, even before the first trend',async t=>{
  const requests=[];
  t.mock.method(global,'fetch',async(_,opts)=>{
    const {messages}=JSON.parse(opts.body);
    const c=JSON.parse(messages[1].content);
    requests.push({c,prompt:messages[0].content});
    if(c.phase!=='START')return reply([]);
    const hold={action:'holdPosition',type:'ALL'};
    return reply(c.side?[hold]:[hold,{...plan,cycle:[{type:'GUNNER',lane:'MID',count:1}],maxCount:3}]);
  });
  const pair=[model(),model()];
  for(const m of pair)m.opening=DecisionRuntime.deployment([{...roster[0],count:5}]);
  const s=RTS.create(map,pair,0,120);
  const step=async n=>{while(s.tick<n){tick(s,s.tick+6);await flush();}};
  await step(12);
  const own=s.units.filter(u=>!u.i);
  const kill=target=>s.shells.push({type:'GUNNER',spec:{damage:9999},i:1,at:s.tick+1,target,end:{x:target.x,y:target.y}});
  for(const [i,y] of [180,190,600].entries()){
    await step(12+30*i);
    Object.assign(own[i],{x:305,y});
    kill(own[i]);
  }
  kill(s.forts.find(f=>!f.i));
  await step(456);
  const at=(time,side=0)=>requests.find(r=>r.c.time===time&&r.c.side===side);
  const first=at(5).c;
  assert.equal(first.units.rows.length,at(0).c.units.rows.length);
  assert.equal(first.battlefield.towers.length,3);
  assert.equal(first.trends,undefined);
  assert.deepEqual(first.battlefield.casualties,{
    total:3,byType:{GUNNER:3,SUPPLY:0,SCOUT:0,ENGINEER:0},
    last10s:{lost:3,reinforced:3,byLane:{TOP:2,MID:0,BOTTOM:1}}
  });
  assert.match(at(5).prompt,/casualties.last10s.byLane/);
  assert.equal(at(5,1).c.battlefield.casualties.total,0);
  assert.doesNotMatch(at(5,1).prompt,/casualties.last10s.byLane/);
  const trends=at(10).c.trends;
  for(const k of ['lost','reinforced'])assert.equal(trends.rows[0][trends.columns.indexOf(k)],3);
  const later=at(15).c.battlefield.casualties;
  assert.equal(later.total,3);
  assert.deepEqual(later.last10s,{lost:0,reinforced:0,byLane:{TOP:0,MID:0,BOTTOM:0}});
  RTS.close(s);
});
