# AI 弈场 · 指令前线｜游戏机制手册

游戏 v4.0.0 · 策略 API v6 · 79 种系统事件，另有自定义信号。

[策略 API](STRATEGY.md) · [English](MECHANICS.en.md)

## 01　怎样赢得一局

**摧毁敌方基地**　开局就能直攻基地，也可先拆威胁最大的机枪塔。守塔会持续还击。摧毁敌方基地即可获胜，双方基地同帧被毁才算平局。没有倒计时，提前停止只生成未决战报。

**机枪塔选址**　每方最多 6 座，开局 4 座。工兵用 buildTower 增建，每座 150 资金、单人 30 秒。塔心离兵工厂至少 60。开局可用 setTowerLayout 一次安排四座塔。塔心距己方基地中心 80～200，各塔位间距至少 60，含被毁塔位。以塔心为圆心、半径 23 的范围不能压住掩体或越界。悬停基地可查看两条黄色范围线。

**谁在对战**　在对战准备中分别载入模板或上传策略，双方人数上限须一致。两份脚本在同一浏览器里对战。分享网址后，每位访客各自运行游戏，策略库也各自保存。

**怎样公平比较**　地图左右镜像。复盘时固定地图种子、行为种子、策略和阵营顺序。行为种子设为 0 可关闭个体差异。换边评测让两份策略在相同条件下互换出生侧。

## 02　据点、收入与兵力

**A、B、C 有什么用**　依次对应上、中、下路据点。侦察兵不计入争夺。只有一方在圈内连续驻留 1 秒才能占领。双方同时在场或全部离开会重置进度。易手前，原占领方仍获得收入。

**资金与攻城**　常规、加速补给、快速动员的每秒收入分别为 9 + 7 × 据点数、11 + 7 × 据点数、12 + 9 × 据点数。没有增建兵工厂时，满产每秒平均消耗 13.33–15，快速动员为 18.33–20。零据点消耗储备，占一处可维持基础满产。每秒结算，订单预付，需另留排队和重建资金。据点还能提高对基地的伤害。积分仅供复盘。

**工兵与重建**　工兵造价 24，配手枪，用十字标记。基地和存活的机枪塔均不能维修。塔被毁后，rebuild(ENGINEER, AUTO) 让工兵自动另选位置，也可用 rebuild(ENGINEER, id, x, y) 指定新址。开工后锁定位置。施工时工兵与塔址的距离不超过 64 且无遮挡。开工一次扣 150，余额不足等待。单人需 30 秒，人数翻倍耗时减半。无人施工时保留进度，复工免费。完工后原编号机枪塔满血满弹，被毁可再次重建，次数不限。

**经济利用率**　总支出 ÷（开局预算＋新增收入）。开局后资金利用率只看（增援开销＋重建开销＋兵工厂开销）÷（开局余额＋新增收入）。无可用资金时显示横线。高利用率只说明投入比例高，还要结合战损和重建次数判断效果。

**扩建兵工厂**　载入「工业扩张」体验。每方从零开始，最多 3 座，在建也占名额。工兵到场开工扣 450，单人需 90 秒，最多 5 人合作。每座投产后，持续训练开销向全占三据点的收入提高三分之一差额。三厂满产时，常规、加速补给、快速动员分别消耗 30、32、39 资金/秒。厂全毁后回到基础速度，保留已付订单和训练进度。

**建厂与拆厂**　由策略选址。厂心距掩体和边界至少 26，距双方基地至少 84，距据点至少 80，距兵工厂和塔位至少 60。施工中就能被攻击，常规耐久 1800，大规模 3000。工兵到达 64 范围内且无遮挡时可立即拆除己方工厂，无退款。工厂不提供视野。

**为什么不能无限出兵**　标准局每方 1500 资金、120 个名额，大规模局 2500 资金、200 个名额。开局配兵也扣款。增援排队时立即扣款并占用名额，每方保留一条基础生产队列，含在训者共 4 个订单，依次训练。取消等待订单全退，在训按剩余工时比例退款并向下取整。快速动员工期乘 2/3，向上取整到 0.2 秒。

## 03　武器、掩体与后勤

