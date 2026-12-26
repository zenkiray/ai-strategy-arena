# 更新日志 · Changelog

[AI 弈场 · AI Strategy Arena](README.md)

## v5.1.5 · 2026-12-26

**中文**

- 司令部从开局就能看到本方累计阵亡、分兵种阵亡、最近 10 秒各路阵亡和实际增援。模型和脚本共享战损数据，阵亡按实际位置归类。
- 模型收到兵团累计阵亡数，近期有伤亡时会收到评估进攻收益的提示。是否继续进攻由司令决定。

**English**

- Model and script commanders see cumulative friendly deaths by type, plus deaths by location and reinforcements over the last 10 seconds, starting with the opening moments.
- Models also receive group loss counts and a reminder to weigh recent losses against gains. Commanders decide whether to keep attacking.

## v5.1.4 · 2026-12-26

**中文**

- 司令部按工地显示机枪塔和兵工厂的进度、指派与在岗工兵、预计剩余时间。停工时标出原因、时长，并在有可用工兵时提供可选复工指令。
- 保留工厂续建坐标的完整精度。中英文 README 分开显示，各自配上对应语言的游戏截图。

**English**

- Commanders see progress, assigned and active engineers, time estimates and reasons for stalled projects. When an engineer is available, a paused project offers a resume order.
- Factory coordinates retain full precision for resuming work. Separate Chinese and English READMEs include localized game screenshots.

## v5.1.3 · 2026-12-26

**中文**

- 精简在线模型提示词和战况数据，保留全部可见单位、指令和自定义记忆。增加最近 10、30、60 秒的资金、据点、基地耐久、增援和战损变化。
- 提供可选的机枪塔和兵工厂建造指令，按己方视野检查位置。回执保留坐标，区分缺少可用工兵、位置不合法和建筑达到上限。

**English**

- Shorter model prompts and snapshots keep every visible unit, command and custom memory. Trends cover 10, 30 and 60 seconds of funds, posts, base HP, reinforcements and losses.
- Optional tower and factory orders use placement checks within friendly vision. Receipts keep coordinates and distinguish missing engineers, invalid sites and building caps.

## v5.1.2 · 2026-12-26

**中文**

- 精简 JSON 战报，按时间对照双方司令指令、触发事件、执行结果和关键战况。合并连续受击与战损，保留经济、兵种和模型用量统计。
- 司令部周期复核附带资金、收入、人口和队列快照。在线模型可直接看到当前各兵种的可入队数量。

**English**

- Compact JSON reports align orders, triggers and outcomes with battlefield events. They group base hits and troop changes while preserving economy, unit and model usage totals.
- Command reviews include cash, income, population and queue data. Live models receive per-type training capacity based on current funds and available slots.

## v5.1.1 · 2026-12-26

**中文**

- 双方可独立选择关闭深度思考的接口参数，也可填写额外 JSON 请求参数。连接测试、战前部署和实战使用同一配置。

**English**

- Each side can disable thinking with a provider preset and add JSON request parameters for connection tests, deployment and combat.

## v5.1.0 · 2026-12-26

**中文**

- 双方可独立选择脚本或兼容 OpenAI 的模型，支持战术提示词、战前部署、异步指挥和故障恢复。
- 新增持续生产计划，支持多路兵种配比、资金预留、数量和时间限制。观战与战报展示模型用量。

**English**

- Choose a script or an OpenAI-compatible model per side with optional tactics, pre-match deployment, concurrent decisions and recovery.
- Schedule recurring production across lanes with reserves, count and duration limits. View model usage during play and in reports.

## v5.0.0 · 2026-12-26

**中文**

- 策略 API v7 统一使用 decide(context) 返回命令列表。赛前配置、开局、战斗和结束共用一个入口。旧策略需要重写。
- 普通事件合并，紧急决策可并行。逐条检查过期指令与依赖，加入自定义记忆、执行回执和决策历史。
- 回放按实际生效帧还原命令。更新内置策略、编程规则、AI 提示词和双语机制手册。

**English**

- Strategy API v7 uses decide(context) and command arrays for setup, deployment, combat and end of match. Older scripts require rewriting.
- Routine events are batched. Urgent decisions can overlap. Commands have independent version checks, dependencies, memory, receipts and history.
- Replay applies committed orders at their original ticks. Updated templates, AI prompts, API reference and both manuals.

## v4.0.0 · 2026-12-25

**中文**

