// 分路推进，机枪兵利用墙角交替避火与探身。总攻时优先向前。
function onMatchStarted() {
  createGroup("先锋", unitLimit, GUNNER);
  setCover("先锋", PREFER);
  setCover(SUPPLY, PREFER);
  phase("借掩体推进");
  attack(ALL, TOP, TOP);
  attack(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("总攻", 30);
}
function onUnitCoverReached(e) {
  if (e.type === GUNNER && !memory.first) {
    memory.first = e.id;
    note("先锋已进入掩体");
  }
}
function onUnitPeekStarted(e) {
  if (e.id === memory.first && !memory.peek) {
    memory.peek = true;
    note("先锋开始探身寻找射界");
  }
}
function onTimerFired(e) {
  if (e.name !== "总攻") return;
  memory.push = true;
  phase("集中拆塔");
  setCover(GUNNER, AUTO);
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (memory.push) setStance(e.id, ASSAULT);
  else setCover(e.id, PREFER);
  attack(e.id, memory.push ? BASE : MID);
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