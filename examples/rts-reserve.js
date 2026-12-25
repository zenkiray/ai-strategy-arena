league(200);
// 三线布防。据点稳定后出击，敌人突入时留下中路拦截。
function onMatchStarted() {
  createGroup("一团", unitLimit, ALL, TOP);
  createGroup("二团", unitLimit, ALL, MID);
  createGroup("三团", unitLimit, ALL, BOTTOM);
  phase("三线布防");
  defend(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  defend(ALL, BOTTOM, BOTTOM);
  at("出击", 26);
  at("总攻", 42);
  every("补员", 1.4);
}
function strike() {
  if (enemyNearBase || memory.push) return;
  phase("中路反击");
  memory.push = true;
  attack(ALL, BASE, MID);
  attack(ALL, BASE, TOP);
}
function onTimerFired(e) {
  if (e.name === "出击") strike();
  if (e.name === "补员" && deployReady) {
    deploy(carriers < unitLimit / 12 || emptyAmmo > 4 ? SUPPLY : GUNNER, enemyNearBase ? MID : TOP);
  }
  if (e.name === "总攻") {
    phase("全线推进");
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
    phase("拦截");
    defend(ALL, ENEMY, MID);
  }
}
function onBaseThreatCleared() {
  priority(90);
  if (memory.push) attack(ALL, BASE);
  else defend(ALL, MID, MID);
}
function onUnitDeployed(e) {
  joinGroup(e.lane === TOP ? "一团" : e.lane === MID ? "二团" : "三团", e.id);
  if (memory.push && e.type === GUNNER) setStance(e.id, ASSAULT);
  if (enemyNearBase) defend(e.id, ENEMY);
  else if (memory.push) attack(e.id, BASE);
  else defend(e.id, e.lane);
}