- 新增侦察兵。默认每路 1 名或 2 名，独立探索与避战，可由策略接管。沿途保留半径 80、持续 10 秒的共享视野。侦察兵不占领或争夺据点。
- 策略 API v6 提供分路侦察报告、目标事件和侦察迂回示例。敌方建筑需要侦察，失联后仅保留历史情报。旧策略需检查目标是否可见。

**English**

- Scouts explore independently, evade threats and accept direct orders. One or two per lane by default. Trails grant shared sight within 80 for 10 seconds. Scouts cannot capture or contest posts.
- API v6 adds lane reports, target events and a Scout and flank example. Enemy structures require sight. Check visibility before using old strategies. Lost contacts retain only the last observation.

## v3.5.1 · 2026-12-25

**中文**

- 司令部指令栏按可用高度调整行距，双方各 20 条指令可同时显示。横屏全图为两侧列表留出空间，竖屏和超矮屏可点击标题展开。

**English**

- HQ panels now fit all 20 orders per side without scrolling. The landscape map leaves space for both lists. Tap the heading to expand on portrait or very short screens.

## v3.5.0 · 2026-12-25

**中文**

- 观战画面两侧新增司令部指令栏，各保留最近 20 条调令、目标与策略标注。时间按对局时分秒显示，新指令从顶部进入。暂停和回放时跟随画面，单方视野只展示己方指令。

**English**

- Added HQ order panels on both sides of the battlefield. Each keeps the latest 20 orders, goals and notes with elapsed HH:MM:SS timestamps, newest first. Both follow pause and replay. Team vision hides opposing orders.

## v3.4.0 · 2026-12-25

**中文**

- 新增可攻击的兵工厂，每方最多 3 座。工兵付费施工、协作加速、到场即拆。每座投产后提高基础队列产速，厂全毁后恢复基础速度，保留订单进度。
- 三厂连续满产时，各兵种和混编队列的长期花费等于全占三据点的总收入。开局 4 座机枪塔，工兵可增建至 6 座。新增工业扩张示例、战报建厂费用和建筑状态 API。

**English**

- Build up to three attackable field factories. Engineers share construction and can dismantle on arrival. Losing all factories restores base speed while preserving prepaid work.
- With three factories, continuous training of any mix costs the full three-post income. Engineers can expand four opening towers to six. Added Industrial expansion, building observations and separate investment totals in reports.

## v3.3.0 · 2026-12-25

**中文**

- 新增 getCommandState()，司令可轮询单兵、兵团、基地、经济和可见敌情，结合历史趋势自行制定协防与出击条件。沿用现有事件和周期调度。
- 新增 assistGroup 和 cancelAssist，支持限时、限人数的跨兵团增援。更新分组作战、司令部应变示例、英文策略规范及 AI 导出提示词。

**English**

- Poll getCommandState() for soldiers, groups, defense, production and visible threats. Combine current observations with trends using existing events and timers.
- Use assistGroup and cancelAssist for temporary relief with a deadline and a headcount. Updated group and command examples, API reference and AI export guidance.

## v3.2.0 · 2026-12-25

**中文**

- 自动返程的机枪兵可以沿途接弹，补到 24 发即恢复作战。补给兵优先照顾空弹士兵，分配送弹目标时避免重复派遣。机枪兵会根据距离、行进方向、库存和受击情况选择补给兵。
- resupply 改为智能补给，新增 returnToBase 强制回基地装填。补给指令独立于作战任务，完成后恢复最新任务。沿用策略 API v5 和本地策略库。

**English**

- Gunners can receive ammo on the way home and resume combat at 24 rounds. Suppliers prioritize empty weapons and coordinate destinations. Gunners consider distance, direction of travel, stock and recent hits when choosing a supplier.
- resupply now requests smart replenishment. Use returnToBase for a mandatory depot trip. Logistics commands preserve the latest combat mission. API v5 and the local strategy library remain in use.

## v3.1.2 · 2026-12-25

**中文**

- 机枪塔单发伤害由 6 提高到 8，每轮由 6 发增加到 8 发，射程由 202 增至 220。弹匣从 36 发扩至 120 发，打空后停火 4 秒自动装弹。每轮间隔仍为 0.6 秒。初始塔与重建塔使用相同参数。

**English**

- Machine gun towers now fire eight rounds per burst for 8 damage each, with range increased from 202 to 220. Magazines hold 120 rounds and reload automatically in 4 seconds. The burst interval stays at 0.6 seconds. Rebuilt towers use the same weapon.

## v3.1.1 · 2026-12-25

**中文**

