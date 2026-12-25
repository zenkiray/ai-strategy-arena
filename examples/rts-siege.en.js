function onMatchStarted() {
  attack(ALL, MID);
  phase("Contest mid");
  at("Rush", 14);
}
function onTimerFired(e) {
  phase("Breach");
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  attack(e.id, BASE);
}