**个体差异**　默认每局独立生成行为种子。士兵自主行军步速在标称值上下 2.5% 内周期变化，自主站位每轴最多偏移 4，机枪兵首次开火准备时间最多偏移 2 帧。自动选敌时对评分相近的目标有轻微偏好。属性、连射间隔和射程固定，指定攻击目标、精确移动和停火指令仍优先执行。

**机枪兵 GUNNER**　造价 11，训练 0.8 秒，耐久 160，移速 39，射程 164。携弹 48 发，每 0.8 秒一轮 6 连射，逐发消耗，间隔 2 帧，每发伤害 4。每发检查射界与射程。

**补给兵 SUPPLY**　造价 16，训练 1.2 秒，耐久 130，移速 55。只用手枪自卫，携弹 12 发，射程 76，每秒一发，伤害 7。另携 144 发机枪弹。两种枪都不能穿透掩体。

**侦察兵 SCOUT**　箭头标记。造价 18，基础训练 1.6 秒，耐久 100，移速 65，视野 240。只携带 12 发手枪弹，射程 76，每秒一发，伤害 7。空弹回基地。不能占点、阻止敌方占点或中断进度。

**独立侦察**　默认 120 人局每路 1 名，200 人局每路 2 名。自定义编制需自行安排。侦察兵自主分散探路，遇险寻找掩体。普通全军命令不打断侦察，指定兵种、编号或侦察组即可接管。调用 autoScout 恢复自主巡逻。

**侦察情报**　沿途每段在半径 80 内保留 10 秒实时视野，掩体阻挡观察，重走刷新。单方视角用逐渐淡出的光点表示路径。司令可按路线接收兵力、弹药和建筑情报，也可单独监听目标。视野过期不会被当作消灭敌军。

**工兵 ENGINEER**　造价 24，训练 1.6 秒，耐久 140，移速 48，视野 152。只有手枪，12 发，射程 76，每秒一发，伤害 7。十字圆点显示手枪弹量，弹尽自动回基地装填。

**持续生产**　常规、加速补给、快速动员的每秒收入分别为 9 + 7 × 据点数、11 + 7 × 据点数、12 + 9 × 据点数。没有增建兵工厂时，满产每秒平均消耗 13.33–15，快速动员为 18.33–20。零据点消耗储备，占一处可维持基础满产。每秒结算，订单预付，需另留排队和重建资金。

**兵工厂 FACTORY**　开局没有兵工厂。每座造价 450，单人建造 90 秒，最多 5 人同时施工，最快 18 秒。每方最多 3 座，在建也占名额。常规耐久 1800，大规模为 3000。工兵到场开工扣费，离开后保留进度。施工期间就能被敌军攻击。工兵也可以到场立即拆除己方工厂，不退款。

**换址重建**　基地和存活的机枪塔均不能维修。塔被毁后，rebuild(ENGINEER, AUTO) 让工兵自动另选位置，也可用 rebuild(ENGINEER, id, x, y) 指定新址。开工后锁定位置。施工时工兵与塔址的距离不超过 64 且无遮挡。开工一次扣 150，余额不足等待。单人需 30 秒，人数翻倍耗时减半。无人施工时保留进度，复工免费。完工后原编号机枪塔满血满弹，被毁可再次重建，次数不限。

**弹药标记**　圆内填充高度代表剩余弹量，满弹为实心，耗尽为空心，开枪时短暂变亮。机枪兵显示自身弹药（蓝方青色，橙方橙色），补给兵显示可送出的机枪弹（蓝方绿色，橙方黄色）。悬停补给兵可另查手枪余弹。

**送弹**　自主补给兵在 275 范围内分配送弹目标，优先照顾空弹机枪兵。余弹不超过 24 发时，路过的补给兵也能交弹。距离 48 以内且无遮挡，每次最多转交 24 发，同一补给兵间隔至少 0.4 秒。绿色短线表示送弹。

**返程**　货物或手枪弹用完，补给兵自动回己方基地。空弹机枪兵在 185 范围内根据距离、移动方向、库存、掩体和受击情况选择补给兵。找不到就边回基地边搜索，追赶达 4 秒后继续回基地，途中仍能接弹。接弹后达到 24 发就恢复任务。进入基地中心 96 以内连续装填 1.5 秒后补满。返程装填期间停火。据点不补弹。

