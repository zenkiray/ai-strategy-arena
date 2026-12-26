# AI 弈场 · 事件与发布维护

[English](#english)

## 版本与更新日志

每次发布前，在 [src/releases.json](src/releases.json) 开头添加一条记录，写明 `version`、`date` 和逐项对应的 `zh`、`en` 更新内容。按用户可见的变化分条写明影响和必要的迁移步骤。保留以往记录。破坏兼容性时升级主版本，兼容功能升级次版本，修复升级补丁版本。策略 API 版本独立维护。

运行 `node build.mjs` 生成 [更新日志](CHANGELOG.md)、单文件游戏、英文策略指南和双语机制手册。CI 对比合并请求或主分支推送前后的代码，修改 `src/`、`build.mjs` 或 `index.html` 时检查是否新增版本并保留历史。可用 `node test/releases-browser.mjs` 检查更新日志。

策略规范、提示词和模板以 [handbook.js](src/handbook.js)、[guide.js](src/guide.js)、[tactics.js](src/tactics.js) 为统一英文来源。界面语言切换不能改变 API 或脚本内容。不要翻译玩家自定义文本。

## 人数上限与兵工厂

对战房间将每方人数上限传给 RTS.create，预览、回放、换边评测使用相同入口。[编制解析](src/commander.js)限制开局公式可用的操作。[对战规则](src/ops.js)根据本局上限和预算计算开局，避免修改已保存的脚本。[兵工厂](src/factory.js)统一处理训练、扣费、取消和退款。生产事件经本方收件箱进入事件调度器。改动后运行 `node --test test/factory.test.cjs` 和 `node test/factory-browser.mjs`。

[经济规则](src/ops.js)按实际训练帧数计算满产开销。基础收入须低于任意兵种的持续开销，占一处后须高于最贵的满产组合。修改价格、训练时间或收入后，运行 `node --test test/factory.test.cjs` 验证零点、占点、失点的连续生产余额。[塔址施工](src/construction.js)管理一次性扣款、协作进度和重建事件。用 `node --test test/commander.test.cjs` 验证。

[兵工厂建筑](src/industry.js)处理选址、施工和拆除。[生产队列](src/factory.js)只根据投产数量调整剩余训练速度。用 `node --test test/industry.test.cjs` 检查三种地图的满产收支、摧毁、拆除和退款，再用 `node test/industry-browser.mjs` 检查观战与战报。

## 司令部模块

[战况统计](src/strategic-intel.js)按阵营保留最近 61 个秒样本，只读取本方观测和本方累计计数。[司令部](src/command.js)维护阈值、冷却、优势状态和目标，产生 `command.*` 事件。[调度器](src/events.js)负责延时、预算和派发。需要响应这些消息的战术放入[策略模板](src/tactics.js)。调整阈值时同步运行[司令部测试](test/command.test.cjs)，两种语言的参数范围都从同一份配置生成。

### 增加判断、状态还是事件

- 战术选择放在策略里。用 `command.review` 或 `every` 读取 `getCommandState()`，根据持续时间和趋势决定是否行动。示例见[分组作战](examples/rts-groups.js)。
- 新的状态表在 [command-state.js](src/command-state.js) 增加采集函数，登记到 `collectors`。能从当前观测算出的值按需计算。跨轮次只在 `observe` 保存必要的时间戳和计数，及时清理阵亡和解散记录。只读本方公开观测，不直接取全局敌军列表。
- 限时协防的调令、优先级和到期释放在 [group-support.js](src/group-support.js)。状态采集函数不能下令。用 [command-state.test.cjs](test/command-state.test.cjs) 检查可见性、优先级、撤回、超时和归队。同步更新英文规范、AI 提示和双语机制说明。
- 对于轮询之间可能丢失、需要独立响应的瞬间变化，先检查已有事件，再按下方流程扩展。

## 决策协议

[协议定义](src/decision-contract.js)集中声明命令及字段。[调度器](src/decision.js)向唯一入口 `decide(context)` 派发事件。新增动作时同步检查提交条件、资源版本、回执及重放。离线脚本由受限解释器执行。宿主可以用 `BattleOps.provider(decide, timeoutSeconds)` 和 `await RTS.createAsync(map, programs, behaviorSeed, unitLimit)` 接入异步实现。适配器收到独立快照和取消信号，返回数组或 Promise。不可将凭据放进 HTML 或玩家脚本。

## 事件新增流程

1. 在 [机制手册](MECHANICS.md) 末尾的检查表里写清谁能观察、怎样触发、怎样恢复和什么情况会取消。检查战争迷雾，避免向另一方泄露隐蔽单位的实时状态。
2. 在 [event-catalog.js](src/event-catalog.js) 找到事件所属对象。公开标识格式为 `domain.change`。新增时只填写变化部分，例如在 `Unit` 下声明 `SupplyDelivered`，系统会生成 `unit.supplyDelivered`。同一类事件尽量成对设计开始与结束、跌破与恢复。声明中文标签、触发条件、专属字段类型与延时，延时以 0.2 秒的决策轮计算。
3. 在英文事件目录中写入英文名称和触发条件。在 [events.zh.js](src/locales/events.zh.js) 补充玩家手册用的中文翻译。在 [event-sources.js](src/event-sources.js) 从己方快照或战斗收件箱识别状态变化，通过 `K.UnitSupplyDelivered` 这样的目录键发布。禁止直接执行玩家函数。计时、派发和防循环集中在 [events.js](src/events.js)。
4. 仅向脚本公开目录声明的字段。检测器内部版本号等元数据留在引擎。修改事件参数或语义导致旧脚本失效时，升级事件目录版本并更新内置策略。新增兼容事件无需升级版本。
5. 在 [测试](test/events.test.cjs) 覆盖触发、延时、重复抑制、失效和双方视野。运行构建与测试。事件数、编辑器参考、玩家手册和 AI 提示词由目录生成，不要手改生成文件。

## 本地检查

```sh
node build.mjs
node --test test/*.test.cjs
node test/locale-browser.mjs
node test/guide-browser.mjs
node test/strategy-browser.mjs
node test/large-browser.mjs
```

浏览器测试可使用本地安装的 Playwright 和 Chromium，或设置 `PLAYWRIGHT_PATH` 指向已有的 playwright-core。`ARENA_URL` 可指定已发布页面，供语言切换测试使用。不要提交本地策略库、个人脚本、浏览器数据或凭据。

## 代码与部署

`main` 保存源文件和生成物。发布时将本次验证过的 `index.html` 复制到单独的 `gh-pages` 工作树根目录，保留 `.nojekyll`，正常提交和推送。首次使用后检查 Pages 构建状态并测试中英文链接。更换站点来源后浏览器存储会分开。

<a id="english"></a>

## English

### Game releases and changelog

Prepend a release to [src/releases.json](src/releases.json) with `version`, `date` and matching `zh` and `en` lists. Explain user impact and any migration steps. Keep previous entries. Bump major for breaking changes, minor for compatible features and patch for fixes. The strategy API has its own version.

Run `node build.mjs` to generate the [changelog](CHANGELOG.md), standalone game, English API reference and bilingual player manuals. CI compares the pull request or main push against its base. Changes to `src/`, `build.mjs` or `index.html` require a new release and retained history. Run `node test/releases-browser.mjs` to check the viewer.

Keep the API, briefs and templates in English in [handbook.js](src/handbook.js), [guide.js](src/guide.js) and [tactics.js](src/tactics.js). UI language changes must leave them identical. Preserve player-authored text verbatim.

### Unit limits and factory

Pass the room limit into RTS.create for previews, live matches, replays and evaluations. The [interpreter](src/commander.js) restricts roster formulas. [Battle rules](src/ops.js) resolve a fresh roster for each match. The [factory](src/factory.js) owns training, payment, cancellations and refunds. Its events use the owner's private inbox. Run `node --test test/factory.test.cjs` and `node test/factory-browser.mjs` after changes.

[Economy rules](src/ops.js) use actual rounded training ticks. Zero posts must earn less than the cheapest sustained mix and one post more than the most expensive. Run `node --test test/factory.test.cjs` after changing unit prices, durations or income. [Construction](src/construction.js) handles site charges, shared progress and rebuild events. Verify with `node --test test/commander.test.cjs`.

[Field construction](src/industry.js) owns placement, construction and demolition. The [training queue](src/factory.js) adjusts remaining work when the online count changes. Run `node --test test/industry.test.cjs` and `node test/industry-browser.mjs` for throughput, damage, demolition, refunds and reports.

### Command modules

[Strategic intelligence](src/strategic-intel.js) retains 61 one-second samples per side from friendly counters and permitted observations. [Command](src/command.js) owns thresholds, cooldowns, advantage transitions and objectives. The [dispatcher](src/events.js) handles budgets and delivery. Keep responses in [strategy templates](src/tactics.js). Both guides use the same threshold definitions. Run [command tests](test/command.test.cjs) when changing the contract.
### Choosing a strategy, state field or event

- Keep tactics in scripts. Read `getCommandState()` from `command.review` or `every`. Use durations and trends to make decisions. See [Group tactics](examples/rts-groups.en.js).
- Add a projection to `collectors` in [command-state.js](src/command-state.js) for a new table. Compute derived fields on demand. Keep only bounded counters and timestamps in `observe`. Drop dead units and disbanded groups. Use one side’s observations and never read the global enemy roster.
- [group-support.js](src/group-support.js) owns relief orders, priorities and deadlines. Collectors cannot issue orders. Verify visibility, priority, recall, timeout and mission resumption with [command-state.test.cjs](test/command-state.test.cjs). Update the English API, prompt and bilingual mechanics.
- Consider a new event when a transient change may disappear between polls and needs its own response. Check existing callbacks first.

### Adding an event

1. Use the [mechanics checklist](MECHANICS.en.md) to identify the observer, trigger, reset, delay, fields, cancellation and reproducible scenario. Respect fog of war.
2. Add an entry in [event-catalog.js](src/event-catalog.js). The public kind is `domain.change`. For example, declaring `SupplyDelivered` under `Unit` creates `unit.supplyDelivered`. Specify the label, trigger, field types and delay in 0.2-second rounds. Consider a matching recovery event.
3. Write the English label and trigger in the event catalog. Add the Chinese player manual translation to [events.zh.js](src/locales/events.zh.js). Publish an edge from [event-sources.js](src/event-sources.js) using the generated key, such as `K.UnitSupplyDelivered`. Detection uses one side’s snapshots and combat inbox. Only the [dispatcher](src/events.js) queues events and manages chain limits.
4. Keep internal metadata private. Only declared fields reach scripts. Bump the catalog version for incompatible changes and refresh strategies. Compatible additions do not need a version bump.
5. Test timing, suppression, cancellation and visibility in [events.test.cjs](test/events.test.cjs). Rebuild the generated game, prompts and manuals. Both languages use the same event contract.

### Verification and deployment

The commands above run the build, Node tests and browser checks. Install Playwright and Chromium separately for browser tests or point `PLAYWRIGHT_PATH` at an existing playwright-core. Set `ARENA_URL` to exercise a deployed site in the language test.

Keep sources and generated artifacts on `main`. Copy the verified `index.html` into the root of a separate `gh-pages` worktree, keep `.nojekyll`, commit and push normally. Check the Pages deployment and both language links. Keep credentials, private strategies and browser data out of Git.
