// Industrial expansion
function decide(context) {
  if (context.phase === "SETUP") {
    const n = context.rules.unitLimit;
    const wing = floor(n / 5);
    return [
      {action:"muster", type:"GUNNER", lane:"TOP", count:wing},
      {action:"muster", type:"GUNNER", lane:"MID", count:wing},
      {action:"muster", type:"GUNNER", lane:"BOTTOM", count:wing},
      {action:"muster", type:"SUPPLY", lane:"MID", count:floor(n / 20)},
      {action:"muster", type:"ENGINEER", lane:"MID", count:5}
    ];
  }
  if (context.phase === "END") return [];
  const out = [];
  const start = context.phase === "START";
  const field = context.battlefield;
  const eco = context.economy;
  const n = context.rules.unitLimit;
  const danger = field.base.underAttack || field.enemyNearBase;
  let review = false;
  let carriers = 0;
  let guns = 0;
  for (const u of context.units) {
    if (u.type === "SUPPLY") carriers++;
    if (u.type === "GUNNER") guns++;
  }
  const push = context.time >= 36 || field.posts >= 2;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Industrial expansion"});
    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});
  }
  for (const e of context.events) {
    if (e.kind === "command.review" || e.kind === "command.stalemate") review = true;
    if (e.kind !== "unit.deployed" || e.data.type === "SCOUT") continue;
    const unit = e.data;
    if (push && unit.type === "GUNNER") out.push({action:"setStance", unitId:unit.id, stance:"ASSAULT"});
    const group = unit.lane === "MID" ? "Center" : unit.lane === "TOP" ? "North" : "South";
    out.push({action:"joinGroup", group:group, unitId:unit.id});
    out.push({action:"attack", unitId:unit.id, target:push ? "BASE" : unit.lane});
  }
  const mode = danger ? "Relief" : push ? "Siege" : "Hold";
  if (!start && mode !== context.memory.mode) {
    out.push({action:"phase", name:mode});
    if (danger) out.push({action:"defend", group:"Center", target:"ENEMY"});
    else if (push) {
      out.push({action:"setStance", type:"GUNNER", stance:"ASSAULT"});
      out.push({action:"attack", type:"ALL", target:"BASE"});
    } else out.push({action:"defend", group:"Center", target:"MID"});
  }
  if (mode !== context.memory.mode) out.push({action:"setMemory", key:"mode", value:mode});
  if (start || review) {
    const plants = field.factories;
    const site = findFactorySite(field.base.x,250);
    if (!field.enemyNearBase && plants.length < 3 && site && eco.funds >= 450 &&
        (!plants.length || plants[plants.length-1].online)) {
      out.push({action:"buildFactory", type:"ENGINEER", x:site.x, y:site.y});
    } else if (plants.length && !plants[plants.length-1].online) {
      const f = plants[plants.length-1];
      out.push({action:"buildFactory", type:"ENGINEER", x:f.x, y:f.y});
    } else if (plants.length && field.towerSites.length < 6 && eco.funds >= 200) {
      const x = field.base.x + (context.side ? -160 : 160);
      if (canBuildTower(x,405)) out.push({action:"buildTower", type:"ENGINEER", x:x, y:405});
    }
  }
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = field.factories.length || danger ? 0 : 450;
  if (eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}