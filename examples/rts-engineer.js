muster(GUNNER, TOP, floor(unitLimit * 0.29));
muster(GUNNER, MID, unitLimit - 2 * floor(unitLimit * 0.29) - 4 * floor(unitLimit / 30));
muster(GUNNER, BOTTOM, floor(unitLimit * 0.29));
muster(SUPPLY, TOP, floor(unitLimit / 30));
muster(SUPPLY, MID, floor(unitLimit / 30));
muster(SUPPLY, BOTTOM, floor(unitLimit / 30));
muster(ENGINEER, MID, floor(unitLimit / 30));
function onMatchStarted() {
  const f = side === 0 ? 1 : -1;
  setTowerLayout([
    {x: home.x + f * 108, y: home.y - 60},
    {x: home.x + f * 108, y: home.y + 60},
    {x: home.x - f * 50, y: home.y - 110},
    {x: home.x - f * 50, y: home.y + 110}
  ]);
  rebuild(ENGINEER, AUTO);
  attack(GUNNER, TOP, TOP);
  attack(GUNNER, BOTTOM, BOTTOM);
  defend(GUNNER, MID, MID);
  every("reserve", 1);
}
function onMatchIncomeChanged(e) {
  if (!economy.canSustain && !enemyNearBase) attack(GUNNER, MID, MID);
}
function onTimerFired() {
  if (!deployReady || factory.busy) return;
  let reserve = 0;
  for (const site of myTowerSites) {
    if (site.destroyed && !site.paid && engineers && economy.canSustain) reserve = site.cost;
  }
  const cash = funds - reserve;
  if (engineers < floor(unitLimit / 30) && enemyNearBase && cash >= quote(ENGINEER).cost + 10) produce(ENGINEER, MID);
  else if (carriers < floor(unitLimit / 15) && cash >= quote(SUPPLY).cost) produce(SUPPLY, MID);
  else if (cash >= quote(GUNNER).cost) produce(GUNNER, MID);
}
function onFactoryCompleted(e) {
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  if (e.type === GUNNER) attack(e.id, BASE);
}
function onBaseThreatDetected() {
  defend(GUNNER, ENEMY, MID);
}
function onBaseThreatCleared() {
  attack(GUNNER, BASE, MID);
}