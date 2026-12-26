# AI Strategy Arena · Command Front | Game mechanics

Game v5.1.5 · Strategy API v7 · 79 system events plus custom signals.

[Strategy API](STRATEGY.en.md) · [中文](MECHANICS.md)

## 01  What wins a match?

**Destroy the enemy base**　Attack directly or take out the most dangerous towers first. Towers provide covering fire. There is no time limit. Only simultaneous destruction is a draw. An early stop leaves the match unresolved.

**Tower placement**　Choose four positions at the opening with setTowerLayout. Engineers can add two more for 150 each using buildTower. Keep tower centers 60 from factories. Tower centers must be 80–200 from home and at least 60 apart, including ruined sites. Keep a radius of 23 inside the map and clear of cover. Hover over the base to see the yellow limits.

**Live models**　Each side independently selects a script or a model. Enter an OpenAI-compatible API URL and model ID. Set optional tactics, test the connection and optionally plan deployment. A key is stored as plaintext in the current browser. Only use trusted services that allow requests from this page. Calls may incur charges.

**Disable thinking**　Auto recognizes DeepSeek and DashScope hosts. Select the matching preset for other services. Extra JSON adds fields directly to the request body for tests, deployment and combat. Service default skips presets. Unsupported fields may be rejected or ignored.

**Model decisions**　Play begins immediately with validated deployments or defaults. Pending orders continue through outages. Ordinary events merge between requests (5 s by default). Base emergencies can run in parallel. The model receives a summary and every friendly and currently visible enemy soldier. Usage is reported per side. Replays make no calls.

**How to play**　In Match setup, select a script or a model for each side. Both must use the same force limit. Simulation runs locally in one browser. There is no online matchmaking.

**Map and fairness**　Both sides share mirrored terrain. Reuse map seed, behavior seed, scripts and side order for comparisons. Seed 0 for behavior disables individual variation. Swap sides to compare starting positions.

## 02  Territory and resources

**A, B and C**　Hold the top, middle or bottom post uncontested for one second. A contested or empty post resets capture progress. The old owner keeps earning until ownership changes.

**Troop losses**　Both scripts and models see friendly deaths by type since the start, plus deaths by location and reinforcements over the last 10 seconds. If five gunners fall and five troops arrive, strength looks unchanged. Check what the attack gained before sending another wave.

**Model context**　The model sees each visible unit, shared mission profiles, custom memory, the active goal and changes over the last 10, 30 and 60 seconds as they become available. Optional construction orders use positions checked against terrain and current vision. The model decides if and where to build.

**Budget review**　By default command.review samples funds, income, free population, queued troops and idle time every 5 seconds. The latest context.economy accompanies each decision. In live model requests, maxQueueNow lists how many of each type could enter the queue if chosen alone. All types share one budget and queue.

**Production plans**　The order label shows the plan ID. Scripts and models can repeat a mix of soldiers across lanes. Automatic orders respect reserved funds and stop after a time or count limit. Only paid orders consume resources. Cancelling a plan leaves the prepaid queue intact.

**Income**　Income per second is 9 + 7 per post on standard maps, 11 + 7 per post with boosted income and 12 + 9 per post with rapid training. With no field factories, full production averages 13.33–15 credits/s or 18.33–20 with rapid training. One post sustains the base rate. Losing all posts drains reserves. Income arrives once a second. Keep cash for prepaid orders and rebuilding. Posts also increase damage against the base. Points are for review only.

**Engineers**　Pistol-only engineers cost 24 and have a cross marker. Bases and standing towers cannot be repaired. After a loss use rebuild for automatic relocation or rebuild to choose a site. Payment locks the position. Engineers must be within 64 with clear line of sight. Work starts when 150 credits are available and charges once. One engineer takes 30 seconds, two take 15. Progress survives interruptions. The tower returns with its original ID, full HP and ammo. Repeat after each loss.

**Budget utilization**　Compare spending against the opening budget plus income. Post-opening utilization compares reinforcement and building costs against funds left after the initial roster plus income. A dash means no funds were available. Spending more does not guarantee victory.

**Work in progress**　Each decision shows pending and unfinished sites, progress, crew assignments and estimated time at current staffing. A paused site keeps its paid work. Check why work stopped and how long it has waited. To resume, use the exact factory coordinates or the tower ID. Orders to ALL can redirect builders.

