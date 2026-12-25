# AI 弈场 · AI Strategy Arena · 编程规则

游戏 v2.0.1 · 策略 API v4

用浏览器打开 [index.html](index.html)，在右上角点「编程规则」。点击计时器下方的规则名称可查看当前地图的胜负条件。

策略 API v4。只支持事件脚本。顶层只写 muster 和具名函数。用 function onMatchStarted() 安排开局，按需定义响应函数。禁止顶层执行指令和旧入口 decide。双方每 0.2 秒读取同一时刻各自可见的战况，仅派发已到期的事件。

要请 AI 编写策略，在「编程规则」中点「复制给 AI」或「导出 Markdown」。内容按当前规模和种子生成，不包含玩家上传的源码。下载 AI 提供的 .js 文件后即可上传。若 AI 仅返回纯源码，请自行保存为 UTF-8 编码的 .js 文件。

## 试玩与上传

### 01　准备对战

点击「准备对战」，填写双方阵营名。首次试玩可在两侧各点「编辑」，将两份示例分别保存到策略库。也可以下载模板，再上传修改后的文件。

### 02　批量上传

在「策略库」或任一阵营下选择多份 UTF-8 编码的 .js 或 .txt 文件，每份最多 128 KiB。通过校验的代码会加入双方共享的策略库。默认以文件名命名，可以重命名。

### 03　选择策略

双方各选一份同规模策略，可使用同一策略。点「开始对战」实时模拟，无时间上限。遇到脚本错误会暂停并返回准备界面。按提示的阵营和行号修正错误，再另存为新策略。

### 04　观战与复盘

随机地图包含 10–18 块镜像掩体，部分路线需要绕行。点种子预览地形，输入相同种子可复现。0729 保留 8 块掩体的示例地图。正计时，空格暂停或继续。悬停士兵或兵团标签查看决策，点选固定，按 Esc 取消。手动结束为未决。点击右上角喇叭或按 M 切换静音，鼠标悬停或轻触喇叭可调节音量。RTS 可滚轮或双指缩放，放大后拖动平移，点百分比恢复全图。结束后可回放，导出 HTML 战报和 JSON 数据。同图再战默认重抽行为种子。点击地图种子可设置行为种子，留空自动，0 关闭个体差异。复现实战时请使用战报中的两个种子和原阵营顺序、原策略。

### 本地双人对战

阵营名、策略源码和选择保存在当前浏览器。移到其他位置、换浏览器或清理数据前，请在策略库导出备份。备份含源码，战报需要单独导出。

## 指令前线 · RTS · 指令前线

摧毁敌方基地是唯一胜利条件。对战不限时，计时从零开始。只有双方基地同帧被摧毁才判平局。标准局双方各有 1500 资金和 120 人上限。默认每路 36 名机枪兵、4 名补给兵，余下 120 资金用于增援。

```js
// 开局分路，据点易手时决定是否总攻。
function onMatchStarted() {
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("总攻", 38);
}
function onPostOwnerChanged(e) {
  if (posts >= 2) attack(ALL, BASE);
}
function onBaseThreatDetected() {
  priority(90, 4);
  defend(GUNNER, ENEMY, MID);
}
function onTimerFired(e) {
  if (!enemyNearBase) attack(ALL, BASE);
}
function onUnitDied(e) {
  if (deployReady) deploy(e.type, MID);
}
function onUnitDeployed(e) {
  attack(e.id, posts >= 2 ? BASE : MID);
}
```

可调动整路部队，也可逐人下令。每方人数上限由对战设置决定。

示例文件　[两翼压制](examples/rts-vector.js)　[三线布防](examples/rts-ember.js)　[掩体推进](examples/rts-cover.js)　[态势增援](examples/rts-awareness.js)　[分组作战](examples/rts-groups.js)　[基础调度](examples/rts-commander.js)　[满编攻城](examples/rts-siege.js)　[工兵与生产](examples/rts-engineer.js)

### 事件 API v4 · 73 个系统事件与自定义信号

- `function onMatchStarted() { attack(ALL, MID); }`　按 on + 对象 + 事件命名，大小写敏感。只声明需要的回调，每个接受 0 或 1 个参数。不要手动调用事件函数。辅助函数用其他名称，自定义行为用 emit 发送。
- `每条事件共有字段`　kind: string, domain: string, time: number, deliveredAt: number, chainId: number, depth: number。kind 是完整函数名，domain 是类别，如 Unit。time 为检测秒数，deliveredAt 为派发秒数，与全局 time 相同。chainId 为本方决策链编号，depth 从 0 开始。下表仅列专属字段。
- `读取时机`　e 是事件发生时的只读记录。每 0.2 秒刷新一次快照。先处理已到期通知和信号，同轮按入队顺序执行，再处理定时任务。延时自检测轮次起算。决策轮内共享 memory，命令在全部回调完成后执行。
- `对象有效性`　收到事件时士兵可能已阵亡、敌军已失联或兵团已改变。先用 byId(e.id)、group(e.group)、scanArea 或当前快照复核。id 是数字，type 为兵种，group 为空字符串表示未入组。
- `兵团字段`　size 为当前组员数，gunners 为其中机枪兵数，lowAmmo 为余弹不超过 24 的机枪兵数。ratio 等于 lowAmmo / gunners，没有机枪兵时为 0。
- `建筑与据点`　建筑 ally 为真表示己方。owner、previous、capturer 用 1、0、−1 表示己方、无、敌方。progress 为 0–1 的占领进度。
- `结束与取消`　解散兵团会使待派发的该组事件失效。缺弹与恢复告警送达前会复核状态。删除或重设监视区后旧通知失效。对局结束清空排队事件和定时器，onMatchEnded 可用 note 记入战报，指令不再执行。

### 对局事件 · Match · 5 项

- `onMatchStarted(e)`　开局部署 · 立即。第 0 秒执行一次。开局士兵已在 myUnits 中，不另发增援事件。 无额外字段。
- `onMatchPhaseChanged(e)`　阶段变化 · 0.2 秒。本方 phase 实际改变，name 为新阶段。 字段 name: string。
- `onMatchIncomeChanged(e)`　收入变化 · 0.2 秒。本方每秒总收入改变时触发一次。previous 和 income 为变化前后的收入，posts 为现有据点数，canSustain 表示可持续满产。 字段 previous: number, income: number, posts: number, canSustain: boolean。
- `onMatchFundsReached(e)`　资金达标 · 0.2 秒。watchFunds 生效后首次达标或从线下回升。funds 为检测时余额。 字段 funds: number。
- `onMatchEnded(e)`　对局结束 · 立即。基地被摧毁后执行一次。result 为 1 胜、0 平、−1 负。手动停止不触发。 字段 result: number。

