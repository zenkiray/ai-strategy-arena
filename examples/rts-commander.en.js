function decide(context) {
  if (context.phase === "SETUP" || context.phase === "END") return [];
  const out = [];
  const field = context.battlefield;
  if (context.phase === "START") {
    for (const lane of ["TOP", "MID", "BOTTOM"]) {
      out.push({action:"attack", type:"ALL", lane:lane, target:lane});
    }
  }
  for (const e of context.events) {
    if (e.kind === "unit.deployed" && e.data.type !== "SCOUT") {
      out.push({action:"attack", unitId:e.data.id, target:field.posts >= 2 ? "BASE" : e.data.lane});
    }
    if (e.kind === "command.review") {
      if (field.enemyNearBase) out.push({action:"defend", type:"GUNNER", lane:"MID", target:"ENEMY"});
      else if (field.posts >= 2 || context.time > 30) out.push({action:"attack", type:"ALL", target:"BASE"});
    }
  }
  const eco = context.economy;
  if (eco.freeSlots && !eco.queue.length && eco.funds >= context.rules.units.GUNNER.cost) {
    out.push({action:"produce", type:"GUNNER", lane:"MID", ifQueueEmpty:true});
  }
  return out;
}