// Independent event strategies. Orders persist between notifications.
const Tactics=(()=>{
  const drill=`// 开局分路，据点易手时决定是否总攻。
function onMatchStarted() {
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("总攻", 38);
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
}`;
  const flank=`// 先夺两翼。基地告急时只调中路，警戒解除后恢复推进。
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
}`+redeploy;
  const line=`// 三线布防。据点稳定后出击，敌人突入时留下中路拦截。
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
}`;
  const siege=`function onMatchStarted() {
  attack(ALL, MID);
  phase("争夺中路");
  at("突击", 14);
}
function onTimerFired(e) {
  phase("突破防线");
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  attack(e.id, BASE);
}`;
  const groups=`// 先锋团缺弹超过 30% 时请求补给，恢复到 10% 后解除。
function onMatchStarted() {
  createGroup("先锋", 24, GUNNER, TOP);
  createGroup("弹药队", 3, SUPPLY, TOP);
  createGroup("预备队", 16, GUNNER, MID);
  watchGroup("先锋", 0.3, 0.1);
  defend(ALL, MID);
  attack(ALL, BOTTOM, BOTTOM);
  attack("先锋", TOP);
  setStance("先锋", ASSAULT);
  at("出击", 32);
}
function onGroupAmmoLow(e) {
  if (e.group === "先锋") emit(BASE, "前线求援", {team: e.group});
}
function onSignalReceived(e) {
  if (e.target !== BASE || e.name !== "前线求援") return;
  const squad = group(e.data.team);
  let dry = 0;
  for (const u of squad) if (u.ammo <= 24) dry++;
  if (dry <= squad.length * 0.3) return;
  phase("前送补给");
  follow("弹药队", squad[0].id);
  if (deployReady) deploy(SUPPLY, TOP);
  after("复查", 5);
}
function onGroupAmmoRecovered(e) {
  if (e.group !== "先锋") return;
  cancel("复查");
  phase("恢复推进");
  attack("先锋", BASE);
}
function onGroupLossThresholdReached(e) {
  if (e.group === "先锋") attack("预备队", TOP);
}
function onTimerFired(e) {
  if (e.name === "出击") attack(ALL, BASE);
  if (e.name === "重建") {
    if (gunners < unitLimit / 3) restoreArmy();
    else cancel("重建");
  }
  if (e.name === "复查") {
    for (const u of group("先锋")) if (!u.ammo) resupply(u.id);
  }
}
function onUnitDeployed(e) {
  if (e.type === SUPPLY) joinGroup("弹药队", e.id);
  attack(e.id, TOP);
}
function onBaseThreatDetected() {
  priority(90, 4);
  defend("预备队", ENEMY);
}
function restoreArmy() {
  if (!deployReady || queue.length > 0) return;
  deploy(gunners >= 8 && carriers < gunners / 10 ? SUPPLY : GUNNER, MID);
}
function onCommandArmyDepleted() {
  note("全军覆灭，重建部队");
  restoreArmy();
}
function onCommandReview() {
  if (gunners < unitLimit / 3) {
    every("重建", 1);
    restoreArmy();
  }
}`+redeploy;
  const aware=`// 发现敌军集结时，复核局部战力，再决定是否调动预备队。
function onMatchStarted() {
  createGroup("北翼", unitLimit, ALL, TOP);
  createGroup("预备队", 18, GUNNER, MID);
  createGroup("南翼", unitLimit, ALL, BOTTOM);
  watchArea("北路", 720, 182, 165, 12);
  watchArea("南路", 720, 628, 165, 12);
  attack(ALL, TOP, TOP);
  attack(ALL, BOTTOM, BOTTOM);
  defend(ALL, MID, MID);
  at("推进", 35);
}
function onAreaClusterFormed(e) {
  if (enemyNearBase || memory.push) return;
  const route = e.name === "北路" ? TOP : BOTTOM;
  const front = getFrontLine(route);
  const local = getForceRatio(e.x, e.y, e.radius);
  if (local.enemies < e.threshold || front.gap === null) return;
  if (local.enemyPower >= local.allyPower * 0.85 && front.gap < 200) {
    if (memory.reinforcing) return;
    memory.reinforcing = true;
    note(e.name + "敌军集结，增援前线");
    attack("预备队", route);
    after("复核", 6);
  }
}
function advanceBase() {
  memory.push = true;
  phase("集中攻城");
  note("集中兵力，先拆塔再攻城");
  attack(ALL, BASE);
}
function onTimerFired(e) {
  if (e.name === "复核") memory.reinforcing = false;
  if (enemyNearBase || memory.push) return;
  const history = getBattleHistory(6);
  if (e.name === "推进" || (posts >= 2 && history.length && units >= history[0].units * 0.8)) advanceBase();
  else {
    note("侧翼消耗过大，预备队回防中路");
    defend("预备队", MID);
  }
}
function onBaseThreatDetected() {
  note("基地遇袭，回防");
  priority(90, 3);
  defend("预备队", ENEMY);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) {
    memory.push = false;
    after("推进", 3);
  }
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  if (group("预备队").length < 18) joinGroup("预备队", e.id);
  attack(e.id, memory.push ? BASE : MID);
}`+redeploy;
  const cover=`// 分路推进，机枪兵利用墙角交替避火与探身。总攻时优先向前。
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
}`+redeploy;
  const engineering=`muster(GUNNER, TOP, floor(unitLimit * 0.29));
muster(GUNNER, MID, unitLimit - 2 * floor(unitLimit * 0.29) - 4 * floor(unitLimit / 30));
muster(GUNNER, BOTTOM, floor(unitLimit * 0.29));
muster(SUPPLY, TOP, floor(unitLimit / 30));
muster(SUPPLY, MID, floor(unitLimit / 30));
muster(SUPPLY, BOTTOM, floor(unitLimit / 30));
muster(ENGINEER, MID, floor(unitLimit / 30));
function onMatchStarted() {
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
}`;
  return {headquarters,engineering,drill,flank,line,siege,groups,aware,cover};
})();
if(typeof module!=='undefined')module.exports=Tactics;
