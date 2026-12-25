const { test } = require('node:test');
const assert = require('node:assert/strict');
const { compile } = require('../src/strategy.js');

function errorAt(line, reason) {
  return err => err.line === line && reason.test(err.message);
}

test('the same script makes fresh decisions and reports source lines', () => {
  const run = compile([
    '// 优先防守',
    'if (occupy) capture()',
    'else orbit(210);',
    '',
    'if (incoming && canShield) shield();',
    'else if (canFire && canBounce) bankShot();',
    'else if (canFire && clearShot) fire();'
  ].join('\r\n'));
  assert.deepEqual(run(Object.freeze({ occupy: true, incoming: true, canShield: true })), {
    move: { name: 'capture', args: [], line: 2 },
    action: { name: 'shield', args: [], line: 5 }
  });
  assert.deepEqual(run({ occupy: false, incoming: false, canFire: true, canBounce: true }), {
    move: { name: 'orbit', args: [210], line: 3 },
    action: { name: 'bankShot', args: [], line: 6 }
  });
  assert.equal(run({ occupy: false, incoming: false, canFire: false }).action, null);
});

test('last movement and action win independently, with normal operator precedence', () => {
  const run = compile([
    'chase(); retreat(); strafe(-1); fire();',
    'const span = max(3, 2, min(2 + 3 * 4, 20))',
    'let x; x = (span + 1) % 4; x *= 2',
    'if (!inZone && x === 6 || false) {',
    '  let y = sqrt(9) + sin(0) + cos(0)',
    '  moveTo(x + abs(-4) / 2, y - 1 - .5);',
    '  if (canDash) dash()',
    '} else stop()'
  ].join('\n'));
  assert.deepEqual(run({ inZone: false, canDash: true }), {
    move: { name: 'moveTo', args: [8, 2.5], line: 6 },
    action: { name: 'dash', args: [], line: 7 }
  });
  assert.deepEqual(run({ inZone: true }), {
    move: { name: 'stop', args: [], line: 8 },
    action: { name: 'fire', args: [], line: 1 }
  });
});

test('local scope and assignments do not leak across branches or ticks', () => {
  const run = compile('let x; if (inZone) { x = 5; }\norbit(x);');
  assert.deepEqual(run({ inZone: true }).move.args, [5]);
  assert.throws(() => run({ inZone: false }), errorAt(2, /尚未赋值/));
  assert.throws(() => compile('{ const a = 5; }\norbit(a)'), errorAt(2, /无法识别/));
  assert.throws(() => compile('const a = 1;\na = 2;'), errorAt(2, /常量/));
  assert.throws(() => compile('score = 100'), errorAt(1, /只读/));
});

test('short circuit, invalid math and argument signatures', () => {
  const run = compile('if (distance > 0 && 1 / distance >= 2) dash();\nif (!distance || sqrt(-1)) fire()');
  assert.equal(run({ distance: 0 }).action.name, 'fire');
  assert.throws(() => run({ distance: 5 }), errorAt(2, /计算结果/));
  assert.throws(() => compile('orbit(10 / 0)')({}), errorAt(1, /计算结果/));
  assert.throws(() => compile('moveTo(1)'), errorAt(1, /2 个参数/));
  assert.throws(() => compile('fire(1)'), errorAt(1, /0 个参数/));
  assert.throws(() => compile('orbit(true)')({}), errorAt(1, /数字/));
});

test('rejects arbitrary JS and malformed syntax with a line number', () => {
  for (const source of [
    'while (true) {}', 'for (;;) {}', 'if (false) window.alert(1)', 'eval(1)',
    'constructor()', 'document.write()', 'fetch(42)', 'let x = globalThis',
    'let x = selfX.constructor', 'let f = fire()', 'if () {}', 'if (true)',
    'capture(', 'stop(}', 'if (true) {', 'else fire()', 'let a = ', '}'
  ]) {
    assert.throws(() => compile('capture();\n' + source), errorAt(2, /[\u4e00-\u9fff]/), source);
  }
});

