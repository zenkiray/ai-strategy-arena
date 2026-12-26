const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',Tactics:'tactics'})){
  global[key]=require('../src/'+file+'.js');
}
const scenarioProgram=require('./scenario.cjs');
const wall={mirror:-1,points:[{x:680,y:375},{x:736,y:375},{x:736,y:442},{x:680,y:442}]};
const one='muster(GUNNER,MID,1);';
const enemy=one+'function onMatchStarted(){holdPosition(ALL)}';
function match(orders,handlers='',walls=[wall],muster=one){
  const map={seed:729,clearance:12,walls};
  const script=muster+'function onMatchStarted(){'+orders+'}'+handlers;
  const s=RTS.create(map,[script,enemy].map(scenarioProgram),0);
  const [u,v]=s.units;
  Object.assign(u,{x:650,y:350});Object.assign(v,{x:785,y:350});
  return {s,u,v,m:s.players[0].memory};
}
const prefer='attack(ALL,MID);setCover(ALL,PREFER);';
test('a group seeks real cover, steps out, fires and resumes its mission',()=>{
  const {s,u,v}=match('memory.spot=findCover(myUnits[0],enemies[0]);createGroup("前锋",1,GUNNER);attack("前锋",MID);setCover("前锋",PREFER);',
    'function onUnitCoverReached(e){memory.h=e.id;memory.g=e.group;memory.mode=myUnits[0].coverMode;memory.xy=myUnits[0].coverPoint}function onUnitPeekStarted(e){memory.p=e.id;memory.prev=memory.h}');
  let hidden=0,shots=0,damage=0;
  for(let n=0;n<112;n++){
    RTS.step(s);
    if(!n){
      const m=s.players[0].memory;
      assert.equal(u.action,'COVER');
      assert.equal(u.hp,u.maxHp);
      assert.ok(Geo.passable(s.map,u,m.spot)&&!Geo.clear(s.map,m.spot,v));
      assert.ok(Geo.passable(s.map,m.spot,m.spot.peek)&&Geo.clear(s.map,m.spot.peek,v));
    }
    if(u.action==='HIDDEN'){
      hidden++;
      assert.ok(!Geo.clear(s.map,u,v));
      assert.ok(!s.events.some(e=>e.kind==='shot'));
    }
    if(u.action==='PEEK'){
      for(const e of s.events)if(!e.i){
        if(e.kind==='shot'){assert.ok(Geo.clear(s.map,u,v));shots++;}
        if(e.kind==='impact')damage+=e.hits.length;
      }
    }
  }
  assert.ok(hidden>=12&&shots>0&&damage>0);
  const m=s.players[0].memory;
  assert.deepEqual([m.g,m.h,m.p,m.prev,m.mode],['前锋',u.id,u.id,u.id,'PREFER']);
  assert.equal(m.xy.x,m.spot.x);
  assert.equal(u.ai.stats.coverUses,1);
  assert.equal(u.ai.hide,null);
  assert.equal(u.order.name,'attack');
});
test('balanced soldiers seek cover after taking fire at high health',()=>{
  const {s,u}=match('attack(ALL,MID);');
  u.x=636;
  for(let n=0;n<60&&!u.ai.hide;n++)RTS.step(s);
  assert.ok(u.ai.hide&&u.hp<u.maxHp&&u.hp>u.maxHp*.65);
});
test('cover preference respects direct orders, explicit opt-out, stance and resupply',()=>{
  for(const command of ['attack(ALL,MID);setCover(ALL,OFF);','attack(ALL,MID);setStance(ALL,ASSAULT);',
    prefer+'setStance(ALL,MANUAL);','setCover(ALL,PREFER);holdPosition(ALL);',
    'setCover(ALL,PREFER);moveTo(myUnits[0].id,710,350);','setCover(ALL,PREFER);attackUnit(myUnits[0].id,enemies[0].id);',
    'setCover(ALL,PREFER);resupply(myUnits[0].id);']){
    const {s,u}=match(command);
    if(command.includes('resupply'))u.ammo=12;
    for(let n=0;n<50;n++){RTS.step(s);assert.ok(!u.ai.hide,command);}
  }
});
test('no invented cover in open terrain or intelligence from hidden enemies',()=>{
  const {s,u,m}=match(prefer+'memory.x=findCover(myUnits[0].id,enemies[0].id);','',[]);
  RTS.step(s);assert.equal(m.x,null);assert.ok(!u.ai.hide);
  const a=match('memory.x=findCover(myUnits[0],'+s.units[1].id+');memory.n=enemies.length;');
  a.v.x=1200;
  RTS.step(a.s);assert.equal(a.m.n,0);assert.equal(a.m.x,null);
});
test('couriers hide without a firing position and empty cargo takes priority',()=>{
  const {s,u,m}=match(prefer+'memory.spot=findCover(myUnits[0],enemies[0]);','',[wall],'muster(SUPPLY,MID,1);');
  RTS.step(s);assert.equal(m.spot.peek,null);assert.equal(u.action,'COVER');
  u.cargo=0;
  for(let n=0;n<6;n++)RTS.step(s);
  assert.equal(u.action,'RETURN');assert.equal(u.ai.hide,null);
});
test('bundled cover strategy uses terrain in a full match and switches to assault',()=>{
  const s=RTS.create(Geo.battlefield(729),[Tactics.cover,Tactics.line].map(scenarioProgram),0);
  let shots=0;
  while(!s.done&&s.tick<915){
    RTS.step(s);
    for(const e of s.events)if(e.kind==='shot'&&!e.i&&s.armies[0].some(u=>u.id===e.id&&u.action==='PEEK'))shots++;
  }
  assert.ok(s.players[0].memory.peek&&shots>0);
  assert.ok(s.players[0].memory.push);
  assert.ok(s.armies[0].some(u=>u.coverMode==='AUTO'&&u.stance==='ASSAULT'));
});
test('a bullet already in flight cannot hit a target that just rounded the wall',()=>{
  for(const hide of [false,true]){
    const {s,u,v}=match('holdPosition(ALL);setFireMode(ALL,HOLD);');
    Object.assign(u,{x:664,y:376});
    assert.ok(Geo.clear(s.map,v,u));
    while(!s.shells.length&&s.tick<20)RTS.step(s);
    const bullet=s.shells[0];
    assert.ok(bullet&&bullet.target===u&&bullet.at>s.tick);
    if(hide){u.y+=8;u.dest.y=u.order.at.y=u.y;u.waypoint=null;}
    assert.equal(Geo.clear(s.map,v,u),!hide);
    while(s.tick<bullet.at)RTS.step(s);
    assert.equal(Geo.clear(s.map,bullet.from,u),!hide);
    assert.equal(u.hp,hide?u.maxHp:u.maxHp-v.spec.damage);
  }
});