**Factory expansion**　Load Industrial expansion to try it. Start with zero factories. Engineers choose positions for up to three, including unfinished sites. Cost 450, solo time 90 s, up to five builders. Each active factory closes one third of the gap between base throughput and three-post income. Three factories spend 30, 32 or 39 credits/s at continuous production. Destroying all factories restores base speed without erasing progress.

**Factory combat**　Factory centers must clear cover by 26, either base by 84, posts by 80 and towers or factories by 60. All sites are public targets. HP 1800 or 3000 in large games. A friendly engineer within 64 and clear sight can instantly dismantle a building without refund.

**Training**　Standard starts with 1,500 credits and 120 slots. Large starts with 2,500 and 200. Opening troops cost money. A permanent queue on each side trains one unit at a time with up to four prepaid orders. Cancel waiting orders for a full refund, active orders for the untrained fraction rounded down. Each reserves a slot and costs credits immediately. Fast training uses two thirds of normal time rounded up to the next decision round.

## 03  Weapons and logistics

**Individual variation**　A separate behavior seed varies autonomous marching speed by up to 2.5%, formation offsets by up to 4 units per axis and initial gunner readiness by up to 2 ticks. Use behavior seed 0 to disable variation.

**Gunner · GUNNER**　Cost 11, training 0.8 s, HP 160, speed 39, range 164, sight 212. Carries 48 rounds. Six shots per 0.8 s burst, two ticks apart, 4 damage each. Range and line of sight are checked for every shot.

**Supplier · SUPPLY**　Cost 16, training 1.2 s, HP 130, speed 55, sight 152. Pistol range 76, 12 rounds, 7 damage once per second. Carries 144 separate MG rounds. Neither weapon shoots through cover.

**Scout · SCOUT**　Cost 18, base training 1.6 s, HP 100, speed 65, sight 240. Pistol: 12 rounds, range 76, 7 damage per second. Returns to base when empty. A chevron marks a scout. Scouts never capture, contest or interrupt a post.

**Engineer · ENGINEER**　Cost 24, training 1.6 s, HP 140, speed 48, sight 152. Pistol only, range 76, 12 rounds, 7 damage once per second. Crossed dots show pistol ammo. Return to base when empty.

**Continuous production**　Income per second is 9 + 7 per post on standard maps, 11 + 7 per post with boosted income and 12 + 9 per post with rapid training. Without field factories, full production averages 13.33–15 credits/s or 18.33–20 with rapid training. One post sustains base production. With three online factories, sustained training consumes the full income from all three posts. Losing all posts drains reserves. Income arrives once a second. Keep cash for prepaid orders and rebuilding.

**Field factory · FACTORY**　Start with none. Engineers can build up to three for 450 each. One worker needs 90 seconds, five need 18. Each online building closes a third of the gap between base training throughput and all-post income. Destroying or dismantling all factories restores base speed.

**Reconstruction**　Bases and standing towers cannot be repaired. After a loss, engineers can rebuild on a new site within 64 and clear line of sight. Work starts when 150 credits are available and charges once. One engineer takes 30 seconds, two take 15. Progress survives interruptions. The tower returns with its original ID, full HP and ammo. Repeat after each loss.

**Read the dots**　Cyan and orange are gunners. Green and yellow are suppliers. Fill shows remaining MG rounds or cargo. A hollow dot is empty. Firing flashes preserve the fill level. Hover for pistol ammo.

**Deliveries**　Automatic suppliers coordinate within 275 and prioritize empty gunners over top-ups. Gunners with 24 rounds or fewer can receive ammo even on the way back. A passing supplier can deliver regardless of movement orders. Requires cargo, pistol ammo, clear sight and distance at most 48. Each delivery transfers up to 24 rounds. One recipient per supplier every 0.4 s, at most one delivery per gunner per 0.2 s round.

**Reloading**　Empty cargo or pistol sends a supplier home. An empty gunner searches within 185, weighing travel direction, stock, cooldown, recent fire and cover. Without a supplier it heads home and keeps looking. After 4 s of pursuit it continues home but can still accept deliveries. A delivery bringing ammo to 24 or more ends the trip. Forced returns and units already loading cannot accept deliveries. Stay within 96 of home for 1.5 s to reload. Returning units do not shoot. Posts do not supply ammo.

**Base**　Base HP 3,150 or 5,250 for large. Vulnerable from the start. A gunner attack targeting BASE pushes past towers and prioritizes the base in range. attackUnit needs current sight. Use {action:"attack",type:"GUNNER",target:"BASE"} to approach unseen coordinates. Towers keep firing. Subtract 1 armor, multiply by min(1, 0.58 + 0.2 × owned posts) and round to the nearest integer, minimum 1.

