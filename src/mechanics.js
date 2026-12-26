// The player manual and the in-game reader use identical sections.
const Mechanics=(()=>{
  const en=typeof Locale!=='undefined'&&Locale.en;
  const {systemCount,version}=EventCatalog;
  const domains=en?EventCatalog.domains:EventCatalog.domains.map(d=>({
    ...d,title:manualEventsZh[d.domain],entries:d.entries.map(e=>{
      const [label,description]=manualEventsZh[e.name];
      return {...e,label,description};
    })
  }));
  const tower=BattleOps.tower;
  const combat=en?Handbook.combat:[
    ['个体差异','默认每局独立生成行为种子。士兵自主行军步速在标称值上下 2.5% 内周期变化，自主站位每轴最多偏移 4，机枪兵首次开火准备时间最多偏移 2 帧。自动选敌时对评分相近的目标有轻微偏好。属性、连射间隔和射程固定，指定攻击目标、精确移动和停火指令仍优先执行。'],
    ['机枪兵 GUNNER','造价 11，训练 0.8 秒，耐久 160，移速 39，射程 164。携弹 48 发，每 0.8 秒一轮 6 连射，逐发消耗，间隔 2 帧，每发伤害 4。每发检查射界与射程。'],
    ['补给兵 SUPPLY','造价 16，训练 1.2 秒，耐久 130，移速 55。只用手枪自卫，携弹 12 发，射程 76，每秒一发，伤害 7。另携 144 发机枪弹。两种枪都不能穿透掩体。'],
    ['侦察兵 SCOUT','箭头标记。造价 18，基础训练 1.6 秒，耐久 100，移速 65，视野 240。只携带 12 发手枪弹，射程 76，每秒一发，伤害 7。空弹回基地。不能占点、阻止敌方占点或中断进度。'],
    ['独立侦察','默认 120 人局每路 1 名，200 人局每路 2 名。自定义编制需自行安排。侦察兵自主分散探路，遇险寻找掩体。普通全军命令不打断侦察，指定兵种、编号或侦察组即可接管。调用 autoScout 恢复自主巡逻。'],
    ['侦察情报','沿途每段在半径 80 内保留 10 秒实时视野，掩体阻挡观察，重走刷新。单方视角用逐渐淡出的光点表示路径。司令可按路线接收兵力、弹药和建筑情报，也可单独监听目标。视野过期不会被当作消灭敌军。'],
    ['工兵 ENGINEER','造价 24，训练 1.6 秒，耐久 140，移速 48，视野 152。只有手枪，12 发，射程 76，每秒一发，伤害 7。十字圆点显示手枪弹量，弹尽自动回基地装填。'],
    ['持续生产','常规、加速补给、快速动员的每秒收入分别为 9 + 7 × 据点数、11 + 7 × 据点数、12 + 9 × 据点数。没有增建兵工厂时，满产每秒平均消耗 13.33–15，快速动员为 18.33–20。零据点消耗储备，占一处可维持基础满产。每秒结算，订单预付，需另留排队和重建资金。'],
    ['兵工厂 FACTORY','开局没有兵工厂。每座造价 450，单人建造 90 秒，最多 5 人同时施工，最快 18 秒。每方最多 3 座，在建也占名额。常规耐久 1800，大规模为 3000。工兵到场开工扣费，离开后保留进度。施工期间就能被敌军攻击。工兵也可以到场立即拆除己方工厂，不退款。'],
    ['换址重建','基地和存活的机枪塔均不能维修。塔被毁后，rebuild 让工兵自动另选位置，也可用 rebuild 指定新址。开工后锁定位置。施工时工兵与塔址的距离不超过 64 且无遮挡。开工一次扣 150，余额不足等待。单人需 30 秒，人数翻倍耗时减半。无人施工时保留进度，复工免费。完工后原编号机枪塔满血满弹，被毁可再次重建，次数不限。'],
    ['弹药标记','圆内填充高度代表剩余弹量，满弹为实心，耗尽为空心，开枪时短暂变亮。机枪兵显示自身弹药（蓝方青色，橙方橙色），补给兵显示可送出的机枪弹（蓝方绿色，橙方黄色）。悬停补给兵可另查手枪余弹。'],
    ['送弹','自主补给兵在 275 范围内分配送弹目标，优先照顾空弹机枪兵。余弹不超过 24 发时，路过的补给兵也能交弹。距离 48 以内且无遮挡，每次最多转交 24 发，同一补给兵间隔至少 0.4 秒。绿色短线表示送弹。'],
    ['返程','货物或手枪弹用完，补给兵自动回己方基地。空弹机枪兵在 185 范围内根据距离、移动方向、库存、掩体和受击情况选择补给兵。找不到就边回基地边搜索，追赶达 4 秒后继续回基地，途中仍能接弹。接弹后达到 24 发就恢复任务。进入基地中心 96 以内连续装填 1.5 秒后补满。返程装填期间停火。据点不补弹。'],
    ['补给命令','resupply 让机枪兵就近补弹，工兵和补给兵回基地补满缺少的弹药或物资。returnToBase 强制回基地装填。强制返程和已在基地装填的士兵不接收野外补给。补给完成后自动执行最新的作战任务。'],
    ['基地防御','基地无武器，开局即可直接攻击。attack 让机枪兵推进并在射程内优先打基地。attackUnit 让指定单位只打基地。基地耐久标准局 3150，大规模局 5250。对基地伤害扣除护甲 1 后乘 min(1, 0.58 + 0.2 × 攻方据点数)，四舍五入。'],
    ['机枪塔 FORT','存活期间不能移动。标准局耐久 1440，大规模局 2400，分别为机枪兵的 9 倍和 15 倍。重建后恢复到对应的满耐久。射程 '+tower.range+'，受掩体阻挡，每 '+tower.reload+' 秒一轮 '+tower.burst+' 连射，每发伤害 '+tower.damage+'。弹匣 '+tower.ammo+' 发，打空后停火 '+tower.reloadTicks/EventCatalog.hz+' 秒自动装弹，不消耗补给兵弹药。需要侦察才能看到敌塔。']
  ];
  const title=en?'AI Strategy Arena · Command Front | Game mechanics':'AI 弈场 · 指令前线｜游戏机制手册';
  const summary=en?'Game v'+GameVersion+' · Strategy API v'+version+' · '+systemCount+' system events plus custom signals.':'游戏 v'+GameVersion+' · 策略 API v'+version+' · '+systemCount+' 种系统事件，另有自定义信号。';
  const opening=en?[
    ['01  What wins a match?',[
      ['Destroy the enemy base','Attack directly or take out the most dangerous towers first. Towers provide covering fire. There is no time limit. Only simultaneous destruction is a draw. An early stop leaves the match unresolved.'],
      ['Tower placement','Choose four positions at the opening with setTowerLayout. Engineers can add two more for 150 each using buildTower. Keep tower centers 60 from factories. Tower centers must be 80–200 from home and at least 60 apart, including ruined sites. Keep a radius of 23 inside the map and clear of cover. Hover over the base to see the yellow limits.'],
      ['Live models','Each side independently selects a script or a model. Enter an OpenAI-compatible API URL and model ID. Set optional tactics, test the connection and optionally plan deployment. A key is stored as plaintext in the current browser. Only use trusted services that allow requests from this page. Calls may incur charges.'],
      ['Disable thinking','Auto recognizes DeepSeek and DashScope hosts. Select the matching preset for other services. Extra JSON adds fields directly to the request body for tests, deployment and combat. Service default skips presets. Unsupported fields may be rejected or ignored.'],
      ['Model decisions','Play begins immediately with validated deployments or defaults. Pending orders continue through outages. Ordinary events merge between requests (5 s by default). Base emergencies can run in parallel. The model receives a summary and every friendly and currently visible enemy soldier. Usage is reported per side. Replays make no calls.'],
      ['How to play','In Match setup, select a script or a model for each side. Both must use the same force limit. Simulation runs locally in one browser. There is no online matchmaking.'],
      ['Map and fairness','Both sides share mirrored terrain. Reuse map seed, behavior seed, scripts and side order for comparisons. Seed 0 for behavior disables individual variation. Swap sides to compare starting positions.']
    ]],
    ['02  Territory and resources',[
      ['A, B and C','Hold the top, middle or bottom post uncontested for one second. A contested or empty post resets capture progress. The old owner keeps earning until ownership changes.'],
      ['Troop losses','Both scripts and models see friendly deaths by type since the start, plus deaths by location and reinforcements over the last 10 seconds. If five gunners fall and five troops arrive, strength looks unchanged. Check what the attack gained before sending another wave.'],
      ['Model context','The model sees each visible unit, shared mission profiles, custom memory, the active goal and changes over the last 10, 30 and 60 seconds as they become available. Optional construction orders use positions checked against terrain and current vision. The model decides if and where to build.'],
      ['Budget review','By default command.review samples funds, income, free population, queued troops and idle time every 5 seconds. The latest context.economy accompanies each decision. In live model requests, maxQueueNow lists how many of each type could enter the queue if chosen alone. All types share one budget and queue.'],
      ['Production plans','The order label shows the plan ID. Scripts and models can repeat a mix of soldiers across lanes. Automatic orders respect reserved funds and stop after a time or count limit. Only paid orders consume resources. Cancelling a plan leaves the prepaid queue intact.'],
      ['Income','Income per second is 9 + 7 per post on standard maps, 11 + 7 per post with boosted income and 12 + 9 per post with rapid training. With no field factories, full production averages 13.33–15 credits/s or 18.33–20 with rapid training. One post sustains the base rate. Losing all posts drains reserves. Income arrives once a second. Keep cash for prepaid orders and rebuilding. Posts also increase damage against the base. Points are for review only.'],
      ['Engineers','Pistol-only engineers cost 24 and have a cross marker. Bases and standing towers cannot be repaired. After a loss use rebuild for automatic relocation or rebuild to choose a site. Payment locks the position. Engineers must be within 64 with clear line of sight. Work starts when 150 credits are available and charges once. One engineer takes 30 seconds, two take 15. Progress survives interruptions. The tower returns with its original ID, full HP and ammo. Repeat after each loss.'],
      ['Budget utilization','Compare spending against the opening budget plus income. Post-opening utilization compares reinforcement and building costs against funds left after the initial roster plus income. A dash means no funds were available. Spending more does not guarantee victory.'],
      ['Work in progress','Each decision shows pending and unfinished sites, progress, crew assignments and estimated time at current staffing. A paused site keeps its paid work. Check why work stopped and how long it has waited. To resume, use the exact factory coordinates or the tower ID. Orders to ALL can redirect builders.'],
      ['Factory expansion','Load Industrial expansion to try it. Start with zero factories. Engineers choose positions for up to three, including unfinished sites. Cost 450, solo time 90 s, up to five builders. Each active factory closes one third of the gap between base throughput and three-post income. Three factories spend 30, 32 or 39 credits/s at continuous production. Destroying all factories restores base speed without erasing progress.'],
      ['Factory combat','Factory centers must clear cover by 26, either base by 84, posts by 80 and towers or factories by 60. All sites are public targets. HP 1800 or 3000 in large games. A friendly engineer within 64 and clear sight can instantly dismantle a building without refund.'],
      ['Training','Standard starts with 1,500 credits and 120 slots. Large starts with 2,500 and 200. Opening troops cost money. A permanent queue on each side trains one unit at a time with up to four prepaid orders. Cancel waiting orders for a full refund, active orders for the untrained fraction rounded down. Each reserves a slot and costs credits immediately. Fast training uses two thirds of normal time rounded up to the next decision round.']
    ]],
    ['03  Weapons and logistics',combat],
    ['04  Who makes the decisions?',[
      ['Commander','Orders persist until replaced. Per-unit orders normally beat group orders, which beat team orders. Movement, logistics, stance, fire, cover and formation compete separately. resupply requests smart replenishment. returnToBase forces a full reload at home. Both resume the latest mission afterward.'],
      ['Soldiers','Gunners can shoot on the move. They choose targets, avoid fire and peek if they can reach cover and a firing position. Cover only blocks intersecting rays. Suppliers prioritize deliveries.'],
      ['Information','Gunners see 212 units, suppliers and engineers 152. Allies share vision. The base radar sees through cover out to 300. A lost contact is retained for 12 seconds, with no live updates.'],
      ['Spectating','Use Orders and hover or pin a unit to inspect its mission, action and source. Zoom with the wheel or pinch. Use the HTML report to inspect decision chains. The compact JSON timeline aligns orders, results and key events with ten-second summaries of funds and troop changes.']
    ]],
    ['05  When do events arrive?',[
      ['Detection','Combat runs at 30 ticks per second. Both players receive their own snapshots every 0.2 seconds. Events reflect earlier observations. The delay in the table starts at detection.'],
      ['Example','At 8.2 s, 4 of 12 gunners are low on ammo. At 8.6 s, their group hears the alert. It can signal the base, which receives the request at 8.8 s at the earliest. Check the current roster before sending supplies.'],
      ['Thresholds','Default low-ammo warning above 30%, recovery at or below 10%. Loss threshold 50% since the last alert. Rally requires 80% within 90 of the group center. A group can change these thresholds.'],
      ['One entrypoint','decide(context) receives visible events in context.events. SETUP chooses the roster and four tower positions, START supplies deployed IDs, BATTLE delivers events, END accepts notes. Return an ordered array or [] to wait.'],
      ['Concurrency','Ordinary events are batched. The first hit in a burst against home, a low base HP warning and loss of the last tower can start an urgent decision in parallel. Combat continues. A newer defense can supersede a late attack while valid production still goes through.'],
      ['History','context.history keeps 64 recent receipts. context.results reports new outcomes. Use setMemory with requires to remember a plan after an order succeeds. Reports include reasons for skipped and rejected orders. Replays use the commands committed in the original match.'],
      ['Timers','Use every for repeating jobs of at least one second. Chaining after or at repeatedly reaches the depth limit of 12. Use factory.ready and factory.completed to recruit.']
    ]]
  ]:[
    ['01　怎样赢得一局',[
      ['摧毁敌方基地','开局就能直攻基地，也可先拆威胁最大的机枪塔。守塔会持续还击。摧毁敌方基地即可获胜，双方基地同帧被毁才算平局。没有倒计时，提前停止只生成未决战报。'],
      ['机枪塔选址','每方最多 6 座，开局 4 座。工兵用 buildTower 增建，每座 150 资金、单人 30 秒。塔心离兵工厂至少 60。开局可用 setTowerLayout 一次安排四座塔。塔心距己方基地中心 80～200，各塔位间距至少 60，含被毁塔位。以塔心为圆心、半径 23 的范围不能压住掩体或越界。悬停基地可查看两条黄色范围线。'],
      ['模型接入','各方可选择策略脚本或大模型。填写兼容 OpenAI 的 API 地址和模型名称，可另填战术提示词，留空则自主决策。可分别测试连接和请求战前部署。密钥在浏览器明文保存。仅使用可信且允许本页跨域访问的服务，调用可能计费。'],
      ['关闭深度思考','自动模式识别 DeepSeek 和阿里云百炼的地址。其他地址请按实际接口选择预设。额外参数为 JSON 对象，应用于连接测试、部署和战斗。选择「服务默认」可单独使用自定义参数。模型可能拒绝或忽略不支持的参数。'],
      ['模型决策','开战无需等待，部署未完成时采用默认编制。模型收到战况摘要、全部己方和可见敌军明细。普通事件合并，默认最短间隔 5 秒。基地紧急告警可并行请求。断线时维持原命令并重试。战报按阵营统计消耗，回放不调用模型。'],
      ['谁在对战','双方人数上限相同，模拟在同一浏览器内运行。分享网址后，每位访客各自运行游戏，策略库也各自保存。'],
      ['怎样公平比较','地图左右镜像。复盘时固定地图种子、行为种子、策略和阵营顺序。行为种子设为 0 可关闭个体差异。换边评测让两份策略在相同条件下互换出生侧。']
    ]],
    ['02　据点、收入与兵力',[
      ['A、B、C 有什么用','依次对应上、中、下路据点。侦察兵不计入争夺。只有一方在圈内连续驻留 1 秒才能占领。双方同时在场或全部离开会重置进度。易手前，原占领方仍获得收入。'],
      ['战损判断','脚本和模型都能看到本方各兵种累计阵亡、最近 10 秒各路阵亡和实际增援总数。例如上路阵亡 5 人，后方补进 5 人，全军人数没变。司令可结合据点得失和建筑伤害，判断下一波是否继续进攻。'],
      ['模型情报','对局时，模型能获得所有可见单位、共用任务表、自定义记忆和当前战略目标。对局时间足够后，逐步提供最近 10、30、60 秒的变化。候选建造指令按照地形和当前视野检查位置，是否建造、在哪里建造由模型决定。'],
      ['资金复核','司令部默认每 5 秒通过 command.review 复核余额、秒收入、空余人口、队列人数和资金闲置时长。每次决策可读最新的 context.economy。在线模型还会收到 maxQueueNow，表示只选某个兵种时当前最多能入队多少人。各兵种共用资金和队列，数量不能相加。'],
      ['持续生产计划','指令中的「生产计划」后面是计划名。脚本和模型都能让兵工厂按兵种和路线循环补兵。每单入队才预付并占用名额，余额不能低于预留资金。达到时间或数量限制即停止追加。取消计划后，已付款的订单仍会生产，可按订单单独取消。'],
      ['资金与攻城','常规、加速补给、快速动员的每秒收入分别为 9 + 7 × 据点数、11 + 7 × 据点数、12 + 9 × 据点数。没有增建兵工厂时，满产每秒平均消耗 13.33–15，快速动员为 18.33–20。零据点消耗储备，占一处可维持基础满产。每秒结算，订单预付，需另留排队和重建资金。据点还能提高对基地的伤害。积分仅供复盘。'],
      ['工兵与重建','工兵造价 24，配手枪，用十字标记。基地和存活的机枪塔均不能维修。塔被毁后，rebuild 让工兵自动另选位置，也可用 rebuild 指定新址。开工后锁定位置。施工时工兵与塔址的距离不超过 64 且无遮挡。开工一次扣 150，余额不足等待。单人需 30 秒，人数翻倍耗时减半。无人施工时保留进度，复工免费。完工后原编号机枪塔满血满弹，被毁可再次重建，次数不限。'],
      ['经济利用率','总支出 ÷（开局预算＋新增收入）。开局后资金利用率只看（增援开销＋重建开销＋兵工厂开销）÷（开局余额＋新增收入）。无可用资金时显示横线。高利用率只说明投入比例高，还要结合战损和重建次数判断效果。'],
      ['施工与复工','司令部可查看每处工地的进度、指派人数、实际在岗人数和按当前人数估算的剩余时间。停工时显示原因、时长，有合适工兵时还会给出复工指令。兵工厂用原坐标续建，塔用原编号重建，已付款的工地保留进度且不重复收费。给全军下令也会调走工兵。'],
      ['扩建兵工厂','载入「工业扩张」体验。每方从零开始，最多 3 座，在建也占名额。工兵到场开工扣 450，单人需 90 秒，最多 5 人合作。每座投产后，持续训练开销向全占三据点的收入提高三分之一差额。三厂满产时，常规、加速补给、快速动员分别消耗 30、32、39 资金/秒。厂全毁后回到基础速度，保留已付订单和训练进度。'],
      ['建厂与拆厂','由策略选址。厂心距掩体和边界至少 26，距双方基地至少 84，距据点至少 80，距兵工厂和塔位至少 60。施工中就能被攻击，常规耐久 1800，大规模 3000。工兵到达 64 范围内且无遮挡时可立即拆除己方工厂，无退款。工厂不提供视野。'],
      ['为什么不能无限出兵','标准局每方 1500 资金、120 个名额，大规模局 2500 资金、200 个名额。开局配兵也扣款。增援排队时立即扣款并占用名额，每方保留一条基础生产队列，含在训者共 4 个订单，依次训练。取消等待订单全退，在训按剩余工时比例退款并向下取整。快速动员工期乘 2/3，向上取整到 0.2 秒。']
    ]],
    ['03　武器、掩体与后勤',combat],
    ['04　谁在做决定',[
      ['指挥层','指令持续生效。默认单兵指令优先于兵团，兵团优先于全军或兵种。移动、补给、姿态、开火、掩体和队形各自判断冲突。'],
      ['单兵层','机枪兵可边走边打。自主行动时会分配目标，受威胁时寻找能挡住来火且有探身射界的位置。掩体只挡穿过它的射线，侧翼仍可命中。补给兵优先送弹。'],
      ['情报层','侦察兵视野 240，机枪兵视野 212，补给兵和工兵 152。友军共享所见，基地 300 范围内的雷达能穿透掩体。失联后保留 12 秒旧情报，期间看不到实时位置。'],
      ['观战与复盘','打开决策标注，悬停或点击士兵可看任务、当前动作和来源。滚轮或双指缩放。HTML 战报可追查事件与指令行号。精简 JSON 按时间列出双方调令、执行结果和战场大事，每 10 秒汇总资金与兵力变化。']
    ]],
    ['05　从观察到下令',[
      ['何时收到消息','战斗每秒模拟 30 帧。双方每 0.2 秒基于同一时刻各自可见的快照决策。下表的延时从检测到变化的那一轮开始。收到通知时战况可能已变。'],
      ['一个补给例子','第 8.2 秒，先锋队 12 名机枪兵里有 4 名缺弹。第 8.6 秒，兵团收到缺弹告警。若兵团立即发信号，基地最早第 8.8 秒收到求援。基地再核对剩余兵力、弹药和资金，决定是否增援。'],
      ['多久再报一次','默认缺弹比例超过 30% 报警，回落至 10% 或更低才恢复。战损按上次告警后阵亡人数除以阵亡加现员计算，达到 50% 报警。集结默认要求 80% 成员在兵团中心 90 范围内。策略可以修改阈值。'],
      ['统一入口','引擎把我方可见的事件合并进 context.events，统一交给 decide(context)。SETUP 配兵布塔，START 获取真实编号并下达初始任务，BATTLE 处理战况变化，END 只能写备注。返回命令数组，空数组表示暂不行动。'],
      ['紧急决策','基地新一轮受击、耐久过低或最后一座塔被毁，可在普通决策尚未结束时并行触发紧急决策。战斗照常进行。旧进攻无法覆盖已生效的新回防，同批补兵若仍符合条件就会执行。'],
      ['记忆与战报','用 setMemory 保存战术意图，配合 requires 可让记忆只在指定命令生效后更新。context.results 提供新回执，context.history 保留最近 64 条。战报记录跳过和拒绝原因，回放按实际执行帧重现指令。'],
      ['周期任务','长期任务用 every，周期最短 1 秒。反复用 after 或 at 续约会触及 12 层上限。补兵可以检查 factory.ready 和 factory.completed。']
    ]]
  ];
  opening.push(en?['06  Command reviews',[
    ['HQ orders','The two side panels each keep the latest 20 accepted orders and strategy notes. New orders enter at the top. Timestamps use elapsed hours, minutes and seconds. All 20 rows fit when expanded. Tap the heading to expand or collapse a panel. Replay follows the selected time. Single-team vision hides the opposing feed.'],
    ['When to act','Adaptive command reviews the battle every 5 seconds. Strategies can choose 3–10 seconds. They can still recruit after the last soldier dies, redirect a stalled wing or disrupt enemy reconstruction.'],
    ['Relief and reserves','Group tactics checks the flanks during reviews. Nearby reserves can send a detachment and resume their latest mission after relief. Adaptive command checks time spent ready at home and can release part of a quiet garrison. These are decisions in the sample scripts.'],
    ['What the commander sees','getCommandState() combines friendly status, recent hits, group losses, available gunners, relief progress, base safety, production and visible threats. The strategy chooses its thresholds. No hidden attacker positions are disclosed.'],
    ['What counts as progress','A post changes hands, a tower falls or combined building HP drops by another 20 by default. After 30 seconds without progress the next review flags a stalemate. Persistent alerts normally repeat no sooner than 15 seconds later.'],
    ['Who decides','The strategy chooses its objectives and response. Each side sees only its own information, visible enemy troops and visible buildings. Enemy base position is public, HP requires sight. Hidden structures retain only their last observed records. A failed objective never ends the match. Inspect Command callbacks and their orders in the report.']
  ]]:['06　司令部怎样复核战局',[
    ['司令部指令','两侧各保留最近 20 条已下达的指令与策略标注。新指令从顶部进入，时间为对局经过的时、分、秒。展开后可同时查看 20 条，点击标题可收起或展开。回放跟随所选时刻。切换单方视野时隐藏对手的指令。'],
    ['何时调兵','载入「司令部应变」即可体验。默认每 5 秒复核一次，可改为 3–10 秒。全军覆灭时仍能安排征兵，战线停滞时可以换路，敌方反复重建时可拦截工兵。'],
    ['怎样协防','「分组作战」在复核时查看两翼受击情况，预备队可抽调部分机枪兵支援。任务到期或主动取消后，援兵恢复最新常规任务。「司令部应变」根据基地连续安全时间、可调兵力和留守时长决定是否分兵出击。两种判断都写在示例策略里。'],
    ['能看到什么','getCommandState() 汇总己方单兵状态、兵团受击位置和战损、可调兵力、协防进度、基地安全时间、生产经济和可见敌情。受击位置指己方中弹处，不透露视野外的敌军位置。'],
    ['什么算进展','据点易手、机枪塔倒下或双方建筑总耐久比上次进展再降低 20 点，都算进展。默认连续 30 秒没有进展，下一次复核会报告僵持。持续告警默认至少间隔 15 秒。'],
    ['谁作决定','每方只看己方信息、可见敌兵和可见建筑。敌基地位置公开，耐久需要侦察。建筑失联后仅保留最后记录。战略目标与应对方式由本方司令决定，目标失败不结束比赛。可在战报「事件决策链」中查找 Command 回调与调令。']
  ]]);
  const index=domains.map(d=>[d.title+' · '+d.domain+' ('+d.entries.length+')',d.entries.map(e=>[
    e.label+' · '+e.kind,(e.seconds?e.seconds+(en?' s':' 秒'):(en?'Immediate':'立即'))+' · '+e.description])]);
  const closing=en?['Review checklist','When proposing a new event, record the observer, trigger, recovery threshold, delay, fields, cancellation rules and a reproducible example. Check for overlap with existing events first.']:
    ['后续补充清单','增加事件前，先查下表是否已有等价通知。记录观察方、触发条件、恢复条件、响应延时、可见字段、失效规则，以及一局可以复现的例子。'];
  function markdown(){
    const lines=['# '+title,'',summary,'',en?'[Strategy API](STRATEGY.en.md) · [中文](MECHANICS.md)':'[策略 API](STRATEGY.md) · [English](MECHANICS.en.md)',''];
    for(const [heading,entries] of opening){
      lines.push('## '+heading,'');
      for(const [name,desc] of entries)lines.push('**'+name+'**　'+desc,'');
    }
    lines.push(en?'## 07  Event directory':'## 07　事件对照表','',en?'The delay starts at detection. Fields are in addition to the shared event envelope.':'延时从检测轮次起算。表格仅列专属字段，信号的时间为最短延时。','',
      (en?'Shared fields':'共有字段')+'　`'+'id, kind, observedTick, chainId, depth, data'+'`','');
    for(const d of domains){
      lines.push('### '+d.title+' · '+d.domain+' ('+d.entries.length+')','',
        en?'| Event | Event kind | Delay | Trigger | Fields |':'| 事件 | 事件标识 | 延时 | 触发条件 | 专属字段 |','|---|---|---|---|---|');
      for(const e of d.entries)lines.push('| '+e.label+' | `'+e.kind+'` | '+(e.seconds?e.seconds+' s':en?'Immediate':'立即')+' | '+e.description+' | '+(Object.keys(e.fields).join(', ')||'—')+' |');
      lines.push('');
    }
    lines.push('## '+closing[0],'',closing[1],'',en?'| Proposed event | Observer | Trigger and reset | Delay | Fields | Cancellation | Test case |':'| 拟增事件 | 观察方 | 触发与恢复条件 | 延时 | 字段 | 取消条件 | 验证场景 |','|---|---|---|---|---|---|---|','|　|　|　|　|　|　|　|','');
    return lines.join('\n');
  }
  return {combat,title,summary,sections:[...opening,...index,closing],markdown};
})();
