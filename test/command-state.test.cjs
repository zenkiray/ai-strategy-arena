const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [key,file] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',UnitAI:'brain',RTS:'rts',BattleOps:'ops',BattleReport:'report'}))
  global[key]=require('../src/'+file+'.js');
const scenarioProgram=require('./scenario.cjs');
const tactics=require('../src/tactics.js');
const idle='muster(GUNNER,MID,1);function onMatchStarted(){holdPosition(ALL);setFireMode(ALL,HOLD)}';
function battle(code,other=idle){
  return RTS.create({seed:729,walls:[],clearance:12},[code,other].map(scenarioProgram),0,120);
}
function to(s,seconds){
  while(s.tick<=30*seconds&&!s.done)RTS.step(s);
  return s.players[0].memory;
}
function shoot(s,target,damage=4){
  s.shells.push({type:'GUNNER',spec:{damage},i:1,at:s.tick+1,target,end:{x:target.x,y:target.y}});
}
const setup=`muster(GUNNER,MID,4);
function onMatchStarted(){
  createGroup("先锋",1,GUNNER);
  createGroup("援军",3,GUNNER);
  holdPosition(ALL);
  setFireMode(ALL,HOLD);
  every("Observe",1);
}
function onTimerFired(){
  const s=getCommandState();
  const front=s.groups[0];
  const reserve=s.groups[1];
  memory.hits=front.hits;
  memory.at=front.lastHitAt;
  memory.damage=front.damage;
  memory.losses=front.losses;
  memory.seen=front.nearbyEnemies+s.enemies.length;
  memory.support=reserve.assistTarget;
  memory.active=reserve.assisting;
  memory.arrived=reserve.arrived;
  memory.ready=reserve.readyIds.length;
  memory.until=reserve.assistUntil;
  memory.size=s.myUnits.length;
  memory.cash=s.funds;
  memory.hidden=s.events===undefined&&s.memory===undefined;
`;
function arrange(body){
  const s=battle(setup+body+'}');
  const own=s.units.filter(u=>!u.i);
  own.forEach((u,j)=>Object.assign(u,{x:j?420-j*20:550,y:405}));
  to(s,0);
  shoot(s,own[0]);
  return {s,own};
}
test('a hit persists between polls, private state stays private and observation alone never sends help',()=>{
  const {s,own}=arrange('');
  const m=to(s,3);
  assert.equal(m.at,2/30);
  assert.equal(m.hits,1);assert.equal(m.damage,4);
  assert.equal(m.seen,0);assert.equal(m.hidden,true);
  assert.equal(m.ready,3);assert.equal(m.size,4);
  assert.equal(m.cash,s.players[0].funds);
  assert.equal(m.active,0);assert.equal(own[1].x,400);
  assert.throws(()=>to(battle(idle.replace('holdPosition(ALL)','getCommandState().myUnits[0].hp=1')),0),/只能改写/);
});
test('poll, dispatch a subset, observe arrival and resume standing orders at expiry',()=>{
  const {s,own}=arrange('if(time===1&&front.hits)assistGroup("援军","先锋",4,2);');
  let m=to(s,2);
  assert.equal(m.active,2);assert.equal(m.ready,1);assert.equal(m.until,5);
  assert.equal(m.support,'先锋');assert.equal(own[1].order.name,'holdPosition');
  assert.ok(own[1].x>425);assert.equal(own[3].x,360);
  assert.equal(own[1].ai.support.decision.kind,'onTimerFired');
  m=to(s,4);assert.equal(m.arrived,2);
  m=to(s,5);assert.equal(m.active,0);assert.equal(m.support,'');
  assert.equal(own[1].ai.support,null);
  to(s,10);assert.ok(Math.abs(own[1].x-400)<10);
});
test('recall on home damage restores the latest order, including an order issued during relief',()=>{
  const {s,own}=arrange(`
    if(time===1)assistGroup("援军","先锋");
    if(time===2)advance("援军",300,405);
    if(s.defense.lastHitAt!==null){cancelAssist("援军");memory.safe=s.defense.safeSeconds;}
  `);
  to(s,2);shoot(s,s.bases[0]);
  to(s,2.8);assert.ok(own[1].ai.support);
  const m=to(s,3);
  assert.ok(m.safe<1);assert.equal(own[1].ai.support,null);
  assert.ok(own[1].dest.x<330);
});
test('an emergency recall blocks lower priority relief until the lease expires',()=>{
  const {s,own}=arrange(`
    if(time===2){priority(90,2);cancelAssist("援军");}
    priority(40);assistGroup("援军","先锋",12,2);
  `);
  to(s,1);assert.ok(own[1].ai.support);
  to(s,3);assert.equal(own[1].ai.support,null);
  to(s,4);assert.ok(own[1].ai.support);
});
test('losses cancel a mission, disbanding clears counters before name reuse',()=>{
  const {s,own}=arrange(`
    if(time===1)assistGroup("援军","先锋",10);
    if(time===3){disbandGroup("先锋");createGroup("先锋",0);}
    if(time===4)memory.reset=s.groups[1].hits;
  `);
  to(s,1);shoot(s,own[0],200);
  let m=to(s,2);
  assert.equal(m.hits,2);assert.equal(m.losses,1);assert.equal(m.active,0);
  assert.equal(own[1].ai.support,null);
  m=to(s,4);assert.equal(m.reset,0);
});
test('assistance respects higher priority tasks, manual stance, low ammo and parameter limits',()=>{
  const {s,own}=arrange(`
    if(time===1){
      assistGroup("援军","先锋",8);
      setStance(s.myUnits[2].id,MANUAL);
      priority(95,2);holdPosition(s.myUnits[1].id);
    }
  `);
  own[3].ammo=15;
  let m=to(s,2);assert.equal(m.active,0);
  m=to(s,4);assert.equal(m.active,1);assert.ok(own[1].ai.support);
  for(const args of ['"先锋","先锋"','"援军","先锋",0','"援军","先锋",12,2.5']){
    assert.throws(()=>to(arrange('assistGroup('+args+');').s,1),/Invalid assistGroup/);
  }
});
test('home duration and readiness exclude logistics, low ammo and noncombat roles',()=>{
  const s=battle(`muster(GUNNER,MID,4);muster(ENGINEER,MID,1);
    function onMatchStarted(){
      holdPosition(ALL);setFireMode(ALL,HOLD);watchCommand({interval:3});
      returnToBase(myUnits[2].id);setStance(myUnits[3].id,MANUAL);
    }
    function onCommandReview(){
      const d=getCommandState();
      memory.ready=d.defense.readyIds.length;
      memory.idle=d.myUnits[0].idleHomeSeconds;
      memory.home=d.myUnits[0].homeSeconds;
      memory.safe=d.defense.safeSeconds;
    }`);
  const own=s.units.filter(u=>!u.i);
  own.forEach((u,j)=>Object.assign(u,{x:365,y:365+j*20}));
  own[1].ammo=18;own[2].ammo=0;
  let m=to(s,3);
  assert.equal(m.home,3);assert.equal(m.idle,3);assert.equal(m.safe,3);
  assert.equal(m.ready,1);
  shoot(s,own[0]);m=to(s,6);
  assert.ok(m.safe<3&&m.idle<3);assert.equal(m.home,6);
});
test('adaptive command actually releases a fraction of a long-idle garrison',()=>{
  const s=battle(tactics.headquarters
    .replace('if (context.phase === "SETUP") return [];','if (context.phase === "SETUP") return [{action:"muster",type:"GUNNER",lane:"MID",count:12}];')
    .replace('out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});','out.push({action:"holdPosition",type:"ALL"});'));
  const own=s.units.filter(u=>!u.i);
  own.forEach((u,j)=>Object.assign(u,{x:300+j%4*16,y:360+Math.floor(j/4)*16}));
  to(s,10);assert.equal(own.filter(u=>u.order.name==='attack').length,0);
  to(s,15);assert.equal(own.filter(u=>u.order.name==='attack').length,8);
  assert.equal(own.filter(u=>u.order.name==='holdPosition').length,4);
});