**MG tower · FORT**　Visible only within allied sight and stationary while alive. HP 1,440 in standard matches or 2,400 in large matches, including rebuilt towers. Destroying a full tower takes 360 or 600 gunner hits respectively. Cover blocks shots in both directions. Range 220. Fires 8 rounds every 0.6 s, 2 ticks apart, 8 damage each. A full magazine holds 120 rounds. When empty the tower stops shooting for 4 s to reload automatically. No field supplies required.

**Variation**　Automatic stride varies by up to 2.5%, positioning by 4 per axis, first burst by up to 2 ticks. Target choices can vary. Weapon stats and precise orders stay fixed.

## 04  Who makes the decisions?

**Commander**　Orders persist until replaced. Per-unit orders normally beat group orders, which beat team orders. Movement, logistics, stance, fire, cover and formation compete separately. resupply requests smart replenishment. returnToBase forces a full reload at home. Both resume the latest mission afterward.

**Soldiers**　Gunners can shoot on the move. They choose targets, avoid fire and peek if they can reach cover and a firing position. Cover only blocks intersecting rays. Suppliers prioritize deliveries.

**Information**　Gunners see 212 units, suppliers and engineers 152. Allies share vision. The base radar sees through cover out to 300. A lost contact is retained for 12 seconds, with no live updates.

**Spectating**　Use Orders and hover or pin a unit to inspect its mission, action and source. Zoom with the wheel or pinch. Use the HTML report to inspect decision chains. The compact JSON timeline aligns orders, results and key events with ten-second summaries of funds and troop changes.

## 05  When do events arrive?

**Detection**　Combat runs at 30 ticks per second. Both players receive their own snapshots every 0.2 seconds. Events reflect earlier observations. The delay in the table starts at detection.

**Example**　At 8.2 s, 4 of 12 gunners are low on ammo. At 8.6 s, their group hears the alert. It can signal the base, which receives the request at 8.8 s at the earliest. Check the current roster before sending supplies.

**Thresholds**　Default low-ammo warning above 30%, recovery at or below 10%. Loss threshold 50% since the last alert. Rally requires 80% within 90 of the group center. A group can change these thresholds.

**One entrypoint**　decide(context) receives visible events in context.events. SETUP chooses the roster and four tower positions, START supplies deployed IDs, BATTLE delivers events, END accepts notes. Return an ordered array or [] to wait.

**Concurrency**　Ordinary events are batched. The first hit in a burst against home, a low base HP warning and loss of the last tower can start an urgent decision in parallel. Combat continues. A newer defense can supersede a late attack while valid production still goes through.

**History**　context.history keeps 64 recent receipts. context.results reports new outcomes. Use setMemory with requires to remember a plan after an order succeeds. Reports include reasons for skipped and rejected orders. Replays use the commands committed in the original match.

**Timers**　Use every for repeating jobs of at least one second. Chaining after or at repeatedly reaches the depth limit of 12. Use factory.ready and factory.completed to recruit.

## 06  Command reviews

**HQ orders**　The two side panels each keep the latest 20 accepted orders and strategy notes. New orders enter at the top. Timestamps use elapsed hours, minutes and seconds. All 20 rows fit when expanded. Tap the heading to expand or collapse a panel. Replay follows the selected time. Single-team vision hides the opposing feed.

**When to act**　Adaptive command reviews the battle every 5 seconds. Strategies can choose 3–10 seconds. They can still recruit after the last soldier dies, redirect a stalled wing or disrupt enemy reconstruction.

**Relief and reserves**　Group tactics checks the flanks during reviews. Nearby reserves can send a detachment and resume their latest mission after relief. Adaptive command checks time spent ready at home and can release part of a quiet garrison. These are decisions in the sample scripts.

**What the commander sees**　getCommandState() combines friendly status, recent hits, group losses, available gunners, relief progress, base safety, production and visible threats. The strategy chooses its thresholds. No hidden attacker positions are disclosed.

**What counts as progress**　A post changes hands, a tower falls or combined building HP drops by another 20 by default. After 30 seconds without progress the next review flags a stalemate. Persistent alerts normally repeat no sooner than 15 seconds later.

**Who decides**　The strategy chooses its objectives and response. Each side sees only its own information, visible enemy troops and visible buildings. Enemy base position is public, HP requires sight. Hidden structures retain only their last observed records. A failed objective never ends the match. Inspect Command callbacks and their orders in the report.

