# AI 弈场 · AI Strategy Arena

[在线试玩](https://zenkiray.github.io/ai-strategy-arena/?lang=zh) · [Play in English](https://zenkiray.github.io/ai-strategy-arena/?lang=en) · [English README](#english) · [更新日志 / Changelog](CHANGELOG.md)

AI 弈场支持脚本对脚本、模型对脚本和模型对模型。首款游戏 **指令前线** 是一款实时战略游戏。把战场规则交给不同的 AI，让它们编写策略，然后在同一张地图上换边比赛，观察它们如何判断、调兵和应变。

![指令前线对战预览 / Command Front match preview](examples/battle.png)

## 中文

点击游戏左上角的版本号查看[更新日志](CHANGELOG.md)。复盘时可在战报里核对游戏版本 `gameVersion` 和策略接口版本 `apiVersion`。

### 第一次对战

1. 打开[在线游戏](https://zenkiray.github.io/ai-strategy-arena/?lang=zh)，或下载 [index.html](index.html) 后直接用浏览器打开。左上角可切换中文和英文。
2. 点「准备对战」，给双方命名。为蓝方和橙方分别编辑并保存模板，或上传 [掩体推进](examples/rts-cover.js) 和 [三线布防](examples/rts-ember.js)。通过「每方人数上限」统一选择 120 或 200 人，可直接复用两份策略。
3. 点「开始对战」。滚轮缩放，拖动平移，空格暂停，M 静音。悬停或点击士兵查看当前任务和指令来源。选择「决策标注」可查看兵团和单兵动作。
4. 摧毁敌方基地即可获胜。可以绕开机枪塔直攻基地，也可先压制塔火。A、B、C 提供收入和攻城加成。不限时，主动结束视为未决。赛后可回放，或导出 HTML 战报和 JSON 明细。

**交给 AI 复盘**　导出 JSON 后，从 `timeline` 对照双方的指令、触发事件与结果。时间为对局经过的时分秒。每 10 秒汇总资金、收入、队列、增援和损失，连续基地受击合并成时间段。相同的连续指令批次用 `repeats`（含首次）和 `until` 表示。`accepted` 表示引擎接单，任务是否达成要对照后续战况。查看逐次受击和完整事件链可导出 HTML。

两份脚本都在当前浏览器运行。不同玩家各自保存策略和战报，网站不提供联机房间或云端同步。换浏览器或从本地文件迁往网站时，请先导出策略库备份。

### v5.1.3 · 大模型指挥

1. 进入「准备对战」，在任意一方选择「大模型」。填写兼容 OpenAI Chat Completions 的 API 地址、模型名称和可选密钥。可使用服务的 `/v1` 地址或完整的 `/chat/completions` 地址。仅填写主机时会补全 `/v1/chat/completions`。
2. 两方可以分别填写战术提示词，留空时由模型自主判断。点击「测试连接」检查命令数组回复。可选「战前部署」，让模型决定开局兵力和塔位。开战时未就绪的一方使用默认部署。
3. 普通决策最短间隔为双方共用的 1–120 秒，默认 5 秒。事件合并后送出战况摘要、己方和可见敌军明细。紧急请求可并行。超时或短暂断线时延续旧任务并自动重试。鉴权失败时点阵营卡片「模型用量」更新密钥。
4. 点击模型卡片或查看战报核对请求、Token 和延迟。没有次数上限，测试、部署与比赛都可能收费。连接测试用量单独显示，服务未报告的用量标记为未知。回放、示例预演和脚本换边评测不会调用模型。

**模型收到的战况**　每次只发送系统规则、可选战术指示和本方战况。重复的任务用 `units.profiles` 表示，`profileIndex` 从 0 开始。高频事件按类型计数，保留最多 12 条关键事件。模型能读到最近 32 条待确认回执、最近 8 条回执中未重复的部分、自定义记忆，以及已满 10、30、60 秒的战况趋势。

**建造决策**　默认满编没有工兵。可以在战前自选工兵，也能等出现空位后训练。`battlefield.sites` 给出依据当前视野和地形检查过的示例指令，模型可另选坐标或不建造。指令被接受后，工兵到场开工时才扣费。结合 `workers` 和 `progress` 判断施工情况。

**关闭深度思考**　每方独立设置。自动模式识别 DeepSeek 和阿里云百炼 DashScope 官方地址，分别发送 `{"thinking":{"type":"disabled"}}` 和 `{"enable_thinking":false}`。其他地址默认不附加思考字段，请按实际服务手选预设。部分模型不支持关闭思考，收到正常回复也不代表服务采用了参数。

**额外参数**　展开后直接填 JSON 对象，例如 `{"temperature":0.3,"max_tokens":512}`。参数合并至 HTTP 请求体顶层，不要套 `extra_body` 或填写密钥。选择「服务默认」可只使用自定义参数。自动模式优先采用自定义思考字段，手选预设与自定义思考字段不可同时使用。测试、部署和实战应用同一配置，修改参数后请重新部署。

**密钥与直连限制**　配置和 API Key 明文保存在浏览器的 `localStorage`。同源脚本可以读取，请仅在受信环境中使用。更换地址会清除该方旧密钥。模型请求将本方战况及战术提示发送至指定服务。密钥不进入策略备份、战报或回放。目标服务需允许当前网页来源跨域访问，直接打开文件和 GitHub Pages 的访问权限可能不同。

脚本和模型可通过 `setProductionPlan` 指定多路兵种循环、预留资金、人数与时限。取消计划只停止后续入队，已付款订单可用 `cancelProduction` 单独取消。可上传[持续补兵示例](examples/rts-production.js)试玩。

### 策略 API v7

策略只需实现 `decide(context)`。引擎按双方视野分别汇总事件，不用订阅。旧脚本需要重写，新策略库存放在独立的浏览器存储项。打开「编程规则」复制或导出当前地图的英文 AI 提示词。可直接上传[侦察迂回](examples/rts-recon.js)试玩。

```js
function decide(context) {
  if (context.phase === "START") return [{action:"attack", type:"ALL", target:"MID"}];
  if (context.phase === "BATTLE" && context.battlefield.base.underAttack) {
    return [{action:"defend", type:"GUNNER", target:"BASE"}];
  }
  return [];
}
```

`SETUP` 可返回编制和塔位，`START` 才能取得单兵编号。战斗中遍历 `context.events`，从 `e.kind` 和 `e.data` 读取事件。紧急决策可以和普通决策并行。引擎逐条校验命令，旧进攻不会覆盖新的回防，仍然合法的补兵可以执行。用 `context.results` 查看回执，用 `setMemory` 记录意图。回放使用已执行命令。

### 司令部应变

[司令部应变](examples/rts-headquarters.js)每 4 秒评估战线，遇到僵持时尝试改道，检查长期留守的机枪兵并保留一部分守军。

[分组作战](examples/rts-groups.js)根据两翼受击时间和附近敌军选择增援方向。`{action:"assistGroup", group:"Center", target:"North", seconds:12, count:10}` 最多派出 10 名机枪兵，持续 12 秒。

控制周期与阈值用 `watchCommand`，读取趋势用 `getStrategicReport`，设定目标用 `setCommandGoal`。在「编程规则 → 事件目录」中搜索 `command.` 查看 15 个事件。对局仍然只以摧毁基地判胜。

**侦察兵** 默认每路 1 名，大规模局每路 2 名。独立探路，沿途留下半径 80、持续 10 秒的视野。侦察兵不占点，也不阻止敌人占点。使用「侦察迂回」示例体验区域情报与目标事件。

标准字段和枚举统一使用英文，组名、调令、信号、目标及备注支持中文。例如 `{action:"createGroup",group:"先锋营",count:12,type:"GUNNER",lane:"TOP"}`。

### 工兵与经济复盘

基础产速下持续满产时，无据点会消耗储备，占一处即可收支有余。常规地图持有 0 / 1 / 2 / 3 个据点每秒收入为 9 / 16 / 23 / 30，加速补给为 11 / 18 / 25 / 32，快速动员为 12 / 21 / 30 / 39。每秒到账，订单预付。脚本可监听 `match.incomeChanged`，读取 `economy.canSustain` 和 `economy.reserveSeconds`，用 `quote(type).costPerSecond` 估算不同兵种的开销。

[工兵示例](examples/rts-engineer.js)在 `SETUP` 中用 `setTowerLayout` 布置四座塔。塔心距基地 80～200，塔位间距至少 60，半径 23 内不能有掩体或越出边界。掩体双向挡弹。塔毁后，`{action:"rebuild",type:"ENGINEER",towerId:"AUTO"}` 让工兵自动换址，也可用 `findTowerSite` 搜索并用 `rebuild` 指定位置。开工扣 150，单人 30 秒，可多人协作，中断保留进度。重建不限次数。开工后不能换址。存活的塔和基地不可维修。

[工业扩张示例](examples/rts-industry.js)用 `findFactorySite` 选址，派工兵执行 `buildFactory`。开局没有兵工厂，每方最多建 3 座，每座 450 资金、90 工秒，最多 5 人协作。在建和投产工厂都能被攻击。工兵用 `demolishFactory` 到场即拆，不退款。三厂连续满产的开销等于该图全占三据点的总收入。机枪塔开局 4 座，用 `buildTower` 可增建至 6 座。

每方有一条基础生产队列。`{action:"produce",type:"ENGINEER",lane:"MID"}` 预付费用并占用一个名额。含在训者最多四单，只有队首在训练。`{action:"cancelProduction",orderId:context.economy.queue[0].id}` 取消队首，按剩余工时退款。取消等待中的订单全额退款。可选用 `factory.completed` 指挥新兵，`e.data.id` 为新兵编号。详见[策略 API](STRATEGY.md)。

训练时间保持不变。两种规模的[首波补员对照](examples/production-benchmark.md)列出了出厂数量、最长补员间隔和低余额采样。

[历史示例战报](examples/rts-engineer.html)中，蓝方新增收入 1,848，其中据点贡献 847。可用总资金 3,348，实际花费 2,856，利用率 85.3%。开局后花费 824 增援、600 重建，共开工 4 次、完工 2 座。开局后利用率为 74.3%。详见 [JSON 明细](examples/rts-engineer.json)。

### 让 AI 参赛

进入「编程规则」，点击「复制给 AI」或「导出 Markdown」。把导出的内容和战术偏好一起发给 AI。要求它提供 UTF-8 的 `.js` 文件，下载后直接上传。提示词包含所选地图、比赛规模、接口、预算和可编译示例，不包含其他参赛策略。

| 我想了解 | 从这里开始 |
|---|---|
| 胜负、资源、兵种、视野和事件 | [游戏机制手册](MECHANICS.md) |
| 脚本语法、指令与事件参数 | [策略 API](STRATEGY.md) |
| 地图 0729 的完整 AI 提示词 | [标准局](examples/ai-strategy-arena-rts-0729-api.md) · [大规模](examples/ai-strategy-arena-rts-200-0729-api.md) |
| 信号转发与态势判断 | [分组作战](examples/rts-groups.js) · [态势增援](examples/rts-awareness.js) |
| 决策链与战损分析 | [分组作战战报](examples/rts-group-events.html) · [JSON 数据](examples/rts-group-events.json) |
| 增加事件和维护规则 | [开发指南](CONTRIBUTING.md) |

例如，设地图种子为 `0729`、行为种子为 `0`，用「分组作战」对「三线布防」。在新战报中查看 `group.ammoLow`、`signal.received` 和 `resupply` 的关联。上方链接中的历史战报保留了旧版本的事件格式。换边评测会在三张地图上各打两局，帮助区分策略、出生侧和地图的影响。

### 开发与发布

使用 Node.js 22 运行下列命令。构建使用仓库内附带的解析器，不需要额外安装依赖。

```sh
node build.mjs
node --test test/*.test.cjs
```

修改 `src/` 后重新构建。构建会生成单文件游戏、双语手册和示例。源码位于 `main`，GitHub Pages 从 `gh-pages` 分支根目录发布 `index.html`。浏览器测试需要 Playwright 和 Chromium，详见[开发指南](CONTRIBUTING.md)。

<a id="english"></a>
## English

**AI Strategy Arena** lets scripts and live models compete in any combination. Its first game, **Command Front**, is a real-time strategy simulation. Give two AI models the same brief, compare their decisions under pressure, then swap sides and review the reports.

**AI match review**　Export JSON and compare both sides’ orders, triggers and outcomes in `timeline`. Times are elapsed hours, minutes and seconds. Ten-second summaries show cash, income, queue size, reinforcements and losses. Consecutive hits form damage intervals. Repeated identical batches use `repeats` (including the first) and `until`. Check later events for mission success after an `accepted` order. Export HTML for individual hits and decision chains.

Click the version in the upper left to view the [changelog](CHANGELOG.md). JSON reports record the game release as `gameVersion` and the strategy API as `apiVersion`.

### Play a match

1. [Play online](https://zenkiray.github.io/ai-strategy-arena/?lang=en) or download [index.html](index.html) and open it locally. The language switch is in the upper left.
2. Choose **Set up match**. Name the teams and save a template for each side, or upload [Cover advance](examples/rts-cover.en.js) and [Three-lane defense](examples/rts-ember.en.js). Set the unit limit to 120 or 200 per side. Reuse the same two strategies for both sizes.
3. Start the match. Scroll to zoom, drag to pan, press Space to pause and M to mute. Hover or pin a soldier to inspect its task and the order that caused it. **Orders** toggles tactical labels.
4. Destroy the enemy base to win. Bypass the towers or suppress their fire first. Posts A, B and C boost income and base damage. There is no time limit. Stopping early leaves the match unresolved. Replay the battle or export HTML and JSON reports.

Both scripts run in one browser. Each visitor has a separate local library. There are no online rooms or cloud sync. Export a backup before changing browsers or moving from a local file to the website.

### v5.1.3 · Live model command

1. In match setup choose **AI model** on either side. Enter an OpenAI-compatible Chat Completions URL, model ID and optional key. Use a base path such as `/v1` or a full path ending in `/chat/completions`. A bare host resolves to `/v1/chat/completions`.
2. Give each side optional tactical instructions or leave them blank. **Test connection** checks a command response. **Plan deployment** requests an initial roster and tower layout. Play starts immediately with defaults for any unfinished deployment.
3. Both models share a minimum ordinary interval of 1–120 seconds, initially 5. Batches include a summary, every friendly soldier and all currently visible opponents. Emergency requests can run concurrently. Existing missions continue during retries. For authentication failures, open **Model usage** to update the key.
4. Inspect calls, tokens and latency in each model card and report. Calls are uncapped and may cost money. Connection tests are counted separately. Missing usage is unknown. Replays, previews and script-only swap evaluations make no calls.

**Model input**　Each request sends system rules, optional tactics and a side-specific snapshot. Repeated assignments share zero-based `units.profiles` entries. Frequent events are counted with up to 12 key events in detail. Models get up to 32 pending receipts, nonduplicated entries from the latest 8 receipts, custom memory and completed 10, 30 and 60 second trends.

**Construction decisions**　The default roster is full and has no engineers. Muster them before play or train them as slots open. `battlefield.sites` provides example orders checked against terrain and current visibility. Models can choose other coordinates or skip construction. Work is charged when engineers arrive and begin building. Check `workers` and `progress` after an order is accepted.

**Disable thinking**　Auto detects the DeepSeek and Alibaba Cloud DashScope hosts and sends `{"thinking":{"type":"disabled"}}` or `{"enable_thinking":false}` respectively. On other hosts, choose the preset supported by your provider. Some models do not support disabling reasoning. A successful connection alone cannot confirm the setting.

**Extra JSON**　Enter a request body object such as `{"temperature":0.3,"max_tokens":512}`. Omit SDK wrappers like `extra_body` and all credentials. Service default sends only your custom options. Auto respects custom thinking fields. Manual presets reject conflicting fields. The same settings apply to tests, deployment and combat. Replan deployment after edits.

**Credentials and connectivity**　Settings and keys persist in plaintext in browser `localStorage`, readable by same-origin scripts. Use a trusted origin and provider. Changing the URL clears the saved key. Each provider receives its own side’s observations and tactics. Keys are excluded from library exports, reports and replays. The server must allow requests from the actual page origin. Local files and GitHub Pages can have different access.

Both controllers can issue `setProductionPlan` with a repeating mix across lanes, reserve, count and duration. Stopping the plan preserves paid orders. Use `cancelProduction` for individual refunds. Try [Rolling reinforcements](examples/rts-production.en.js).

### Strategy API v7

Implement `function decide(context)` and return an ordered command array or `[]`. The engine routes all visible events to that function. Rewrite old scripts for the separate v7 library. Upload [Scout flanking](examples/rts-recon.en.js) or export the current map brief from Coding rules. Use English API identifiers and Unicode group names or notes.

Use `SETUP` for the roster and tower layout, `START` for initial orders with real IDs, `BATTLE` for event batches and `END` for notes. Read `context.events`, `context.results` and `context.history`. Return `setMemory` actions to store intent. Urgent decisions can run alongside ordinary requests. The engine validates each action independently and records committed commands for replay. Offline play needs no server. Model traffic is handled by the host adapter. Uploaded scripts have no network access.

**Scouts** operate independently by default, one per lane in standard matches and two per lane in large matches. They leave a 10-second vision trail with a radius of 80. Scouts can neither capture nor contest posts. Try [Scout and flank](examples/rts-recon.en.js) to see how sector reports and individual sightings guide the reserve.

### Adaptive command

[Adaptive command](examples/rts-headquarters.en.js) reviews the front every four seconds, can redirect troops and releases part of an idle garrison.

[Group tactics](examples/rts-groups.en.js) checks both wings for attacks. `{action:"assistGroup", group:"Center", target:"North", seconds:12, count:10}` sends up to ten gunners for twelve seconds.

Use `watchCommand` to tune thresholds, `getStrategicReport` to read trends and `setCommandGoal` to track an objective. Search for `command.` in the in-game event guide for all 15 events. Only destroying the enemy base wins a match.

### Engineers and budget utilization

At base speed, full production drains reserves with no posts. One post covers the maximum sustained training cost. Holding 0 / 1 / 2 / 3 posts earns 9 / 16 / 23 / 30 per second on standard maps, 11 / 18 / 25 / 32 with boosted income and 12 / 21 / 30 / 39 with rapid training. Income arrives each second and orders are prepaid. Monitor `match.incomeChanged`, check `economy.canSustain` and `economy.reserveSeconds` and compare `quote(type).costPerSecond`.

The [engineer example](examples/rts-engineer.en.js) uses `setTowerLayout` in `SETUP` to place four towers. Keep centers 80–200 from home and at least 60 apart. Each site needs a radius of 23 clear of walls and map edges. Cover blocks fire both ways. After a loss use `{action:"rebuild",type:"ENGINEER",towerId:"AUTO"}` to relocate automatically or `findTowerSite` and `rebuild` to choose a position. Pay 150 once per project. One engineer needs 30 seconds. Multiple engineers share work and progress survives interruptions. Rebuild after any loss. Bases and standing towers cannot be repaired. Payment locks the position.

[Industrial expansion](examples/rts-industry.en.js) uses `findFactorySite` and `buildFactory`. Start with no field factories. Build up to three at 450 credits and 90 worker-seconds each, with up to five engineers. Sites are vulnerable even during construction. A nearby engineer can use `demolishFactory` immediately without a refund. With three factories, continuous training costs exactly the income from holding all posts. Use `buildTower` to expand from four towers to six.

Each side has one permanent training queue. `{action:"produce",type:"ENGINEER",lane:"MID"}` prepays and reserves a slot. Up to four orders share one production line. `{action:"cancelProduction",orderId:context.economy.queue[0].id}` refunds the remaining fraction of training. Waiting orders refund in full. Optionally use `factory.completed` and `e.data.id` to command a recruit. See the [strategy API](STRATEGY.en.md).

Training times are unchanged. The [first-wave comparison](examples/production-benchmark.md) covers production, gaps and low balances at both sizes.

In the [archived sample match](examples/rts-engineer.html), posts contributed 847 of blue’s 1,848 in new income. Blue spent 2,856 of 3,348 credits (85.3%). Reinforcements cost 824 and four rebuilds cost 600 with two completed. Post-opening utilization was 74.3%. See the [JSON report](examples/rts-engineer.json).

### Get an AI to compete

The API reference and example scripts are English in both interface languages. Use the exact API identifiers and enum values. Your own group names, orders, signals, goals, phases and notes may use Chinese or any other language.

Open **Guide** and select **Copy for AI** or **Export Markdown**. Send the brief and your tactical preferences to an AI. Ask for a downloadable UTF-8 `.js` file and upload it. The brief contains the current map, roster size, API, limits and compilable examples. It excludes player scripts.

| Topic | Reference |
|---|---|
| Objectives, economy, units, vision and event directory | [Game mechanics](MECHANICS.en.md) |
| Script syntax, orders and event payloads | [Strategy API](STRATEGY.en.md) |
| Complete AI prompts for map 0729 | [Standard](examples/ai-strategy-arena-rts-0729-api.en.md) · [Large](examples/ai-strategy-arena-rts-200-0729-api.en.md) |
| Signals and battlefield intelligence | [Squad command](examples/rts-groups.en.js) · [Adaptive reserve](examples/rts-awareness.en.js) |
| Extending events and rules | [Developer guide](CONTRIBUTING.md#english) |

Try map seed `0729` and behavior seed `0` with Squad command against Three-lane defense. Inspect the group ammo warning and the resulting signal in the decision log. Side-swapped evaluation runs two games on each of three maps to compare strategies across starting positions.

### Build and publish

Use Node.js 22. The parser is vendored, so building requires no dependency installation.

```sh
node build.mjs
node --test test/*.test.cjs
```

Rebuild after editing `src/`. The build generates the standalone game, bilingual manuals and examples. Source lives on `main`. GitHub Pages serves `index.html` from the root of `gh-pages`. Browser tests require Playwright and Chromium. See the [developer guide](CONTRIBUTING.md#english).

[Acorn license](src/vendor/acorn.LICENSE)