**补给命令**　resupply(id) 让机枪兵就近补弹，工兵和补给兵回基地补满缺少的弹药或物资。returnToBase(id) 强制回基地装填。强制返程和已在基地装填的士兵不接收野外补给。补给完成后自动执行最新的作战任务。

**基地防御**　基地无武器，开局即可直接攻击。attack(GUNNER, BASE) 让机枪兵推进并在射程内优先打基地。attackUnit(id, enemyBase.id) 让指定单位只打基地。基地耐久标准局 3150，大规模局 5250。对基地伤害扣除护甲 1 后乘 min(1, 0.58 + 0.2 × 攻方据点数)，四舍五入。

**机枪塔 FORT**　存活期间不能移动。标准局耐久 1440，大规模局 2400，分别为机枪兵的 9 倍和 15 倍。重建后恢复到对应的满耐久。射程 220，受掩体阻挡，每 0.6 秒一轮 8 连射，每发伤害 8。弹匣 120 发，打空后停火 4 秒自动装弹，不消耗补给兵弹药。需要侦察才能看到敌塔。

## 04　谁在做决定

**指挥层**　指令持续生效。默认单兵指令优先于兵团，兵团优先于全军或兵种。脚本可以调整优先级。移动、补给、姿态、开火、掩体和队形各自判断冲突。

**单兵层**　机枪兵可边走边打。自主行动时会分配目标，受威胁时寻找能挡住来火且有探身射界的位置。掩体只挡穿过它的射线，侧翼仍可命中。补给兵优先送弹。

**情报层**　侦察兵视野 240，机枪兵视野 212，补给兵和工兵 152。友军共享所见，基地 300 范围内的雷达能穿透掩体。失联后保留 12 秒旧情报，期间看不到实时位置。

**观战与复盘**　打开决策标注，悬停或点击士兵可看任务、当前动作和来源。滚轮或双指缩放。战报里的决策链可追查触发事件与指令行号。

## 05　从观察到下令

**何时收到消息**　战斗每秒模拟 30 帧。双方每 0.2 秒基于同一时刻各自可见的快照决策。下表的延时从检测到变化的那一轮开始。收到通知时战况可能已变。

**一个补给例子**　第 8.2 秒，先锋队 12 名机枪兵里有 4 名缺弹。第 8.6 秒，兵团收到缺弹告警。若兵团立即发信号，基地最早第 8.8 秒收到求援。基地再核对剩余兵力、弹药和资金，决定是否增援。

**多久再报一次**　默认缺弹比例超过 30% 报警，回落至 10% 或更低才恢复。战损按上次告警后阵亡人数除以阵亡加现员计算，达到 50% 报警。集结默认要求 80% 成员在兵团中心 90 范围内。策略可以修改阈值。

**定时任务为何中止**　after 和 at 延续原事件链，反复续约会耗尽深度。长期任务用 every 注册一次，周期至少 1 秒，每次独立起链。补兵可以监听 onFactoryReady 和 onFactoryCompleted。预检提示不影响参赛，运行时告警标出任务和调用行号。

**哪些消息会取消**　只派发脚本声明过的事件。兵团解散、监视区域撤销或收件人失效会取消相关待发通知。信号最早下一轮收到。单条决策链最多延伸 12 层、产生 64 个后续事件。

**怎样读战报**　同一方的链号可追溯直接转发的信号和后续任务。新观测和周期任务每次触发会另起一条链。战报记录已订阅的响应次数和关键动作，未订阅的事件不会加入统计。

## 06　司令部怎样复核战局

**司令部指令**　两侧各保留最近 20 条已下达的指令与策略标注。新指令从顶部进入，时间为对局经过的时、分、秒。展开后可同时查看 20 条，点击标题可收起或展开。回放跟随所选时刻。切换单方视野时隐藏对手的指令。

**何时调兵**　载入「司令部应变」即可体验。默认每 5 秒复核一次，可改为 3–10 秒。全军覆灭时仍能安排征兵，战线停滞时可以换路，敌方反复重建时可拦截工兵。

