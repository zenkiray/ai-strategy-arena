# 更新日志 · Changelog

[AI 弈场 · AI Strategy Arena](README.md)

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