### 兵工厂事件 · Factory · 5 项

- `onFactoryQueued(e)`　订单受理 · 0.2 秒。已扣款并预留名额。position 为接单时的位置，从 1 开始。 字段 orderId: number, type: string, lane: string, cost: number, buildTime: number, position: number。
- `onFactoryStarted(e)`　开始训练 · 0.2 秒。订单成为队首。buildTime 为本图实际训练秒数。 字段 orderId: number, type: string, lane: string, cost: number, buildTime: number。
- `onFactoryCompleted(e)`　训练完成 · 立即。新兵已入场。id 为单位编号，可立即调动。开局配兵不触发。 字段 orderId: number, type: string, lane: string, cost: number, buildTime: number, id: number。
- `onFactoryCancelled(e)`　取消订单 · 0.2 秒。成功取消本方订单。refund 为实际退款，active 表示取消前正在训练。 字段 orderId: number, type: string, lane: string, cost: number, buildTime: number, refund: number, active: boolean。
- `onFactoryReady(e)`　可开工 · 立即。空闲且有名额和最低兵价时首次触发，条件恢复后再次触发。 字段 funds: number, capacity: number。

### 司令部事件 · Command · 15 项

- `onCommandReview(e)`　战略复核 · 立即。按 interval 周期触发，首轮在一个周期后。window 为已有样本覆盖的秒数。 字段 interval: number, window: number。
- `onCommandStalemate(e)`　战局僵持 · 0.6 秒。据点未易手、无塔被毁且双方建筑合计耐久未出现足够的新低。 字段 seconds: number。
- `onCommandFrontStalled(e)`　战线受阻 · 0.6 秒。窗口内己方前沿推进不超过 advance 的四分之一，当前双方人数均达 minForce。 字段 lane: string, allies: number, enemies: number, progress: number。
- `onCommandBreakthrough(e)`　战线突破 · 0.6 秒。窗口内己方前沿推进达到 advance，当前人数达 minForce。 字段 lane: string, allies: number, enemies: number, progress: number。
- `onCommandAdvantageGained(e)`　取得优势 · 0.6 秒。可见敌军至少 minForce，战力比首次达到 advantage。 字段 ratio: number。
- `onCommandAdvantageLost(e)`　优势消失 · 0.6 秒。曾取得优势，仍有足够可见敌军且战力比回落至 1 或以下。失联不算。 字段 ratio: number。
- `onCommandArmyDepleted(e)`　全军覆灭 · 0.6 秒。己方士兵数降为零，queued 为在训人数。派发前已有新兵则取消。 字段 funds: number, queued: number。
- `onCommandFundsIdle(e)`　资金闲置 · 0.6 秒。余额达 idleFunds 且可出兵，连续 idleSeconds 秒没有新下单。 字段 funds: number, seconds: number。
- `onCommandAttritionHigh(e)`　高战损 · 0.6 秒。窗口阵亡人数占期初兵力与期间增援之和的比例达到 attrition。 字段 ratio: number, casualties: number, window: number。
- `onCommandSupplyCrisis(e)`　全军缺弹 · 0.6 秒。机枪兵缺弹比例达到 supply。 字段 ratio: number。
- `onCommandSiegeIneffective(e)`　攻城无效 · 0.6 秒。窗口内对敌建筑伤害达到 damage 或至少一半时间在围攻，但净耐久下降低于 damage。 字段 dealt: number, net: number, window: number。
- `onCommandRebuildPressure(e)`　敌方重建抵消 · 0.6 秒。窗口内对敌建筑伤害达到 damage，敌方重建恢复的塔耐久占伤害比例达到 rebuildRatio。 字段 dealt: number, net: number, window: number, enemyRebuiltHP: number。
- `onCommandDefenseWeak(e)`　防线薄弱 · 0.6 秒。同路至少 minForce 名可见敌兵距己方基地横向不超过 360，敌方战力超过己方的 advantage 倍。 字段 lane: string, allies: number, enemies: number。
- `onCommandOpportunity(e)`　局部优势 · 0.6 秒。本路己方人数达 minForce 且对可见敌军的战力比达到 advantage。无有效敌军火力时不推断安全。 字段 lane: string, allies: number, enemies: number, ratio: number。
- `onCommandStrategyFailed(e)`　战略目标未达成 · 0.6 秒。指定期限内从未达标。actual 是到期值。取消或替换目标会撤回未送达的通知。 字段 name: string, metric: string, lane: string, target: number, actual: number。

### 己方单兵事件 · Unit · 15 项

- `onUnitDeployed(e)`　增援抵达 · 0.2 秒。训练完成并入场，lane 为出生路线。 字段 id: number, type: string, group: string, lane: string。
- `onUnitDamaged(e)`　遭到攻击 · 0.2 秒。按士兵和决策轮合并命中。count 为命中次数，damage 为伤害总量。 字段 id: number, type: string, group: string, count: number, damage: number。
- `onUnitHealthLow(e)`　耐久告急 · 0.2 秒。耐久首次降至上限的 30% 或以下。 字段 id: number, type: string, group: string。
- `onUnitDied(e)`　单兵阵亡 · 0.2 秒。阵亡前最后已知的组名，byId(id) 可能已为空。 字段 id: number, type: string, group: string。
- `onUnitAmmoLow(e)`　余弹偏低 · 0.2 秒。射击后余弹降至一半，机枪 24 发、手枪 6 发。 字段 id: number, type: string, group: string。
- `onUnitAmmoDepleted(e)`　弹药耗尽 · 0.2 秒。自身武器打空。补给兵的手枪与携行弹药分开统计。 字段 id: number, type: string, group: string。
- `onUnitSupplyReceived(e)`　收到补给 · 0.2 秒。机枪兵获得弹药，from 为补给兵 ID，amount 为发数。 字段 id: number, type: string, group: string, from: number, amount: number。
- `onUnitSupplyDelivered(e)`　送弹完成 · 0.2 秒。补给兵完成一次交付，to 为机枪兵 ID，amount 为发数。 字段 id: number, type: string, group: string, to: number, amount: number。
- `onUnitCargoDepleted(e)`　携行弹耗尽 · 0.2 秒。补给兵可送出的机枪弹耗尽。 字段 id: number, type: string, group: string。
- `onUnitCoverReached(e)`　进入掩体 · 0.2 秒。到达能遮挡来火的位置，x、y 为检测位置。 字段 id: number, type: string, group: string, x: number, y: number。
- `onUnitPeekStarted(e)`　探身射击 · 0.2 秒。开始探身，x、y 为目标位置。实际开火还需射界和弹药。 字段 id: number, type: string, group: string, x: number, y: number。
- `onUnitReturnStarted(e)`　返程取弹 · 0.2 秒。开始返回基地装填。 字段 id: number, type: string, group: string。
- `onUnitRestocked(e)`　装填完成 · 0.2 秒。在己方基地完成装填。 字段 id: number, type: string, group: string。
- `onUnitArrived(e)`　抵达目标 · 0.2 秒。进入 moveTo 目标 18 或 advance 目标 65 范围，x、y 为命令坐标。 字段 id: number, type: string, group: string, x: number, y: number。
- `onUnitMovementBlocked(e)`　移动受阻 · 0.2 秒。距移动目标尚远且连续 2 秒位移不超过 6，排除返程与隐蔽等待。 字段 id: number, type: string, group: string, x: number, y: number。

