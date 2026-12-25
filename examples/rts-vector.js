// 先夺两翼。基地告急时只调中路，警戒解除后恢复推进。
function onMatchStarted() {
  createGroup("北翼", unitLimit, ALL, TOP);
  createGroup("中军", unitLimit, ALL, MID);
  createGroup("南翼", unitLimit, ALL, BOTTOM);
  phase("两翼压制");
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("破阵", 32);
  every("增援", 1);
}
function push() {
  if (memory.push) return;
  memory.push = true;
  phase("攻城");
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
  cancel("破阵");
}
function onPostOwnerChanged(e) {
  if (posts >= 2 && lowAmmo < gunners / 3) push();
}
function onTimerFired(e) {
  if (e.name === "破阵") push();
  if (e.name === "增援" && deployReady) {
    const wing = objectives[0].owner === 1 ? TOP : BOTTOM;
    deploy(carriers < unitLimit / 10 || cargo < 144 ? SUPPLY : GUNNER, enemyNearBase ? MID : wing);
  }
}
function onUnitDeployed(e) {
  joinGroup(e.lane === TOP ? "北翼" : e.lane === MID ? "中军" : "南翼", e.id);
  if (memory.push && e.type === GUNNER) setStance(e.id, ASSAULT);
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  else if (enemyNearBase) defend(e.id, ENEMY);
  else attack(e.id, memory.push ? BASE : e.lane);
}
function onBaseThreatDetected() {
  if (!enemyNearBase) return;
  phase("回防");
  priority(90, 2);
  defend(ALL, ENEMY, MID);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) {
    priority(90);
    phase(memory.push ? "攻城" : "两翼压制");
    if (memory.push) attack(ALL, BASE);
    else attack(ALL, MID, MID);
  }
}
function onCommandStalemate(e) {
  if (time < 40 || gunners < 6) return;
  const r = getStrategicReport(15);
  if (r.enemyTowerNetDamage + r.enemyBaseNetDamage > 0) return;
  const north = r.fronts.TOP;
  const south = r.fronts.BOTTOM;
  const lane = north.enemyPower < south.enemyPower ? TOP : BOTTOM;
  const next = memory.lastWing === lane ? (lane === TOP ? BOTTOM : TOP) : lane;
  memory.lastWing = next;
  note("僵持换线 " + next);
  priority(65, 8);
  let left = floor(gunners / (enemyNearBase ? 3 : 2));
  for (const u of myUnits) {
    if (!left) break;
    if (u.type !== GUNNER || u.returning) continue;
    attack(u.id, next);
    left--;
  }
  attack(SUPPLY, next, MID);
}