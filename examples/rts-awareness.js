// 发现敌军集结时，复核局部战力，再决定是否调动预备队。
function onMatchStarted() {
  createGroup("北翼", unitLimit, ALL, TOP);
  createGroup("预备队", 18, GUNNER, MID);
  createGroup("南翼", unitLimit, ALL, BOTTOM);
  watchArea("北路", 720, 182, 165, 12);
  watchArea("南路", 720, 628, 165, 12);
  attack(ALL, TOP, TOP);
  attack(ALL, BOTTOM, BOTTOM);
  defend(ALL, MID, MID);
  at("推进", 35);
}
function onAreaClusterFormed(e) {
  if (enemyNearBase || memory.push) return;
  const route = e.name === "北路" ? TOP : BOTTOM;
  const front = getFrontLine(route);
  const local = getForceRatio(e.x, e.y, e.radius);
  if (local.enemies < e.threshold || front.gap === null) return;
  if (local.enemyPower >= local.allyPower * 0.85 && front.gap < 200) {
    if (memory.reinforcing) return;
    memory.reinforcing = true;
    note(e.name + "敌军集结，增援前线");
    attack("预备队", route);
    after("复核", 6);
  }
}
function advanceBase() {
  memory.push = true;
  phase("集中攻城");
  note("集中兵力，先拆塔再攻城");
  attack(ALL, BASE);
}
function onTimerFired(e) {
  if (e.name === "复核") memory.reinforcing = false;
  if (enemyNearBase || memory.push) return;
  const history = getBattleHistory(6);
  if (e.name === "推进" || (posts >= 2 && history.length && units >= history[0].units * 0.8)) advanceBase();
  else {
    note("侧翼消耗过大，预备队回防中路");
    defend("预备队", MID);
  }
}
function onBaseThreatDetected() {
  note("基地遇袭，回防");
  priority(90, 3);
  defend("预备队", ENEMY);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) {
    memory.push = false;
    after("推进", 3);
  }
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (group("预备队").length < 18) joinGroup("预备队", e.id);
  attack(e.id, memory.push ? BASE : MID);
}
function onCommandStalemate(e) {
  if (time < 40 || gunners < 6) return;
  const r = getStrategicReport(15);
  if (r.enemyTowerNetDamage + r.enemyBaseNetDamage > 0) return;
  const north = r.fronts.TOP;
  const south = r.fronts.BOTTOM;
  const lane = north.enemyPower < south.enemyPower ? TOP : BOTTOM;
  const next = memory.lastWing === lane ? (lane === TOP ? BOTTOM : TOP) : lane;
  memory.lastWing = next;
  note("僵持换线 " + next);
  priority(65, 8);
  let left = floor(gunners / (enemyNearBase ? 3 : 2));
  for (const u of myUnits) {
    if (!left) break;
    if (u.type !== GUNNER || u.returning) continue;
    attack(u.id, next);
    left--;
  }
  attack(SUPPLY, next, MID);
}