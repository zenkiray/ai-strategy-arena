const test = require('node:test');
const assert = require('node:assert/strict');
global.Geo = require('../src/geometry.js');
const Strategy = require('../src/strategy.js');
const RTS = require('../src/rts.js');

const light = ['INFANTRY','MGV'];
const heavy = ['TANK','SCOUT','FIELD_GUN','ARTILLERY'];
const wall = (x,y,w,h) => ({
  mirror:-1, points:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
});
const barrier = wall(716,340,8,130);

// Place only the requested units on a symmetric range. Disable return fire
// so HP deltas can be compared to the single weapon's impact records.
function range(blue,orange,walls=[]) {
  const plans=[blue,orange].map(team=>Strategy.compile(team.map(([type,x,y])=>
    `muster(${type},MID,1); advance(${type},${x},${y});`).join('\n'),'rts'));
  const s=RTS.create({seed:729,walls,clearance:12},plans);
  const positions=blue.concat(orange);
  assert.equal(s.units.length,positions.length);
  s.units.forEach((u,j)=>{
    const [type,x,y]=positions[j];
    assert.equal(u.type,type);
    assert.deepEqual(Geo.resolve(s.map,{x,y}),{x,y});
    Object.assign(u,{x,y});
    if (j) u.ready=1000;
  });
  for (const b of s.bases) b.ready=1000;
  return s;
}
function events(s,ticks,kind) {
  const found=[];
  for (let j=0;j<ticks;j++) {
    RTS.step(s);
    for (const e of RTS.frame(s).events) if (e.kind===kind) found.push({...e,tick:s.tick});
  }
  return found;
}
function firstImpact(s) {
  const [shooter]=s.units;
  let shot;
  for (let j=0;j<2*RTS.hz;j++) {
    RTS.step(s);
    for (const e of RTS.frame(s).events) {
      if (e.kind==='shot' && !shot) shot={...e,tick:s.tick};
      if (e.kind!=='impact') continue;
      assert.equal(shot.id,shooter.id);
      assert.equal(s.tick,shot.tick+shot.flight);
      assert.equal(e.type,shooter.type);
      assert.equal(e.i,shooter.i);
      assert.deepEqual(e.point,shot.end);
      assert.equal(new Set(e.hits.map(h=>h.id)).size,e.hits.length,'no double damage');
      const all=s.units.concat(s.bases);
      for (const h of e.hits) {
        const unit=all.find(u=>u.id===h.id);
        assert.equal(unit.i,1-shooter.i);
        assert.equal(h.type,unit.type);
        assert.equal(h.x,unit.x);
        assert.equal(h.y,unit.y);
        assert.equal(typeof h.splash,'boolean');
        assert.ok(h.damage>0);
      }
      for (const u of all) {
        const hit=e.hits.find(h=>h.id===u.id);
        assert.equal(u.maxHp-u.hp,hit?.damage||0,'reported damage for '+u.type);
      }
      return e.hits;
    }
  }
  assert.fail('no impact for '+shooter.type);
}

test('infantry and machine guns skip ineligible vehicles and never target a base',()=>{
  for (const type of light) {
    for (const enemy of heavy) {
      const s=range([[type,660,405]],[[enemy,720,405]]);
      assert.equal(events(s,30,'shot').length,0,type+' vs '+enemy);
    }
    for (const enemy of light) {
      const s=range([[type,660,405]],[['TANK',700,405],[enemy,735,405]]);
      const hits=firstImpact(s);
      assert.deepEqual(hits.map(h=>h.type),[enemy]);
      assert.equal(hits[0].damage,type==='MGV' ? 8 : enemy==='MGV' ? 7 : 14);
      assert.equal(hits[0].splash,false);
    }
    const s=range([[type,1210,405]],[['INFANTRY',480,405]]);
    s.programs[0]=Strategy.compile('attack(ALL,BASE);','rts');
    assert.equal(events(s,30,'shot').length,0,type+' vs BASE');
    assert.equal(s.bases[1].hp,s.bases[1].maxHp);
  }
});