test('bounds source length, parser depth and work per tick', () => {
  assert.throws(() => compile(' '.repeat(8193)), errorAt(1, /字符/));
  assert.throws(() => compile('stop();'.repeat(257)), errorAt(1, /过长/));
  assert.throws(() => compile('if (true) '.repeat(70) + 'fire()'), errorAt(1, /嵌套/));
  assert.throws(() => compile('if (' + '!'.repeat(70) + 'true) fire()'), errorAt(1, /嵌套/));
});

test('RTS preserves production and movement order, recomputing each tick', () => {
  const run = compile([
    'if (funds >= 100) deploy(TANK, TOP)',
    'if (enemyNearBase) {',
    '  defend(INFANTRY, BASE)',
    '  retreat(SCOUT)',
    '} else attack(ALL, ENEMY)',
    'advance(ARTILLERY, frontX - 20, max(0, frontY))'
  ].join('\n'), 'rts');
  const env = Object.freeze({ funds: 140, enemyNearBase: true, frontX: 50, frontY: -10 });
  assert.deepEqual(run(env), { orders: [
    { name: 'deploy', args: ['TANK', 'TOP'], line: 1 },
    { name: 'defend', args: ['INFANTRY', 'BASE'], line: 3 },
    { name: 'retreat', args: ['SCOUT'], line: 4 },
    { name: 'advance', args: ['ARTILLERY', 30, 0], line: 6 }
  ] });
  assert.deepEqual(run({ ...env, funds: 0, enemyNearBase: false }), { orders: [
    { name: 'attack', args: ['ALL', 'ENEMY'], line: 5 },
    { name: 'advance', args: ['ARTILLERY', 30, 0], line: 6 }
  ] });
  assert.deepEqual(compile('if (false) retreat(ALL)', 'rts')({}), { orders: [] });
});

test('RTS constants are read-only values that may be compared or stored locally', () => {
  const run = compile([
    'let lane = MID',
    'if (enemyTanks > tanks) lane = BOTTOM',
    'if (lane === BOTTOM) deploy(INFANTRY, lane)',
    'if (lane != TOP) attack(TANK, lane)'
  ].join('\n'), 'rts');
  assert.deepEqual(run({ enemyTanks: 2, tanks: 1, BOTTOM: 'TOP' }).orders, [
    { name: 'deploy', args: ['INFANTRY', 'BOTTOM'], line: 3 },
    { name: 'attack', args: ['TANK', 'BOTTOM'], line: 4 }
  ]);
  assert.deepEqual(run({ enemyTanks: 1, tanks: 2 }).orders, [
    { name: 'attack', args: ['TANK', 'MID'], line: 4 }
  ]);
});

test('RTS checks constant domains, finite coordinates and dynamic values', () => {
  for (const source of [
    'deploy(ALL, TOP)', 'deploy(TANK, BASE)', 'deploy(TANK, ENEMY)',
    'attack(BASE, ENEMY)', 'attack(TANK, SCOUT)', 'defend(ALL, ALL)',
    'retreat()', 'retreat(42)', 'advance(ALL, TOP, 100)', 'advance(ALL, true, 100)',
    'TANK = 1', 'let MID = 0', 'funds = 10'
  ]) {
    assert.throws(() => compile('if (false) {\n' + source + '\n}', 'rts'), errorAt(2, /参数|常量|使用|只读/), source);
  }
  for (const source of [
    'let t = ALL; deploy(t, TOP)', 'let x = BASE; defend(x, TOP)',
    'advance(ALL, 1 / 0, 10)', 'advance(ALL, abs(TOP), 10)', 'let x = +TANK',
    'advance(TANK, frontX, frontY)'
  ]) {
    assert.throws(() => compile(source, 'rts')({ frontX: NaN }), errorAt(1, /参数|计算结果/), source);
  }
});

test('RTS and duel scripts have separate sensor, command and constant vocabularies', () => {
  for (const source of ['capture()', 'fire()', 'if (inZone) retreat(ALL)', 'retreat()']) {
    assert.throws(() => compile(source, 'rts'), errorAt(1, /无法识别|参数/));
  }
  for (const source of ['deploy(TANK, TOP)', 'if (funds) fire()', 'let x = ALL', 'retreat(1)']) {
    assert.throws(() => compile(source), errorAt(1, /无法识别|参数/));
  }
  assert.deepEqual(compile('retreat()')({}).move, { name: 'retreat', args: [], line: 1 });
});