## 07  Event directory

The delay starts at detection. Fields are in addition to the shared event envelope.

Shared fields　`id, kind, observedTick, chainId, depth, data`

### Match · Match (5)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Opening | `match.started` | Immediate | Runs once at time zero. Opening troops are in context.units and do not produce deployment events. | — |
| Phase change | `match.phaseChanged` | 0.2 s | Your phase label changed. name is the new phase. | name |
| Income changed | `match.incomeChanged` | 0.2 s | Fires once when your income rate changes. previous and income are the old and new rates, posts is the new count and canSustain indicates sustainable full production. | previous, income, posts, canSustain |
| Funds available | `match.fundsReached` | 0.2 s | First sample at or above the watchFunds threshold, then on upward crossings. | funds |
| Match over | `match.ended` | Immediate | Base destroyed. result is 1 for a win, 0 for a draw or −1 for a loss. Manual stops do not count. | result |

### Factory · Factory (5)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Order accepted | `factory.queued` | 0.2 s | Paid and reserved a slot. position is one-based at acceptance. | orderId, type, lane, cost, buildTime, position |
| Training started | `factory.started` | 0.2 s | This order reached the front. buildTime includes the map modifier in seconds. | orderId, type, lane, cost, buildTime |
| Training complete | `factory.completed` | Immediate | The recruit is on the field. Use id to issue orders immediately. Opening troops are excluded. | orderId, type, lane, cost, buildTime, id |
| Order cancelled | `factory.cancelled` | 0.2 s | refund is the amount returned. active indicates whether training had begun. | orderId, type, lane, cost, buildTime, refund, active |
| Ready to train | `factory.ready` | Immediate | First idle sample with a free unit slot and funds for the cheapest soldier. Rearms when the condition clears. | funds, capacity |

### Command · Command (15)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Command review | `command.review` | Immediate | Periodic budget snapshot. window is the sampled duration. funds excludes prepaid orders, income is per second, freeSlots excludes queued troops and idleSeconds tracks unused funds above the configured threshold. Read context.economy for current values. | interval, window, funds, income, freeSlots, queued, idleSeconds |
| Stalemate | `command.stalemate` | 0.6 s | No post changed hands, tower fell or combined building HP reached a meaningful new low. | seconds |
| Stalled front | `command.frontStalled` | 0.6 s | Advance at most one quarter of the threshold, with minForce on both sides in this lane. | lane, allies, enemies, progress |
| Breakthrough | `command.breakthrough` | 0.6 s | The friendly front advanced by at least advance, with minForce allies now present. | lane, allies, enemies, progress |
| Advantage gained | `command.advantageGained` | 0.6 s | Power ratio reaches advantage against at least minForce visible enemies. | ratio |
| Advantage lost | `command.advantageLost` | 0.6 s | After a lead, power ratio falls to 1 or below with enough enemies visible. Lost contact alone does not count. | ratio |
| Army depleted | `command.armyDepleted` | 0.6 s | No living friendly soldiers. queued counts trainees. Canceled if troops arrive before delivery. | funds, queued |
| Idle funds | `command.fundsIdle` | 0.6 s | Enough credits and capacity but no new order for idleSeconds. | funds, seconds |
| High attrition | `command.attritionHigh` | 0.6 s | Losses divided by initial strength plus arrivals in this window reach attrition. | ratio, casualties, window |
| Supply crisis | `command.supplyCrisis` | 0.6 s | The fraction of low-ammo gunners reaches supply. | ratio |
| Ineffective siege | `command.siegeIneffective` | 0.6 s | Damage reaches the threshold or a siege lasts at least half the window, yet net HP loss falls short. | dealt, net, window |
| Rebuild pressure | `command.rebuildPressure` | 0.6 s | Building damage reaches damage and enemy rebuilt HP covers at least rebuildRatio of that damage. | dealt, net, window, enemyRebuiltHP |
| Weak defense | `command.defenseWeak` | 0.6 s | At least minForce visible enemies in the lane within 360 horizontal units of home. Enemy lane power exceeds allied power times advantage. | lane, allies, enemies |
| Local opportunity | `command.opportunity` | 0.6 s | At least minForce allies with a lane ratio at or above advantage. No inferred safety without visible enemy firepower. | lane, allies, enemies, ratio |
| Missed objective | `command.strategyFailed` | 0.6 s | The goal never reached target by its deadline. actual is the value at expiry. Replacing or canceling a goal invalidates pending notices. | name, metric, lane, target, actual |

