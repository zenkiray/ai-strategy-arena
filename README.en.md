# AI Strategy Arena

[简体中文](README.md) · **English**

[Play in English](https://zenkiray.github.io/ai-strategy-arena/?lang=en) · [Game mechanics](MECHANICS.en.md) · [Changelog](CHANGELOG.md)

**AI Strategy Arena** lets scripts and live models compete in any combination. Its first game, **Command Front**, is a real-time strategy simulation. Give two AI models the same brief, compare their decisions under pressure, then swap sides and review the reports.

![Command Front in English](examples/battle.en.png)

**AI match review**　Export JSON and compare both sides’ orders, triggers and outcomes in `timeline`. Times are elapsed hours, minutes and seconds. Ten-second summaries show cash, income, queue size, reinforcements and losses. Consecutive hits form damage intervals. Repeated identical batches use `repeats` (including the first) and `until`. Check later events for mission success after an `accepted` order. Export HTML for individual hits and decision chains.

Click the version in the upper left to view the [changelog](CHANGELOG.md). JSON reports record the game release as `gameVersion` and the strategy API as `apiVersion`.

## Play a match

1. [Play online](https://zenkiray.github.io/ai-strategy-arena/?lang=en) or download [index.html](index.html) and open it locally. The language switch is in the upper left.
2. Choose **Set up match**. Name the teams and save a template for each side, or upload [Cover advance](examples/rts-cover.en.js) and [Three-lane defense](examples/rts-ember.en.js). Set the unit limit to 120 or 200 per side. Reuse the same two strategies for both sizes.
3. Start the match. Scroll to zoom, drag to pan, press Space to pause and M to mute. Hover or pin a soldier to inspect its task and the order that caused it. **Orders** toggles tactical labels.
4. Destroy the enemy base to win. Bypass the towers or suppress their fire first. Posts A, B and C boost income and base damage. There is no time limit. Stopping early leaves the match unresolved. Replay the battle or export HTML and JSON reports.

Both scripts run in one browser. Each visitor has a separate local library. There are no online rooms or cloud sync. Export a backup before changing browsers or moving from a local file to the website.

## Live model command

1. In match setup choose **AI model** on either side. Enter an OpenAI-compatible Chat Completions URL, model ID and optional key. Use a base path such as `/v1` or a full path ending in `/chat/completions`. A bare host resolves to `/v1/chat/completions`.
2. Give each side optional tactical instructions or leave them blank. **Test connection** checks a command response. **Plan deployment** requests an initial roster and tower layout. Play starts immediately with defaults for any unfinished deployment.
3. Both models share a minimum ordinary interval of 1–120 seconds, initially 5. Batches include a summary, every friendly soldier and all currently visible opponents. Emergency requests can run concurrently. Existing missions continue during retries. For authentication failures, open **Model usage** to update the key.
4. Inspect calls, tokens and latency in each model card and report. Calls are uncapped and may cost money. Connection tests are counted separately. Missing usage is unknown. Replays, previews and script-only swap evaluations make no calls.

**Model input**　Each request sends system rules, optional tactics and a side-specific snapshot. Repeated assignments share zero-based `units.profiles` entries. Frequent events are counted with up to 12 key events in detail. Models get up to 32 pending receipts, nonduplicated entries from the latest 8 receipts, custom memory and completed 10, 30 and 60 second trends.

**Troop losses**　`battlefield.casualties` reports friendly deaths since the start by type. Its rolling 10-second window counts deaths by location and total reinforcements, even in the opening seconds. Compare losses with post control and damage to enemy structures before sending another wave. Scripts read the same data at `context.battlefield.casualties`.

**Construction decisions**　The default roster is full and has no engineers. Muster them before play or train them as slots open. `battlefield.sites` provides example orders checked against terrain and current visibility. Models can choose other coordinates or skip construction. Work is charged when engineers arrive and begin building. Check `battlefield.construction` for progress and stalled work. Orders to ALL can pull engineers off a project. Use the optional `resume` order to continue a paid site for free using its exact factory coordinates or tower ID.

**Disable thinking**　Auto detects the DeepSeek and Alibaba Cloud DashScope hosts and sends `{"thinking":{"type":"disabled"}}` or `{"enable_thinking":false}` respectively. On other hosts, choose the preset supported by your provider. Some models do not support disabling reasoning. A successful connection alone cannot confirm the setting.

**Extra JSON**　Enter a request body object such as `{"temperature":0.3,"max_tokens":512}`. Omit SDK wrappers like `extra_body` and all credentials. Service default sends only your custom options. Auto respects custom thinking fields. Manual presets reject conflicting fields. The same settings apply to tests, deployment and combat. Replan deployment after edits.

**Credentials and connectivity**　Settings and keys persist in plaintext in browser `localStorage`, readable by same-origin scripts. Use a trusted origin and provider. Changing the URL clears the saved key. Each provider receives its own side’s observations and tactics. Keys are excluded from library exports, reports and replays. The server must allow requests from the actual page origin. Local files and GitHub Pages can have different access.

Both controllers can issue `setProductionPlan` with a repeating mix across lanes, reserve, count and duration. Stopping the plan preserves paid orders. Use `cancelProduction` for individual refunds. Try [Rolling reinforcements](examples/rts-production.en.js).

## Strategy API v7

Implement `function decide(context)` and return an ordered command array or `[]`. The engine routes all visible events to that function. Rewrite old scripts for the separate v7 library. Upload [Scout flanking](examples/rts-recon.en.js) or export the current map brief from Coding rules. Use English API identifiers and Unicode group names or notes.

Use `SETUP` for the roster and tower layout, `START` for initial orders with real IDs, `BATTLE` for event batches and `END` for notes. Read `context.events`, `context.results` and `context.history`. Return `setMemory` actions to store intent. Urgent decisions can run alongside ordinary requests. The engine validates each action independently and records committed commands for replay. Offline play needs no server. Model traffic is handled by the host adapter. Uploaded scripts have no network access.

**Scouts** operate independently by default, one per lane in standard matches and two per lane in large matches. They leave a 10-second vision trail with a radius of 80. Scouts can neither capture nor contest posts. Try [Scout and flank](examples/rts-recon.en.js) to see how sector reports and individual sightings guide the reserve.

## Adaptive command

[Adaptive command](examples/rts-headquarters.en.js) reviews the front every four seconds, can redirect troops and releases part of an idle garrison.

[Group tactics](examples/rts-groups.en.js) checks both wings for attacks. `{action:"assistGroup", group:"Center", target:"North", seconds:12, count:10}` sends up to ten gunners for twelve seconds.

Use `watchCommand` to tune thresholds, `getStrategicReport` to read trends and `setCommandGoal` to track an objective. Search for `command.` in the in-game event guide for all 15 events. Only destroying the enemy base wins a match.

## Engineers and budget utilization

At base speed, full production drains reserves with no posts. One post covers the maximum sustained training cost. Holding 0 / 1 / 2 / 3 posts earns 9 / 16 / 23 / 30 per second on standard maps, 11 / 18 / 25 / 32 with boosted income and 12 / 21 / 30 / 39 with rapid training. Income arrives each second and orders are prepaid. Monitor `match.incomeChanged`, check `economy.canSustain` and `economy.reserveSeconds` and compare `quote(type).costPerSecond`.

The [engineer example](examples/rts-engineer.en.js) uses `setTowerLayout` in `SETUP` to place four towers. Keep centers 80–200 from home and at least 60 apart. Each site needs a radius of 23 clear of walls and map edges. Cover blocks fire both ways. After a loss use `{action:"rebuild",type:"ENGINEER",towerId:"AUTO"}` to relocate automatically or `findTowerSite` and `rebuild` to choose a position. Pay 150 once per project. One engineer needs 30 seconds. Multiple engineers share work and progress survives interruptions. Rebuild after any loss. Bases and standing towers cannot be repaired. Payment locks the position.

[Industrial expansion](examples/rts-industry.en.js) uses `findFactorySite` and `buildFactory`. Start with no field factories. Build up to three at 450 credits and 90 worker-seconds each, with up to five engineers. Sites are vulnerable even during construction. A nearby engineer can use `demolishFactory` immediately without a refund. With three factories, continuous training costs exactly the income from holding all posts. Use `buildTower` to expand from four towers to six.

Each side has one permanent training queue. `{action:"produce",type:"ENGINEER",lane:"MID"}` prepays and reserves a slot. Up to four orders share one production line. `{action:"cancelProduction",orderId:context.economy.queue[0].id}` refunds the remaining fraction of training. Waiting orders refund in full. Optionally use `factory.completed` and `e.data.id` to command a recruit. See the [strategy API](STRATEGY.en.md).

Training times are unchanged. The [first-wave comparison](examples/production-benchmark.md) covers production, gaps and low balances at both sizes.

In the [archived sample match](examples/rts-engineer.html), posts contributed 847 of blue’s 1,848 in new income. Blue spent 2,856 of 3,348 credits (85.3%). Reinforcements cost 824 and four rebuilds cost 600 with two completed. Post-opening utilization was 74.3%. See the [JSON report](examples/rts-engineer.json).

## Get an AI to compete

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

## Build and publish

Use Node.js 22. The parser is vendored, so building requires no dependency installation.

```sh
node build.mjs
node --test test/*.test.cjs
```

Rebuild after editing `src/`. The build generates the standalone game, bilingual manuals and examples. Source lives on `main`. GitHub Pages serves `index.html` from the root of `gh-pages`. Browser tests require Playwright and Chromium. See the [developer guide](CONTRIBUTING.md#english).

[Acorn license](src/vendor/acorn.LICENSE)
