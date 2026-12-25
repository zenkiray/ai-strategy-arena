// Approach under cover and peek before committing to an assault.
function onMatchStarted() {
  createGroup("Vanguard", unitLimit, GUNNER);
  setCover("Vanguard", PREFER);
  setCover(SUPPLY, PREFER);
  phase("Cover advance");
  attack(ALL, TOP, TOP);
  attack(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("Push", 30);
}
function onUnitCoverReached(e) {
  if (e.type === GUNNER && !memory.first) {
    memory.first = e.id;
    note("Vanguard in cover");
  }
}
function onUnitPeekStarted(e) {
  if (e.id === memory.first && !memory.peek) {
    memory.peek = true;
    note("Vanguard peeking");
  }
}
function onTimerFired(e) {
  if (e.name !== "Push") return;
  memory.push = true;
  phase("Focus towers");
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