### 己方兵团事件 · Group · 8 项

- `onGroupCreated(e)`　兵团成立 · 0.4 秒。第一次观察到该组。 字段 group: string, size: number, gunners: number, lowAmmo: number, ratio: number。
- `onGroupMemberJoined(e)`　成员加入 · 0.4 秒。含组建时的初始成员，每人一条。 字段 group: string, size: number, gunners: number, lowAmmo: number, ratio: number, id: number。
- `onGroupMemberLeft(e)`　成员离队 · 0.4 秒。dead 表示该成员是否阵亡。解散整组不产生逐人通知。 字段 group: string, size: number, gunners: number, lowAmmo: number, ratio: number, id: number, dead: boolean。
- `onGroupRallied(e)`　集结就绪 · 0.4 秒。集结比例从未达标变为达标，x、y 为兵团中心。 字段 group: string, size: number, gunners: number, lowAmmo: number, ratio: number, x: number, y: number。
- `onGroupLossThresholdReached(e)`　兵团战损 · 0.4 秒。达到战损线后重新累计，lost 为本次累计阵亡人数。 字段 group: string, size: number, gunners: number, lowAmmo: number, ratio: number, lost: number。
- `onGroupAmmoLow(e)`　兵团缺弹 · 0.4 秒。缺弹比例严格超过警戒线，恢复前不重复触发。 字段 group: string, size: number, gunners: number, lowAmmo: number, ratio: number。
- `onGroupAmmoRecovered(e)`　补给恢复 · 0.4 秒。缺弹比例回落到恢复线或以下且仍有成员。 字段 group: string, size: number, gunners: number, lowAmmo: number, ratio: number。
- `onGroupWipedOut(e)`　兵团覆灭 · 0.4 秒。最后一批成员全部阵亡。调离或主动解散不算。 字段 group: string, size: number, gunners: number, lowAmmo: number, ratio: number。

### 基地事件 · Base · 5 项

- `onBaseThreatDetected(e)`　基地告急 · 0.6 秒。敌军进入己方基地 300 范围，首次从无到有。 字段 id: number, ally: boolean。
- `onBaseThreatCleared(e)`　警戒解除 · 0.6 秒。己方基地 300 范围内不再有可见敌兵。 字段 id: number, ally: boolean。
- `onBaseExposed(e)`　基地失去防护 · 0.6 秒。任一方最后一座塔被毁，可以攻击该基地。 字段 id: number, ally: boolean。
- `onBaseDamaged(e)`　基地受击 · 0.6 秒。己方基地同一轮的命中次数与伤害总量。 字段 id: number, ally: boolean, count: number, damage: number。
- `onBaseHealthLow(e)`　基地危急 · 0.6 秒。己方基地耐久降至 30% 或以下。 字段 id: number, ally: boolean。

### 机枪塔事件 · Tower · 8 项

- `onTowerDamaged(e)`　机枪塔受击 · 0.6 秒。仅己方塔，按塔和轮次汇总命中次数与伤害总量。 字段 id: number, ally: boolean, count: number, damage: number。
- `onTowerReloadStarted(e)`　机枪塔装弹 · 0.6 秒。弹匣耗尽，开始装弹。 字段 id: number, ally: boolean。
- `onTowerReloaded(e)`　机枪塔就绪 · 0.6 秒。装弹完成。 字段 id: number, ally: boolean。
- `onTowerDestroyed(e)`　机枪塔被毁 · 0.6 秒。该塔从存活列表消失。可用 e.id 在己方原址重建。 字段 id: number, ally: boolean。
- `onTowerRebuildStarted(e)`　开始重建 · 0.6 秒。己方塔址已一次性扣款，workers 为现场施工人数。 字段 id: number, ally: boolean, workers: number。
- `onTowerRebuildPaused(e)`　重建暂停 · 0.6 秒。己方最后一名施工者离开或失去工作能力。保留 progress（0–1）。 字段 id: number, ally: boolean, progress: number。
- `onTowerRebuildResumed(e)`　继续重建 · 0.6 秒。己方工兵回到已付款的塔址继续施工。 字段 id: number, ally: boolean, workers: number, progress: number。
- `onTowerRebuilt(e)`　机枪塔重建完成 · 0.6 秒。任一方机枪塔以原编号重新服役，满耐久、满弹药。 字段 id: number, ally: boolean。

### 敌情事件 · Enemy · 4 项

- `onEnemySpotted(e)`　发现敌军 · 0.8 秒。首次看见或情报过期后再次看见。 字段 id: number, x: number, y: number, type: string。
- `onEnemyLost(e)`　敌军失联 · 0.8 秒。退出可见名单，位置为最后一次观测值，不能据此断定阵亡。 字段 id: number, x: number, y: number, type: string。
- `onEnemyRediscovered(e)`　重新发现 · 0.8 秒。情报有效期内恢复视野。 字段 id: number, x: number, y: number, type: string。
- `onEnemyIntelExpired(e)`　敌情过期 · 0.8 秒。距最后观测超过 12 秒且仍不可见。 字段 id: number, x: number, y: number, type: string。

### 监视区域事件 · Area · 4 项

- `onAreaEntered(e)`　敌军进入 · 0.8 秒。ids 为新进入或首次看见的敌兵。 字段 name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]。
- `onAreaExited(e)`　区域敌情变化 · 0.8 秒。ids 为确认离开的敌兵，lost 为失联或消失的敌兵。 字段 name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[], lost: number[]。
- `onAreaClusterFormed(e)`　敌军集结 · 0.8 秒。可见人数升至阈值或以上。ids 为当时区域内所有可见敌兵。 字段 name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]。
- `onAreaClusterDispersed(e)`　敌军分散 · 0.8 秒。可见人数从达标降至阈值以下。ids 为仍可见的区域内敌兵。 字段 name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]。

### 据点事件 · Post · 3 项

