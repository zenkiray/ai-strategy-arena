const test = require('node:test');
const assert = require('node:assert/strict');
global.Geo = require('../src/geometry.js');
const Strategy = require('../src/strategy.js');
const RTS = require('../src/rts.js');

function match(left='retreat(ALL);',right=left,seed=729) {
  return RTS.create(Geo.battlefield(seed),[left,right].map(code => Strategy.compile(code,'rts')));
}
function advance(s,ticks) {
  for (let n=0;n<ticks && !s.done;n++) RTS.step(s);
}
// Isolate a single duel within the battlefield, with fixed unit positions.
function position(s,i,type,x,y) {
  const u=s.units.find(v=>v.i===i && v.type===type);
  Object.assign(u,{x,y});
  s.programs[i]=Strategy.compile('advance(ALL,'+x+','+y+');','rts');
  return u;
}

test('commands share a snapshot, respect deployment cost/limit, and keep line attribution', () => {
  const source = 'if (enemyUnits===54 || units>54) deploy(INFANTRY,TOP);\nretreat(ALL);\ndefend(TANK,BASE);';
  const s=match(source);
  const before=RTS.frame(s);
  const env=RTS.sense(s,0);
  assert.equal(env.units,54);
  assert.equal(env.infantry,24);
  assert.equal(env.enemyTanks,6);
  assert.equal(env.scouts,3);
  assert.equal(env.artillery,6);
  assert.equal(env.mgvs,9);
  assert.equal(env.enemyMgvs,9);
  assert.equal(env.fieldGuns,6);
  assert.equal(env.enemyFieldGuns,6);
  assert.equal(env.enemyNearBase,false);
  RTS.step(s);
  for (const i of [0,1]) {
    const e=s.events.find(e => e.i===i && e.kind==='deploy');
    assert.ok(e.id);
    assert.equal(e.type,'INFANTRY');
    assert.equal(e.lane,'TOP');
    assert.equal(e.line,1);
    assert.equal(s.players[i].funds,252-RTS.stats.INFANTRY.cost);
    assert.equal(s.units.find(u=>u.i===i && u.type==='TANK').order.line,3);
  }
  advance(s,RTS.hz-1);
  assert.equal(s.units.length,112);
  advance(s,20*RTS.hz);
  assert.equal(s.units.length,RTS.limit*2);
  assert.equal(before.units.length,108);
  assert.equal(before.players[0].funds,252);
  assert.equal(s.players[0].stats.built,18);
  assert.equal(s.players[0].funds,252+21*s.rule.income-18*RTS.stats.INFANTRY.cost);
});

test('runtime errors identify the side and cannot commit the opponent’s orders', () => {
  const s=match('deploy(TANK,MID);','advance(TANK,1/time,0);');
  assert.throws(()=>RTS.step(s),err=>err.side===1 && err.line===1);
  assert.equal(s.players[0].funds,252);
  assert.equal(s.units.length,108);
});

test('new sensors drive paid reinforcements, and light units guard a captured lane',()=>{
  const source=[
    'if (mgvs === enemyMgvs && fieldGuns === enemyFieldGuns) deploy(FIELD_GUN, MID);',
    'else if (enemyFieldGuns > 0) deploy(MGV, TOP);',
    'attack(ALL,MID,MID);'
  ].join('\n');
  const s=match(source,'retreat(ALL);');
  s.posts[1].owner=0;
  RTS.step(s);
  assert.equal(RTS.sense(s,0).fieldGuns,7);
  assert.equal(RTS.sense(s,1).enemyFieldGuns,7);
  assert.equal(s.players[0].funds,252-31);
  for (const u of s.units.filter(u=>u.i===0 && u.lane==='MID')) {
    if (['MGV','INFANTRY'].includes(u.type)) {
      assert.equal(u.direct,false);
      assert(Math.abs(u.dest.x-s.posts[1].x)<RTS.postRadius);
    } else {
      assert.equal(u.direct,true);
      assert(u.dest.x>s.posts[1].x+RTS.postRadius);
    }
  }
  advance(s,24);
  assert.equal(RTS.sense(s,0).mgvs,10);
  assert.equal(RTS.sense(s,1).enemyMgvs,10);
  assert.equal(s.players[0].funds,252-31-20);
});