### Soldiers · Unit (15)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Reinforcement | `unit.deployed` | 0.2 s | A newly trained unit has entered its spawn lane. | id, type, group, lane |
| Under fire | `unit.damaged` | 0.2 s | Hits on one soldier in a decision round are combined into count and total damage. | id, type, group, count, damage |
| Low HP | `unit.healthLow` | 0.2 s | HP fell to 30% or less. | id, type, group |
| Unit lost | `unit.died` | 0.2 s | Last known group before death. byId can already return null. | id, type, group |
| Low ammo | `unit.ammoLow` | 0.2 s | Weapon ammo fell to half, 24 MG or 6 pistol rounds. | id, type, group |
| Empty weapon | `unit.ammoDepleted` | 0.2 s | The weapon ran dry. A supplier carries separate MG cargo. | id, type, group |
| Ammo received | `unit.supplyReceived` | 0.2 s | This gunner received amount rounds from supplier ID from. | id, type, group, from, amount |
| Delivery complete | `unit.supplyDelivered` | 0.2 s | This supplier delivered amount rounds to gunner ID to. | id, type, group, to, amount |
| Cargo empty | `unit.cargoDepleted` | 0.2 s | The supplier has no MG ammunition left. | id, type, group |
| In cover | `unit.coverReached` | 0.2 s | Reached a position blocking an incoming line of fire. x and y are observed coordinates. | id, type, group, x, y |
| Peeking | `unit.peekStarted` | 0.2 s | Moving to x and y for a firing angle. A shot is not guaranteed. | id, type, group, x, y |
| Returning | `unit.returnStarted` | 0.2 s | Heading back to base for ammo. | id, type, group |
| Reloaded | `unit.restocked` | 0.2 s | Finished reloading at home. | id, type, group |
| Arrived | `unit.arrived` | 0.2 s | Entered a radius of 18 for moveTo or 65 for advance. x and y are order coordinates. | id, type, group, x, y |
| Stuck | `unit.movementBlocked` | 0.2 s | Moved at most 6 over 2 seconds while still far from goal. Returns and deliberate hiding are excluded. | id, type, group, x, y |

### Groups · Group (8)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Group formed | `group.created` | 0.4 s | The group was first observed. | group, size, gunners, lowAmmo, ratio |
| Member joined | `group.memberJoined` | 0.4 s | One notice per new member, including initial members. | group, size, gunners, lowAmmo, ratio, id |
| Member left | `group.memberLeft` | 0.4 s | dead marks a death. Disbanding does not generate individual departures. | group, size, gunners, lowAmmo, ratio, id, dead |
| Rallied | `group.rallied` | 0.4 s | The required share reached the rally radius around the group center x and y. | group, size, gunners, lowAmmo, ratio, x, y |
| Heavy losses | `group.lossThresholdReached` | 0.4 s | Accumulated deaths reached the configured ratio. lost resets after the alert. | group, size, gunners, lowAmmo, ratio, lost |
| Group short on ammo | `group.ammoLow` | 0.4 s | The ratio exceeded the low threshold. Recovery rearms this notification. | group, size, gunners, lowAmmo, ratio |
| Supply restored | `group.ammoRecovered` | 0.4 s | The ratio fell to or below the recovery line with survivors present. | group, size, gunners, lowAmmo, ratio |
| Group wiped out | `group.wipedOut` | 0.4 s | All remaining members died. Transfers or disbanding do not count. | group, size, gunners, lowAmmo, ratio |

### Bases · Base (5)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Base alert | `base.threatDetected` | 0.6 s | First visible enemy within 300 of home. | id, ally |
| All clear | `base.threatCleared` | 0.6 s | No visible enemies remain within 300 of home. | id, ally |
| Last tower lost | `base.exposed` | Immediate | Your side lost its last tower. Bases are always vulnerable. | id, ally |
| Base hit | `base.damaged` | Immediate | Total hits on your base this round. | id, ally, count, damage |
| Critical base HP | `base.healthLow` | Immediate | Your base reached 30% HP or less. | id, ally |