- `onPostCaptureStarted(e)`　开始占领 · 0.8 秒。capturer 为开始占领的一方。 字段 lane: string, x: number, y: number, owner: number, capturer: number, progress: number。
- `onPostCaptureInterrupted(e)`　占领中断 · 0.8 秒。capturer 为被打断的一方。 字段 lane: string, x: number, y: number, owner: number, capturer: number, progress: number。
- `onPostOwnerChanged(e)`　据点易手 · 0.8 秒。previous 为原归属，owner 为新归属。 字段 lane: string, x: number, y: number, owner: number, capturer: number, progress: number, previous: number。

### 定时任务事件 · Timer · 1 项

- `onTimerFired(e)`　定时调度 · 立即。任务到期立即派发，name 区分任务。 字段 name: string。

### 自定义信号事件 · Signal · 1 项

- `onSignalReceived(e)`　指挥信号 · 0.2 秒。由 emit 发出。target 为收件对象，name 为自定义信号名，data 为载荷，省略时为 null。可指定更长延时。 字段 target: string|number, name: string, data: data。

### 司令部 · 复核与告警

- `watchCommand({interval:5, window:15, stalemate:30})`　可省略，写了对应事件函数即启用。传入部分字段只更新这些阈值。以下为默认值和允许范围，时间单位秒。变更 interval 会从本轮重新计时。
- `interval`　默认 5，3–10，整数
- `window`　默认 15，3–60，整数
- `cooldown`　默认 15，3–120，整数
- `stalemate`　默认 30，5–300，整数
- `idleFunds`　默认 300，10–1000000，整数
- `idleSeconds`　默认 10，1–120，整数
- `advance`　默认 80，1–1440，整数
- `damage`　默认 20，1–10000，整数
- `minForce`　默认 5，1–200，整数
- `advantage`　默认 1.5，1.1–10，允许小数
- `attrition`　默认 0.35，0.01–1，允许小数
- `supply`　默认 0.5，0.01–1，允许小数
- `rebuildRatio`　默认 0.5，0.01–1，允许小数
- `复核与冷却`　每 interval 秒触发 onCommandReview，其他常规告警同轮检测、延迟 0.6 秒。持续条件按事件和路线分别冷却 cooldown 秒。优势取得与消失只在跨线时触发。全军覆灭与目标到期每 0.2 秒检查，不等复核。
- `触发标准`　minForce 为单侧最低人数，advantage 为战力倍数，advance 为推进距离，damage 为建筑耐久变化量。stalemate、idleSeconds 为持续秒数。attrition、supply、rebuildRatio 是 0–1 比例。战损、攻城、重建、战线事件要求完整 window。
- `getStrategicReport(30)`　返回最近整秒的只读报告。窗口为 1–60 的整数秒，省略取 window。time 为采样时刻，window 为实际跨度，开局可为 0。每次查询计 120 步。
- `units, enemyUnits, posts, funds`　当前己方人数、可见敌兵数、己方据点数、余额。economicUtilization 为累计支出 /（开局预算 + 新增收入），0–1。可下单且余额达 idleFunds 时，报告 idleFunds 为余额，否则为 0。idleSeconds 为满足条件且未下单的连续时长。
- `casualties, reinforcements, attrition, supplyPressure`　窗口内己方阵亡数、入场增援数、战损比例和当前机枪兵缺弹比例。没有机枪兵时缺弹比例为 0。ownRebuildCost 是窗口内本方重建支出。
- `damageDealt, damageReceived, structureDamage`　窗口内对可见士兵及公开建筑造成的实际伤害、己方承伤、对敌建筑伤害，扣除溢出。enemyTowerNetDamage 与 enemyBaseNetDamage 为敌塔和基地的净耐久下降，可为负。enemyRebuiltHP 为窗口内敌方完工机枪塔的总初始耐久，不揭示敌方资金。
- `stalemateSeconds, siegeSeconds`　据点归属变化、任一塔倒下或双方建筑总耐久比上次进展基准再下降 damage 时，僵持时长清零。围攻秒数按窗口内有可射击机枪兵在敌基地 260 范围内执行攻基地或定点打建筑的秒样本计。
- `fronts.TOP, fronts.MID, fronts.BOTTOM`　各路含 getFrontLine 字段及 allyPower、enemyPower、threats（接近己方基地的可见敌兵数）、progress 和 forceRatio。progress 正值表示己方向前，任一端没有己方士兵则为 null。报告和各路的 forceRatio 为己方战力除以可见敌方战力，分母为 0 时为 null，不能推断无人防守。
- `setCommandGoal("夺点", "POSTS", 2, 25)`　每方同时一个目标。名称 1–32 字，最后的期限为相对本轮 1–300 整秒。新目标替换旧目标。POSTS 是持有据点数 1–3，TOWERS 是新增拆塔数 1–4，DAMAGE 是对敌方全部建筑的净伤害 1–10000。达标即结束，过期未达标才触发 onCommandStrategyFailed。
- `setCommandGoal("突破", "ADVANCE", 90, 18, TOP)`　只有 ADVANCE 追加路线参数。目标是相对设定时该路己方最前位置推进 1–1440，原本无人则从首次出现计。各目标值均为正整数。cancelCommandGoal() 取消当前目标及其待发失败事件。不要每轮重设同一目标。

### 跨层信号与任务

