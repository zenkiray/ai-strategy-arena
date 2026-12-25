// Scouts operate independently. Divert only the reserve on fresh evidence.
function onMatchStarted() {
  createGroup("Reserve", floor(unitLimit / 6), GUNNER, MID);
  attack(ALL, MID);
  memory.next = 0;
  memory.wing = TOP;
}
function divert() {
  if (time < memory.next || enemyNearBase || posts >= 2) return;
  let best = null;
  for (const r of recon) {
    if (r.lane === MID || r.count === 0 || r.count > 8) continue;
    let towers = 0;
    for (const id of r.structureIds) {
      const t = byId(id);
      if (t && t.type === FORT) towers++;
    }
    if (towers === 0 && (!best || r.count - r.lowAmmo < best.count - best.lowAmmo)) best = r;
  }
  if (!best) return;
  memory.wing = best.lane;
  memory.next = time + 8;
  note("Probe " + best.lane + " / seen " + best.count);
  attack("Reserve", best.lane);
  attack(SUPPLY, best.lane, TOP);
}
function onReconUpdated(e) { divert(); }
function onReconStructureFound(e) {
  const t = byId(e.id);
  if (t && t.type === FACTORY && !enemyNearBase) {
    note("Factory sighted #" + t.id);
    attackUnit("Reserve", t.id);
    memory.next = time + 8;
  }
}
function onCommandReview() {
  if (enemyNearBase) defend("Reserve", ENEMY);
  else if (posts >= 2) attack(ALL, BASE);
  else divert();
  if (deployReady && scouts < 2 && funds >= 18) produce(SCOUT, memory.wing);
}
function onFactoryReady() {
  if (scouts < 2 && funds >= 18) produce(SCOUT, memory.wing);
  else if (carriers * 10 < gunners && funds >= 16) produce(SUPPLY, memory.wing);
  else produce(GUNNER, memory.wing);
}
function onUnitDeployed(e) {
  if (e.type !== SCOUT) attack(e.id, posts >= 2 ? BASE : memory.wing);
}