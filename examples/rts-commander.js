// Split lanes, then push when posts change hands.
function onMatchStarted() {
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("Push", 38);
}
function onPostOwnerChanged(e) {
  if (posts >= 2) attack(ALL, BASE);
}
function onBaseThreatDetected() {
  priority(90, 4);
  defend(GUNNER, ENEMY, MID);
}
function onTimerFired(e) {
  if (!enemyNearBase) attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  attack(e.id, posts >= 2 ? BASE : MID);
}