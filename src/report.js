// Build from the match actually played. No strategy is run again during export.
const BattleReport = (() => {
  const routeNames = () => ({ TOP: '上路', MID: '中路', BOTTOM: '下路' });
  const financeLabels = () => ['开局预算','新增收入','其中据点收入','开局配兵开销','增援开销','重建开销','兵工厂开销','总支出','剩余资金'];
  const esc = value => String(value).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const clock = seconds => {
    const cs = Math.round(seconds * 100);
    return String(Math.floor(cs / 6000)).padStart(2, '0') + ':' + ((cs % 6000) / 100).toFixed(2).padStart(5, '0');
  };

  // Percentages are numbers in the JSON export. A missing denominator is not a zero spend rate.
  function economy(budget,{income,initialCost,spent},rebuilding=0,factorySpent=0){
    const available=budget+income,afterOpening=available-initialCost;
    const pct=(n,d)=>d>0?Math.round(n*1000/d)/10:null;
    return {available,spent,remaining:available-spent,reinforcements:spent-initialCost-rebuilding-factorySpent,rebuilding,factorySpent,
      utilizationPct:pct(spent,available),afterOpening,afterOpeningSpent:spent-initialCost,
      afterOpeningPct:pct(spent-initialCost,afterOpening)};
  }
  function economyRows(teams){
    if(!teams.every(t=>t.economy))return '';
    const row=(label,percent,spent,total)=>{
      const cell=({economy:e})=>`<td><b>${e[percent]==null?'—':e[percent].toFixed(1)+'%'}</b><small>${esc(e[spent])} / ${esc(e[total])}</small></td>`;
      return `<tr class="utilization">${cell(teams[0])}<th scope="row">${label}</th>${cell(teams[1])}</tr>`;
    };
    return row('经济利用率','utilizationPct','spent','available')+
      row('开局后资金利用率','afterOpeningPct','afterOpeningSpent','afterOpening');
  }
  function modelRows(teams){
    if(!teams.some(t=>t.modelUsage))return '';
    const row=(label,field)=>{
      const cell=t=>'<td>'+(t.modelUsage?esc(field(t.modelUsage)):'—')+'</td>';
      return '<tr>'+cell(teams[0])+'<th>'+label+'</th>'+cell(teams[1])+'</tr>';
    };
    return row('模型请求',m=>m.requests)+
      row('部署 / 首令 / 普通 / 紧急',m=>[m.stages.SETUP,m.stages.START,m.stages.BATTLE,m.stages.URGENT].join(' / '))+
      row('Token · 输入 / 输出 / 合计',m=>[m.inputTokens,m.outputTokens,m.totalTokens].join(' / ')+(m.unknown?' + ?':''))+
      row('用量未知',m=>m.unknown)+
      row('平均响应时间',m=>m.averageMs===null?'—':m.averageMs+' ms')+
      row('失败 / 超时 / 取消',m=>[m.failed,m.timeouts,m.cancelled].join(' / '));
  }
  function strategy(file, raw) {
    const source = String(raw || '').replace(/\r\n?|[\u2028\u2029]/g, '\n');
    let hash = 2166136261;
    for (let i = 0; i < source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
    return {
      file: String(file || '').split(/[\\/]/).pop().replace(/^[a-zA-Z]:/, '') || '未命名策略',
      version: (hash >>> 0).toString(16).toUpperCase().padStart(8, '0'),
      lineCount: source ? source.split('\n').length : 0
    };
  }

  // A single projectile can damage several targets. Attribute all its effects
  // to the firing unit type, counting the projectile only once as a hit.
  function recordImpact(unit, hits) {
    if (!Array.isArray(hits)) {
      // Older replays did not record the victims of an impact.
      unit.hitShots = unit.directHits = unit.directDamage = unit.splashHits = unit.splashDamage = null;
      return;
    }
    if (unit.hitShots === null || !hits.length) return;
    unit.hitShots++;
    for (const hit of hits) {
      if (hit.splash) {
        unit.splashHits++;
        unit.splashDamage += hit.damage;
      } else {
        unit.directHits++;
        unit.directDamage += hit.damage;
      }
    }
  }

  function stream({ game='rts', gameVersion, seed, state, opening, files=[], sources=[], names=['VECTOR','EMBER'], strategies=[] }) {
    const { hz } = RTS;
    const { rule, players } = state;
    const seconds = n => Math.round(n * 100 / hz) / 100;
    const teams = names.map((name, i) => ({
      name, strategyName:strategies[i]||files[i]?.split(/[\\/]/).pop()||"",  ...strategy(files[i], sources[i]),
      stats:{}, activeLines:[], advice:[]
    }));
    const activity = [new Map(), new Map()];
    const counters = names.map(() => ({ shots:0, launches:0, guidedHits:0, guidedDamage:0 }));
    const curve = [{tick:0, seconds:0, scores:[0, 0]}];
    const baseCurve = [{tick:0,seconds:0,hp:opening.bases.map(b=>b.hp)}];
    const timeline = [], byType = [], budgets = [];
    let both50Ticks = 0;
    teams.forEach((team, i) => {
      counters[i].peak = opening.players[i].units;
      team.forces = Object.entries(state.v2?state.programs[i].book:RTS.stats).map(([type, unit]) => ({
        type, name:unit.model && unit.type!==type ? unit.name+" · "+type : unit.name, deployed:0, lost:0,
        shots:0, hitShots:0, directHits:0, directDamage:0, splashHits:0, splashDamage:0,
        initial:opening.units.filter(u => u.i === i && (u.model||u.type) === type).length,
        remaining:state.units.filter(u => u.i === i && (u.model||u.type) === type).length
      }));
      byType[i] = new Map(team.forces.map(u => [u.type, u]));
    });
    const owners = [-1, -1, -1], hp = state.bases.map(b => b.maxHp);
    function record(frame){
      if (!frame.tick) return;
      const at = seconds(frame.tick),lanes=routeNames();
      const values = frame.players.map(p => p.score);
      const previous = curve[curve.length - 1].scores;
      const event = (i, type, detail, line, fact) => {
        const entry = { tick:frame.tick, seconds:at, team:names[i], type, detail, scores:values };
        if (line > 0 && line <= teams[i].lineCount) entry.line = line;
        if (fact) entry.fact = {side:i, ...fact};
        timeline.push(entry);
      };
      if (frame.players.every(p => p.units >= 50)) both50Ticks++;
      frame.players.forEach(({line, units}, i) => {
        counters[i].peak = Math.max(counters[i].peak, units);
        if (line > 0 && line <= teams[i].lineCount) {
          const lines = activity[i];
          lines.set(line, (lines.get(line) || 0) + 1);
        }
      });
      if (state.v2 && frame.tick % (10*hz) === 0) {
        budgets.push({tick:frame.tick,teams:frame.players.map(({funds,income,queue,units})=>({funds,income,queued:queue,units}))});
      }
      const kills = [0, 0];
      for (const e of frame.events) {
        const i = e.i, c = counters[i], line = frame.players[i].line;
        if (e.kind === 'shot') c.shots++; // Includes base fire.
        if(e.type===(state.v2?'FORT':'BASE')) {
          if(e.kind==='shot') c.launches++;
          if(e.kind==='impact' && e.hits?.length) {
            c.guidedHits++;
            c.guidedDamage+=e.hits[0].damage;
          }
        }
        if(e.type==='FACTORY'){
          const label={factoryStarted:'兵工厂开工',factoryOnline:'兵工厂投产',factoryDemolished:'兵工厂拆除',boom:'兵工厂被摧毁'}[e.kind];
          if(label)event(i,label,'#'+e.id+' ('+Math.round(e.point.x)+', '+Math.round(e.point.y)+')',null,
            {event:e.kind==='boom'?'factoryDestroyed':e.kind,id:e.id,x:Math.round(e.point.x),y:Math.round(e.point.y)});
        }
        if(e.kind==='boom'&&e.type==='FORT')event(i,'机枪塔被摧毁','机枪塔 #'+e.id,null,{event:'towerDestroyed',id:e.id});
        if(e.kind==='RebuildStarted'||e.kind==='Rebuilt'){
          const label='机枪塔 #'+e.id+' ('+Math.round(e.point.x)+', '+Math.round(e.point.y)+')';
          const site={id:e.id,x:Math.round(e.point.x),y:Math.round(e.point.y)};
          if(e.kind==='RebuildStarted')event(i,'开始重建',label+' · −'+BattleOps.construction.cost,null,{event:'towerStarted',...site});
          else event(i,'重建完成',label,null,{event:'towerBuilt',...site});
        }
        if(e.kind==='exposed')event(i,'最后一座塔被毁','所有机枪塔已被摧毁',null,{event:'allTowersLost'});
        if(e.kind==='phase')event(i,'策略切换',e.label,e.line);
        if(e.kind==='restock')event(i,'基地装填',BattleOps.book[e.type].name+' #'+e.id+' 补满弹药');
        const unit = byType[i].get(e.model||e.type);
        if (!unit) continue;
        if (e.kind === 'shot') unit.shots++;
        else if (e.kind === 'impact') recordImpact(unit, e.hits);
        else if (e.kind === 'deploy' || e.kind === 'boom') {
          const label = unit.name + ' #' + e.id;
          if (e.kind === 'deploy') {
            unit.deployed++;
            event(i, '部署', lanes[e.lane] + ' · ' + label, e.line, {event:'deployed',type:unit.type});
          } else {
            unit.lost++;
            kills[1-i]++;
            event(i, '损失', label + ' 阵亡，' + names[1-i] + ' +' + rule.kill, e.line, {event:'lost',type:unit.type});
          }
        }
      }
      {
        frame.posts.forEach(({lane, owner}, j) => {
          if (owner !== owners[j] && owner >= 0) {
            const before = owners[j] < 0 ? '中立' : names[owners[j]];
            event(owner, '占领', lanes[lane] + '据点 · ' + before + ' → ' + names[owner],null,
              {event:'postCaptured',lane,previousOwner:owners[j]});
          }
          owners[j] = owner;
        });
        if(frame.bases.some((base,i)=>base.hp!==hp[i]))
          baseCurve.push({tick:frame.tick,seconds:at,hp:frame.bases.map(b=>b.hp)});
        frame.bases.forEach((base, i) => {
          if (base.hp < hp[i]) event(i, base.hp ? '基地受击' : '基地失守',
            '耐久 ' + hp[i] + ' → ' + base.hp + '（−' + (hp[i]-base.hp) + '）');
          hp[i] = base.hp;
          const gain = values[i] - previous[i] - kills[i] * rule.kill;
          if (gain > 0) {
            const posts = frame.posts.filter(p => p.owner === i).map(p => lanes[p.lane]);
            event(i, '据点得分', posts.join('、') + ' +' + gain);
          }
        });
      }
      if (values.some((v,i) => v !== previous[i])) {
        curve.push({ tick:frame.tick, seconds:at, scores:values });
      }
    }

    function finish(){
    if(state.v2)for(const team of teams)for(const u of team.forces)u.name=BattleOps.book[u.type].name;
    const {tick}=state,scores=players.map(p=>p.score);
    const fallen=state.bases.filter(base=>base.hp<=0);
    const winner=fallen.length===1?1-fallen[0].i:-1;
    const reason=fallen.length ? fallen.map(base=>names[base.i]).join('、')+' 基地被摧毁' : '手动结束，双方基地均存活';
    if(curve.at(-1).tick!==tick)curve.push({tick,seconds:seconds(tick),scores});
    if(baseCurve.at(-1).tick!==tick)baseCurve.push({tick,seconds:seconds(tick),hp:state.bases.map(b=>b.hp)});
    teams.forEach((team,i)=>{
      team.score=scores[i];team.baseHP=state.bases[i].hp;
      for(const f of team.forces)f.remaining=state.units.filter(u=>u.i===i&&(u.model||u.type)===f.type).length;
    });
    teams.forEach((team, i) => {
      const usage=state.programs?.[i]?.policy?.usage;
      if(usage)team.modelUsage={...usage,stages:{...usage.stages},pending:0,
        cancelled:usage.cancelled+usage.pending,unknown:usage.unknown+usage.pending};
      const {stats, advice} = team;
      const p = players[i], other = players[1-i].stats, own = p.stats, c = counters[i];
      if(p.bus){
        const kind=k=>Commander.catalog.byName[k]?.kind??k;
        team.events={...p.bus.stats,counts:Object.fromEntries(Object.entries(p.bus.stats.counts).map(([k,v])=>[kind(k),v])),
          decisions:p.bus.log.map(r=>({...r,event:kind(r.event)}))};
        team.decisions={setupError:p.setupError??null,requests:p.metrics.decisions,accepted:p.metrics.accepted||0,
          rejected:p.metrics.rejected||0,skipped:p.metrics.skipped||0,history:p.history.flat()};
        if(p.bus.timerWarning)advice.push(p.bus.timerWarning);
        else if(p.bus.stats.stopped)advice.push('有 '+p.bus.stats.stopped+' 次事件被中止，请按链号查看触发条件和收件对象。');
      }
      team.activeLines = Array.from(activity[i], ([line, ticks]) => ({line, ticks, seconds:seconds(ticks)}))
        .sort((a,b) => b.ticks-a.ticks || a.line-b.line);
      const first = kind => {
        const e = timeline.find(row => row.type === kind && row.team === team.name);
        return e ? clock(e.seconds) + (e.line ? ' · 第 ' + e.line + ' 行' : '') : '';
      };
      {
        const base = state.bases[i];
        const losses = team.forces.reduce((n, u) => n + u.lost, 0);
        const largest = team.forces.reduce((a,b) => a.lost > b.lost ? a : b);
        const remaining = team.forces.reduce((n, u) => n + u.remaining, 0);
        Object.assign(stats, {
          '开局兵力':own.initial ?? opening.players[i].units, '峰值兵力':own.peak ?? c.peak, '剩余兵力':remaining,
          ...(state.v2?{'机枪塔发射':c.launches,'机枪塔命中':c.guidedHits,'机枪塔伤害':c.guidedDamage,
            '自动装弹次数':p.metrics.towerLoads,'摧毁敌塔':p.metrics.facilities}:{'基地发射':c.launches,'基地命中':c.guidedHits,'基地伤害':c.guidedDamage}),
          '据点得分':own.control, '击毁得分':own.kills * rule.kill, '击毁敌军':own.kills,
          '部署增援':own.built, '损失单位':losses, '开火次数（含基地）':c.shots,
          '基地剩余耐久':base.hp, '剩余资金':p.funds
        });
        if (rule.budget != null) {
          const funds=team.economy=economy(rule.budget,own,p.metrics?.rebuildCost,p.metrics?.factorySpent);
          Object.assign(stats, {
            '开局预算':rule.budget, '开局配兵开销':own.initialCost, '新增收入':own.income, '其中据点收入':own.postIncome,
            '增援开销':funds.reinforcements, '重建开销':funds.rebuilding,'兵工厂开销':funds.factorySpent, '总支出':own.spent
          });
        }
        if(state.v2){
          const m=team.metrics={...p.metrics};
          team.designs=Object.values(state.programs[i].book).map(t=>({...t,buildTime:BattleOps.price(state,t)/hz}));
          team.queue=BattleOps.factory.snapshot(p,tick).queue;
          Object.assign(stats,{'决策轮数':m.decisions,'单轮最高运算步数':m.maxSteps,'指令数':m.orders,
            '送弹次数':m.deliveries,'送达机枪弹':m.supplies,'补给兵装填次数':m.depotLoads,'机枪兵装填次数':m.gunnerLoads,
            '回基地取弹次数':m.supplyRuns,'掩体隐蔽次数':m.coverUses,'寻找射界次数':m.flanks,'未完工订单':team.queue.length,'取消订单':m.cancelled,'退还资金':m.refunds,
            '机枪塔重建次数':m.towersRebuilt,'兵工厂建成数':m.factoriesBuilt,'摧毁敌厂':m.factoriesDestroyed,
            '自行拆厂':m.factoriesDemolished,'投产数量':p.activeFactories});
          if(m.gunnerLoads>0)advice.push('机枪兵自行回基地装填 '+m.gunnerLoads+' 次。可根据 lowAmmo 和 emptyAmmo 增派补给兵，减少前线空缺。');
        }
        if (state.bases[1-i].hp===state.bases[1-i].maxHp)
          advice.push(state.v2?'本局未伤到敌方基地。可在弹药充足时用 attack(ALL, BASE) 直接进攻基地，或先集中火力清除威胁最大的塔。':'本局未伤到敌方基地。可以让步兵守点，集中坦克和平炮车用 attack(TANK, BASE) 和 attack(FIELD_GUN, BASE) 发起进攻。');
        if (base.hp < base.maxHp) advice.push(
          `基地损失 ${base.maxHp-base.hp} 点耐久，首次受击在 ${first('基地受击') || first('基地失守')}。可以试着在 enemyNearBase 成立时抽调部队回防，比较首次受击时间。`);
        if (own.control < other.control) {
          const gap = own.income < other.income ? `，新增收入少 ${other.income-own.income}` : '';
          advice.push(`据点得分比对手少 ${other.control-own.control} 分${gap}。可用 defend(${state.v2?'GUNNER':'INFANTRY'}, MID) 留守中路，比较同图的据点收益。`);
        }
        if (p.funds >= (state.v2?BattleOps.book.GUNNER.cost:RTS.stats.TANK.cost) && remaining < (rule.limit ?? RTS.limit)) advice.push(
          `终局余下 ${p.funds} 资金且部队未满编。可检查部署条件是否过严，尝试提前投入一批增援。`);
        if (largest.lost) advice.push(
          `本方共损失 ${losses} 个单位，其中${largest.name}占 ${largest.lost} 个。回看阵亡前的指令，试着调整增援路线，再比较损失和得分。`);
        if (!advice.length) advice.push(
          `本局部署 ${own.built} 个单位，据点贡献 ${own.control} 分。可仅改变首批增援的路线，比较哪条路线更早取得据点。`);
      }
      advice.splice(3);
    });
    return {
      game, gameVersion, title:'AI 弈场 · AI Strategy Arena',apiVersion:state.programs?.[0]?.apiVersion,mode:'指令前线 · RTS 步兵战场',seed,behaviorSeed:state.behaviorSeed??0,
      rule:{...(state.v2?BattleOps.rules(seed,state.rule.limit):rule),objective:RTS.objective,limitSeconds:null},hz,ticks:tick,durationSeconds:seconds(tick),
      both50Seconds:seconds(both50Ticks),baseCurve,budgets,
      winner:!fallen.length?'未决':winner < 0 ? '平局' : names[winner], reason, teams, curve, timeline,
      notes:[
        'baseCurve 记录双方基地剩余耐久。scores 和 score 为复盘积分，不用于判胜。数组依次为蓝方、橙方。',
        '活跃时长统计画面高亮该行的帧数，含指令延续显示，不能据此推算执行次数。版本标识仅供比对，战报未收录策略源码。',
        ...(state.v2 ? ['机枪逐发计数，士兵火力不含机枪塔。送达机枪弹只统计补给兵在前线实际交付的弹药。'] : ['兵种火力不含基地开火。连射逐发计数，一发造成伤害算一次命中。溅射每波及一个目标计一次，同一目标可重复计入。伤害已扣除装甲，包含溢出部分。']),
        '损失事件标注阵亡单位的最后指令行。基地耐久按帧结算，普通射击计入统计，不逐发列出。'
      ]
    };
    }
    return {record,finish};
  }
  function build(options){
    const report=stream({...options,opening:options.frames[0]});
    for(const f of options.frames)report.record(f);
    return report.finish();
  }

  function chart({curve, ticks, baseCurve}) {
    if (baseCurve) curve=baseCurve.map(p=>({tick:p.tick,seconds:p.seconds,scores:p.hp}));
    const top = Math.max(4, Math.ceil(Math.max(...curve[0].scores,...curve[curve.length-1].scores) / 4) * 4);
    const x = t => (40 + 748 * t / Math.max(ticks, 1)).toFixed(1);
    const y = score => (156 - 140 * score / top).toFixed(1);
    let svg = '<svg viewBox="0 0 820 190" role="img" aria-label="双方'+(baseCurve?'基地耐久':'得分')+'随时间的变化">';
    for (let n = 0; n <= 4; n++) {
      const mark = top*n/4, left = x(ticks*n/4), height = y(mark);
      const time = +(curve[curve.length-1].seconds * n / 4).toFixed(1);
      svg += `<path d="M40 ${height}h748 M${left} 16v140" stroke="var(--line)"/>
        <text x="30" y="${+height+4}" text-anchor="end">${mark}</text>
        <text x="${left}" y="180" text-anchor="middle">${time}s</text>`;
    }
    for (const i of [0,1]) {
      let last = curve[0].scores[i], path = 'M40 '+y(last);
      for (const point of curve) {
        const v = point.scores[i];
        if (v !== last) path += 'H' + x(point.tick) + 'V' + y(v);
        last = v;
      }
      svg += `<path d="${path}H788" stroke="var(--c${i})" stroke-width="2.6" fill="none" ${i ? 'stroke-dasharray="7 4"' : ''}/>`;
    }
    return svg + '</svg>';
  }

  function comparison({teams, both50Seconds}) {
    const finances=financeLabels();
    const keys = Object.keys(teams[0].stats);
    function table(title, rows, tail = '', summary = '') {
      const body = rows.map(key => `<tr><td>${esc(teams[0].stats[key])}</td><td>${esc(key)}</td><td>${esc(teams[1].stats[key])}</td></tr>`).join('');
      return `<section class="box"><h2>${title}</h2><table class="metrics">
        <thead><tr><th class="a0">${esc(teams[0].name)}</th><th>指标</th><th class="a1">${esc(teams[1].name)}</th></tr></thead>
        <tbody>${summary}${body}</tbody></table>${tail}</section>`;
    }
    if (!keys.includes('开局预算')) return table('对战统计', keys);
    const mass = `<p><small>经济利用率为总支出占开局预算与新增收入之和的比例。开局后资金利用率扣除初始配兵，统计增援与建筑支出。增援下单即扣款。</small></p>
      <section class="mass"><b>${esc(both50Seconds)} 秒</b><div>双方均有至少 50 个单位在场的累计时间</div></section>`;
    return `<div class="pair">${table('对战统计', keys.filter(k => !finances.includes(k)))}${table('资金收支', finances.filter(k=>keys.includes(k)), mass, economyRows(teams))}</div>`;
  }

  function forceTables(forces,designs) {
    if (!forces) return '';
    function table(labels, values) {
      const rows = forces.map(u => '<tr>' + values(u).map(v => '<td>' + esc(v ?? '—') + '</td>').join('') + '</tr>');
      return `<div class="scroll"><table><thead><tr>${labels.map(k => '<th>' + k + '</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    }
    const models=designs?table(['兵种','造价','工期 / 秒','单发伤害','射击周期 / 秒','射程','自用弹药','携行机枪弹'],u=>{
      const t=designs.find(a=>a.model===u.type);
      return [u.type,t.cost,t.buildTime,t.damage,t.reload,t.range,t.ammo,t.cargo||0];
    }):'';
    const roster = models+table(['兵种','开局','增援','损失','存活'], u => [u.name,u.initial,u.deployed,u.lost,u.remaining]);
    if (!forces.some(u => u.shots != null)) return roster;
    if(designs)return roster+table(['兵种','命中 / 发射','直击伤害'],u=>[u.name,u.hitShots+' / '+u.shots,u.directDamage]);
    return roster + table(['兵种','命中 / 发射','直击伤害','溅射伤害','溅射波及'],
      u => [u.name,(u.hitShots ?? '—') + ' / ' + u.shots,u.directDamage,u.splashDamage,u.splashHits]);
  }

  function eventLog({teams, timeline, hz, durationSeconds}) {
    const names=teams.map(t=>t.name);
    function table(rows) {
      const body = rows.map(e=>`<tr><td>${clock(e.seconds)}</td><td class="a${names.indexOf(e.team)}">${esc(e.team)}</td>
        <td>${esc(e.type)}</td><td class="detail">${esc(e.detail)}</td><td>${esc(e.line || '—')}</td><td>${esc(e.scores.join(' ∶ '))}</td></tr>`).join('');
      return `<div class="scroll"><table><thead><tr><th>时间</th><th>队伍</th><th>事件</th><th>详情</th><th>行号</th><th>复盘积分</th></tr></thead>
        <tbody>${body}</tbody></table></div>`;
    }
    if (!timeline.length) return '<p>本局没有符合记录条件的事件。</p>';
    if (timeline.length < 100) return table(timeline);
    // Keep the JSON chronological and flat. The offline HTML can open and print
    // only the intervals of interest without storing a second copy of the log.
    const groups = new Map();
    for (const row of timeline) {
      const start = 10 * Math.floor((row.tick - 1) / (10 * hz));
      if (!groups.has(start)) groups.set(start, []);
      groups.get(start).push(row);
    }
    return '<p><small>每段列出双方增援、损失和段末复盘积分。展开时段可查看并打印该段明细。</small></p>' +
      Array.from(groups, ([start, rows]) => {
        const end = Math.min(start + 10, durationSeconds);
        const tally = names.map((name,i) => {
          const count = type => rows.filter(row => row.type === type && row.team === name).length;
          return `<span class="a${i}">${esc(name)} +${count('部署')} / −${count('损失')}</span>`;
        }).join('');
        const range = [start, end].map(t => clock(t).replace(/\.00$/, '')).join(' – ');
        return `<details><summary><span class="period"><b>${range}</b><small>${rows.length} 条</small>
          ${tally}<b>${esc(rows[rows.length-1].scores.join(' ∶ '))}</b></span></summary>${table(rows)}</details>`;
      }).join('');
  }

  const style = `
  .teams,.metrics,.legend,.period,.files{overflow-wrap:anywhere}
  :root{--bg:#07121e;--panel:#0c1c2c;--fg:#e5f2ff;--muted:#97aec2;--line:#21384c;--c0:#3de4e6;--c1:#ffa458}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
  details{overflow:auto}summary{cursor:pointer;padding:10px 0}details td{overflow-wrap:anywhere}main{max-width:980px;margin:auto;padding:36px 24px}header,.row,.teams{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
  header{border-bottom:1px solid var(--line);padding-bottom:14px}header b{letter-spacing:2px}small,p,th,.muted{color:var(--muted)}
  small{font-size:12px}p{margin:6px 0 0}h1,h2,h3{margin:0;font-weight:650;line-height:1.35}h1{font-size:22px}h2{font-size:17px}h3{font-size:14px;letter-spacing:1px}
  .a0{color:var(--c0)}.a1{color:var(--c1)}.teams{display:grid;grid-template-columns:1fr auto 1fr;text-align:center;gap:8px;margin:26px 0}
  .score{font:700 clamp(34px,6vw,64px)/1.15 Menlo,monospace}.box,section{margin-top:18px}.box{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px 20px}
  svg{display:block;width:100%;font:12px Menlo,monospace;fill:var(--muted);margin-top:12px}svg path{fill:none}
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:18px}article{min-width:0;overflow-wrap:anywhere}
  table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px}tr{break-inside:avoid}th,td{text-align:left;border-top:1px solid var(--line);padding:7px 4px;white-space:nowrap}
  th{font-size:12px;font-weight:500}td.detail{white-space:normal;min-width:120px}.metrics th,.metrics td{text-align:center}
  .utilization b,.utilization small{display:block}.utilization b{font-size:17px}.utilization small,.utilization th{white-space:normal}
  .metrics{table-layout:fixed}.metrics td:first-child{font-weight:650;color:var(--c0)}.metrics td:last-child{font-weight:650;color:var(--c1)}
  .metrics tr>:nth-child(2){width:42%}.pair .box{min-width:0}.mass{padding-top:12px;border-top:1px solid var(--line)}.mass b{color:var(--c0);font-size:24px}
  .files{display:block;font:12px/1.6 Menlo,monospace;margin:6px 0 14px}.times{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
  .times span{border:1px solid var(--line);padding:2px 7px;border-radius:4px;font-size:12px}ul{padding-left:1.3em;margin:12px 0 0}li+li{margin-top:8px}
  .scroll{overflow:auto}.log td:first-child{font-family:Menlo,monospace;color:var(--muted)}.log td:last-child{text-align:right}.log th:last-child{text-align:right}
  details{border-top:1px solid var(--line);margin-top:7px}summary{cursor:pointer;padding:10px 0 4px;font-size:13px}summary:hover,details[open] summary{color:var(--c0)}
  .period{display:inline-grid;grid-template-columns:1.4fr .65fr 1.25fr 1.25fr auto;gap:8px;width:calc(100% - 22px);vertical-align:middle;align-items:center}
  @media screen and (max-width:720px){.period{grid-template-columns:repeat(4,1fr);gap:4px;font-size:12px}.period span{grid-row:2;grid-column:span 2}.period b:last-child{grid-area:1/4;text-align:right}.period small{grid-area:1/3}.period b:first-child{grid-area:1/1/2/3}}
  .legend{display:flex;gap:14px;font:12px Menlo,monospace}.legend span:before{content:"";display:inline-block;border-top:2px solid;width:22px;margin-right:6px;vertical-align:middle}.legend span+span:before{border-top-style:dashed}
  @media(max-width:640px){main{padding:16px 12px}.pair{grid-template-columns:1fr;gap:0}.box{padding:14px 12px}h1{font-size:16px}.teams small{font-size:11px}.plot{overflow:auto}svg{min-width:500px}h3{font-size:12px}.teams{gap:2px}.log table{font-size:12px}.log td{padding:6px 3px}}
  @media print{ :root{--bg:white;--panel:white;--fg:#122437;--muted:#43566a;--line:#cdd8df;--c0:#05767c;--c1:#ac490f}main{padding:0}body{font-size:10pt}
    .pair{grid-template-columns:1fr 1fr;gap:12pt}.box{padding:9pt;margin-top:9pt;break-inside:avoid}.log{break-inside:auto}.scroll{overflow:visible}
    summary{font-size:8pt;padding:4pt 0;break-after:avoid}
    .teams{margin:10pt 0}.score{font-size:30pt}.plot{overflow:visible}svg{min-width:0}thead{display:table-header-group}th,td,.log td{padding:2pt 3pt;font-size:9pt}h2{break-after:avoid}}
  `;

  function decisions(teams){
    if(!teams.some(t=>t.events))return '';
    return '<section class="box log"><h2>事件决策链</h2><p>同一方相同链号表示同一次触发及后续响应。数量是该指令在本轮生效的单位数。</p>'+
      teams.map((team,i)=>{
        const m=team.events;if(!m)return '';
        const counts=Object.entries(m.counts).map(([k,n])=>esc(k)+' × '+n).join('　');
        return `<details><summary class="a${i}">${esc(team.name)}　·　${m.decisions.length} 条记录　·　队列峰值 ${m.peak}　·　中止 ${m.stopped}</summary>
          <p>decide · ${team.decisions?.requests??0}　✓ ${team.decisions?.accepted??0}　× ${team.decisions?.rejected??0}　↷ ${team.decisions?.skipped??0}</p>
          <p>${counts}</p>${m.omitted?'<p>已省略 '+m.omitted+' 条记录</p>':''}
          <table><thead><tr><th>秒</th><th>链号</th><th>事件 / 对象</th><th>执行结果</th><th>行</th></tr></thead><tbody>${m.decisions.map(e=>
          `<tr><td>${e.time.toFixed(1)}</td><td>#${e.chain} · 深度 ${e.depth}</td><td>${esc(e.event)} ${esc(e.subject)}</td><td>${esc(e.action)}</td><td>${e.line||'—'}</td></tr>`).join('')}</tbody></table></details>`;
      }).join('')+'</section>';
  }
  function html(report) {
    const {teams, rule, timeline, winner} = report;
    const score = i => `<div class="a${i}"><h3>${esc(teams[i].name)}${report.baseCurve?' · 基地耐久':''}</h3><div class="score">${esc(teams[i].baseHP??teams[i].score)}</div></div>`;
    const analysis = teams.map((team, i) => {
      const lines = team.activeLines.map(l =>
        `<span>第 ${esc(l.line)} 行　${esc(l.seconds)} 秒</span>`).join('');
      return `<article class="box"><h2 class="a${i}">${esc(team.name)}</h2>
        <small class="files">${esc(team.strategyName)} · ${esc(team.file)} · ${esc(team.version)}</small>${forceTables(team.forces,team.designs)}
        <section><strong>可尝试的调整</strong><ul>${team.advice.map(a=>'<li>'+esc(a)+'</li>').join('')}</ul></section>
        <section><strong>策略行活跃时长</strong><div class="times">${lines || '没有高亮行记录'}</div></section></article>`;
    }).join('');
    return `<!doctype html><html lang="${typeof Locale!=='undefined'&&Locale.en?'en':'zh-Hans'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>AI 弈场 · AI Strategy Arena · 对战报告 · ${esc(report.seed)}</title><style>${style}</style></head><body><main>
      <header><b>AI <span class="a0">弈场</span> · AI Strategy Arena　对战报告</b><small>${esc(report.mode)}${report.gameVersion?' v'+esc(report.gameVersion):''}　 /　地图种子 ${esc(String(report.seed).padStart(4,'0'))}　 /　行为种子 ${esc(report.behaviorSeed??0)}</small></header>
      <div class="teams">${score(0)}<div><h1>${esc(winner)}${winner==='平局'||winner==='未决' ? '' : ' 获胜'}</h1><small>${esc(report.reason)} · ${clock(report.durationSeconds)}</small></div>${score(1)}</div>
      <div class="row"><h2>${esc(rule.name)} · ${esc(rule.extra)}</h2><small>${report.baseCurve?'摧毁敌方基地':'目标 '+esc(rule.goal)+' 分'}　 /　不限时</small></div>
      <p>${esc(rule.objective||'')}${esc(rule.desc)}${esc(rule.effect)}</p>
      <section class="box"><div class="row"><h2>${report.baseCurve?'基地耐久变化':'得分走势'}</h2><div class="legend"><span class="a0">${esc(teams[0].name)}</span><span class="a1">${esc(teams[1].name)}</span></div></div>
      <div class="plot">${chart(report)}</div></section>
      ${comparison(report)}
      ${teams.some(t=>t.modelUsage)?'<section class="box"><table>'+modelRows(teams)+'</table></section>':''}
      <div class="pair">${analysis}</div>${decisions(teams)}
      <section>${report.notes.map(note=>'<p><small>'+esc(note)+'</small></p>').join('')}</section>
      <section class="box log"><div class="row"><h2>事件时间线</h2><small>${timeline.length} 条记录</small></div>
      ${eventLog(report)}</section>
      </main></body></html>`;
  }
  return { build, stream, html, economy, economyRows, modelRows };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = BattleReport;