test('direct fire is occluded, artillery crosses walls, travels, splashes and has a dead zone', () => {
  function scenario(type,d=206) {
    const s=match(), points=s.map.walls[2].points;
    const x=points.reduce((n,p)=>n+p.x,0)/points.length;
    const y=points.reduce((n,p)=>n+p.y,0)/points.length;
    const a=position(s,0,type,x,y-d/2), b=position(s,1,'TANK',x,y+d/2);
    const c=s.units.find(u=>u.i===1 && u.type==='INFANTRY');
    Object.assign(c,{x:x+30,y:b.y});
    s.programs[1]=Strategy.compile(`advance(TANK,${b.x},${b.y}); advance(INFANTRY,${c.x},${c.y});`,'rts');
    s.units=[a,b,c];
    assert.equal(Geo.clear(s.map,a,b),false);
    return {s,a,b,c};
  }
  const direct=scenario('TANK',140);
  advance(direct.s,100);
  assert.equal(direct.a.ready,0);
  assert.equal(direct.b.hp,direct.b.maxHp);
  const {s,b,c}=scenario('ARTILLERY');
  let shot;
  for (let j=0;j<60 && !shot;j++) {
    RTS.step(s);
    shot=s.events.find(e=>e.kind==='shot' && e.type==='ARTILLERY');
  }
  assert.ok(shot && shot.flight>1);
  advance(s,shot.flight-1);
  assert.equal(b.hp,b.maxHp);
  RTS.step(s);
  assert.equal(b.maxHp-b.hp,RTS.stats.ARTILLERY.damage-RTS.stats.TANK.armor);
  assert.ok(c.hp<c.maxHp);
  assert.ok(s.events.some(e=>e.kind==='impact'));
  const near=match();
  const gun=position(near,0,'ARTILLERY',660,405);
  near.units=[gun,position(near,1,'INFANTRY',740,405)];
  advance(near,40);
  assert.equal(gun.ready,0);
});

test('uncontested capture takes one second and earns the rule-specific award every two seconds', () => {
  const s=match();
  s.units=[position(s,0,'TANK',720,405)];
  advance(s,RTS.hz-1);
  assert.equal(s.posts[1].owner,-1);
  RTS.step(s);
  assert.equal(s.posts[1].owner,0);
  assert.equal(s.players[0].score,0);
  advance(s,RTS.hz);
  assert.equal(s.players[0].score,s.rule.control);
  assert.equal(s.players[0].stats.control,s.rule.control);
  assert.notEqual(RTS.rules(730).kill,s.rule.kill);
});

test('base destruction overrides score and simultaneous destruction is a draw', () => {
  for (const both of [false,true]) {
    const s=match();
    const left=position(s,0,'TANK',1150,405), right=position(s,1,'TANK',290,405);
    s.units=both ? [left,right] : [left];
    for (const b of s.bases) b.hp=1;
    s.players[1].score=20;
    advance(s,60);
    assert.equal(s.done,true);
    assert.equal(s.winner,both ? -1 : 0);
    assert.equal(s.bases[1].hp,0);
    assert.ok(s.events.some(e=>e.kind==='boom' && e.type==='BASE'));
  }
});

test('symmetric battles remain fair and a replay is deterministic', () => {
  const source='deploy(INFANTRY,TOP); defend(ALL,MID);';
  const s=match(source);
  advance(s,121*RTS.hz);
  assert.ok(!s.done);
  assert.equal(s.winner,-1);
  assert.equal(s.players[0].score,s.players[1].score);
  assert.ok(s.players[0].stats.kills>0);
  const a=match('attack(ALL,BASE);','defend(ALL,TOP);');
  const b=match('attack(ALL,BASE);','defend(ALL,TOP);');
  advance(a,360);
  advance(b,360);
  assert.deepEqual(RTS.frame(a),RTS.frame(b));
  a.tick=RTS.hz*120-1;
  RTS.step(a);
  assert.ok(!a.done);
});

