const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the same classic scripts as the standalone document.
const scripts = ['strategy','geometry','rts','report'].map(name =>
  fs.readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8'));
const {Strategy, Geo, RTS, BattleReport} = vm.runInNewContext(
  scripts.join('\n;\n') + '\n;({Strategy, Geo, RTS, BattleReport})'
);

function play(game, seed, sources) {
  const rts = game === 'rts', sim = RTS;
  const map = rts ? Geo.battlefield(seed) : Geo.generate(seed);
  const state = sim.create(map, sources.map(code => Strategy.compile(code, game)));
  const frames = [sim.frame(state)];
  while (!state.done && state.tick<4000) {
    sim.step(state);
    frames.push(sim.frame(state));
  }
  const files = ['/private-folder/alpha.js', 'C:\\private-folder\\<img onerror=alert(1)>.js'];
  const report = BattleReport.build({game, seed, state, frames, files, sources});
  const json = JSON.stringify(report);
  const html = BattleReport.html(JSON.parse(json));
  for (const content of [html, json]) assert.doesNotMatch(content, /private-folder|SECRET_SOURCE|NaN|undefined/);
  assert.doesNotMatch(html, /<(img|script)\b/i);
  assert.match(html, /&lt;img onerror/);
  assert.match(html, /<svg\b/);
  assert.equal(report.curve.at(-1).tick, state.tick);
  if (rts) {
    const overlap = frames.filter(f => f.tick && f.players.every(p => p.units >= 50)).length;
    assert.equal(report.both50Seconds, Math.round(100 * overlap / sim.hz) / 100);
    assert.match(html, /双方均有至少 50 个单位/);
    const events = frames.flatMap(f => f.events);
    for (const [i, team] of report.teams.entries()) {
      assert.equal(team.stats['开火次数（含基地）'], events.filter(e => e.i === i && e.kind === 'shot').length);
      for (const unit of team.forces) {
        const own = events.filter(e => e.i === i && e.type === unit.type);
        const impacts = own.filter(e => e.kind === 'impact');
        const targets = impacts.flatMap(e => e.hits);
        for (const {hits} of impacts) {
          assert.ok(hits.filter(h => !h.splash).length <= 1);
          assert.ok(hits.every(h => !h.splash || h.type === 'INFANTRY'));
          if (unit.type === 'MGV') assert.ok(hits.every(h => ['MGV','INFANTRY'].includes(h.type) && h.damage === 8));
        }
        assert.equal(unit.shots, own.filter(e => e.kind === 'shot').length);
        assert.equal(unit.hitShots, impacts.filter(e => e.hits.length).length);
        assert.equal(unit.directHits + unit.splashHits, targets.length);
        assert.equal(unit.directDamage + unit.splashDamage, targets.reduce((sum,h) => sum + h.damage, 0));
      }
    }
  } else {
    assert.equal('both50Seconds' in report, false);
    assert.doesNotMatch(html, /资金收支|溅射/);
  }
  for (const [i, team] of report.teams.entries()) {
    assert.ok(team.advice.length);
    assert.equal(team.score, state.players[i].score);
    assert.equal(report.curve.at(-1).scores[i], team.score);
    for (const row of team.activeLines) {
      const count = frames.filter(f => f.tick && f.players[i].line === row.line).length;
      assert.equal(row.ticks, count);
      assert.equal(row.seconds, Math.round(100 * count / sim.hz) / 100);
    }
  }
  return {report, state};
}

test('RTS attributes bursts and multi-target hits to the shooter without per-shot log entries', () => {
  const seed = 17, sources = ['retreat(ALL)', 'retreat(ALL)'];
  const state = RTS.create(Geo.battlefield(seed), sources.map(code => Strategy.compile(code, 'rts')));
  const frames = [RTS.frame(state)];
  const shot = (i, type) => ({ kind:'shot', i, type });
  const impact = (i, type, hits) => ({ kind:'impact', i, type, hits });
  const hit = (id, type, damage, splash = false) => ({ id, type, damage, splash });
  const events = [
    shot(0,'MGV'), shot(0,'MGV'), shot(0,'MGV'), shot(0,'MGV'),
    impact(0,'MGV',[hit(6,'INFANTRY',8)]), impact(0,'MGV',[]),
    impact(0,'MGV',[hit(6,'INFANTRY',8)]), impact(0,'MGV',[hit(6,'INFANTRY',8)]),
    shot(0,'FIELD_GUN'), impact(0,'FIELD_GUN',[
      hit(5,'TANK',43), hit(6,'INFANTRY',11,true), hit(7,'INFANTRY',8,true)
    ]),
    shot(1,'ARTILLERY'), impact(1,'ARTILLERY',[
      hit(9,'MGV',61), hit(11,'INFANTRY',19,true), hit(12,'INFANTRY',15,true)
    ]),
    shot(1,'ARTILLERY'), impact(1,'ARTILLERY',[hit(10,'SCOUT',60),hit(11,'INFANTRY',22,true)]),
    shot(1,'SCOUT'), // Still airborne.
    shot(1,'BASE'), impact(1,'BASE',[hit(9,'MGV',38)]),
    shot(0,'INFANTRY'), impact(0,'INFANTRY',undefined) // Legacy impact without hit information.
  ];
  state.tick = 1;
  frames.push({...RTS.frame(state), events});
  const data = JSON.parse(JSON.stringify(BattleReport.build({game:'rts', seed, state, frames, sources})));
  const html = BattleReport.html(data);
  assert.equal(data.timeline.length, 0);
  for (const team of data.teams) {
    assert.deepEqual(team.forces.map(u => u.type).sort(), ['ARTILLERY','FIELD_GUN','INFANTRY','MGV','SCOUT','TANK']);
    for (const u of team.forces) assert.ok(html.includes(u.name));
  }
  function fire(i, type) {
    const u = data.teams[i].forces.find(u => u.type === type);
    return [u.shots,u.hitShots,u.directHits,u.directDamage,u.splashHits,u.splashDamage];
  }
  assert.deepEqual(fire(0, 'MGV'), [4,3,3,24,0,0]);
  assert.deepEqual(fire(0, 'FIELD_GUN'), [1,1,1,43,2,19]);
  assert.deepEqual(fire(1, 'ARTILLERY'), [2,2,2,121,3,56]);
  assert.deepEqual(fire(1, 'SCOUT'), [1,0,0,0,0,0]);
  assert.deepEqual(fire(1, 'TANK'), [0,0,0,0,0,0]);
  assert.deepEqual(fire(0, 'INFANTRY'), [1,null,null,null,null,null]);
  assert.equal(data.teams[1].stats['开火次数（含基地）'], 4);
  assert.equal(data.teams[1].stats['基地发射'],1);
  assert.equal(data.teams[1].stats['基地命中'],1);
  assert.equal(data.teams[1].stats['基地伤害'],38);
  assert.match(html,/基地耐久变化/);
  assert.doesNotMatch(html,/达到目标分数|目标 400 分/);
  assert.match(html, /<td>1 \/ 1<\/td><td>43<\/td><td>19<\/td><td>2<\/td>/);
  assert.doesNotMatch(html, /undefined|NaN|null/);
  for (const team of data.teams) {
    team.forces = team.forces.map(({name, initial, deployed, lost, remaining}) => ({name, initial, deployed, lost, remaining}));
  }
  assert.doesNotMatch(BattleReport.html(data), /命中 \/ 发射|undefined|NaN/);
});

test('RTS deployment, unit losses, base and post changes follow actual frames', () => {
  const {report, state} = play('rts', 6, [
    'if (funds >= 12) deploy(INFANTRY, MID)\nattack(ALL, BASE)',
    'if (funds > 40) deploy(TANK, TOP)\ndefend(ALL, TOP)'
  ]);
  for (const [i, team] of report.teams.entries()) {
    assert.equal(team.forces.reduce((a, f) => a + f.deployed, 0), state.players[i].stats.built);
    assert.equal(team.forces.reduce((a, f) => a + f.lost, 0), state.players[1-i].stats.kills);
    assert.equal(team.baseHP,state.bases[i].hp);
    assert.equal(report.baseCurve.at(-1).hp[i],team.baseHP);
    assert.equal(team.stats['据点得分'] + team.stats['击毁得分'], team.score);
    const s = team.stats, actual = state.players[i].stats;
    assert.equal(s['开局兵力'], team.forces.reduce((a, f) => a + f.initial, 0));
    assert.equal(s['开局配兵开销'], team.forces.reduce((a, f) => a + f.initial * RTS.stats[f.type].cost, 0));
    assert.equal(s['增援开销'], team.forces.reduce((a, f) => a + f.deployed * RTS.stats[f.type].cost, 0));
    assert.equal(s['峰值兵力'], actual.peak);
    assert.equal(s['剩余兵力'], state.units.filter(u => u.i === i).length);
    for (const f of team.forces) assert.equal(f.initial + f.deployed - f.lost, f.remaining);
    assert.equal(s['开局预算'], state.rule.budget);
    assert.equal(s['新增收入'], actual.income);
    assert.equal(s['总支出'], s['开局配兵开销'] + s['增援开销']);
    assert.equal(s['开局预算'] + s['新增收入'] - s['总支出'], s['剩余资金']);
  }
  for (const type of ['部署','损失','占领','据点得分','基地受击']) {
    assert.ok(report.timeline.some(e => e.type === type), type);
  }
});

test('RTS counts simultaneous 50+ units and groups long logs without exporting frames', () => {
  const seed = 17, sources = ['retreat(ALL)', 'retreat(ALL)'];
  const state = RTS.create(Geo.battlefield(seed), sources.map(code => Strategy.compile(code, 'rts')));
  const opening = RTS.frame(state);
  const frames = [opening];
  // The two sides are independently above the threshold for different periods.
  for (let tick = 1; tick <= 1200; tick++) {
    const players = opening.players.map((p,i) => ({ ...p, units:i ? (tick > 300 ? 50 : 49) : (tick <= 600 ? 51 : 48) }));
    const events = [{ kind:'deploy', i:tick % 2, type:'SCOUT', lane:'TOP', id:tick, line:1 }];
    frames.push({ ...opening, tick, players, events });
  }
  state.tick = 1200;
  const report = BattleReport.build({game:'rts', seed, state, frames, sources});
  assert.equal(report.both50Seconds, 300 / RTS.hz);
  assert.equal(report.timeline.length, 1200);
  assert.ok(!report.frames && Buffer.byteLength(JSON.stringify(report)) < 512 * 1024);
  const html = BattleReport.html(report);
  assert.equal(html.match(/<details>/g).length, Math.ceil(1200 / (10 * RTS.hz)));
  assert.equal(html.match(/<td>部署<\/td>/g).length, 1200);
});

test('RTS base destruction overrides the score and stopping with both bases alive awards no win', () => {
  const sources = ['retreat(ALL)', 'retreat(ALL)'];
  const state = RTS.create(Geo.battlefield(7), sources.map(code => Strategy.compile(code,'rts')));
  const frames = [RTS.frame(state)];
  state.players[1].score = 12;
  state.bases[1].hp = 0;
  state.winner = 0;
  state.tick = 1;
  frames.push(RTS.frame(state));
  const report = BattleReport.build({game:'rts', seed:7, state, frames, sources});
  assert.equal(report.winner, 'VECTOR');
  assert.equal(report.reason, 'EMBER 基地被摧毁');
  const draw = play('rts', 729, ['retreat(ALL)', 'retreat(ALL)']).report;
  assert.equal(draw.winner, '未决');
  assert.equal(draw.timeline.length, 0);
});
