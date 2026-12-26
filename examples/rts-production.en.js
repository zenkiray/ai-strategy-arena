function decide(context) {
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
}