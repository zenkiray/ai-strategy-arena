function onMatchStarted() {
  watchCommand({interval: 5, window: 15, stalemate: 25, cooldown: 15});
  createGroup("Mobile reserve", floor(unitLimit / 4), GUNNER, MID);
  attack(ALL, TOP, TOP);
  attack(ALL, BOTTOM, BOTTOM);
  defend(ALL, MID, MID);
  setCommandGoal("Secure posts", "POSTS", 2, 25);
  every("Reinforce", 1);
}
function train() {
  if (!deployReady || queue.length >= 2) return;
  const support = gunners >= 8 && carriers * 9 < gunners;
  if (enemyNearBase && !engineers && !factory.busy && funds >= quote(ENGINEER).cost + 15) {
    produce(ENGINEER, MID);
    return;
  }
  produce(support && funds >= quote(SUPPLY).cost ? SUPPLY : GUNNER, memory.wing ?? MID);
}
function onTimerFired(e) {
  if (e.name === "Reinforce") train();
}
function releaseGarrison(r) {
  const s = getCommandState();
  if (s.defense.safeSeconds < 12 || time < (memory.next ?? 0)) return false;
  const idle = [];
  for (const u of s.myUnits) {
    if (u.ready && u.idleHomeSeconds >= 10) idle.push(u.id);
  }
  if (idle.length < max(6, ceil(gunners / 3))) return false;
  const route = r.fronts.TOP.enemyPower < r.fronts.BOTTOM.enemyPower ? TOP : BOTTOM;
  const count = floor(idle.length * 2 / 3);
  note("Release " + count + " from home via " + route);
  priority(65, 5);
  for (let j = 0; j < count; j++) attack(idle[j], posts >= 2 ? BASE : route);
  memory.next = time + 15;
  memory.wing = route;
  return true;
}
function onCommandReview() {
  const r = getStrategicReport();
  if (units === 0 || r.idleFunds > 0) train();
  if (enemyNearBase || gunners < 6) return;
  if (r.supplyPressure >= 0.6) {
    note("Ammo low, ease pressure");
    setStance(GUNNER, CAUTIOUS);
    memory.push = false;
  } else if (!releaseGarrison(r) && !memory.push && (posts >= 2 || r.enemyTowerNetDamage > 0)) {
    memory.push = true;
    phase("Siege");
    setStance(GUNNER, ASSAULT);
    attack(GUNNER, BASE);
    attack(SUPPLY, BASE);
    setCommandGoal("Siege progress", "DAMAGE", 120, 20);
  }
}
function redirect() {
  if (enemyNearBase || gunners < 6 || time < (memory.next ?? 0)) return;
  const r = getStrategicReport(15);
  const north = r.fronts.TOP;
  const south = r.fronts.BOTTOM;
  const weak = north.enemyPower < south.enemyPower ? TOP : BOTTOM;
  const lane = memory.wing === weak ? (weak === TOP ? BOTTOM : TOP) : weak;
  memory.wing = lane;
  memory.next = time + 15;
  memory.push = false;
  note("Shift reserve to " + lane);
  priority(65, 8);
  createGroup("Mobile reserve", floor(gunners / 3), GUNNER);
  attack("Mobile reserve", lane);
  attack(SUPPLY, lane, MID);
  setCommandGoal("Flank advance", "ADVANCE", 90, 18, lane);
}
function onCommandStrategyFailed(e) {
  note(e.name + " " + e.actual + "/" + e.target);
  redirect();
}
function onCommandStalemate() { redirect(); }
function onCommandArmyDepleted() { train(); }
function onCommandRebuildPressure() {
  if (enemyNearBase || !enemyTowers.length) return;
  let target = enemyTowers[0];
  for (const t of enemyTowers) if (t.hp < target.hp) target = t;
  note("Focus the weakest tower");
  priority(75, 6);
  attackUnit("Mobile reserve", target.id);
}
function onBaseThreatDetected() {
  priority(95, 4);
  defend("Mobile reserve", ENEMY);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) attack("Mobile reserve", memory.wing ?? BASE);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  else if (enemyNearBase) defend(e.id, ENEMY);
  else attack(e.id, memory.push ? BASE : (memory.wing ?? MID));
}