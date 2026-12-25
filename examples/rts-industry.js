// Open with enough cash for one factory and five engineers.
muster(GUNNER, TOP, floor(unitLimit * 0.2));
muster(GUNNER, MID, floor(unitLimit * 0.2));
muster(GUNNER, BOTTOM, floor(unitLimit * 0.2));
muster(SUPPLY, MID, floor(unitLimit / 20));
muster(ENGINEER, MID, 5);
function expand() {
  if (!engineers) return;
  for (const f of myFactories) {
    if (!f.online) {
      if (!f.workers) buildFactory(ENGINEER, f.x, f.y);
      return;
    }
  }
  if (enemyNearBase) return;
  for (const t of myTowerSites) {
    if (t.destroyed) {
      rebuild(ENGINEER, t.id);
      return;
    }
  }
  if (myFactories.length < factoryRules.maxFactories && funds >= factoryRules.cost &&
      (myFactories.length === 0 || posts > myFactories.length)) {
    const p = findFactorySite(home.x, home.y + (myFactories.length === 1 ? 155 : -155));
    if (p) {
      note("Invest in capacity");
      buildFactory(ENGINEER, p.x, p.y);
    }
    return;
  }
  if (myTowerSites.length < towerRules.maxTowers && funds >= 200) {
    const x = home.x + (side === 0 ? 160 : -160);
    for (const dy of [0, 90, -90]) {
      if (canBuildTower(x, home.y + dy)) {
        buildTower(ENGINEER, x, home.y + dy);
        return;
      }
    }
  }
}
function onMatchStarted() {
  attack(GUNNER, TOP, TOP);
  attack(GUNNER, BOTTOM, BOTTOM);
  attack(GUNNER, MID, MID);
  attack(SUPPLY, MID);
  expand();
  every("Train", 1);
}
function train() {
  if (!deployReady || queue.length >= 3) return;
  if (engineers && !myFactories.length && !enemyNearBase && funds < factoryRules.cost + 24) return;
  if (engineers < 3 && funds >= 24) produce(ENGINEER, MID);
  else produce(carriers * 10 < gunners && funds >= 16 ? SUPPLY : GUNNER, MID);
}
function onTimerFired() { train(); }
function onFactoryCompleted(e) {
  if (e.type !== ENGINEER && e.type !== SCOUT) attack(e.id, enemyNearBase ? ENEMY : BASE);
  train();
}
function onCommandReview() {
  expand();
  if (enemyNearBase) defend(GUNNER, ENEMY, MID);
  else if (enemyFactories.length && posts < 2) attackUnit(GUNNER, enemyFactories[0].id);
  else if (posts >= 2 || time >= 35) attack(GUNNER, BASE);
  else attack(GUNNER, MID, MID);
}