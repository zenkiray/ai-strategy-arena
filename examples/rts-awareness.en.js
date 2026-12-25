// Check local strength before committing reserves.
function onMatchStarted() {
  createGroup("North", unitLimit, ALL, TOP);
  createGroup("Reserve", 18, GUNNER, MID);
  createGroup("South", unitLimit, ALL, BOTTOM);
  watchArea("North lane", 720, 182, 165, 12);
  watchArea("South lane", 720, 628, 165, 12);
  attack(ALL, TOP, TOP);
  attack(ALL, BOTTOM, BOTTOM);
  defend(ALL, MID, MID);
  at("Advance", 35);
}
function onAreaClusterFormed(e) {
  if (enemyNearBase || memory.push) return;
  const route = e.name === "North lane" ? TOP : BOTTOM;
  const front = getFrontLine(route);
  const local = getForceRatio(e.x, e.y, e.radius);
  if (local.enemies < e.threshold || front.gap === null) return;
  if (local.enemyPower >= local.allyPower * 0.85 && front.gap < 200) {
    if (memory.reinforcing) return;
    memory.reinforcing = true;
    note(e.name + "Enemy massing, send reserves");
    attack("Reserve", route);
    after("Verify", 6);
  }
}
function advanceBase() {
  memory.push = true;
  phase("Siege");
  note("Focus towers first");
  attack(ALL, BASE);
}
function onTimerFired(e) {
  if (e.name === "Verify") memory.reinforcing = false;
  if (enemyNearBase || memory.push) return;
  const history = getBattleHistory(6);
  if (e.name === "Advance" || (posts >= 2 && history.length && units >= history[0].units * 0.8)) advanceBase();
  else {
    note("Heavy losses, fall back to mid");
    defend("Reserve", MID);
  }
}
function onBaseThreatDetected() {
  note("Base under attack, fall back");
  priority(90, 3);
  defend("Reserve", ENEMY);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) after("Advance", 3);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  joinGroup("Reserve", e.id);
  attack(e.id, memory.push ? BASE : MID);
}