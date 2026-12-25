muster(GUNNER, TOP, 35);
muster(GUNNER, MID, 34);
muster(GUNNER, BOTTOM, 35);
muster(SUPPLY, TOP, 4);
muster(SUPPLY, MID, 4);
muster(SUPPLY, BOTTOM, 4);
muster(ENGINEER, MID, 4);
function onMatchStarted() {
  repair(ENGINEER, AUTO);
  attack(GUNNER, TOP, TOP);
  attack(GUNNER, BOTTOM, BOTTOM);
  defend(GUNNER, MID, MID);
  every("reserve", 1);
}
function onTimerFired() {
  if (!deployReady || funds < 40) return;
  if (engineers < 4 && enemyNearBase) deploy(ENGINEER, MID);
  else if (carriers < 8) deploy(SUPPLY, MID);
  else deploy(GUNNER, MID);
}
function onUnitDeployed(e) {
  if (e.type === GUNNER) attack(e.id, BASE);
}
function onBaseThreatDetected() {
  defend(GUNNER, ENEMY, MID);
}
function onBaseThreatCleared() {
  attack(GUNNER, BASE, MID);
}