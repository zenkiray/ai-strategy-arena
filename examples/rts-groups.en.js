// The vanguard requests supplies above 30% and resets at 10%.
function onMatchStarted() {
  createGroup("Vanguard", 24, GUNNER, TOP);
  createGroup("Supply team", 3, SUPPLY, TOP);
  createGroup("Reserve", 16, GUNNER, MID);
  watchGroup("Vanguard", 0.3, 0.1);
  defend(ALL, MID);
  attack(ALL, BOTTOM, BOTTOM);
  attack("Vanguard", TOP);
  setStance("Vanguard", ASSAULT);
  advance("Reserve", side === 0 ? 560 : 880, 240);
  every("Relief", 1);
  at("Sortie", 32);
}
function onGroupAmmoLow(e) {
  if (e.group === "Vanguard") emit(BASE, "Need supplies", {team: e.group});
}
function onSignalReceived(e) {
  if (e.target !== BASE || e.name !== "Need supplies") return;
  const squad = group(e.data.team);
  let dry = 0;
  for (const u of squad) if (u.ammo <= 24) dry++;
  if (dry <= squad.length * 0.3) return;
  phase("Deliver ammo");
  follow("Supply team", squad[0].id);
  if (deployReady) deploy(SUPPLY, TOP);
  after("Check", 5);
}
function onGroupAmmoRecovered(e) {
  if (e.group !== "Vanguard") return;
  cancel("Check");
  phase("Resume");
  attack("Vanguard", BASE);
}
function reviewSupport() {
  const s = getCommandState();
  let front = null;
  let reserve = null;
  for (const g of s.groups) {
    if (g.name === "Vanguard") front = g;
    if (g.name === "Reserve") reserve = g;
  }
  if (!front || !reserve || !reserve.size) return;
  const danger = front.size > 0 && front.lastHitAt !== null && time - front.lastHitAt <= 4;
  const recall = s.defense.safeSeconds < 3 || !danger;
  if (reserve.assistTarget) {
    if (recall || reserve.lowAmmo * 2 > reserve.gunners) {
      note("Recall relief force");
      cancelAssist("Reserve");
      memory.nextRelief = time + 4;
    }
    return;
  }
  if (recall || time < (memory.nextRelief ?? 0) || reserve.readyIds.length < 3) return;
  const count = floor(reserve.readyIds.length * 2 / 3);
  note("Send " + count + " to the vanguard");
  assistGroup("Reserve", "Vanguard", 18, count);
}
function onTimerFired(e) {
  if (e.name === "Relief") reviewSupport();
  if (e.name === "Sortie") attack(ALL, BASE);
  if (e.name === "Rebuild") {
    if (gunners < unitLimit / 3) restoreArmy();
    else cancel("Rebuild");
  }
  if (e.name === "Check") {
    for (const u of group("Vanguard")) if (!u.ammo) resupply(u.id);
  }
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  if (e.type === SUPPLY) joinGroup("Supply team", e.id);
  attack(e.id, TOP);
}
function onBaseThreatDetected() {
  priority(90, 4);
  cancelAssist("Reserve");
  defend("Reserve", ENEMY);
}
function restoreArmy() {
  if (!deployReady || queue.length > 0) return;
  deploy(gunners >= 8 && carriers < gunners / 10 ? SUPPLY : GUNNER, MID);
}
function onCommandArmyDepleted() {
  note("Army lost, rebuild");
  restoreArmy();
}
function onCommandReview() {
  if (gunners < unitLimit / 3) {
    every("Rebuild", 1);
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
  note("Break deadlock via " + next);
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