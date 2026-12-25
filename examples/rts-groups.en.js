// Vanguard requests supplies above  30%  and resets at  10% .
function onMatchStarted() {
  createGroup("Vanguard", 24, GUNNER, TOP);
  createGroup("Supply team", 3, SUPPLY, TOP);
  createGroup("Reserve", 16, GUNNER, MID);
  watchGroup("Vanguard", 0.3, 0.1);
  defend(ALL, MID);
  attack(ALL, BOTTOM, BOTTOM);
  attack("Vanguard", TOP);
  setStance("Vanguard", ASSAULT);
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
function onGroupLossThresholdReached(e) {
  if (e.group === "Vanguard") attack("Reserve", TOP);
}
function onTimerFired(e) {
  if (e.name === "Sortie") attack(ALL, BASE);
  if (e.name === "Check") {
    for (const u of group("Vanguard")) if (!u.ammo) resupply(u.id);
  }
}
function onUnitDeployed(e) {
  if (e.type === SUPPLY) joinGroup("Supply team", e.id);
  attack(e.id, TOP);
}
function onBaseThreatDetected() {
  priority(90, 4);
  defend("Reserve", ENEMY);
}