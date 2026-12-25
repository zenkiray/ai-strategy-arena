function onMatchStarted() {
  attack(ALL, MID);
  phase("争夺中路");
  at("突击", 14);
}
function onTimerFired(e) {
  phase("突破防线");
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  attack(e.id, BASE);
}