- `watchGroup("先锋", 0.3, 0.1, 0.5, 0.8, 90)`　在 onMatchStarted 中设置。组名和缺弹线必填。其余依次为恢复线、战损比例、集结比例、集结半径。未配置采用示例数值，省略恢复线则为缺弹线的一半。比例 0–1，恢复线低于缺弹线。
- `兵团统计`　缺弹超过阈值只触发一次，降到恢复线后可再触发。战损按上次告警后阵亡人数除以阵亡加现员，调离不算战损。集结按进入兵团中心半径内的比例。解散即取消监听。
- `watchFunds(140)`　资金首次达到阈值触发 onMatchFundsReached，降到线下后才能再次触发。
- `emit(BASE, "求援", {team: e.group}, 0.4)`　目标为 BASE、ALL、组名或己方单位 ID。信号名限 1–32 字。数据可省略，支持标量和普通对象、数组，最多 512 存储单位、5 层。最后一项为延时秒数，默认及最少 0.2 秒。
- `function onSignalReceived(e) { if (e.name === "求援" && e.target === BASE && deployReady) deploy(SUPPLY, TOP); }`　所有自定义信号进入同一个 onSignalReceived，读取 e.target、e.name、e.data。按名称和目标分派，系统事件不可伪造。组已解散或收件士兵已阵亡时取消。
- `after("复查", 5), at("总攻", 60)`　分别为从现在起延时、指定未来的对局秒数。任务名 1–32 字。时间为非负秒数，不受对局时长限制，向上对齐到 0.2 秒，最早下一轮。
- `every("兵力", 10), cancel("复查")`　周期至少 1 秒。所有任务共用最多 32 个名称，同名替换，取消未执行任务。对局结束清空。
- `function onTimerFired(e) { if (e.name === "总攻") attack(ALL, BASE); }`　一律读取 e.name 区分任务。用 memory 存储额外参数。周期任务每次到期独立计入预算。
- `priority(90, 3)`　本次回调后续调令优先级改为 0–100 的整数，第二项可选，为优先权持续秒数，默认仅本轮。任务持续到被新指令取代。默认单兵 60、组 40、兵种和全军 20。移动、姿态、开火、掩护偏好、队形分别仲裁，同级优先采用较新的触发，触发时间相同则后写优先。
- `note("左翼补给完成")`　最多 96 字，加入导出战报。每方最多记录 1800 条关键决策，含链号和代码行。
- `周期任务与一次性延时`　after 和 at 继承当前链，等待不会重置深度。不要在 onTimerFired 中反复用 after 同名续约，开局 after("开工", 0.2) 每次续约会在 2.4 秒第 12 次回调时被拒绝。长期任务在 onMatchStarted 注册一次 every("开工", 1)，每次触发独立起链。在 onTimerFired(e) 用 e.name 区分任务。
- `持续补兵`　监听 onFactoryReady 处理兵工厂空闲，用 onFactoryCompleted 及时补队列。需要兜底时用 every，每次检查 deployReady、queue 和 funds。同轮重复请求只接受第一笔可执行的订单。预检只提示可能的自我续约，实际中止请核对战报 task、line、chain、depth。
- `防循环`　连续信号最长 30 秒，单链最多转发 12 层、64 个后续事件。同轮同链同目标同名信号只送一次。待处理事件最多 2048 个。超限中止并记录。每方每轮事件 API 调用最多 512 次。所有回调共享本轮运算和指令限制。

### 写给策略作者的速查表

- `常量，直接使用，不加引号`　GUNNER、SUPPLY、ENGINEER、FORT、BASE、ALL、TOP、MID、BOTTOM、ENEMY、AUTO、HOLD、RETURN_FIRE、LINE、COLUMN、WEDGE、SPREAD、BALANCED、ASSAULT、CAUTIOUS、MANUAL、PREFER、OFF。组名、阶段名、信号名和任务名用引号。地图左右镜像，建议从 home 和 enemyBase 推导方向。
- `读写边界`　全局数据都是快照。仅 memory、自己创建的对象和数组可写。不要直接修改 myUnits、group() 的返回值或事件参数。未赋值字段先用 ?? 给默认值，byId 可能返回 null。
- `API 调用`　位置参数按顺序传入，示例里的中文占位符要替换。命令没有可供决策的成功返回值。新兵入场用 onUnitDeployed 接管，开局士兵由 onMatchStarted 统一指挥。
- `预算分配`　一轮可能收到数百条受击或阵亡事件。单兵回调只记计数和 ID，按组或定时做一次全局分析。不要为每个士兵重复遍历所有人或重复查路径。地形查询 findCover 每次 3000 步，findSafePath 每次 22000 步另计地图成本。
- `调用限制`　每个函数最多 256 个局部槽位，单次调用最多 32 个实参，语法树最多 36000 个节点、深度 90。没有浏览器、文件、网络、Date 或原生计时器。数组不支持 map、filter、sort、forEach，遍历用 for 或 for of。
- `常见错误`　不要使用旧入口、每帧回调、可选链或箭头函数。不要在同一作用域重复定义名称，避免使用 time、funds、side 等已有名称作为参数或局部变量。数值为 0 时也要保留，给缺失值设置默认值可用 ??。

### 战场态势 · 只读快照

- `视野与坐标`　只统计本方单位、可见敌兵和公开建筑。未侦察不代表安全。圆形区域中心 x 范围 0–1440、y 范围 0–810，半径 r 大于 0 且不超过 1800。
- `scanArea(x, y, r)`　返回圆内的 allies、enemies、myTowers、enemyTowers 四个单位数组，均不含基地。
- `getForceRatio(x, y, r)`　只统计士兵。allies 和 enemies 为人数，allyPower 和 enemyPower 为各兵估计秒伤乘剩余生命比例后求和。ratio 为己方除以敌方，敌方战力为零时返回 null。
- `getFrontLine(lane)`　按士兵当前位置划分上、中、下三路，分界 y 为 293.5 和 516.5。返回 lane、y、两军人数 allies 和 enemies、双方最前方的横坐标 allyX 和 enemyX、中点 x 和纵深间距 gap。负值表示交错，缺失值为 null。省略参数返回三路数组。
- `getBattleHistory(seconds)`　每秒采样，默认取最近 30 秒，可选 0–30。由旧到新返回 time、units、enemyUnits、lowAmmo、cargo、funds、posts、enemyPosts、baseHP、enemyBaseHP、towers、enemyTowers 和 fronts 三路快照。敌兵数仅含当时所见。
- `predictPosition(unitOrId, seconds)`　预测未来 0–5 秒，返回 x、y、age（情报秒龄）、visible。用最后已知速度从观测时刻直线推算，遇障或边界停止。仅可查己方、可见敌兵和最近 12 秒内的失联记录，否则返回 null。
- `网格格式`　三种图共用 x0=95、y0=105、step=50、cols=26、rows=13。values[j][i] 对应 (x0+i*step, y0+j*step)，障碍格为 null。每轮首次查询计算，同轮复用。
- `getThreatMap()`　可见敌兵和公开敌塔在各点的预计每秒火力，计入射程、掩体、单轮余弹和射速。停火、装弹、已知返程和空弹不计，忽略短时射击间隔。
- `getControlMap()`　双方预计火力之差除以总和。+1 仅我方覆盖，−1 仅敌方覆盖，0 为火力相同或都未覆盖。
- `getSupplyMap()`　各点可用己方补给来源数。48 范围内未返程、有弹且无遮挡的补给兵各算一个，距基地中心 96 内另加一个。
- `findSafePath(from, to, bias)`　起终点均为含 x、y 的对象。权重 0–10，默认 1，越高越倾向避开已知火力。返回不含起点、含修正终点的路径点数组，无路返回空数组。每次消耗 22000 步，另计威胁图。不会自动行军，建议先检查长度，再用 advance 逐段下令。
- `watchArea("中路", 720, 405, 180, 5)`　从下一轮起监听，最多同时 16 个区域，名称 1–32 字。末项为可见敌军人数阈值 1–200，默认 5。用 watchArea("中路") 解除。更改参数会重新观察，并取消旧通知。
- `区域事件`　延时 0.8 秒。e 含 name、x、y、radius、threshold、count。onAreaEntered 的 ids 是新进入或首次看见的敌兵。onAreaExited 的 ids 是确认离开的敌兵，lost 是失去视野或消失的敌兵。onAreaClusterFormed 仅在人数从阈值以下升至达标时触发，ids 是当时区域内全部可见敌兵。下令前重新核对当前战况。

