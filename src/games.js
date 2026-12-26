// A game supplies its simulation, strategy interface, viewer and reference material.
// The match room knows only this descriptor and the shared snapshot envelope.
const Games = new Map();
function registerGame(config) {
  if (Games.has(config.id)) throw Error('重复的游戏 ID '+config.id);
  Games.set(config.id,config);
}
registerGame({
  id:'rts',name:'指令前线 · RTS',title:'指令前线',engine:{...RTS,rules:BattleOps.rules,stats:BattleOps.book,limit:BattleOps.limit},
  map:Geo.battlefield,draw:Paint.rts,compile:BattleOps.compile,syntax:Handbook.syntax,intro:Handbook.intro,limits:Handbook.limits,
  timerHint(program){
    if(!program.warnings?.length)return '';
    const calls=program.warnings.map(w=>'L'+w.line+' '+w.api+'('+JSON.stringify(w.task)+')').join(' · ');
    return '⚠ '+calls+' · 可能自我续约，事件链上限为 12 层。周期任务用 every，最短周期为 1 秒。补兵可检查 factory.ready。';
  },
  summary(program,rule,side,map){
    let plan;
    try{plan=BattleOps.roster(program,rule,side,map);}
    catch(err){return 'SETUP · '+err.message;}
    const engineers=plan.groups.filter(g=>g.type==='ENGINEER').reduce((n,g)=>n+g.count,0);
    return (plan.adjusted?'按比例调整 · ':'')+'开局 '+plan.total+' / '+rule.limit+' 人 · 工兵 '+engineers+' · 花费 '+plan.cost+' / '+rule.budget+' · 余额 '+(rule.budget-plan.cost);
  },
  factoryStatus:p=>'资金 '+p.funds+' (+'+p.income+'/s) · 兵工厂 '+p.activeFactories+'/3 · '+(p.training?BattleOps.book[p.training].name+' '+p.trainingTime.toFixed(1)+'s · '+p.queue+'/4':'空闲'),
  previewTicks:182,inspect:Paint.inspectArmy,camera:true,
  report:BattleReport,meter:p=>p.baseHP/p.baseMax*100,metric:'基地耐久',
  detail:p=>'部队 '+p.units+'/'+p.limit+'　塔 '+p.towers+'　补给兵 '+p.carriers+(p.scouts?'　侦察兵 '+p.scouts:'')+(p.engineers?'　工兵 '+p.engineers:'')+'　缺弹 '+p.lowAmmo+'　'+p.phase,
  starter:{intro:'Standard match. Each side has 1,500 credits and 120 slots. Each lane starts with 35 gunners, 4 suppliers and 1 scout by default, leaving 99 credits for reinforcements.',
    code:Tactics.drill,tip:'Command individual units, groups or lanes. Match setup determines the unit cap.'},
  tip:'箭头圆点是侦察兵。'+'十字圆点是工兵。塔被毁后可换址重建，基地和存活的塔不能维修。'+'可以直接攻击基地，机枪塔会持续还击。蓝方机枪兵为青色，补给兵为绿色。橙方机枪兵为橙色，补给兵为黄色。圆内填充高度表示剩余机枪弹，空心表示已耗尽。开枪时短暂变亮，绿色连线表示送弹。缺弹统计剩余弹药不超过 24 发的机枪兵。A、B、C 提供资金并提高攻城伤害。悬停士兵或兵团标注查看决策，点选固定，滚轮缩放，拖动平移。',
  table:()=>'<h3>步兵参数</h3><div class="dataWrap"><table><thead><tr><th>兵种</th><th>造价</th><th>耐久</th><th>单发伤害</th><th>射程</th><th>弹药</th><th>移速</th></tr></thead><tbody>'+
    Object.values(BattleOps.book).map(u=>'<tr>'+[u.name,u.cost,u.hp,u.damage,u.range,u.ammo,u.pace].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+
    '</tbody></table></div>'+Mechanics.combat.map(([title,body])=>'<p><b>'+title+'</b>　'+body+'</p>').join(''),
  presets:[
    {name:'两翼压制',code:Tactics.flank},{name:'三线布防',code:Tactics.line},
    {name:'中路突破',code:Tactics.siege},{name:'基础调度',code:Tactics.drill},{name:'分组作战',code:Tactics.groups},{name:'态势增援',code:Tactics.aware},{name:'掩体推进',code:Tactics.cover},{name:'工事防卫',code:Tactics.engineering},
    {name:'司令部应变',code:Tactics.headquarters},{name:'工业扩张',code:Tactics.industry},{name:'侦察迂回',code:Tactics.recon},{name:'持续补兵',code:Tactics.production}
  ],reference:Handbook.reference
});