test('machine gun fires four rounds at infantry or two at another MGV, dealing eight per round',()=>{
  for (const [target,timing] of [['INFANTRY',[0,2,4,6]],['MGV',[0,2]]]) {
    const s=range([['MGV',660,405]],[[target,720,405]]);
    const shots=events(s,10,'shot');
    assert.deepEqual(shots.map(e=>e.tick-shots[0].tick),timing);
    assert.ok(shots.every(e=>e.id===s.units[0].id && e.type==='MGV' && e.flight>0));
    assert.equal(s.units[1].maxHp-s.units[1].hp,timing.length*8);
  }
});

test('an MGV cancels its remaining rounds when the original target runs behind cover',()=>{
  const s=range([['MGV',650,405]],[['INFANTRY',750,404.3],['MGV',768,384]],
    [wall(716,405.5,8,44)]);
  s.programs[1]=Strategy.compile('advance(INFANTRY,750,470); advance(MGV,768,384);','rts');
  const [gun,first,spare]=s.units;
  const [opening]=events(s,1,'shot');
  assert.equal(opening.end.x,first.x);
  assert.ok(Geo.clear(s.map,gun,first));
  assert.equal(events(s,1,'shot').length,0);
  assert.ok(!Geo.clear(s.map,gun,first));
  assert.ok(Geo.clear(s.map,gun,spare));
  assert.ok(Math.hypot(gun.x-spare.x,gun.y-spare.y)<RTS.stats.MGV.range);
  assert.equal(events(s,9,'shot').length,0);
  assert.equal(spare.hp,spare.maxHp);
});

test('a lethal first MGV round cannot transfer the rest of a burst to another target',()=>{
  const s=range([['MGV',650,405]],[['INFANTRY',688,405],['MGV',735,405]]);
  const [,first,spare]=s.units;
  first.hp=8;
  const [opening]=events(s,1,'shot');
  assert.equal(opening.end.x,first.x);
  assert.equal(opening.flight,1);
  assert.equal(events(s,1,'shot').length,0);
  assert.equal(first.hp,0);
  assert.ok(!s.units.includes(first));
  assert.equal(events(s,9,'shot').length,0);
  assert.equal(spare.hp,spare.maxHp);
});

test('all direct-fire weapons require line of sight and respect maximum range',()=>{
  for (const type of [...light,'FIELD_GUN','TANK','SCOUT']) {
    const shooter=[[type,685,405]], enemy=[['INFANTRY',755,405]];
    assert.ok(events(range(shooter,enemy),15,'shot').length>0,type+' open');
    assert.equal(events(range(shooter,enemy,[barrier]),15,'shot').length,0,type+' covered');
    const distant=[['INFANTRY',685+RTS.stats[type].range+1,405]];
    assert.equal(events(range(shooter,distant),15,'shot').length,0,type+' beyond range');
  }
});