- 标准局机枪塔耐久由 390 提升至 1440，大规模局由 650 提升至 2400，分别为机枪兵的 9 倍和 15 倍。重建塔同样生效。基地耐久、武器火力、施工时间和费用保持不变。

**English**

- Tower HP increases from 390 to 1,440 in standard matches and from 650 to 2,400 in large matches, including rebuilt towers. Bases, weapon damage, firing rates, construction time and costs are unchanged.

## v3.1.0 · 2026-12-25

**中文**

- 基地从开局即可受击，摧毁敌方基地即获胜。标准局基地和机枪塔耐久分别提高到 3150 和 390，大规模局提高到 5250 和 650。
- 每方最多四座机枪塔。策略可在开局布塔，工兵可在塔被毁后自动换址或按坐标重建。塔身和旋转枪管须避开掩体，射线仍受掩体阻挡。悬停基地可查看布塔范围，战报显示重建坐标。

**English**

- Bases are vulnerable from the start. Destroy the enemy base to win. Base and tower HP rise to 3,150 and 390 in standard matches and 5,250 and 650 in large matches.
- Place up to four towers per side at the opening. Engineers can relocate a lost tower automatically or rebuild at specified coordinates. Tower footprints and rotating barrels must clear cover, which still blocks fire. Hover over a base to see placement limits. Reports show rebuild coordinates.

## v3.0.0 · 2026-12-25

**中文**

- 策略 API v5 统一使用英文标识符和英文规范。切换游戏语言不会改变策略示例、事件接口、复制给 AI 的提示词或下载的 API。玩家界面和机制手册仍为双语。
- 自定义兵团名、定时任务名、信号及数据、指挥目标、阶段和战报标注可用中文，按原文匹配。新策略库独立存储，旧库保留在本地。移除 league、repair 和旧维修预警，使用 unitLimit、rebuild 和 onCommandRebuildPressure。

**English**

- Strategy API v5 standardizes English identifiers and documentation. Both UI languages share identical examples, events, AI prompts and API downloads. The game interface and player manual remain bilingual.
- Group names, timers, signals, payloads, command goals, phase labels and notes retain the original text, including Chinese. The new library is separate from prior local data. Use unitLimit, rebuild and onCommandRebuildPressure in place of league, repair and the old repair alert.

## v2.0.1 · 2026-12-25

**中文**

- 策略编辑器和对战准备会提示 after、at 可能反复续约的任务和调用行号，不阻止参赛。中英文策略指南与 AI 提示词补充周期任务、事件链和兵工厂补员规则。
- 定时任务被拦截时，对战与战报显示任务名、调用行号和具体原因。保留单链 12 层、64 个后续事件的限制。every 仍按周期独立触发。

**English**

- Strategy checks in the editor and match setup now flag potential after and at self-renewal by task and line without blocking play. Both guides and AI prompts cover recurring timers and factory callbacks.
- Live notices and reports identify blocked timers, call sites and the specific limit reached. Each chain still allows 12 levels and 64 children. Each every firing still starts its own chain.

## v2.0.0 · 2026-12-25

**中文**

- 据点决定能否持续满产。常规、加速补给、快速动员每秒基础收入分别为 9、11、12，每个据点分别增加 7、7、9。观战显示每秒收入，战报单列据点收益。
- 基地和机枪塔取消维修。工兵可按 rebuild 命令反复重建被毁的己方机枪塔。每次开工花费 150，单人需 30 秒，多人协作加速。四塔同时失守后基地永久暴露。
- 策略 API v4 沿用原策略库。economy、quote(type).costPerSecond 和 onMatchIncomeChanged 公开满产收支与据点变化。新增 myTowerSites、施工事件及司令部重建预警。旧 repair 调用不再生效，请改用 rebuild。更新中英文策略指南和工兵示例。

**English**

- One captured post sustains full production. Standard, boosted and rapid maps pay 9, 11 and 12 per second plus 7, 7 and 9 per post respectively. Spectators see live rates and reports itemize post earnings.
- Repairs are disabled. Use rebuild to replace a destroyed friendly tower repeatedly. Each project costs 150 and takes 30 seconds with one engineer. Workers share the load. Once all four towers are down, the base stays exposed.
- Strategy API v4 retains the strategy library. Read economy, quote(type).costPerSecond and onMatchIncomeChanged to manage resources. Added myTowerSites, construction events and a command alert for enemy rebuilds. Migrate inactive repair calls to rebuild. Updated both language guides and the engineer example.

## v1.1.0 · 2026-12-25

**中文**