**怎样协防**　「分组作战」每秒查看先锋受击情况，预备队可抽调部分机枪兵支援。任务到期或主动取消后，援兵恢复最新常规任务。「司令部应变」根据基地连续安全时间、可调兵力和留守时长决定是否分兵出击。两种判断都写在示例策略里。

**能看到什么**　getCommandState() 汇总己方单兵状态、兵团受击位置和战损、可调兵力、协防进度、基地安全时间、生产经济和可见敌情。受击位置指己方中弹处，不透露视野外的敌军位置。

**什么算进展**　据点易手、机枪塔倒下或双方建筑总耐久比上次进展再降低 20 点，都算进展。默认连续 30 秒没有进展，下一次复核会报告僵持。持续告警默认至少间隔 15 秒。

**谁作决定**　每方只看己方信息、可见敌兵和可见建筑。敌基地位置公开，耐久需要侦察。建筑失联后仅保留最后记录。战略目标与应对方式由脚本决定，目标失败不结束比赛。可在战报「事件决策链」中查找 Command 回调与调令。

## 07　事件对照表

延时从检测轮次起算。表格仅列专属字段，信号的时间为最短延时。

共有字段　`kind, domain, time, deliveredAt, chainId, depth`

### 对局 · Match (5)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 开局部署 | `onMatchStarted` | 立即 | 第 0 秒执行一次。开局士兵已在 myUnits 中，不另发增援事件。 | — |
| 阶段变化 | `onMatchPhaseChanged` | 0.2 s | 本方 phase 实际改变，name 为新阶段。 | name |
| 收入变化 | `onMatchIncomeChanged` | 0.2 s | 本方每秒总收入改变时触发一次。previous 和 income 为变化前后的收入，posts 为现有据点数，canSustain 表示可持续满产。 | previous, income, posts, canSustain |
| 资金达标 | `onMatchFundsReached` | 0.2 s | watchFunds 生效后首次达标或从线下回升。funds 为检测时余额。 | funds |
| 对局结束 | `onMatchEnded` | 立即 | 基地被摧毁后执行一次。result 为 1 胜、0 平、−1 负。手动停止不触发。 | result |

### 兵工厂 · Factory (5)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 订单受理 | `onFactoryQueued` | 0.2 s | 已扣款并预留名额。position 为接单时的位置，从 1 开始。 | orderId, type, lane, cost, buildTime, position |
| 开始训练 | `onFactoryStarted` | 0.2 s | 订单成为队首。buildTime 为本图实际训练秒数。 | orderId, type, lane, cost, buildTime |
| 训练完成 | `onFactoryCompleted` | 立即 | 新兵已入场。id 为单位编号，可立即调动。开局配兵不触发。 | orderId, type, lane, cost, buildTime, id |
| 取消订单 | `onFactoryCancelled` | 0.2 s | 成功取消本方订单。refund 为实际退款，active 表示取消前正在训练。 | orderId, type, lane, cost, buildTime, refund, active |
| 可开工 | `onFactoryReady` | 立即 | 空闲且有名额和最低兵价时首次触发，条件恢复后再次触发。 | funds, capacity |