### 步兵与补给规则

- `个体差异`　默认每局独立生成行为种子。士兵自主行军步速在标称值上下 2.5% 内周期变化，自主站位每轴最多偏移 4，机枪兵首次开火准备时间最多偏移 2 帧。自动选敌时对评分相近的目标有轻微偏好。属性、连射间隔和射程固定，指定攻击目标、精确移动和停火指令仍优先执行。
- `机枪兵 GUNNER`　造价 11，训练 0.8 秒，耐久 160，移速 39，射程 164。携弹 48 发，每 0.8 秒一轮 6 连射，逐发消耗，间隔 2 帧，每发伤害 4。每发检查射界与射程。
- `补给兵 SUPPLY`　造价 16，训练 1.2 秒，耐久 130，移速 55。只用手枪自卫，携弹 12 发，射程 76，每秒一发，伤害 7。另携 144 发机枪弹。两种枪都不能穿透掩体。
- `工兵 ENGINEER`　造价 24，训练 1.6 秒，耐久 140，移速 48，视野 152。只有手枪，12 发，射程 76，每秒一发，伤害 7。十字圆点显示手枪弹量，弹尽自动回基地装填。
- `持续生产`　常规、加速补给、快速动员的每秒收入分别为 9 + 7 × 据点数、11 + 7 × 据点数、12 + 9 × 据点数。满产每秒平均消耗 13.33–15，快速动员为 18.33–20。零据点消耗储备，占一处可维持满产。每秒结算，订单预付，需另留排队和重建资金。
- `原址重建`　基地和存活的机枪塔均不能维修。只有收到重建命令的工兵能在己方被毁塔址施工，距离不超过 64 且无遮挡。开工一次扣 150，余额不足等待。单人需 30 秒，人数翻倍耗时减半。无人施工时保留进度，复工免费。完工后原编号机枪塔满血满弹，被毁可再次重建，次数不限。
- `弹药标记`　圆内填充高度代表剩余弹量，满弹为实心，耗尽为空心，开枪时短暂变亮。机枪兵显示自身弹药（蓝方青色，橙方橙色），补给兵显示可送出的机枪弹（蓝方绿色，橙方黄色）。悬停补给兵可另查手枪余弹。
- `送弹`　机枪兵余弹不超过 24 时，补给兵会前往送弹。距离 48 以内且无遮挡时，每次最多转交 24 发，间隔至少 0.4 秒。绿色短线表示送弹。
- `返程`　货物或手枪弹用完，补给兵自动回己方基地。弹尽的机枪兵寻找 185 内的补给兵，找不到或等待 4 秒仍未获补给则自行回基地。进入基地中心 96 以内连续装填 1.5 秒后补满并恢复任务。返程装填期间停火。据点不补弹。
- `基地防御`　双方各有 4 座机枪塔。基地无武器，初始有守塔保护，装弹不影响保护。attack(ALL, BASE) 和直接点名基地时会先攻击守塔。四塔首次同时失守即永久解除保护，之后重建只恢复火力。基地耐久标准局 2400，大规模局 4000。对基地伤害扣除护甲 1 后乘 min(1, 0.58 + 0.2 × 攻方据点数)，四舍五入。
- `机枪塔 FORT`　固定建筑，不可生产。标准局耐久 300，大规模 500。射程 202，受掩体阻挡，每 0.6 秒一轮 6 连射，每发伤害 6。弹匣 36 发，打空后停火 3 秒自动装弹，不消耗补给兵弹药。双方塔的位置、耐久、弹量和装弹状态公开。

### 编制与生产

- `unitLimit`　只读全局变量，每方人数上限由房间统一设置，开局和所有事件都可直接读取。标准局 120 人、1500 资金，默认 108 机枪兵和 12 补给兵。大规模 200 人、2500 资金，默认 180 机枪兵和 20 补给兵。旧版 league 声明不再决定人数。
- `muster(ENGINEER, MID, floor(unitLimit / 30));`　顶层可选。写了 muster 就要声明全部开局兵力。兵种 GUNNER、SUPPLY、ENGINEER，路线 TOP、MID、BOTTOM。工兵始终可用，自主决定是否配备、配多少或仅在战时生产。
- `开局公式`　人数可写正整数或基于 unitLimit 的算术、比较、三元表达式，支持 floor、ceil、round、min、max。公式结果须为非负整数，0 跳过。两种规模都会预检，声明总数最多 200。按公式保留预备名额。纯固定满编 120 人转大局按比例放大，其他不足上限的固定人数保留；超出本局人数或预算时按比例缩减，余数大的优先，同余数按声明顺序。
- `produce(GUNNER, TOP) / produce(SUPPLY, MID) / produce(ENGINEER, BOTTOM)`　每方一座兵工厂，deploy 同义。每轮按指令顺序接受第一笔可执行的生产请求。先扣全款再占一个名额，要求 deployReady 且 funds >= quote(兵种).cost。每次仅训练队首，最多 4 单含在训者。资金或名额不足、队满时不扣费、不保留请求。
- `economy（只读，每秒资金）`　baseIncome 是基础收入，perPost 是单点加成，postIncome = posts × perPost，income = baseIncome + postIncome，与全局 income 一致。incomeAfterLoss 表示再丢一处后的收入，零据点时保持基础值。
- `economy.maxSpendPerSecond`　本图单厂连续生产最费钱兵种的平均每秒开销，已计入工期取整。balancePerSecond = income − maxSpendPerSecond，非负时 canSustain 为 true。单一兵种用 quote(type).costPerSecond。混合出兵用总造价除以总工期。
- `economy.reserveSeconds`　满产赤字时为 funds / (−balancePerSecond)，否则为 null，比较前先检查。该估算不含已预付的 queueSeconds 秒训练、不含重建和取消。每秒到账、整单预扣，可能更早停工。不能用长期盈余代替 funds >= quote(type).cost 检查。
- `economy.earned, economy.postEarned, economy.rebuildSpent`　累计总收入（含据点，不含开局预算）、其中的据点收入、累计重建支出。已付款订单和已开工项目都已扣款，不要二次扣除。
- `onMatchIncomeChanged(e)`　开局在 onMatchStarted 读取 economy。收入改变后按最新 economy.canSustain 决定抢点或扩产，配合 onPostOwnerChanged 确定哪一路易手。若要留钱建塔，检查 site.destroyed && !site.paid，预留 site.cost。
- `factory / queue`　只读。factory.busy、ready（空闲、有兵位且够买机枪兵）、orderId（空闲为 0）、type、lane、remaining、capacity（4）、freeSlots。queue 按先后列出 id、type、model、lane、cost、active、buildTime、remaining、refund。时间单位秒，等待订单显示完整工期。capacity 全局变量为剩余兵位，已扣队列人数。
- `cancelProduction(queue[0].id)`　先判断 queue.length。等待中全退，在训退 floor(cost × 剩余帧 / 总工期帧)，立刻释放名额，下一单接替。编号仅本方有效，过期或重复取消无效。同一轮读取的是指令执行前快照，退款在执行时入账。
- `兵工厂事件`　按需实现 onFactoryQueued、onFactoryStarted、onFactoryCompleted、onFactoryCancelled、onFactoryReady。出厂时 e.orderId 是订单号，e.id 是新兵编号。可在 onFactoryCompleted 或 onUnitDeployed 中调兵，避免重复命令。不写回调也会出厂，工兵默认守卫基地，不主动花钱。
- `quote(GUNNER) / quote(SUPPLY) / quote(ENGINEER)`　可读 cost,buildTime（本图实际秒数）,damage,hp,range,pace,vision,reloadTime,ammo 等。

