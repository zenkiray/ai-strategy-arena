function decide(context) {
  const orders = [];
  if (context.phase === "SETUP" || context.phase === "END") {
    return orders;
  }

  if (context.phase === "START") {
    orders.push({
      id: "form", action: "createGroup", group: "Reserve",
      type: "GUNNER", lane: "MID",
      count: floor(context.rules.unitLimit / 6)
    });
    orders.push({
      action: "defend", group: "Reserve", target: "BASE",
      requires: "form"
    });
    orders.push({action: "attack", type: "GUNNER", lane: "TOP", target: "TOP"});
    orders.push({action: "attack", type: "GUNNER", lane: "BOTTOM", target: "BOTTOM"});
    return orders;
  }

  let hit = false;
  let review = false;
  for (const e of context.events) {
    if (e.kind === "base.damaged") hit = true;
    if (e.kind === "recon.updated" || e.kind === "command.review") {
      review = true;
    }
  }

  let target = "";
  if (hit || context.battlefield.base.underAttack) {
    target = "BASE";
  } else if (review) {
    let best = 9;
    for (const r of context.intel.lanes) {
      if (r.lane === "MID" || r.count < 1 || r.count >= best) continue;
      if (r.visibleTowers > 0 || r.owner === 1) continue;
      best = r.count;
      target = r.lane;
    }
  }

  if (target !== "" && target !== context.memory.reserveTarget) {
    orders.push({
      id: "task", action: target === "BASE" ? "defend" : "attack",
      group: "Reserve", target: target
    });
    orders.push({
      action: "setMemory", key: "reserveTarget",
      value: target, requires: "task"
    });
  }

  const eco = context.economy;
  if (eco.freeSlots > 0 && eco.queue.length === 0 &&
      eco.funds >= context.rules.units.GUNNER.cost) {
    orders.push({
      action: "produce", type: "GUNNER", lane: "MID",
      ifQueueEmpty: true
    });
  }
  return orders;
}