### 司令部 · Command (15)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 战略复核 | `onCommandReview` | 立即 | 按 interval 周期触发，首轮在一个周期后。window 为已有样本覆盖的秒数。 | interval, window |
| 战局僵持 | `onCommandStalemate` | 0.6 s | 据点未易手、无塔被毁且双方建筑合计耐久未出现足够的新低。 | seconds |
| 战线受阻 | `onCommandFrontStalled` | 0.6 s | 窗口内己方前沿推进不超过 advance 的四分之一，当前双方人数均达 minForce。 | lane, allies, enemies, progress |
| 战线突破 | `onCommandBreakthrough` | 0.6 s | 窗口内己方前沿推进达到 advance，当前人数达 minForce。 | lane, allies, enemies, progress |
| 取得优势 | `onCommandAdvantageGained` | 0.6 s | 可见敌军至少 minForce，战力比首次达到 advantage。 | ratio |
| 优势消失 | `onCommandAdvantageLost` | 0.6 s | 曾取得优势，仍有足够可见敌军且战力比回落至 1 或以下。失联不算。 | ratio |
| 全军覆灭 | `onCommandArmyDepleted` | 0.6 s | 己方士兵数降为零，queued 为在训人数。派发前已有新兵则取消。 | funds, queued |
| 资金闲置 | `onCommandFundsIdle` | 0.6 s | 余额达 idleFunds 且可出兵，连续 idleSeconds 秒没有新下单。 | funds, seconds |
| 高战损 | `onCommandAttritionHigh` | 0.6 s | 窗口阵亡人数占期初兵力与期间增援之和的比例达到 attrition。 | ratio, casualties, window |
| 全军缺弹 | `onCommandSupplyCrisis` | 0.6 s | 机枪兵缺弹比例达到 supply。 | ratio |
| 攻城无效 | `onCommandSiegeIneffective` | 0.6 s | 窗口内对敌建筑伤害达到 damage 或至少一半时间在围攻，但净耐久下降低于 damage。 | dealt, net, window |
| 敌方重建抵消 | `onCommandRebuildPressure` | 0.6 s | 窗口内对敌建筑伤害达到 damage，敌方重建恢复的塔耐久占伤害比例达到 rebuildRatio。 | dealt, net, window, enemyRebuiltHP |
| 防线薄弱 | `onCommandDefenseWeak` | 0.6 s | 同路至少 minForce 名可见敌兵距己方基地横向不超过 360，敌方战力超过己方的 advantage 倍。 | lane, allies, enemies |
| 局部优势 | `onCommandOpportunity` | 0.6 s | 本路己方人数达 minForce 且对可见敌军的战力比达到 advantage。无有效敌军火力时不推断安全。 | lane, allies, enemies, ratio |
| 战略目标未达成 | `onCommandStrategyFailed` | 0.6 s | 指定期限内从未达标。actual 是到期值。取消或替换目标会撤回未送达的通知。 | name, metric, lane, target, actual |

### 己方单兵 · Unit (15)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 增援抵达 | `onUnitDeployed` | 0.2 s | 训练完成并入场，lane 为出生路线。 | id, type, group, lane |
| 遭到攻击 | `onUnitDamaged` | 0.2 s | 按士兵和决策轮合并命中。count 为命中次数，damage 为伤害总量。 | id, type, group, count, damage |
| 耐久告急 | `onUnitHealthLow` | 0.2 s | 耐久首次降至上限的 30% 或以下。 | id, type, group |
| 单兵阵亡 | `onUnitDied` | 0.2 s | 阵亡前最后已知的组名，byId(id) 可能已为空。 | id, type, group |
| 余弹偏低 | `onUnitAmmoLow` | 0.2 s | 射击后余弹降至一半，机枪 24 发、手枪 6 发。 | id, type, group |
| 弹药耗尽 | `onUnitAmmoDepleted` | 0.2 s | 自身武器打空。补给兵的手枪与携行弹药分开统计。 | id, type, group |
| 收到补给 | `onUnitSupplyReceived` | 0.2 s | 机枪兵获得弹药，from 为补给兵 ID，amount 为发数。 | id, type, group, from, amount |
| 送弹完成 | `onUnitSupplyDelivered` | 0.2 s | 补给兵完成一次交付，to 为机枪兵 ID，amount 为发数。 | id, type, group, to, amount |
| 携行弹耗尽 | `onUnitCargoDepleted` | 0.2 s | 补给兵可送出的机枪弹耗尽。 | id, type, group |
| 进入掩体 | `onUnitCoverReached` | 0.2 s | 到达能遮挡来火的位置，x、y 为检测位置。 | id, type, group, x, y |
| 探身射击 | `onUnitPeekStarted` | 0.2 s | 开始探身，x、y 为目标位置。实际开火还需射界和弹药。 | id, type, group, x, y |
| 返程取弹 | `onUnitReturnStarted` | 0.2 s | 开始返回基地装填。 | id, type, group |
| 装填完成 | `onUnitRestocked` | 0.2 s | 在己方基地完成装填。 | id, type, group |
| 抵达目标 | `onUnitArrived` | 0.2 s | 进入 moveTo 目标 18 或 advance 目标 65 范围，x、y 为命令坐标。 | id, type, group, x, y |
| 移动受阻 | `onUnitMovementBlocked` | 0.2 s | 距移动目标尚远且连续 2 秒位移不超过 6，排除返程与隐蔽等待。 | id, type, group, x, y |

