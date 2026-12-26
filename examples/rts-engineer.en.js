// Reconstruction
function decide(context) {
  if (context.phase === "SETUP") {
    const n = context.rules.unitLimit;
    const crew = floor(n / 30);
    const wing = floor(n * 0.29);
    const x = context.battlefield.base.x;
    const d = context.side ? -1 : 1;
    return [
      {action:"muster", type:"GUNNER", lane:"TOP", count:wing},
      {action:"muster", type:"GUNNER", lane:"BOTTOM", count:wing},
      {action:"muster", type:"GUNNER", lane:"MID", count:n - 2 * wing - 4 * crew},
      {action:"muster", type:"SUPPLY", lane:"TOP", count:crew},
      {action:"muster", type:"SUPPLY", lane:"MID", count:crew},
      {action:"muster", type:"SUPPLY", lane:"BOTTOM", count:crew},
      {action:"muster", type:"ENGINEER", lane:"MID", count:crew},
      {action:"setTowerLayout", points:[
        {x:x+d*108,y:345},{x:x+d*108,y:465},{x:x-d*50,y:295},{x:x-d*50,y:515}
      ]}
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
  const push = context.time >= 35;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Reconstruction"});
    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});
    out.push({action:"rebuild", type:"ENGINEER", towerId:"AUTO"});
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
  if (review || (push && context.memory.mode !== mode)) out.push({action:"rebuild", type:"ENGINEER", towerId:"AUTO"});
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = 0;
  if (eco.funds >= 165 && eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}