### 命名分组与单兵控制

- `createGroup("先锋", 12, GUNNER, TOP)`　按人数编组。兵种与出生路线可省略，默认 ALL 和任意路线。优先保留符合条件的原成员，按 myUnits 顺序从未分组的士兵中补足，人数不足时只编入可用士兵。重复下令可补入新兵或缩编。
- `setGroup("护送", [a.id,b.id])`　按己方士兵 ID 数组替换成员，可混编。每人只属于一组，调入新组会离开旧组。重复、阵亡或非己方 ID 不会增加人数。
- `joinGroup("先锋", id), leaveGroup(id), disbandGroup("先锋")`　指定单兵入组、离组或解散全组。分组持续整局，阵亡自动移除，新兵默认未分组。更改分组不会取消已经下达的任务。组名 1–24 个字符，不能与常量重名，组数不超过 unitLimit。
- `group("先锋"), u.group`　返回本轮开始时该组存活的己方士兵快照数组。不存在则为空数组。己方士兵的 group 是组名或空字符串。新分组本轮立即能下令，下一轮才能在快照中查到。
- `attack("先锋", BASE), defend(u.id, MID)`　attack、defend、advance、retreat、setStance、setFireMode、setCover、setFormation、moveTo、attackUnit、follow、holdPosition、resupply、retreatUnit 的首参可用组名、单兵 ID、兵种或 ALL。先创建组再下令。任务按优先级决定，姿态、队形和开火模式独立。先给整组下令，再给单兵下令可单独覆盖该兵。
- `事件函数内示例`　createGroup("突击队", 12, GUNNER); attack("突击队", BASE); setStance("突击队", ASSAULT); const squad = group("突击队"); if (squad.length && squad[0].ammo === 0) resupply(squad[0].id);

### 指挥与自主行动

- `rebuild(ENGINEER, AUTO)`　首参为单兵 ID、组名、兵种或 ALL，仅工兵执行。AUTO 可省略，持续优先选择已付款的塔址，同等条件就近施工。指定塔址只执行一次，非己方或尚存的塔无效。例如 function onTowerDestroyed(e) { if (e.ally) rebuild(ENGINEER, e.id); }。
- `重建调度`　其他移动命令或 holdPosition(ENGINEER) 中断施工，重发 rebuild 续建。新兵需单独下令。工兵的 rebuildId 是目标塔址 ID 或 0。quote(ENGINEER) 含 rebuildRange、rebuildCost、rebuildTime（单人工期秒数）。
- `myTowerSites`　己方四个固定塔址快照。id、i、x、y、maxHp、destroyed、paid、workers、progress（0–1）、remaining（剩余单人工时秒数）、cost、range、seconds、count（累计完工次数）。施工中可攻击工兵，不能直接攻击塔址。
- `attack(ALL, TOP, MID), defend(GUNNER, BASE)`　第一参为 ALL、兵种、组名或单兵 ID，第二参为路线、BASE 或 ENEMY。第三参可选，按出生路线筛选。attack 夺点后向敌方基地推进，defend 留守目标。BASE 分别指敌方和己方基地。
- `advance(ALL,x,y), retreat(ALL)`　调往指定位置或撤回己方基地。命令持续生效，同一士兵的冲突按优先级处理。新兵需要重新下达分组命令。
- `setStance(兵种或单位ID, 姿态, 可选原路线)`　也可对 ALL 使用。BALANCED 均衡，CAUTIOUS 提前找掩护，ASSAULT 优先推进，MANUAL 关闭自主调动。送弹范围内仍能交付，弹尽仍会补给。
- `setCover(选择器, AUTO)`　单独指定掩护偏好，选择器可为 ALL、兵种、组名或己方 ID。AUTO 根据姿态决定，PREFER 优先利用掩体，OFF 关闭自主避火。仅影响自动执行 attack、defend、advance 的士兵。MANUAL、直接点名攻击、精确移动和返程补给仍按原计划执行。
- `寻找掩体`　均衡机枪兵受击或同时受多个敌人威胁时搜索附近 58 范围，谨慎姿态或 PREFER 提前搜索 96 范围。ASSAULT 默认优先推进。无送弹任务的补给兵也会躲避火力。掩体通过真实射界阻挡攻击，没有额外减伤。
- `COVER、HIDDEN、PEEK`　依次为移向掩体、到达隐蔽位置、探出寻找射界，随后恢复原任务。己方单位 coverMode 表示偏好，coverPoint 表示该阶段的目标坐标，未执行掩护时为 null。onUnitCoverReached 和 onUnitPeekStarted 含 id、group、type、x、y，后者是开始探身，不保证已开火。
- `findCover(unitOrId, threatOrId, radius)`　以己方士兵和可见敌兵或敌方机枪塔为参数，返回可直接到达且能遮挡该威胁的 {x,y,peek}，peek 为附近能射击的 {x,y}，补给兵不探身，peek 为 null。无合适位置或目标不可见则返回 null。半径默认 96，大于 0 且最多 160，每次消耗 3000 步。此查询不会下令或预留位置。
- `己方单位反馈`　mission 当前命令名、missionTarget、missionY 分别为第二、第三参数或 null，returning 表示返程装填、stance 姿态、supplyId 正在服务的机枪兵 ID 或 0、action 上轮行动。
- `action 可选值`　MARCH 执行调动、CAPTURE 争夺据点、GUARD 据点布防、ENGAGE 机枪压制、COVER 移向掩体、HIDDEN 隐蔽避火、PEEK 探身射击、FLANK 寻找射界、SIEGE 攻击基地、BREACH 拆除机枪塔、DIRECT 直接指挥、AMBUSH 隐蔽待命、ESCORT 随队补给、DELIVER 前送弹药、REFILL 接取弹药、RETURN 回撤取弹、LOAD 基地装填、PISTOL 手枪自卫、REBUILD 重建机枪塔、APPROACH 前往塔址、WAIT_FUNDS 等待重建资金、STANDBY 驻守待建