- 对战准备统一设置每方 120 或 200 人，沿用双方策略。开局配兵公式和事件函数可读取 unitLimit，旧版规模声明不再限制参赛。
- 所有策略均可自行配备和增援工兵。每方一座兵工厂，最多预付 4 单并依次训练。支持取消、退款和 5 种兵工厂事件。战报加入取消笔数和退款金额。
- 基础收入改为每秒 6，加速补给为 7，每处据点另加 1。机枪兵、补给兵、工兵分别花费 11、16、24，常规训练时间保持 0.8、1.2、1.6 秒。
- 机枪兵与机枪塔交替播放三种枪声，随观战位置调整音色、响度和声像。

**English**

- Set 120 or 200 units per side in match setup without replacing strategies. Opening formulas and handlers can read unitLimit. Legacy size declarations no longer restrict play.
- All strategies can recruit engineers. Each side has one factory with four prepaid orders trained sequentially, cancellations, refunds and five events. Reports include cancellations and refunds.
- Income is 6 per second, 7 on boosted maps, plus 1 per post. Gunners, suppliers and engineers cost 11, 16 and 24. Standard training still takes 0.8, 1.2 and 1.6 seconds.
- Gunners and towers alternate three gunshot samples with tone, gain and stereo position adjusted for the camera.

## v1.0.1 · 2026-12-25

**中文**

- 修复小屏横向观战时，较长的英文地图规则遮挡版本按钮的问题。

**English**

- Fixed long map rule names covering the version button on narrow landscape screens.

## v1.0.0 · 2026-12-25

**中文**

- 点击左上角版本号即可查看更新日志。下载单文件游戏后也能离线阅读。
- 对战结算、HTML 战报、JSON 明细和换边测试结果加入游戏版本，便于复盘时核对规则。
- 策略指南、机制手册和 AI 提示词分别标明游戏版本和策略 API 版本。本次仍使用 API v3，已有 v3 策略可直接参赛。
- 新增发布检查，游戏代码变更时检查版本号、中英文更新内容及历史记录。

**English**

- Click the version in the upper left to read the changelog, including in the offline game.
- Match results, HTML and JSON reports and side-swap tests now identify the game version used for the match.
- Strategy guides, mechanics manuals and AI prompts distinguish the game version from the strategy API. Existing API v3 strategies still work.
- Added release checks for version numbers, bilingual changes and preserved history when game code changes.

## 版本编号启用前 · Before versioning

### [`9ea7380`](https://github.com/zenkiray/ai-strategy-arena/commit/9ea7380) · 2026-12-25

**中文**

- 新增 15 种司令部事件。策略可定期复核战场、读取战线趋势、设置限时目标，并在目标失败时调整命令。
- 新增「司令部应变」模板。改进分组作战等模板在全军覆灭、攻势停滞时的补员和转向逻辑。

**English**

- Added 15 command events, periodic battlefield reviews, front trends and timed objectives with failure callbacks.
- Added the Adaptive command template and improved how presets rebuild after a wipeout or redirect a stalled push.

### [`423613a`](https://github.com/zenkiray/ai-strategy-arena/commit/423613a) · 2026-12-25

**中文**

- 新增携带手枪的工兵。多名工兵可共同维修尚未被摧毁的机枪塔和基地，按实际修复量扣费。
- 中英文战报增加经济利用率，区分开局配兵、增援和维修支出。

**English**

- Added engineers with pistols. Engineers can repair surviving towers and bases together. Repairs cost credits per hit point restored.
- Bilingual reports now show budget utilization and separate opening deployment, reinforcements and repairs.

### [`43dd2c8`](https://github.com/zenkiray/ai-strategy-arena/commit/43dd2c8) · 2026-12-25

**中文**

- 指定仓库所有者审核代码，自动检查主分支和合并请求的构建、测试及生成文件。

**English**

- Assigned repository owner reviews and automated build, test and generated file checks for main and pull requests.

### [`42b117c`](https://github.com/zenkiray/ai-strategy-arena/commit/42b117c) · 2026-12-25

**中文**

- 首次发布双语实时战略游戏《指令前线》。支持上传和保存双方策略、随机地图、标准与大规模战场、回放和战报导出。
- 开放事件驱动策略 API v3，提供中英文编程指南、机制手册和可直接上传的策略示例。

**English**

- Launched Command Front in Chinese and English with local strategy libraries, random maps, two army sizes, replays and report exports.
- Introduced event-driven strategy API v3 with bilingual programming guides, mechanics manuals and ready-to-upload examples.
