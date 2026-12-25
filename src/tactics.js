// Independent event strategies. Orders persist between notifications.
const Tactics=(()=>{
  const drill=`// Split lanes, then push when posts change hands.
function onMatchStarted() {
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("Push", 38);
}
function onPostOwnerChanged(e) {
  if (posts >= 2) attack(ALL, BASE);
}
function onBaseThreatDetected() {
  priority(90, 4);
  defend(GUNNER, ENEMY, MID);
}
function onTimerFired(e) {
  if (!enemyNearBase) attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  attack(e.id, posts >= 2 ? BASE : MID);
}`;
  const redeploy=`
function onCommandStalemate(e) {
  if (time < 40 || gunners < 6) return;
  const r = getStrategicReport(15);
  if (r.enemyTowerNetDamage + r.enemyBaseNetDamage > 0) return;
  const north = r.fronts.TOP;
  const south = r.fronts.BOTTOM;
  const lane = north.enemyPower < south.enemyPower ? TOP : BOTTOM;
  const next = memory.lastWing === lane ? (lane === TOP ? BOTTOM : TOP) : lane;
  memory.lastWing = next;
  note("Break deadlock via " + next);
  priority(65, 8);
  let left = floor(gunners / (enemyNearBase ? 3 : 2));
  for (const u of myUnits) {
    if (!left) break;
    if (u.type !== GUNNER || u.returning) continue;
    attack(u.id, next);
    left--;
  }
  attack(SUPPLY, next, MID);
}`;
  const flank=`// Take both flanks. Recall mid on alert and resume when clear.
function onMatchStarted() {
  createGroup("North", unitLimit, ALL, TOP);
  createGroup("Center", unitLimit, ALL, MID);
  createGroup("South", unitLimit, ALL, BOTTOM);
  phase("Flank pressure");
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("Breakout", 32);
  every("Reinforced", 1);
}
function push() {
  if (memory.push) return;
  memory.push = true;
  phase("Siege");
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
  cancel("Breakout");
}
function onPostOwnerChanged(e) {
  if (posts >= 2 && lowAmmo < gunners / 3) push();
}
function onTimerFired(e) {
  if (e.name === "Breakout") push();
  if (e.name === "Reinforced" && deployReady) {
    const wing = objectives[0].owner === 1 ? TOP : BOTTOM;
    deploy(carriers < unitLimit / 10 || cargo < 144 ? SUPPLY : GUNNER, enemyNearBase ? MID : wing);
  }
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  joinGroup(e.lane === TOP ? "North" : e.lane === MID ? "Center" : "South", e.id);
  if (memory.push && e.type === GUNNER) setStance(e.id, ASSAULT);
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  else if (enemyNearBase) defend(e.id, ENEMY);
  else attack(e.id, memory.push ? BASE : e.lane);
}
function onBaseThreatDetected() {
  if (!enemyNearBase) return;
  phase("Fallback");
  priority(90, 2);
  defend(ALL, ENEMY, MID);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) {
    priority(90);
    phase(memory.push ? "Siege" : "Flank pressure");
    if (memory.push) attack(ALL, BASE);
    else attack(ALL, MID, MID);
  }
}`+redeploy;
  const line=`// Secure three lanes and counterattack. Keep mid ready to intercept.
function onMatchStarted() {
  createGroup("First", unitLimit, ALL, TOP);
  createGroup("Second", unitLimit, ALL, MID);
  createGroup("Third", unitLimit, ALL, BOTTOM);
  phase("Three-lane defense");
  defend(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  defend(ALL, BOTTOM, BOTTOM);
  at("Sortie", 26);
  at("Push", 42);
  every("Reinforce", 1.4);
}
function strike() {
  if (enemyNearBase || memory.push) return;
  phase("Mid counter");
  memory.push = true;
  attack(ALL, BASE, MID);
  attack(ALL, BASE, TOP);
}
function onTimerFired(e) {
  if (e.name === "Sortie") strike();
  if (e.name === "Reinforce" && deployReady) {
    deploy(carriers < unitLimit / 12 || emptyAmmo > 4 ? SUPPLY : GUNNER, enemyNearBase ? MID : TOP);
  }
  if (e.name === "Push") {
    phase("Advance");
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
    phase("Intercept");
    defend(ALL, ENEMY, MID);
  }
}
function onBaseThreatCleared() {
  priority(90);
  if (memory.push) attack(ALL, BASE);
  else defend(ALL, MID, MID);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  joinGroup(e.lane === TOP ? "First" : e.lane === MID ? "Second" : "Third", e.id);
  if (memory.push && e.type === GUNNER) setStance(e.id, ASSAULT);
  if (enemyNearBase) defend(e.id, ENEMY);
  else if (memory.push) attack(e.id, BASE);
  else defend(e.id, e.lane);
}`;
  const siege=`function onMatchStarted() {
  attack(ALL, MID);
  phase("Contest mid");
  at("Rush", 14);
}
function onTimerFired(e) {
  phase("Breach");
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  attack(e.id, BASE);
}`;
  const groups=`// The vanguard requests supplies above 30% and resets at 10%.
function onMatchStarted() {
  createGroup("Vanguard", 24, GUNNER, TOP);
  createGroup("Supply team", 3, SUPPLY, TOP);
  createGroup("Reserve", 16, GUNNER, MID);
  watchGroup("Vanguard", 0.3, 0.1);
  defend(ALL, MID);
  attack(ALL, BOTTOM, BOTTOM);
  attack("Vanguard", TOP);
  setStance("Vanguard", ASSAULT);
  advance("Reserve", side === 0 ? 560 : 880, 240);
  every("Relief", 1);
  at("Sortie", 32);
}
function onGroupAmmoLow(e) {
  if (e.group === "Vanguard") emit(BASE, "Need supplies", {team: e.group});
}
function onSignalReceived(e) {
  if (e.target !== BASE || e.name !== "Need supplies") return;
  const squad = group(e.data.team);
  let dry = 0;
  for (const u of squad) if (u.ammo <= 24) dry++;
  if (dry <= squad.length * 0.3) return;
  phase("Deliver ammo");
  follow("Supply team", squad[0].id);
  if (deployReady) deploy(SUPPLY, TOP);
  after("Check", 5);
}
function onGroupAmmoRecovered(e) {
  if (e.group !== "Vanguard") return;
  cancel("Check");
  phase("Resume");
  attack("Vanguard", BASE);
}
function reviewSupport() {
  const s = getCommandState();
  let front = null;
  let reserve = null;
  for (const g of s.groups) {
    if (g.name === "Vanguard") front = g;
    if (g.name === "Reserve") reserve = g;
  }
  if (!front || !reserve || !reserve.size) return;
  const danger = front.size > 0 && front.lastHitAt !== null && time - front.lastHitAt <= 4;
  const recall = s.defense.safeSeconds < 3 || !danger;
  if (reserve.assistTarget) {
    if (recall || reserve.lowAmmo * 2 > reserve.gunners) {
      note("Recall relief force");
      cancelAssist("Reserve");
      memory.nextRelief = time + 4;
    }
    return;
  }
  if (recall || time < (memory.nextRelief ?? 0) || reserve.readyIds.length < 3) return;
  const count = floor(reserve.readyIds.length * 2 / 3);
  note("Send " + count + " to the vanguard");
  assistGroup("Reserve", "Vanguard", 18, count);
}
function onTimerFired(e) {
  if (e.name === "Relief") reviewSupport();
  if (e.name === "Sortie") attack(ALL, BASE);
  if (e.name === "Rebuild") {
    if (gunners < unitLimit / 3) restoreArmy();
    else cancel("Rebuild");
  }
  if (e.name === "Check") {
    for (const u of group("Vanguard")) if (!u.ammo) resupply(u.id);
  }
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  if (e.type === SUPPLY) joinGroup("Supply team", e.id);
  attack(e.id, TOP);
}
function onBaseThreatDetected() {
  priority(90, 4);
  cancelAssist("Reserve");
  defend("Reserve", ENEMY);
}
function restoreArmy() {
  if (!deployReady || queue.length > 0) return;
  deploy(gunners >= 8 && carriers < gunners / 10 ? SUPPLY : GUNNER, MID);
}
function onCommandArmyDepleted() {
  note("Army lost, rebuild");
  restoreArmy();
}
function onCommandReview() {
  if (gunners < unitLimit / 3) {
    every("Rebuild", 1);
    restoreArmy();
  }
}`+redeploy;
  const aware=`// Check local strength before committing reserves.
function onMatchStarted() {
  createGroup("North", unitLimit, ALL, TOP);
  createGroup("Reserve", 18, GUNNER, MID);
  createGroup("South", unitLimit, ALL, BOTTOM);
  watchArea("North lane", 720, 182, 165, 12);
  watchArea("South lane", 720, 628, 165, 12);
  attack(ALL, TOP, TOP);
  attack(ALL, BOTTOM, BOTTOM);
  defend(ALL, MID, MID);
  at("Advance", 35);
}
function onAreaClusterFormed(e) {
  if (enemyNearBase || memory.push) return;
  const route = e.name === "North lane" ? TOP : BOTTOM;
  const front = getFrontLine(route);
  const local = getForceRatio(e.x, e.y, e.radius);
  if (local.enemies < e.threshold || front.gap === null) return;
  if (local.enemyPower >= local.allyPower * 0.85 && front.gap < 200) {
    if (memory.reinforcing) return;
    memory.reinforcing = true;
    note(e.name + " — enemy massing, send reserves");
    attack("Reserve", route);
    after("Verify", 6);
  }
}
function advanceBase() {
  memory.push = true;
  phase("Siege");
  note("Focus towers first");
  attack(ALL, BASE);
}
function onTimerFired(e) {
  if (e.name === "Verify") memory.reinforcing = false;
  if (enemyNearBase || memory.push) return;
  const history = getBattleHistory(6);
  if (e.name === "Advance" || (posts >= 2 && history.length && units >= history[0].units * 0.8)) advanceBase();
  else {
    note("Heavy losses, fall back to mid");
    defend("Reserve", MID);
  }
}
function onBaseThreatDetected() {
  note("Base under attack, fall back");
  priority(90, 3);
  defend("Reserve", ENEMY);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) {
    memory.push = false;
    after("Advance", 3);
  }
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  if (group("Reserve").length < 18) joinGroup("Reserve", e.id);
  attack(e.id, memory.push ? BASE : MID);
}`+redeploy;
  const cover=`// Approach under cover and peek before committing to an assault.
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
  phase("Focus the weakest tower");
  setCover(GUNNER, AUTO);
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  if (memory.push) setStance(e.id, ASSAULT);
  else setCover(e.id, PREFER);
  attack(e.id, memory.push ? BASE : MID);
}`+redeploy;
  const engineering=`muster(GUNNER, TOP, floor(unitLimit * 0.29));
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
}`;
  const headquarters=`function onMatchStarted() {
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
}`;
  const industry=`// Open with enough cash for one factory and five engineers.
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
}`;
  const recon=`// Scouts operate independently. Divert only the reserve on fresh evidence.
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
}`;
  return {recon,industry,headquarters,engineering,drill,flank,line,siege,groups,aware,cover};
})();
if(typeof module!=='undefined')module.exports=Tactics;
