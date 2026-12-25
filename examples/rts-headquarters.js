function onMatchStarted() {
  watchCommand({interval: 5, window: 15, stalemate: 25, cooldown: 15});
  createGroup("机动队", floor(unitLimit / 4), GUNNER, MID);
  attack(ALL, TOP, TOP);
  attack(ALL, BOTTOM, BOTTOM);
  defend(ALL, MID, MID);
  setCommandGoal("开局夺点", "POSTS", 2, 25);
  every("补员", 1);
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
  if (e.name === "补员") train();
}
function onCommandReview() {
  const r = getStrategicReport();
  if (units === 0 || r.idleFunds > 0) train();
  if (enemyNearBase || gunners < 6) return;
  if (r.supplyPressure >= 0.6) {
    note("缺弹，暂停强攻");
    setStance(GUNNER, CAUTIOUS);
    memory.push = false;
  } else if (!memory.push && (posts >= 2 || enemyTowers.length < 4)) {
    memory.push = true;
    phase("攻城");
    setStance(GUNNER, ASSAULT);
    attack(GUNNER, BASE);
    attack(SUPPLY, BASE);
    setCommandGoal("攻城进展", "DAMAGE", 120, 20);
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
  note("预备队转向 " + lane);
  priority(65, 8);
  createGroup("机动队", floor(gunners / 3), GUNNER);
  attack("机动队", lane);
  attack(SUPPLY, lane, MID);
  setCommandGoal("侧翼推进", "ADVANCE", 90, 18, lane);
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
  note("集中拆塔");
  priority(75, 6);
  attackUnit("机动队", target.id);
}
function onBaseThreatDetected() {
  priority(95, 4);
  defend("机动队", ENEMY);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) attack("机动队", memory.wing ?? BASE);
}
function onUnitDeployed(e) {
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  else if (enemyNearBase) defend(e.id, ENEMY);
  else attack(e.id, memory.push ? BASE : (memory.wing ?? MID));
}