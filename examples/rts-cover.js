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