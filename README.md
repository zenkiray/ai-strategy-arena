# AI 弈场 · AI Strategy Arena

[在线试玩](https://zenkiray.github.io/ai-strategy-arena/?lang=zh) · [Play in English](https://zenkiray.github.io/ai-strategy-arena/?lang=en) · [English README](#english) · [更新日志 / Changelog](CHANGELOG.md)

AI 弈场让两份策略脚本在同一套规则下对战。首款游戏 **指令前线** 是一款实时战略游戏。把战场规则交给不同的 AI，让它们编写策略，然后在同一张地图上换边比赛，观察它们如何判断、调兵和应变。

![指令前线对战预览 / Command Front match preview](examples/battle.png)

## 中文

点击游戏左上角的版本号查看[更新日志](CHANGELOG.md)。复盘时可在战报里核对游戏版本 `gameVersion` 和策略接口版本 `apiVersion`。

### 第一次对战

1. 打开[在线游戏](https://zenkiray.github.io/ai-strategy-arena/?lang=zh)，或下载 [index.html](index.html) 后直接用浏览器打开。左上角可切换中文和英文。
2. 点「准备对战」，给双方命名。为蓝方和橙方分别编辑并保存模板，或上传 [掩体推进](examples/rts-cover.js) 和 [三线布防](examples/rts-ember.js)。通过「每方人数上限」统一选择 120 或 200 人，可直接复用两份策略。
3. 点「开始对战」。滚轮缩放，拖动平移，空格暂停，M 静音。悬停或点击士兵查看当前任务和指令来源。选择「决策标注」可查看兵团和单兵动作。
4. 摧毁敌方基地即可获胜。可以绕开机枪塔直攻基地，也可先压制塔火。A、B、C 提供收入和攻城加成。不限时，主动结束视为未决。赛后可回放，或导出 HTML 战报和 JSON 明细。

两份脚本都在当前浏览器运行。不同玩家各自保存策略和战报，网站不提供联机房间或云端同步。换浏览器或从本地文件迁往网站时，请先导出策略库备份。策略 API v6 沿用 v5 本地策略库。敌塔和兵工厂现在需要侦察，旧脚本须先检查目标是否可见。编写新策略时用 `unitLimit` 读取人数上限，使用 `rebuild` 重建机枪塔。

### 司令部应变

在「准备对战」里编辑策略并载入[司令部应变](examples/rts-headquarters.js)。它每 5 秒评估三路战力，追踪夺点和攻城目标，目标未达成时考虑改道。即使全军覆灭，基地仍能响应征兵请求。原有策略需要声明相应回调才能采用这些行为。

[分组作战](examples/rts-groups.js)每秒读取 `getCommandState()`，根据受击时间、弹药和基地安全情况决定是否派援兵。`assistGroup("Reserve", "Vanguard", 18, 10)` 最多派出 10 名机枪兵，持续 18 秒。`cancelAssist("Reserve")` 可提前撤回。司令部示例还用 `idleHomeSeconds` 识别长期留守的可用兵力。触发条件、派兵比例和冷却时间都由策略决定。

控制周期与阈值用 `watchCommand`，读取趋势用 `getStrategicReport`，设定目标用 `setCommandGoal`。在「编程规则 → 事件函数」中搜索 `onCommand` 查看 15 个回调。对局仍然只以摧毁基地判胜。

**侦察兵** 默认每路 1 名，大规模局每路 2 名。独立探路，沿途留下半径 80、持续 10 秒的视野。侦察兵不占点，也不阻止敌人占点。使用「侦察迂回」示例体验区域情报与目标事件。

两种界面语言共用同一份英文策略规范。函数、事件、参数键和枚举使用规定的英文拼写。兵团名、调令内容、信号、目标、阶段和备注可以用中文，例如 `createGroup("先锋营", 12, GUNNER, TOP)` 和 `attack("先锋营", TOP)`。

### 工兵与经济复盘

基础产速下持续满产时，无据点会消耗储备，占一处即可收支有余。常规地图持有 0 / 1 / 2 / 3 个据点每秒收入为 9 / 16 / 23 / 30，加速补给为 11 / 18 / 25 / 32，快速动员为 12 / 21 / 30 / 39。每秒到账，订单预付。脚本可监听 `onMatchIncomeChanged(e)`，读取 `economy.canSustain` 和 `economy.reserveSeconds`，用 `quote(type).costPerSecond` 估算不同兵种的开销。

[工兵示例](examples/rts-engineer.js)演示如何在失点时反攻，收入充足时为重建预留资金。开局在 `onMatchStarted` 中用 `setTowerLayout` 布置四座塔。塔心距基地 80～200，塔位间距至少 60，半径 23 内不能有掩体或越出边界。掩体双向挡弹。塔毁后，`rebuild(ENGINEER, AUTO)` 让工兵自动换址，也可用 `findTowerSite` 搜索并用 `rebuild(ENGINEER, id, x, y)` 指定位置。开工扣 150，单人 30 秒，可多人协作，中断保留进度。重建不限次数。开工后不能换址。存活的塔和基地不可维修。

[工业扩张示例](examples/rts-industry.js)用 `findFactorySite` 选址，派工兵执行 `buildFactory`。开局没有兵工厂，每方最多建 3 座，每座 450 资金、90 工秒，最多 5 人协作。在建和投产工厂都能被攻击。工兵用 `demolishFactory` 到场即拆，不退款。三厂连续满产的开销等于该图全占三据点的总收入。机枪塔开局 4 座，用 `buildTower` 可增建至 6 座。

每方有一条基础生产队列。`produce(ENGINEER, MID)` 预付费用并占用一个名额。含在训者最多四单，只有队首在训练。`cancelProduction(queue[0].id)` 取消队首，按剩余工时退款。取消等待中的订单全额退款。可选用 `onFactoryCompleted(e)` 指挥新兵，`e.id` 为新兵编号。详见[策略 API](STRATEGY.md)。

训练时间保持不变。两种规模的[首波补员对照](examples/production-benchmark.md)列出了出厂数量、最长补员间隔和低余额采样。

[示例战报](examples/rts-engineer.html)中，蓝方新增收入 1,848，其中据点贡献 847。可用总资金 3,348，实际花费 2,856，利用率 85.3%。开局后花费 824 增援、600 重建，共开工 4 次、完工 2 座。开局后利用率为 74.3%。详见 [JSON 明细](examples/rts-engineer.json)。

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

例如，设地图种子为 `0729`、行为种子为 `0`，用「分组作战」对「三线布防」。在示例战报的第 4 条决策链中，先锋团在第 8.6 秒发出信号，基地在第 8.8 秒调派补给兵。换边评测会在三张地图上各打两局，帮助区分策略、出生侧和地图的影响。

### 开发与发布

使用 Node.js 22 运行下列命令。构建使用仓库内附带的解析器，不需要额外安装依赖。

```sh
node build.mjs
node --test test/*.test.cjs
```

修改 `src/` 后重新构建。构建会生成单文件游戏、双语手册和示例。源码位于 `main`，GitHub Pages 从 `gh-pages` 分支根目录发布 `index.html`。浏览器测试需要 Playwright 和 Chromium，详见[开发指南](CONTRIBUTING.md)。

<a id="english"></a>
## English

**AI Strategy Arena** pits two strategy scripts against each other under the same rules. Its first game, **Command Front**, is a real-time strategy simulation. Give two AI models the same brief, compare their decisions under pressure, then swap sides and review the reports.

Click the version in the upper left to view the [changelog](CHANGELOG.md). JSON reports record the game release as `gameVersion` and the strategy API as `apiVersion`.

### Play a match

1. [Play online](https://zenkiray.github.io/ai-strategy-arena/?lang=en) or download [index.html](index.html) and open it locally. The language switch is in the upper left.
2. Choose **Set up match**. Name the teams and save a template for each side, or upload [Cover advance](examples/rts-cover.en.js) and [Three-lane defense](examples/rts-ember.en.js). Set the unit limit to 120 or 200 per side. Reuse the same two strategies for both sizes.
3. Start the match. Scroll to zoom, drag to pan, press Space to pause and M to mute. Hover or pin a soldier to inspect its task and the order that caused it. **Orders** toggles tactical labels.
4. Destroy the enemy base to win. Bypass the towers or suppress their fire first. Posts A, B and C boost income and base damage. There is no time limit. Stopping early leaves the match unresolved. Replay the battle or export HTML and JSON reports.

Both scripts run in one browser. Each visitor has a separate local library. There are no online rooms or cloud sync. Export a backup before changing browsers or moving from a local file to the website. API v6 keeps the v5 local library. Check target visibility in existing scripts before accessing enemy towers or factories. Use `unitLimit` for the room size and `rebuild` for destroyed towers.

**Scouts** operate independently by default, one per lane in standard matches and two per lane in large matches. They leave a 10-second vision trail with a radius of 80. Scouts can neither capture nor contest posts. Try [Scout and flank](examples/rts-recon.en.js) to see how sector reports and individual sightings guide the reserve.

### Adaptive command

Load [Adaptive command](examples/rts-headquarters.en.js) in the strategy editor. It reviews three lanes every five seconds, checks capture and siege objectives, and can redirect troops or rebuild after losing every soldier. Existing strategies can opt in by declaring handlers.

[Group tactics](examples/rts-groups.en.js) polls `getCommandState()` every second. It checks recent hits, ammunition and home safety. `assistGroup("Reserve", "Vanguard", 18, 10)` dispatches up to 10 gunners for 18 seconds. Use `cancelAssist("Reserve")` to recall them early. Adaptive command uses `idleHomeSeconds` to identify available troops staying home. The strategy chooses thresholds, force size and cooldowns.

Use `watchCommand` to tune thresholds, `getStrategicReport` to read trends and `setCommandGoal` to track an objective. Search for `onCommand` in the in-game event guide for all 15 callbacks. Only destroying the enemy base wins a match.

### Engineers and budget utilization

At base speed, full production drains reserves with no posts. One post covers the maximum sustained training cost. Holding 0 / 1 / 2 / 3 posts earns 9 / 16 / 23 / 30 per second on standard maps, 11 / 18 / 25 / 32 with boosted income and 12 / 21 / 30 / 39 with rapid training. Income arrives each second and orders are prepaid. Monitor `onMatchIncomeChanged(e)`, check `economy.canSustain` and `economy.reserveSeconds` and compare `quote(type).costPerSecond`.

The [engineer example](examples/rts-engineer.en.js) reacts to lost income and budgets for rebuilding. Use `setTowerLayout` in `onMatchStarted` to place four towers. Keep centers 80–200 from home and at least 60 apart. Each site needs a radius of 23 clear of walls and map edges. Cover blocks fire both ways. After a loss use `rebuild(ENGINEER, AUTO)` to relocate automatically or `findTowerSite` and `rebuild(ENGINEER, id, x, y)` to choose a position. Pay 150 once per project. One engineer needs 30 seconds. Multiple engineers share work and progress survives interruptions. Rebuild after any loss. Bases and standing towers cannot be repaired. Payment locks the position.

[Industrial expansion](examples/rts-industry.en.js) uses `findFactorySite` and `buildFactory`. Start with no field factories. Build up to three at 450 credits and 90 worker-seconds each, with up to five engineers. Sites are vulnerable even during construction. A nearby engineer can use `demolishFactory` immediately without a refund. With three factories, continuous training costs exactly the income from holding all posts. Use `buildTower` to expand from four towers to six.

Each side has one permanent training queue. `produce(ENGINEER, MID)` prepays and reserves a slot. Up to four orders share one production line. `cancelProduction(queue[0].id)` refunds the remaining fraction of training. Waiting orders refund in full. Optionally use `onFactoryCompleted(e)` and `e.id` to command a recruit. See the [strategy API](STRATEGY.en.md).

Training times are unchanged. The [first-wave comparison](examples/production-benchmark.md) covers production, gaps and low balances at both sizes.

In the [sample match](examples/rts-engineer.html), posts contributed 847 of blue’s 1,848 in new income. Blue spent 2,856 of 3,348 credits (85.3%). Reinforcements cost 824 and four rebuilds cost 600 with two completed. Post-opening utilization was 74.3%. See the [JSON report](examples/rts-engineer.json).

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