test('muster is charged once, and each recruit must be funded after cooldown',()=>{
  // Exact budget = 37 tanks plus one scout leaves 2, not enough to deploy.
  const orders='muster(TANK, MID, 37);\nmuster(SCOUT, TOP, 1);\ndeploy(INFANTRY, TOP); deploy(SCOUT, MID); retreat(ALL);';
  const s=match(orders);
  const p=s.players[0];
  assert.equal(p.stats.initial,38);
  assert.equal(p.funds,2);
  assert.equal(RTS.sense(s,0).capacity,34);
  advance(s,30);
  assert.equal(p.stats.built,0);
  assert.equal(p.funds,2+s.rule.income);
  advance(s,3);
  assert.equal(p.stats.built,1);
  assert.equal(p.funds,4);
  assert(!RTS.sense(s,0).deployReady);
  advance(s,30);
  assert.equal(p.stats.built,1);
  advance(s,2);
  assert.equal(p.stats.built,2);
  assert.equal(p.stats.spent+p.funds,RTS.budget+p.stats.income);
  assert.equal(p.stats.initialCost,1498);
});

test('overdrawing either the roster or budget is rejected at the offending line on both sides',()=>{
  const legal='retreat(ALL)';
  for(const [source,reason] of [
    ['muster(TANK,MID,37);\nmuster(INFANTRY,TOP,2);',/预算/],
    ['muster(INFANTRY,MID,72);\nmuster(SCOUT,TOP,1);',/上限/]
  ]) for(const i of [0,1]) assert.throws(
    ()=>match(i?legal:source,i?source:legal), e=>e.side===i && e.line===2 && reason.test(e.message));
  for (const code of ['muster(TANK,MID,-1)','muster(ALL,TOP,1)','muster(TANK,ENEMY,1)',
    'muster(SCOUT,TOP,0.5)','if (true) muster(TANK,MID,1)','attack(ALL,MID,BASE)']) {
    assert.throws(()=>Strategy.compile(code,'rts'),e=>e.line===1);
  }
});

test('mixed 72 vs 72 stay in budget, orders reach only their deployment lane, and all six types engage',()=>{
  const order=['TOP','MID','BOTTOM'].map(lane=>
    'muster(SCOUT,'+lane+',2); muster(TANK,'+lane+',2); muster(MGV,'+lane+',3); muster(INFANTRY,'+lane+',14); muster(FIELD_GUN,'+lane+',2); muster(ARTILLERY,'+lane+',1);\n'+
    'deploy(SCOUT,TOP); attack(ALL,'+lane+','+lane+');').join('\n');
  const s=match(order);
  assert.equal(s.units.length,144);
  assert.equal(s.players[0].funds,132);
  const first=RTS.frame(s);
  const liveTypes=[new Set(),new Set()];
  RTS.step(s);
  assert.equal(s.players[0].stats.built,0);
  for(const u of s.units)assert.equal(u.order.args[1],u.lane);
  for(let tick=0;tick<550;tick++) {
    RTS.step(s);
    for(const side of [0,1]) {
      const p=s.players[side];
      assert(p.funds>=0 && p.funds+p.stats.spent===RTS.budget+p.stats.income);
      assert.equal(p.stats.peak,72);
      assert(RTS.sense(s,side).capacity>=0);
    }
    for(const e of s.events)if(e.kind==='shot')liveTypes[e.i].add(e.type);
  }
  for(const set of liveTypes)for(const type in RTS.stats)assert(set.has(type),type);
  assert.equal(first.units.length,144);
  assert(first.units.every(p=>p.hp===p.maxHp));
  assert.deepEqual(s.players[0].stats,s.players[1].stats);
});