### Towers · Tower (8)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Tower hit | `tower.damaged` | 0.6 s | Hits and damage to one friendly tower in a round. | id, ally, count, damage |
| Tower reloading | `tower.reloadStarted` | 0.6 s | Magazine empty. The tower cannot fire while reloading. | id, ally |
| Tower ready | `tower.reloaded` | 0.6 s | Reload complete. | id, ally |
| Tower destroyed | `tower.destroyed` | 0.6 s | Use e.data.id for a friendly rebuild. x,y mark the destroyed tower. | id, ally, x, y |
| Construction started | `tower.rebuildStarted` | 0.6 s | Your side paid once. workers counts the engineers on site. | id, ally, x, y, workers |
| Construction paused | `tower.rebuildPaused` | 0.6 s | No friendly workers remain active. progress is retained (0–1). | id, ally, x, y, progress |
| Construction resumed | `tower.rebuildResumed` | 0.6 s | Friendly workers returned to a paid site. | id, ally, x, y, workers, progress |
| Tower rebuilt | `tower.rebuilt` | 0.6 s | A friendly or observed enemy tower has returned with its original ID, full HP and a full magazine. x,y mark its new position. | id, ally, x, y |

### Reconnaissance · Recon (6)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Sector report | `recon.updated` | 0.6 s | Scout presence, tracked IDs, low-ammo count or trail coverage changed. At most one report per lane per round. | lane, count, ids, structureIds, ammo, maxAmmo, lowAmmo, scouts, trailUntil, observedAt |
| Structure sighted | `recon.structureFound` | 0.6 s | A scout or trail gained sight of a building. | id, x, y, type, hp |
| Troops concentrated | `recon.clusterFormed` | 0.6 s | At least five troops tracked in one lane, on upward crossing. | lane, count, ids, structureIds, ammo, maxAmmo, lowAmmo, scouts, trailUntil, observedAt |
| Low ammunition | `recon.ammoLow` | 0.6 s | A tracked soldier or tower first seen at or below 25% ammunition or crossing that threshold. | id, x, y, type, ammo, maxAmmo |
| Trail expired | `recon.trailExpired` | 0.6 s | Last trail sample originating in this lane expired. Other sensors can remain. | lane, count, ids, structureIds, ammo, maxAmmo, lowAmmo, scouts, trailUntil, observedAt |
| Scout down | `recon.scoutLost` | 0.6 s | A friendly scout was killed. | id, x, y |

### Contacts · Enemy (4)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Enemy sighted | `enemy.spotted` | 0.8 s | First sighting or first sighting after intel expired. | id, x, y, type |
| Contact lost | `enemy.lost` | 0.8 s | Last observed position. Loss of vision does not confirm a kill. | id, x, y, type |
| Contact restored | `enemy.rediscovered` | 0.8 s | Regained sight before intel expired. | id, x, y, type |
| Intel expired | `enemy.intelExpired` | 0.8 s | Still unseen more than 12 seconds since last sighting. | id, x, y, type |

### Watch zones · Area (4)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Zone entry | `area.entered` | 0.8 s | ids lists newly visible enemies inside the area. | name, x, y, radius, threshold, count, ids |
| Zone exit | `area.exited` | 0.8 s | ids lists known departures. lost lists contacts no longer visible. | name, x, y, radius, threshold, count, ids, lost |
| Concentration detected | `area.clusterFormed` | 0.8 s | Count reached the threshold. ids lists all visible enemies in the area. | name, x, y, radius, threshold, count, ids |
| Concentration dispersed | `area.clusterDispersed` | 0.8 s | Count fell below the threshold. ids contains remaining visible enemies. | name, x, y, radius, threshold, count, ids |

### Posts · Post (3)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Capture started | `post.captureStarted` | 0.8 s | capturer identifies the side making progress. | lane, x, y, owner, capturer, progress |
| Capture interrupted | `post.captureInterrupted` | 0.8 s | capturer identifies the interrupted side. | lane, x, y, owner, capturer, progress |
| Post captured | `post.ownerChanged` | 0.8 s | previous and owner identify the old and new owners. | lane, x, y, owner, capturer, progress, previous |

### Timers · Timer (1)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Timer | `timer.fired` | Immediate | Runs when a scheduled task is due. Branch on name. | name |

### Signals · Signal (1)

| Event | Event kind | Delay | Trigger | Fields |
|---|---|---|---|---|
| Command signal | `signal.received` | 0.2 s | Sent by emit. target identifies the recipient. data defaults to null. A longer delay can be specified. | target, name, data |

## Review checklist

When proposing a new event, record the observer, trigger, recovery threshold, delay, fields, cancellation rules and a reproducible example. Check for overlap with existing events first.

| Proposed event | Observer | Trigger and reset | Delay | Fields | Cancellation | Test case |
|---|---|---|---|---|---|---|
|　|　|　|　|　|　|　|
