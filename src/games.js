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
    return '⚠ '+calls+' · 可能自我续约，事件链上限为 12 层。周期任务用 every，最短周期为 1 秒。补兵可监听 onFactoryReady。';
  },
  summary(program,rule){
    const plan=BattleOps.roster(program,rule);
    const engineers=plan.groups.filter(g=>g.type==='ENGINEER').reduce((n,g)=>n+g.count,0);
    return (program.obsoleteRepair?'维修已停用，请改用 rebuild · ':'')+(plan.adjusted?'按比例调整 · ':'')+'开局 '+plan.total+' / '+rule.limit+' 人 · 工兵 '+engineers+' · 花费 '+plan.cost+' / '+rule.budget+' · 余额 '+(rule.budget-plan.cost);
  },
  factoryStatus:p=>'资金 '+p.funds+' (+'+p.income+'/s) · 兵工厂 · '+(p.training?BattleOps.book[p.training].name+' '+p.trainingTime.toFixed(1)+'s · '+p.queue+'/4':'空闲'),
  previewTicks:182,inspect:Paint.inspectArmy,camera:true,
  report:BattleReport,meter:p=>p.baseHP/p.baseMax*100,metric:'基地耐久',
  detail:p=>'部队 '+p.units+'/'+p.limit+'　塔 '+p.towers+'　补给兵 '+p.carriers+(p.engineers?'　工兵 '+p.engineers:'')+'　缺弹 '+p.lowAmmo+'　'+p.phase,
  strategyCheck:'仅可使用 GUNNER、SUPPLY 和 ENGINEER，双方属性固定。检查编制、增援工期与携弹量，注意掩体和补给距离。根据缺弹、损失和侦察改变攻防，用 phase 标记阶段、note 说明调兵理由。区域事件可能滞后，先核对当前战力，避免失联后盲目追击。',
  strategyNotes:()=>[
    '蓝方基地在 (165,405)，橙方基地在 (1275,405)。A / TOP、B / MID、C / BOTTOM 中心依次为 (720,182)、(720,405)、(720,628)，半径 '+RTS.postRadius+'。中断独占重置进度，易主前原占领方继续收款。',
    '机枪兵视野 212，补给兵与工兵视野 152。双方共享各自队友的视野。敌方数量仅含可见士兵。手枪与机枪都受掩体阻挡，无友伤。'
  ],
  starter:{intro:'标准局双方各有 1500 资金和 120 人上限。默认每路 36 名机枪兵、4 名补给兵，余下 120 资金用于增援。',
    code:Tactics.drill,tip:'可调动整路部队，也可逐人下令。每方人数上限由对战设置决定。'},
  tip:'十字圆点是工兵。塔被毁后可以原址重建，基地和存活的塔不能维修。'+'先拆掉对方全部机枪塔，再摧毁基地。蓝方机枪兵为青色，补给兵为绿色。橙方机枪兵为橙色，补给兵为黄色。圆内填充高度表示剩余机枪弹，空心表示已耗尽。开枪时短暂变亮，绿色连线表示送弹。缺弹统计剩余弹药不超过 24 发的机枪兵。A、B、C 提供资金并提高攻城伤害。悬停士兵或兵团标注查看决策，点选固定，滚轮缩放，拖动平移。',
  table:()=>'<h3>步兵参数</h3><div class="dataWrap"><table><thead><tr><th>兵种</th><th>造价</th><th>耐久</th><th>单发伤害</th><th>射程</th><th>弹药</th><th>移速</th></tr></thead><tbody>'+
    Object.values(BattleOps.book).map(u=>'<tr>'+[u.name,u.cost,u.hp,u.damage,u.range,u.ammo,u.pace].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+
    '</tbody></table></div>'+Handbook.combat.map(([title,body])=>'<p><b>'+title+'</b>　'+body+'</p>').join(''),
  presets:[
    {name:'两翼压制',code:Tactics.flank},{name:'三线布防',code:Tactics.line},
    {name:'中路突破',code:Tactics.siege},{name:'基础调度',code:Tactics.drill},{name:'分组作战',code:Tactics.groups},{name:'态势增援',code:Tactics.aware},{name:'掩体推进',code:Tactics.cover},{name:'工事防卫',code:Tactics.engineering},
    {name:'司令部应变',code:Tactics.headquarters}
  ],reference:Handbook.reference
});