for (const [gun,rangeToTarget,radius] of [['FIELD_GUN',100,36],['ARTILLERY',160,44]]) {
  const shooter=[gun,720-rangeToTarget,405];

  test(gun+' checks hulls at impact time when a scout moves away from the landing point',()=>{
    for (const replace of [false,true]) {
      const enemies=[['SCOUT',720,405]];
      if (replace) enemies.push(['MGV',720,384]);
      const s=range([[gun,550,405]],enemies);
      // Let both vehicles drive through the aim line using normal movement.
      s.programs[1]=Strategy.compile('advance(SCOUT,720,560); advance(MGV,721,560);','rts');
      const [,scout,replacement]=s.units;
      const [shot]=events(s,1,'shot');
      assert.deepEqual(shot.end,{x:scout.x,y:scout.y});
      const offset=u=>Math.hypot(u.x-shot.end.x,u.y-shot.end.y);
      if (replace) assert.ok(offset(replacement)>RTS.stats.MGV.radius);
      assert.equal(events(s,shot.flight-1,'impact').length,0);
      const [impact]=events(s,1,'impact');
      assert.deepEqual(impact.point,shot.end);
      assert.ok(offset(scout)>RTS.stats.SCOUT.radius && offset(scout)<radius);
      assert.equal(scout.hp,scout.maxHp);
      if (!replace) {
        assert.deepEqual(impact.hits,[]);
        continue;
      }
      assert.ok(offset(replacement)<=RTS.stats.MGV.radius);
      assert.deepEqual(impact.hits.map(h=>h.id),[replacement.id]);
      assert.equal(impact.hits[0].splash,false);
      assert.equal(replacement.maxHp-replacement.hp,RTS.stats[gun].damage-RTS.stats.MGV.armor);
    }
  });

  test(gun+' strikes one infantry squad directly and only splashes its neighbor',()=>{
    const s=range([shooter],[['INFANTRY',720,405],['INFANTRY',752,405]]);
    s.programs[1]=Strategy.compile('advance(INFANTRY,720,405);','rts');
    const [,target,neighbor]=s.units;
    const hits=firstImpact(s);
    assert.equal(hits.length,2);
    const direct=hits.find(h=>h.id===target.id);
    const fragments=hits.find(h=>h.id===neighbor.id);
    assert.equal(direct.splash,false);
    assert.equal(direct.damage,RTS.stats[gun].damage-RTS.stats.INFANTRY.armor);
    assert.equal(fragments.splash,true);
    assert.ok(fragments.damage>0 && fragments.damage<direct.damage);
  });

  test(gun+' inflicts one direct hit on any unit class or a base',()=>{
    for (const type of [...light,...heavy,'BASE']) {
      const s=type==='BASE' ? range([[gun,1275-rangeToTarget,405]],[['TANK',450,405]])
        : range([shooter],[[type,720,405]]);
      const hits=firstImpact(s);
      assert.equal(hits.length,1);
      assert.equal(hits[0].type,type);
      assert.equal(hits[0].splash,false);
      const spec=type==='BASE' ? RTS.baseStats : RTS.stats[type];
      assert.equal(hits[0].damage,RTS.stats[gun].damage-spec.armor);
    }
  });

  test(gun+' fragments only damage enemy infantry within '+radius+' units, with distance falloff',()=>{
    function fragments(type,d) {
      const primary=type==='TANK' ? 'SCOUT' : 'TANK';
      const s=range([shooter,['INFANTRY',721,435]],[[primary,720,405],[type,720+d,405]]);
      const hits=firstImpact(s);
      assert.equal(hits.filter(h=>!h.splash).length,1);
      assert.ok(hits.some(h=>h.type===primary && !h.splash));
      assert.equal(s.units[1].hp,s.units[1].maxHp);
      return hits.find(h=>h.splash)?.damage||0;
    }
    const near=fragments('INFANTRY',24), far=fragments('INFANTRY',radius-1);
    assert.ok(near>far && far>0);
    assert.equal(fragments('INFANTRY',radius+1),0);
    for (const type of [...heavy,'MGV']) assert.equal(fragments(type,26),0,type);
    // The tank, 29 units in front of its own base, takes the entire hit.
    const s=range([[gun,1246-rangeToTarget,405]],[['TANK',1246,405]]);
    assert.deepEqual(firstImpact(s).map(h=>h.type),['TANK']);
    assert.equal(s.bases[1].hp,s.bases[1].maxHp);
  });

  test(gun+' cannot splash through cover between impact and bystander',()=>{
    for (const covered of [false,true]) {
      const s=range([shooter],[['TANK',720,405],['INFANTRY',721,437]],
        covered ? [wall(688,419,64,4)] : []);
      const [source,target,other]=s.units;
      assert.ok(Geo.clear(s.map,source,target));
      assert.equal(Geo.clear(s.map,target,other),!covered);
      assert.equal(firstImpact(s).some(h=>h.id===other.id && h.splash),!covered);
    }
  });
}

test('artillery crosses cover while retaining its close-range blind spot and range limit',()=>{
  const s=range([['ARTILLERY',640,405]],[['TANK',800,405],['INFANTRY',829,405]],[barrier]);
  assert.ok(!Geo.clear(s.map,s.units[0],s.units[1]));
  const hits=firstImpact(s);
  assert.ok(hits.some(h=>h.type==='TANK' && !h.splash));
  assert.ok(hits.some(h=>h.type==='INFANTRY' && h.splash));
  for (const d of [97,251]) {
    const outside=range([['ARTILLERY',640,405]],[['TANK',640+d,405]]);
    assert.equal(events(outside,30,'shot').length,0);
  }
});
