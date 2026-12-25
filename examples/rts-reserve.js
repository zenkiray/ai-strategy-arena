// Secure three lanes and counterattack. Keep mid ready to intercept.
function onMatchStarted() {
  createGroup("First", unitLimit, ALL, TOP);
  createGroup("Second", unitLimit, ALL, MID);
  createGroup("Third", unitLimit, ALL, BOTTOM);
  phase("Three-lane defense");
  defend(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  defend(ALL, BOTTOM, BOTTOM);
  at("Sortie", 26);
  at("Push", 42);
  every("Reinforce", 1.4);
}
function strike() {
  if (enemyNearBase || memory.push) return;
  phase("Mid counter");
  memory.push = true;
  attack(ALL, BASE, MID);
  attack(ALL, BASE, TOP);
}
function onTimerFired(e) {
  if (e.name === "Sortie") strike();
  if (e.name === "Reinforce" && deployReady) {
    deploy(carriers < unitLimit / 12 || emptyAmmo > 4 ? SUPPLY : GUNNER, enemyNearBase ? MID : TOP);
  }
  if (e.name === "Push") {
    phase("Advance");
    memory.push = true;
    setStance(GUNNER, ASSAULT);
    attack(ALL, BASE);
  }
}
function onPostOwnerChanged(e) {
  if (posts >= 2) strike();
}
function onBaseThreatDetected() {
  if (enemyNearBase) {
    priority(90, 3);
    phase("Intercept");
    defend(ALL, ENEMY, MID);
  }
}
function onBaseThreatCleared() {
  priority(90);
  if (memory.push) attack(ALL, BASE);
  else defend(ALL, MID, MID);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  joinGroup(e.lane === TOP ? "First" : e.lane === MID ? "Second" : "Third", e.id);
  if (memory.push && e.type === GUNNER) setStance(e.id, ASSAULT);
  if (enemyNearBase) defend(e.id, ENEMY);
  else if (memory.push) attack(e.id, BASE);
  else defend(e.id, e.lane);
}