### 己方兵团 · Group (8)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 兵团成立 | `onGroupCreated` | 0.4 s | 第一次观察到该组。 | group, size, gunners, lowAmmo, ratio |
| 成员加入 | `onGroupMemberJoined` | 0.4 s | 含组建时的初始成员，每人一条。 | group, size, gunners, lowAmmo, ratio, id |
| 成员离队 | `onGroupMemberLeft` | 0.4 s | dead 表示该成员是否阵亡。解散整组不产生逐人通知。 | group, size, gunners, lowAmmo, ratio, id, dead |
| 集结就绪 | `onGroupRallied` | 0.4 s | 集结比例从未达标变为达标，x、y 为兵团中心。 | group, size, gunners, lowAmmo, ratio, x, y |
| 兵团战损 | `onGroupLossThresholdReached` | 0.4 s | 达到战损线后重新累计，lost 为本次累计阵亡人数。 | group, size, gunners, lowAmmo, ratio, lost |
| 兵团缺弹 | `onGroupAmmoLow` | 0.4 s | 缺弹比例严格超过警戒线，恢复前不重复触发。 | group, size, gunners, lowAmmo, ratio |
| 补给恢复 | `onGroupAmmoRecovered` | 0.4 s | 缺弹比例回落到恢复线或以下且仍有成员。 | group, size, gunners, lowAmmo, ratio |
| 兵团覆灭 | `onGroupWipedOut` | 0.4 s | 最后一批成员全部阵亡。调离或主动解散不算。 | group, size, gunners, lowAmmo, ratio |

### 基地 · Base (5)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 基地告急 | `onBaseThreatDetected` | 0.6 s | 敌军进入己方基地 300 范围，首次从无到有。 | id, ally |
| 警戒解除 | `onBaseThreatCleared` | 0.6 s | 己方基地 300 范围内不再有可见敌兵。 | id, ally |
| 最后一座塔被毁 | `onBaseExposed` | 0.6 s | 本方失去最后一座塔。基地始终可以受击。 | id, ally |
| 基地受击 | `onBaseDamaged` | 0.6 s | 己方基地同一轮的命中次数与伤害总量。 | id, ally, count, damage |
| 基地危急 | `onBaseHealthLow` | 0.6 s | 己方基地耐久降至 30% 或以下。 | id, ally |

### 机枪塔 · Tower (8)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 机枪塔受击 | `onTowerDamaged` | 0.6 s | 仅己方塔，按塔和轮次汇总命中次数与伤害总量。 | id, ally, count, damage |
| 机枪塔装弹 | `onTowerReloadStarted` | 0.6 s | 弹匣耗尽，开始装弹。 | id, ally |
| 机枪塔就绪 | `onTowerReloaded` | 0.6 s | 装弹完成。 | id, ally |
| 机枪塔被毁 | `onTowerDestroyed` | 0.6 s | x、y 为被毁位置。可用 e.id 为己方塔重新选址。 | id, ally, x, y |
| 开始重建 | `onTowerRebuildStarted` | 0.6 s | 己方塔址已一次性扣款，workers 为现场施工人数。 | id, ally, x, y, workers |
| 重建暂停 | `onTowerRebuildPaused` | 0.6 s | 己方最后一名施工者离开或失去工作能力。保留 progress（0–1）。 | id, ally, x, y, progress |
| 继续重建 | `onTowerRebuildResumed` | 0.6 s | 己方工兵回到已付款的塔址继续施工。 | id, ally, x, y, workers, progress |
| 机枪塔重建完成 | `onTowerRebuilt` | 0.6 s | 己方或可见的敌方机枪塔以原编号重新服役，满耐久、满弹药。x、y 为重建位置。 | id, ally, x, y |

