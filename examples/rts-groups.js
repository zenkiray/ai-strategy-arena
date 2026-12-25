// 先锋团缺弹超过 30% 时请求补给，恢复到 10% 后解除。
function onMatchStarted() {
  createGroup("先锋", 24, GUNNER, TOP);
  createGroup("弹药队", 3, SUPPLY, TOP);
  createGroup("预备队", 16, GUNNER, MID);
  watchGroup("先锋", 0.3, 0.1);
  defend(ALL, MID);
  attack(ALL, BOTTOM, BOTTOM);
  attack("先锋", TOP);
  setStance("先锋", ASSAULT);
  at("出击", 32);
}
function onGroupAmmoLow(e) {
  if (e.group === "先锋") emit(BASE, "前线求援", {team: e.group});
}
function onSignalReceived(e) {
  if (e.target !== BASE || e.name !== "前线求援") return;
  const squad = group(e.data.team);
  let dry = 0;
  for (const u of squad) if (u.ammo <= 24) dry++;
  if (dry <= squad.length * 0.3) return;
  phase("前送补给");
  follow("弹药队", squad[0].id);
  if (deployReady) deploy(SUPPLY, TOP);
  after("复查", 5);
}
function onGroupAmmoRecovered(e) {
  if (e.group !== "先锋") return;
  cancel("复查");
  phase("恢复推进");
  attack("先锋", BASE);
}
function onGroupLossThresholdReached(e) {
  if (e.group === "先锋") attack("预备队", TOP);
}
function onTimerFired(e) {
  if (e.name === "出击") attack(ALL, BASE);
  if (e.name === "重建") {
    if (gunners < unitLimit / 3) restoreArmy();
    else cancel("重建");
  }
  if (e.name === "复查") {
    for (const u of group("先锋")) if (!u.ammo) resupply(u.id);
  }
}
function onUnitDeployed(e) {
  if (e.type === SUPPLY) joinGroup("弹药队", e.id);
  attack(e.id, TOP);
}
function onBaseThreatDetected() {
  priority(90, 4);
  defend("预备队", ENEMY);
}
function restoreArmy() {
  if (!deployReady || queue.length > 0) return;
  deploy(gunners >= 8 && carriers < gunners / 10 ? SUPPLY : GUNNER, MID);
}
function onCommandArmyDepleted() {
  note("全军覆灭，重建部队");
  restoreArmy();
}
function onCommandReview() {
  if (gunners < unitLimit / 3) {
    every("重建", 1);
    restoreArmy();
  }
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