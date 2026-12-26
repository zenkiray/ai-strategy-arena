// Cover advance
function decide(context) {
  if (context.phase === "SETUP") return [];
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
  const push = context.time >= 30;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Cover advance"});
    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"attack", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});
    out.push({action:"setCover", type:"GUNNER", mode:"PREFER"});
    out.push({action:"setCover", type:"SUPPLY", mode:"PREFER"});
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
  for (const e of context.events) {
    if (e.kind === "unit.peekStarted" && !context.memory.peek) {
      out.push({action:"setMemory", key:"peek", value:true});
      break;
    }
  }
  if (push && !context.memory.push) {
    out.push({id:"expose", action:"setCover", type:"GUNNER", mode:"AUTO"});
    out.push({action:"setMemory", key:"push", value:true, requires:"expose"});
  }
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = 0;
  if (push && eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}