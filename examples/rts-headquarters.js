// Adaptive command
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
  const push = context.time >= 48 || field.posts >= 2;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Adaptive command"});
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
  if (start) {
    out.push({action:"watchCommand", options:{interval:4, stalemate:16}});
    out.push({action:"setCommandGoal", name:"Capture", metric:"POSTS", target:2, seconds:20});
  }
  if (review && !danger && !push) {
    const idle = [];
    let waiting = false;
    for (const u of context.units) {
      if (u.ready && u.idleHomeSeconds > 0) waiting = true;
      if (u.ready && u.idleHomeSeconds >= 10) idle.push(u.id);
    }
    const report = getStrategicReport(12);
    const north = report.fronts.TOP;
    const south = report.fronts.BOTTOM;
    let wing = north.enemyPower < south.enemyPower ? "TOP" : "BOTTOM";
    if (report.stalemateSeconds >= 16 && wing === context.memory.lastWing) {
      wing = wing === "TOP" ? "BOTTOM" : "TOP";
    }
    if (waiting) {
      for (let k = 0; k < floor(idle.length * 2 / 3); k++) {
        out.push({action:"attack", unitId:idle[k], target:wing});
      }
    } else if (wing !== context.memory.lastWing) {
      out.push({id:"shift", action:"attack", group:"Center", target:wing});
      out.push({action:"setMemory", key:"lastWing", value:wing, requires:"shift"});
      out.push({action:"note", text:"Redirect reserve to " + wing});
    }
  }
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = 0;
  if (eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}