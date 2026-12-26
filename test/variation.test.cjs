const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const [k,m] of Object.entries({acorn:'vendor/acorn',Geo:'geometry',Commander:'commander',RTS:'rts',UnitAI:'brain',BattleOps:'ops',BattleReport:'report'}))
  global[k]=require('../src/'+m+'.js');
const scenarioProgram=require('./scenario.cjs');

const orders='muster(GUNNER,MID,24);muster(SUPPLY,MID,3);function onMatchStarted(){memory.value=random();attack(ALL,MID)}';
function create(seed,script=orders){
  return RTS.create(Geo.battlefield(729),[script,script].map(scenarioProgram),seed);
}
function simulate(seed){
  const s=create(seed),log=[],opening=RTS.frame(s);
  const stats=BattleReport.stream({state:s,seed:729,opening});
  for(let i=0;i<300;i++){
    RTS.step(s);
    const f=RTS.frame(s);stats.record(f);
    log.push([s.units.map(u=>[u.id,u.x,u.y,u.hp,u.ammo,u.lock?.id,u.action]),f.events]);
  }
  return {log,stats:stats.finish(),value:s.players[0].memory.value};
}
test('same map and same scripts produce varied behavior with exact per-tick replay',()=>{
  const a=simulate(4192),replay=simulate(4192),b=simulate(6214);
  assert.deepEqual(a,replay);
  assert.notDeepEqual(a.log[50],b.log[50]);
  assert.equal(a.value,b.value);
  assert.equal(a.stats.seed,729);assert.equal(a.stats.behaviorSeed,4192);
  assert.match(BattleReport.html(a.stats),/行为种子 4192/);
  assert(a.log.some(([,ev])=>ev.some(e=>e.kind==='shot')));
  const [positions]=a.log[50];
  assert(positions.slice(0,27).some((u,i)=>Math.abs(u[1]+positions[i+27][1]-1440)>0.1));
});
test('opening slots are bounded and evenly distributed, formation offsets and stride stay small',()=>{
  for(const seed of [1,10,1576,999999])for(const side of [0,1]){
    for(let group=0;group<20;group++){
      const seen=new Set();
      for(let j=1;j<=12;j++){
        const serial=group*12+j;
        const v=UnitAI.variation(seed,side,serial);
        assert(Math.abs(v.offsetX)<=4&&Math.abs(v.offsetY)<=4);
        assert(Math.abs(v.first-serial*7%12)<=2);
        seen.add(v.first);
      }
      assert.equal(seen.size,12);
    }
  }
  const s=create(1234);
  for(let t=0;t<360;t++){
    RTS.step(s);
    for(const u of s.units)assert(u.ai.stride>=.975&&u.ai.stride<=1.025);
  }
});
test('precise movement and ceasefire remain under player control',()=>{
  const script='muster(GUNNER,MID,1);function onMatchStarted(){setFireMode(ALL,HOLD);moveTo(ALL,720,405)}';
  const a=create(1234,script),b=create(8765,script);
  for(let t=0;t<200;t++){
    RTS.step(a);RTS.step(b);
    for(let j=0;j<2;j++){
      const x=a.units[j],y=b.units[j];
      assert.equal(x.x,y.x);assert.equal(x.y,y.y);assert.equal(x.ammo,48);
    }
  }
});
test('zero preserves deterministic symmetric profiles and the reference timing',()=>{
  const a=create(0);
  for(let i=0;i<100;i++)RTS.step(a);
  for(const [j,u] of a.units.slice(0,27).entries()){
    assert.equal(u.ai.variation,null);
    assert.equal(u.x+a.units[j+27].x,1440);
    assert.equal(u.y,a.units[j+27].y);
  }
});
