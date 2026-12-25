// 开局分路，据点易手时决定是否总攻。
function onMatchStarted() {
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("总攻", 38);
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
  attack(e.id, posts >= 2 ? BASE : MID);
}