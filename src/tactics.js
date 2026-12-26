// Each generated example is a standalone, editable API v7 program.
const Tactics=(()=>{
  const drill=`function decide(context) {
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
}`;

  const engineers=`  if (context.phase === "SETUP") {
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
  }`;
  const investment=`  if (context.phase === "SETUP") {
    const n = context.rules.unitLimit;
    const wing = floor(n / 5);
    return [
      {action:"muster", type:"GUNNER", lane:"TOP", count:wing},
      {action:"muster", type:"GUNNER", lane:"MID", count:wing},
      {action:"muster", type:"GUNNER", lane:"BOTTOM", count:wing},
      {action:"muster", type:"SUPPLY", lane:"MID", count:floor(n / 20)},
      {action:"muster", type:"ENGINEER", lane:"MID", count:5}
    ];
  }`;
  const expand=`  if (start || review) {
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
  }`;
  const relief=`  for (const e of context.events) {
    if (e.kind === "group.ammoLow") {
      out.push({action:"emit", target:"BASE", name:"Restock", data:{group:e.data.group}, eventId:e.id});
    }
    if (e.kind === "signal.received" && e.data.name === "Restock") {
      out.push({action:"resupply", group:e.data.data.group, eventId:e.id});
    }
  }
  if (review && !danger) {
    for (const g of context.groups) {
      if (g.name !== "Center" && g.size && g.nearbyEnemies > g.gunners &&
          g.lastHitAt !== null && context.time - g.lastHitAt < 4) {
        out.push({action:"assistGroup", group:"Center", target:g.name, seconds:12, count:10});
        break;
      }
    }
  }`;
  const command=`  if (start) {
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
  }`;
  function example(title,deadline,opening,extra='',setup='  if (context.phase === "SETUP") return [];',options={}){
    const {center='n',early=true,recruit='',reserve='0'}=options;
    return `// ${title}
function decide(context) {
${setup}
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
  const push = context.time >= ${deadline}${early?' || field.posts >= 2':''};
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:${center}, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"${title}"});
${opening}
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
${extra}
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = ${reserve};
  if (${recruit}eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}`;
  }
  const wings=`    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});`;
  const guard=wings.replaceAll('"attack"','"defend"');
  const flank=example('Flank pressure',32,wings);
  const line=example('Three-lane defense',26,guard,'',undefined,{recruit:'review && '});
  const siege=example('Direct siege',11,'    out.push({action:"attack", type:"ALL", target:"MID"});','',undefined,{early:false});
  const groups=example('Mutual support',36,wings,relief);
  const aware=example('Front assessment',30,guard,`  if (start) {
    out.push({action:"createGroup", group:"Reserve", count:floor(n * 0.15), type:"GUNNER", lane:"MID"});
    out.push({action:"watchArea", name:"North", x:770, y:182, radius:180, threshold:5});
  }
  for (const e of context.events) {
    if (e.kind === "area.clusterFormed" && !danger && !push) {
      out.push({action:"attack", group:"Reserve", target:"TOP", eventId:e.id, note:"North lane under pressure"});
    }
  }`,undefined,{center:'floor(n * 0.1)'});
  const cover=example('Cover advance',30,wings.replace('"defend"','"attack"')+'\n    out.push({action:"setCover", type:"GUNNER", mode:"PREFER"});\n    out.push({action:"setCover", type:"SUPPLY", mode:"PREFER"});',`  for (const e of context.events) {
    if (e.kind === "unit.peekStarted" && !context.memory.peek) {
      out.push({action:"setMemory", key:"peek", value:true});
      break;
    }
  }
  if (push && !context.memory.push) {
    out.push({id:"expose", action:"setCover", type:"GUNNER", mode:"AUTO"});
    out.push({action:"setMemory", key:"push", value:true, requires:"expose"});
  }`,undefined,{early:false,recruit:'push && '});
  const engineering=example('Reconstruction',35,wings+'\n    out.push({action:"rebuild", type:"ENGINEER", towerId:"AUTO"});',
    '  if (review || (push && context.memory.mode !== mode)) out.push({action:"rebuild", type:"ENGINEER", towerId:"AUTO"});',engineers,{early:false,recruit:'eco.funds >= 165 && '});
  const headquarters=example('Adaptive command',48,wings,command);
  const industry=example('Industrial expansion',36,wings,expand,investment,{reserve:"field.factories.length || danger ? 0 : 450"});
  const recon=`function decide(context) {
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
}`;
  const production=`function decide(context) {
  if (context.phase === "SETUP" || context.phase === "END") return [];
  const orders = [];
  if (context.phase === "START") {
    orders.push({action:"attack",type:"GUNNER",target:"MID"});
  }
  const plan = context.economy.productionPlan;
  if (!plan || plan.status === "EXPIRED" || plan.status === "COMPLETE") {
    const lane = context.battlefield.base.underAttack ? "MID" : "TOP";
    orders.push({
      action:"setProductionPlan", planId:"wave-" + context.requestId,
      cycle:[{type:"GUNNER",lane:lane,count:4},{type:"SUPPLY",lane:lane,count:1}],
      reserve:35, maxCount:15, duration:30
    });
  }
  if (context.urgent && context.battlefield.base.underAttack) {
    orders.push({action:"defend",type:"GUNNER",lane:"MID",target:"BASE",lease:5});
  }
  return orders;
}`;
  return {production,recon,industry,headquarters,engineering,drill,flank,line,siege,groups,aware,cover};
})();
if(typeof module!=='undefined')module.exports=Tactics;