### 只读战场数据 · 数值

- `time, funds, capacity, income`　已过秒数、资金、可用名额、每秒收入
- `baseHP, enemyBaseHP, posts, enemyPosts`　双方基地剩余耐久、各自占领据点数
- `units, enemyUnits, gunners, enemyGunners, carriers, enemyCarriers, engineers, enemyEngineers`　双方总人数、机枪兵人数、补给兵人数、工兵人数。敌军仅统计可见目标
- `lowAmmo, emptyAmmo, cargo, returning`　己方余弹 ≤24 的机枪兵人数（含空弹）、空弹机枪兵人数、剩余携行机枪弹总量、返程或装填人数
- `frontX, frontY`　己方最前方单位坐标

### 只读战场数据 · 布尔值

- `deployReady`　兵工厂还有订单位置且有兵力名额，仍需检查资金
- `enemyNearBase`　有敌军距我方基地不足 300

### 战场快照与战争迷雾

- `myTowers, enemyTowers`　双方存活机枪塔数组，独立于士兵。可通过 byId 查询。type 为 FORT，ammo/maxAmmo 为弹量，reloading 表示装弹中，reloadLeft 为装弹剩余秒数。home.protected 和 enemyBase.protected 表示基地受保护，解除保护时触发 onBaseExposed。
- `myUnits, home, enemyBase`　己方机动单位数组、己方基地、敌方基地。双方基地位置和耐久公开。
- `enemies, contacts`　当前可见敌军数组（不含基地）。contacts 记录 12 秒内失联目标最后的 id,type,x,y,vx,vy,hp,time，可能已阵亡。共享友方视野，障碍阻挡观察，基地 300 范围雷达可穿透。所有敌军数量只统计可见机动单位。
- `单位字段`　id,type,model（同 type）,lane,x,y,vx,vy,hp,maxHp,speed,armor,damage,vision,range,minRange,reloadTime,cooldown,ammo,maxAmmo,cargo,maxCargo,direction,aim,fireMode,targetId。速度按秒，角度弧度，冷却秒，未知目标 ID 为 0，无限弹药为 −1。
- `objectives, terrain`　三个据点按上中下排列，含 lane,x,y,owner,capturer（我方 1、无 0、敌方 −1）,progress。terrain 是多边形数组，每项为顶点 {x,y} 数组。各图掩体数量、大小和方位不同，主路可能需要绕行。请根据本局地形、clearLine 和 nextStep 决定路线。
- `tick, side, seed, unitLimit`　帧号（30 帧/秒）、阵营、地图种子、部队上限。行为种子仅供复盘，脚本不可读。
- `queue`　本方已付费订单快照，详见编制与生产。

### 查询与单兵命令

- `byId(id), nearest(u, array), distance(a,b)`　按 ID 查当前快照，找距 u 最近的对象，无结果返回 null。距离和最近查询使用带 x,y 的对象。
- `clearLine(x1,y1,x2,y2), nextStep(x1,y1,x2,y2)`　无遮挡返回真。nextStep 返回绕障的下一拐点 {x,y}，每次计 300 步。可用 terrain 自行规划路径。
- `moveTo(id,x,y), holdPosition(id), retreatUnit(id)`　移动、驻守当前位置、撤到己方基地。移动和战斗命令持续生效，同级同一触发时间以后写的命令为准。
- `attackUnit(id, targetId)`　追击可见目标或基地，失联后停止跟踪。
- `follow(id, allyId), setFormation(ids, shape)`　跟随友军。ID 数组按顺序排成 LINE、COLUMN、WEDGE 或 SPREAD，对 moveTo、follow、advance、attack、defend 生效。
- `setFireMode(id, mode)`　独立设置 AUTO 自动射击、HOLD 停火或 RETURN_FIRE 受击后 3 秒内还击。
- `resupply(id)`　主动调回基地补满。下达新命令可重新调动。
- `phase("北翼牵制")`　每轮首条生效，最多 32 字。仅变化时写入战报，便于核对策略何时转向。

### 运行预算

UTF-8 文件最多 128 KiB，每轮最多 120000 运算步、512 条命令、12000 项临时存储。

### 脚本执行

顶层 muster 在开战前按本局 unitLimit 计算。其他变量每轮重新创建。使用 memory 跨轮保存数据，每方独立，每局清空。双方同一轮看不到对方本轮的命令。

### JavaScript 子集

- `let, const, var`　块作用域，不允许同名遮蔽。支持数字、字符串、布尔、null、对象、数组、下标、字段、赋值、+= -= *= /= %=、++ --。
- `if / else, for, for of, while`　可用 break、continue、三元表达式、&& || ! ??、算术比较及 **。相等均为严格比较。禁止除零或无穷大。
- `function f(x) { return x * x; }`　顶层具名函数，调用最多 24 层。不支持箭头函数、解构、类、模板字符串、异步、导入、系统对象、网络或网页访问。
- `a.push(x), pop(), shift(), includes(x), indexOf(x), slice(a,b)`　数组最多 1024 项。字符串最多 512 字符。仅自己创建的对象和数组及 memory 可改。
- `memory.last = time`　最多 8192 存储单位（含键、值和字符串长度），深度 16，不可循环引用。首次读取可用 memory.n ?? 0。宜记录 ID 和坐标，避免保存整队快照。
- `PI, min, max, abs, sqrt, sin, cos, tan, atan2, hypot, floor, ceil, round, pow, sign, log, exp`　数学函数可直接调用，角度用弧度。random() 由地图种子决定，返回 [0,1) 随机数。双方独立计数，初始序列相同。士兵的个体差异使用独立的行为种子，不消耗脚本随机数。

### 地图坐标

地图 1440 × 810，左上为原点，右和下为正。side 为 0 时向右进攻，为 1 时向左。移动范围 x 65–1375，y 82–728。

UTF-8 文件最多 128 KiB，每次决策最多 120000 运算步、512 条命令、12000 项临时存储。
蓝方基地在 (165,405)，橙方基地在 (1275,405)。A / TOP、B / MID、C / BOTTOM 中心依次为 (720,182)、(720,405)、(720,628)，半径 80。中断独占重置进度，易主前原占领方继续收款。
机枪兵视野 212，补给兵与工兵视野 152。双方共享各自队友的视野。敌方数量仅含可见士兵。手枪与机枪都受掩体阻挡，无友伤。