### 战场侦察 · Recon (6)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 区域侦察报告 | `onReconUpdated` | 0.6 s | 按路线汇总侦察兵、足迹覆盖、目标或低弹人数的变化。同轮同一路只报一次。 | lane, count, ids, structureIds, ammo, maxAmmo, lowAmmo, scouts, trailUntil, observedAt |
| 发现建筑 | `onReconStructureFound` | 0.6 s | 侦察兵或沿途视野发现敌方建筑。 | id, x, y, type, hp |
| 敌军集结 | `onReconClusterFormed` | 0.6 s | 同一路被侦察到的敌兵从不足 5 人增加到至少 5 人。 | lane, count, ids, structureIds, ammo, maxAmmo, lowAmmo, scouts, trailUntil, observedAt |
| 敌方缺弹 | `onReconAmmoLow` | 0.6 s | 发现弹量不超过 25% 的敌兵或机枪塔，或者目标弹量降到该值。 | id, x, y, type, ammo, maxAmmo |
| 沿途视野到期 | `onReconTrailExpired` | 0.6 s | 该路最后一段足迹到期，仍可能有其他视野来源。 | lane, count, ids, structureIds, ammo, maxAmmo, lowAmmo, scouts, trailUntil, observedAt |
| 侦察兵阵亡 | `onReconScoutLost` | 0.6 s | 己方侦察兵阵亡及最后位置。 | id, x, y |

### 敌情 · Enemy (4)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 发现敌军 | `onEnemySpotted` | 0.8 s | 首次看见或情报过期后再次看见。 | id, x, y, type |
| 敌军失联 | `onEnemyLost` | 0.8 s | 退出可见名单，位置为最后一次观测值，不能据此断定阵亡。 | id, x, y, type |
| 重新发现 | `onEnemyRediscovered` | 0.8 s | 情报有效期内恢复视野。 | id, x, y, type |
| 敌情过期 | `onEnemyIntelExpired` | 0.8 s | 距最后观测超过 12 秒且仍不可见。 | id, x, y, type |

### 监视区域 · Area (4)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 敌军进入 | `onAreaEntered` | 0.8 s | ids 为新进入或首次看见的敌兵。 | name, x, y, radius, threshold, count, ids |
| 区域敌情变化 | `onAreaExited` | 0.8 s | ids 为确认离开的敌兵，lost 为失联或消失的敌兵。 | name, x, y, radius, threshold, count, ids, lost |
| 敌军集结 | `onAreaClusterFormed` | 0.8 s | 可见人数升至阈值或以上。ids 为当时区域内所有可见敌兵。 | name, x, y, radius, threshold, count, ids |
| 敌军分散 | `onAreaClusterDispersed` | 0.8 s | 可见人数从达标降至阈值以下。ids 为仍可见的区域内敌兵。 | name, x, y, radius, threshold, count, ids |

### 据点 · Post (3)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 开始占领 | `onPostCaptureStarted` | 0.8 s | capturer 为开始占领的一方。 | lane, x, y, owner, capturer, progress |
| 占领中断 | `onPostCaptureInterrupted` | 0.8 s | capturer 为被打断的一方。 | lane, x, y, owner, capturer, progress |
| 据点易手 | `onPostOwnerChanged` | 0.8 s | previous 为原归属，owner 为新归属。 | lane, x, y, owner, capturer, progress, previous |

### 定时任务 · Timer (1)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 定时调度 | `onTimerFired` | 立即 | 任务到期立即派发，name 区分任务。 | name |

### 自定义信号 · Signal (1)

| 事件 | 回调名 | 延时 | 触发条件 | 专属字段 |
|---|---|---|---|---|
| 指挥信号 | `onSignalReceived` | 0.2 s | 由 emit 发出。target 为收件对象，name 为自定义信号名，data 为载荷，省略时为 null。可指定更长延时。 | target, name, data |

## 后续补充清单

增加事件前，先查下表是否已有等价通知。记录观察方、触发条件、恢复条件、响应延时、可见字段、失效规则，以及一局可以复现的例子。

| 拟增事件 | 观察方 | 触发与恢复条件 | 延时 | 字段 | 取消条件 | 验证场景 |
|---|---|---|---|---|---|---|
|　|　|　|　|　|　|　|
