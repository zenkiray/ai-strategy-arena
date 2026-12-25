// Take both flanks. Recall mid on alert and resume when clear.
function onMatchStarted() {
  createGroup("North", unitLimit, ALL, TOP);
  createGroup("Center", unitLimit, ALL, MID);
  createGroup("South", unitLimit, ALL, BOTTOM);
  phase("Flank pressure");
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("Breakout", 32);
  every("Reinforced", 1);
}
function push() {
  if (memory.push) return;
  memory.push = true;
  phase("Siege");
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
  cancel("Breakout");
}
function onPostOwnerChanged(e) {
  if (posts >= 2 && lowAmmo < gunners / 3) push();
}
function onTimerFired(e) {
  if (e.name === "Breakout") push();
  if (e.name === "Reinforced" && deployReady) {
    const wing = objectives[0].owner === 1 ? TOP : BOTTOM;
    deploy(carriers < unitLimit / 10 || cargo < 144 ? SUPPLY : GUNNER, enemyNearBase ? MID : wing);
  }
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  joinGroup(e.lane === TOP ? "North" : e.lane === MID ? "Center" : "South", e.id);
  if (memory.push && e.type === GUNNER) setStance(e.id, ASSAULT);
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  else if (enemyNearBase) defend(e.id, ENEMY);
  else attack(e.id, memory.push ? BASE : e.lane);
}
function onBaseThreatDetected() {
  if (!enemyNearBase) return;
  phase("Fallback");
  priority(90, 2);
  defend(ALL, ENEMY, MID);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) {
    priority(90);
    phase(memory.push ? "Siege" : "Flank pressure");
    if (memory.push) attack(ALL, BASE);
    else attack(ALL, MID, MID);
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