test('a controlled post earns income and the opponent gains nothing from it',()=>{
  const s=match();
  s.units=[position(s,0,'TANK',720,405)];
  advance(s,60);
  assert.equal(s.players[0].stats.income,2*(s.rule.income+s.rule.postIncome));
  assert.equal(s.players[1].stats.income,2*s.rule.income);
  assert.equal(RTS.sense(s,0).income,s.rule.income+s.rule.postIncome);
});

test('all three deployment bands accept 72 units on a single route without overlaps',()=>{
  for(const lane of ['TOP','MID','BOTTOM'])for(const seed of [0,729,9999]) {
    const s=match('muster(INFANTRY,'+lane+',72);',undefined,seed);
    for(const u of s.units) {
      assert.deepEqual(Geo.resolve(s.map,u),{x:u.x,y:u.y});
      for(const v of s.units)if(u!==v)assert(Math.hypot(u.x-v.x,u.y-v.y)>=24);
    }
  }
});

test('neither points above 400 nor more base HP can win after two minutes',()=>{
  const s=match('muster(TANK, MID, 1); retreat(ALL);');
  s.players[0].score=481;
  s.bases[1].hp=1;
  advance(s,10);
  assert.equal(s.done,false);
  s.tick=RTS.hz*120-1;
  RTS.step(s);
  assert.equal(s.done,false);
  assert.equal(s.winner,-1);
});

function missileRange(x=381) {
  const s=match('muster(TANK,MID,1);','muster(SCOUT,MID,1); advance(SCOUT,382,520);');
  s.units=s.units.filter(u=>u.i===1);
  s.map={seed:729,clearance:12,walls:[{mirror:-1,points:[
    {x:260,y:330},{x:289,y:330},{x:289,y:540},{x:260,y:540}
  ]}]};
  Object.assign(s.units[0],{x,y:405,ready:999});
  return s;
}
test('a base tracks a moving target over cover with single-target missiles and a real cooldown',()=>{
  const s=missileRange(), target=s.units[0];
  assert(!Geo.clear(s.map,s.bases[0],target));
  RTS.step(s);
  const launch=s.events.find(e=>e.kind==='shot' && e.type==='BASE');
  assert(launch && launch.flight>1);
  const launchPoint={...launch.end};
  RTS.step(s);
  const sample=s.events.find(e=>e.kind==='missile');
  const saved=JSON.stringify(sample);
  assert(sample.lift>0);
  advance(s,launch.flight-2);
  assert.equal(target.hp,target.maxHp);
  RTS.step(s);
  const hit=s.events.find(e=>e.kind==='impact' && e.type==='BASE');
  assert.equal(hit.hits.length,1);
  assert.equal(hit.hits[0].id,target.id);
  assert.equal(hit.hits[0].splash,false);
  assert.equal(target.hp,target.maxHp-(RTS.baseStats.damage-RTS.stats.SCOUT.armor));
  assert.equal(hit.point.y,target.y);
  assert(hit.point.y>launchPoint.y+20);
  assert.deepEqual(launch.end,launchPoint);
  assert.equal(JSON.stringify(sample),saved);
  const reload=Math.round(RTS.hz*RTS.baseStats.reload);
  while(s.tick<reload){
    RTS.step(s);
    assert(!s.events.some(e=>e.kind==='shot' && e.type==='BASE'));
  }
  RTS.step(s);
  assert.equal(s.events.find(e=>e.kind==='shot' && e.type==='BASE').rail,-launch.rail);
});
test('missiles do not acquire beyond base radius or retarget after a kill',()=>{
  const far=missileRange(500);
  advance(far,18);
  assert.equal(far.bases[0].ready,0);
  const s=missileRange();
  RTS.step(s);
  const launch=s.events.find(e=>e.kind==='shot' && e.type==='BASE');
  const first=s.units[0], replacement={...first,id:999};
  first.hp=0;
  s.units=[replacement];
  advance(s,launch.flight);
  const impact=s.events.find(e=>e.kind==='impact' && e.type==='BASE');
  assert.equal(replacement.hp,replacement.maxHp);
  assert.deepEqual(impact.hits,[]);
});
