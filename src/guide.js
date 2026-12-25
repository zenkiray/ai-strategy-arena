// Shared by the in-game guide, the editor and the offline Markdown reference.
const Guide = (() => {
  const {intro,syntax,limits}=Handbook;
  const upload = [
    ['01　准备对战', '点击「准备对战」，填写双方阵营名。首次试玩可在两侧各点「编辑」，将两份示例分别保存到策略库。也可以下载模板，再上传修改后的文件。'],
    ['02　批量上传', '在「策略库」或任一阵营下选择多份 UTF-8 编码的 .js 或 .txt 文件，每份最多 128 KiB。通过校验的代码会加入双方共享的策略库。默认以文件名命名，可以重命名。'],
    ['03　选择策略', '双方各选一份同规模策略，可使用同一策略。点「开始对战」实时模拟，无时间上限。遇到脚本错误会暂停并返回准备界面。按提示的阵营和行号修正错误，再另存为新策略。'],
    ['04　观战与复盘', '随机地图包含 10–18 块镜像掩体，部分路线需要绕行。点种子预览地形，输入相同种子可复现。0729 保留 8 块掩体的示例地图。正计时，空格暂停或继续。悬停士兵或兵团标签查看决策，点选固定，按 Esc 取消。手动结束为未决。点击右上角喇叭或按 M 切换静音，鼠标悬停或轻触喇叭可调节音量。RTS 可滚轮或双指缩放，放大后拖动平移，点百分比恢复全图。结束后可回放，导出 HTML 战报和 JSON 数据。同图再战默认重抽行为种子。点击地图种子可设置行为种子，留空自动，0 关闭个体差异。复现实战时请使用战报中的两个种子和原阵营顺序、原策略。'],
    ['本地双人对战', '阵营名、策略源码和选择保存在当前浏览器。移到其他位置、换浏览器或清理数据前，请在策略库导出备份。备份含源码，战报需要单独导出。']
  ];
  function sections(groups) {
    return groups.flatMap(([title,group])=>[
      '### '+title,'',...(typeof group==='string'?[group]:group.map(([k,v])=>'- `'+k+'`　'+v)),''
    ]);
  }
  // No room or player state is passed here. Only the public rule set, map and example are shared.
  function starterFor(game,large){
    return large&&game.id==='rts'?{...game.starter,code:Tactics.flank,
      intro:'本次指定大规模对局。开局编制上限 2500 资金、200 人。省略 muster 自动部署 180 名机枪兵、20 名补给兵。'}:game.starter;
  }
  function forAI(game,seed,large=false) {
    const {engine}=game,starter=starterFor(game,large),rule=engine.rules(seed,large?200:120);
    const number=String(seed).padStart(4,'0');
    const scriptName=game.id+(large?'-200-':'-')+number+'-strategy.js';
    const terrain=game.map(seed).walls.map(({points,mirror},i)=>{
      const coords=points.map(p=>'('+Math.round(p.x)+','+Math.round(p.y)+')');
      return '- 障碍 '+(i+1)+'　'+coords.join(' ')+(mirror>=0?'　镜面 '+coords[mirror]+' 至 '+coords[(mirror+1)%coords.length]:'');
    });
    const text=[
      '# AI 弈场 · AI Strategy Arena · '+game.name+' · 规则与 API','','游戏 v'+GameVersion+' · 策略 API v'+EventCatalog.version,'',
      '请为「'+game.title+'」编写一方的完整策略，目标是赢得下述比赛。除非我指定了阵营，请让同一份策略能在两侧运行。',
      '请按 AI 弈场的策略 API v'+EventCatalog.version+' 生成合法脚本，导出为可直接上传的 UTF-8 文件 `'+scriptName+'`。',
      game.intro?game.intro+'请作为指挥官安排分路、增援和攻防转换，优先用 attack、defend、advance 和 setStance 调动部队。选敌、走位、补给和返程交给自主单位，确有需要时再接管单兵。根据侦察、资金或战损改变计划，用 phase 标注关键变化。':intro+'只使用本文列出的指令、战场数据和数学函数。不要写入口函数、调用游戏引擎或生成整个游戏。','',
      '## 本局 · 种子 '+number+' · '+rule.name+' · '+rule.extra,'',
      rule.desc+rule.effect,
      '本图持有 0 / 1 / 2 / 3 个据点时，每秒收入依次为 '+[0,1,2,3].map(n=>rule.income+n*rule.postIncome).join(' / ')+'。满产最大平均开销为每秒 '+rule.maxSpendPerSecond+'。没有据点时满产会消耗储备，占一处即可维持满产，多占据点的结余可用于重建。',
      '请明确安排夺取首个据点、保住最后一个据点和丢点后的应对。先用 economy.canSustain 判断，再按兵种计算 income - quote(type).costPerSecond。监听 onMatchIncomeChanged 时核对实时归属。下单检查 deployReady 和余额，预留所需重建费用。',
      engine.objective,
      starter.intro,...(game.strategyNotes?.(rule)??[]),'',
      '## 编写顺序','',
      '1. 先确定分路、补给比例和预备队。脚本控制一方，使用受限 JavaScript。只输出一个文件，不能引用其他脚本。用 unitLimit 适配两种规模。自行决策工兵的开局配比和战时生产，兼顾据点收入、补给、重建费用和兵工厂排队。无需指定模板或开关。',
      '2. 用 onMatchStarted 部署初始兵力。若自定义开局，逐项核算人数和费用。把所有分支都写成合法代码，即使本局可能不会进入。',
      '3. 选择少量与战术有关的事件。用 memory 记阶段、冷却和兵团目标，设置恢复阈值以避免反复调兵。敌情有延迟，发令前用本轮数据复核。',
      '4. 安排缺弹、失联、基地受袭及警戒解除后的处理，并给出打破僵局的进攻条件。拆光敌塔后持续攻击基地。占点或领先不会自动获胜。多个回调共用的逻辑请拆出普通辅助函数。',
      '5. 对照下表逐个核对回调名和字段。每个事件函数只定义一次，定时任务和信号按 e.name 分派。只使用本文列出的 API。','',
      '## 策略 API','',
      game.intro?'使用以下 API，禁止访问宿主环境。中文参数只作说明。':'战场数据直接用变量名读取，无需括号。指令的中文参数名是占位说明。地图种子、障碍坐标和阵营名只供规划，没有对应的运行时变量。','',
      ...sections(game.reference),
      '## 语法与限制','',...sections(game.syntax||syntax),
      '## 本局地形','',
      '障碍物按多边形顶点顺序列出，坐标已取整。移动边界为 x 65–1375、y 82–728。','',...terrain,'',
      '## 可运行的语法示例','', '```js',starter.code,'```','',
      '## 另一份完整示例 · 兵团缺弹后向基地求援','',
      '以下是独立脚本，演示监听、跨层信号、复核与增援。各份示例不能直接拼接。','',
      '```js',Tactics.groups,'```','',
      '## 独立示例 · 司令部复核与目标失败后的换线','',
      '订阅 onCommandReview，使用 getStrategicReport 复核兵力、补给与攻城效果。为全军覆灭安排能持续补兵的恢复路径，并为战局僵持准备替代方案。只在需要时改变命令。','',
      '```js',Tactics.headquarters,'```','',
      '## 独立示例 · 自适应配兵与兵工厂','',
      '示例在丢失最后一个据点时调中路夺点，能维持满产时为一座被毁且未付款的塔留钱。重建由工兵执行，不占兵工厂队列。','',
      '```js',Tactics.engineering,'```','',
      '## 导出前自检与交付','',
      '- 禁止依靠 after 或 at 自我续约实现无限轮询。周期检查用 every（最短 1 秒），快速补兵优先响应 onFactoryReady 和 onFactoryCompleted，核对余额和已付订单。',
      '- 逐项检查指令名称、大小写、参数数量和类型。替换全部占位符，至少写一条有效指令。'+(game.limits||limits),
      '- 检查所有条件分支，避免读取未赋值变量、除零和无效开方。发现问题先修正，再导出完整脚本。',
      ...(game.strategyCheck?['- '+game.strategyCheck]:[]),
      '- 脚本只包含可执行的策略源码和可选的 // 单行注释。不要加入 Markdown 代码围栏、解释、伪代码或自检报告。',
      '- 请实际创建并提供可下载的 `'+scriptName+'` 附件。若当前环境无法生成附件，直接回复完整纯源码，不要虚构下载链接。',''
    ].join('\n');
    return {name:'ai-strategy-arena-'+game.id+(large?'-200-':'-')+number+'-api.md',text};
  }
  function markdown(games) {
    const lines=['# AI 弈场 · AI Strategy Arena · 编程规则','','游戏 v'+GameVersion+' · 策略 API v'+EventCatalog.version,'','用浏览器打开 [index.html](index.html)，在右上角点「编程规则」。点击计时器下方的规则名称可查看当前地图的胜负条件。','',intro,''];
    lines.push('要请 AI 编写策略，在「编程规则」中点「复制给 AI」或「导出 Markdown」。内容按当前规模和种子生成，不包含玩家上传的源码。下载 AI 提供的 .js 文件后即可上传。若 AI 仅返回纯源码，请自行保存为 UTF-8 编码的 .js 文件。','');
    lines.push('## 试玩与上传','');
    lines.push(...sections(upload));
    for(const game of games) {
      const {starter,engine}=game;
      lines.push('## '+game.name+' · '+game.title,'', engine.objective+starter.intro,'',
        '```js',starter.code,'```','',starter.tip,'',
        '示例文件　[两翼压制](examples/'+game.id+'-vector.js)　[三线布防](examples/'+game.id+'-ember.js)'+(game.id==='rts'?'　[掩体推进](examples/rts-cover.js)　[态势增援](examples/rts-awareness.js)　[分组作战](examples/rts-groups.js)　[基础调度](examples/rts-commander.js)　[满编攻城](examples/rts-siege.js)　[工兵与生产](examples/rts-engineer.js)':''),'');
      lines.push(...sections(game.reference),...sections(game.syntax||syntax),game.limits||limits,...(game.strategyNotes?.(engine.rules(729))||[]));
    }

    return lines.join('\n');
  }
  return {intro,syntax,upload,markdown,forAI,starterFor};
})();
