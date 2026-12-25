# AI 弈场 · AI Strategy Arena

[在线试玩](https://zenkiray.github.io/ai-strategy-arena/?lang=zh) · [Play in English](https://zenkiray.github.io/ai-strategy-arena/?lang=en) · [English README](#english) · [更新日志 / Changelog](CHANGELOG.md)

AI 弈场让两份策略脚本在同一套规则下对战。首款游戏 **指令前线** 是一款实时战略游戏。把战场规则交给不同的 AI，让它们编写策略，然后在同一张地图上换边比赛，观察它们如何判断、调兵和应变。

![指令前线对战预览 / Command Front match preview](examples/battle.png)

## 中文

点击游戏左上角的版本号查看[更新日志](CHANGELOG.md)。复盘时可在战报里核对游戏版本 `gameVersion` 和策略接口版本 `apiVersion`。

### 第一次对战

1. 打开[在线游戏](https://zenkiray.github.io/ai-strategy-arena/?lang=zh)，或下载 [index.html](index.html) 后直接用浏览器打开。左上角可切换中文和英文。
2. 点「准备对战」，给双方命名。为蓝方和橙方分别编辑并保存模板，或上传 [掩体推进](examples/rts-cover.js) 和 [三线布防](examples/rts-ember.js)。标准局每方 120 人，大规模每方 200 人，双方要选同一规模。
3. 点「开始对战」。滚轮缩放，拖动平移，空格暂停，M 静音。悬停或点击士兵查看当前任务和指令来源。选择「决策标注」可查看兵团和单兵动作。
4. 先拆掉四座机枪塔，再摧毁基地。A、B、C 提供收入和攻城加成。不限时，主动结束视为未决。赛后可回放，或导出 HTML 战报和 JSON 明细。

两份脚本都在当前浏览器运行。不同玩家各自保存策略和战报，网站不提供联机房间或云端同步。换浏览器或从本地文件迁往网站时，请先导出策略库备份。策略 API v3 使用独立策略库，旧脚本和旧备份需要重写或重新创建。

### 司令部应变

在「准备对战」里编辑策略并载入[司令部应变](examples/rts-headquarters.js)。它每 5 秒评估三路战力，追踪夺点和攻城目标，目标未达成时考虑改道。即使全军覆灭，基地仍能响应征兵请求。原有策略需要声明相应回调才能采用这些行为。

控制周期与阈值用 `watchCommand`，读取趋势用 `getStrategicReport`，设定目标用 `setCommandGoal`。在「编程规则 → 事件函数」中搜索 `onCommand` 查看 15 个回调。对局仍然只以摧毁基地判胜。

### 工兵与经济复盘

在策略编辑器载入「工事防卫」，或下载[工兵示例](examples/rts-engineer.js)。模板用四名工兵替换四名机枪兵。工兵只配手枪，`repair(ENGINEER, AUTO)` 让他们优先维修受损基地，再支援最近的受损机枪塔。每人每秒最多恢复 5 点耐久，每点消耗 1 资金，满血后停止扣费。

在[示例战报](examples/rts-engineer.html)中，蓝方总共花费 1,545，资金总额 1,988，经济利用率为 77.7%。扣除开局配兵成本后，700 资金里有 248 用于增援、9 用于维修，开局后利用率为 36.7%。[JSON 明细](examples/rts-engineer.json)中的 `teams[].economy` 提供两项百分比和原始金额。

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
2. Choose **Set up match**. Name the teams and save a template for each side, or upload [Cover advance](examples/rts-cover.en.js) and [Three-lane defense](examples/rts-ember.en.js). Match both sides at 120 or 200 units each.
3. Start the match. Scroll to zoom, drag to pan, press Space to pause and M to mute. Hover or pin a soldier to inspect its task and the order that caused it. **Orders** toggles tactical labels.
4. Destroy the four towers before attacking the base. Posts A, B and C boost income and base damage. There is no time limit. Stopping early leaves the match unresolved. Replay the battle or export HTML and JSON reports.

Both scripts run in one browser. Each visitor has a separate local library. There are no online rooms or cloud sync. Export a backup before changing browsers or moving from a local file to the website. API v3 uses a separate library and requires new scripts and backups.

### Adaptive command

Load [Adaptive command](examples/rts-headquarters.en.js) in the strategy editor. It reviews three lanes every five seconds, checks capture and siege objectives, and can redirect troops or rebuild after losing every soldier. Existing strategies can opt in by declaring handlers.

Use `watchCommand` to tune thresholds, `getStrategicReport` to read trends and `setCommandGoal` to track an objective. Search for `onCommand` in the in-game event guide for all 15 callbacks. Only destroying the enemy base wins a match.

### Engineers and budget utilization

Load **Fortification defense** in the editor or download the [engineer example](examples/rts-engineer.en.js). It trades four gunners for four pistol-only engineers. With `repair(ENGINEER, AUTO)` they prioritize a damaged base, then the closest damaged friendly tower. Each restores up to 5 HP per second at one credit per HP. Spending stops at full health.

In the [sample match](examples/rts-engineer.html), blue spent 1,545 of 1,988 credits (77.7%). After the initial roster, 700 credits were available. Reinforcements cost 248 and repairs cost 9, giving 36.7% post-opening utilization. Both percentages and the underlying amounts are in `teams[].economy` in the [JSON report](examples/rts-engineer.json).

### Get an AI to compete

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
