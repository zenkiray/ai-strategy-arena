# AI Strategy Arena · Command Front · API v6

Game v4.0.0

Write a complete legal strategy for one side in the restricted JavaScript dialect below. It must work on either side. Deliver a downloadable UTF-8 file named `ai-strategy-arena-rts-200-0729-strategy.js`.
Keep API identifiers in English. Follow the player’s language for custom names, messages, tactical orders and notes. Chinese is allowed in these values.

## Match 0729 · Three lanes · Standard

Capture a post by holding it alone for one second. Scouts neither capture nor contest posts. Each post gives 1 points every 2 seconds. Each kill gives 4 points. Score does not decide the winner.
Earn 9 credits per second plus 7 per owned post. Training is sequential.
On this map, holding 0 / 1 / 2 / 3 posts earns 9 / 16 / 23 / 30 credits per second. Base production costs up to 15 per second. One post covers the base rate. Three online factories consume 30 credits per second at full utilization. Keep the prepaid queue supplied.
Plan the first capture, defense of the last post and recovery after losing it. Check economy.canSustain and income - quote(type).costPerSecond. Recheck ownership in onMatchIncomeChanged. Check deployReady and cash before ordering and reserve funds for planned rebuilds.
Treat factories as high-value targets. Compare the 450-credit investment and 90 worker-seconds against losses, idle capacity and post security. Check factory.activeCount, myFactories, enemyFactories and economy.canSustain on reviews. Choose legal, defensible positions, protect builders, consider expanding from four to six towers, and plan for lost production. Factory events describe training orders. Poll the state table for buildings.
Destroy the enemy base to win. There is no time limit. Simultaneous destruction is a draw.
Large game. Each side has 2,500 credits and 200 slots. Default roster is 174 gunners, 20 suppliers and 6 scouts, leaving 158 credits.
Bases at (165,405) and (1275,405). Posts A / TOP, B / MID and C / BOTTOM at x=720 and y=182,405,628 respectively. Radius 80. Contested capture resets progress. The owner earns income until ownership changes. No friendly fire.

## Design and validation

1. Use unitLimit for both sizes. Decide how many engineers to muster or produce. Manage the factory queue, post income, supply and rebuilding costs. No template or switch required. Verify opening costs and slots including suppliers. Never rely on score to win.
2. Set initial missions in onMatchStarted. Only subscribe to events you use. Prefer group orders, reserve management and staged attacks. Units handle targeting and supply. Use resupply(id) to seek ammo or returnToBase(id) to force a depot trip. Both are one-time requests and preserve combat orders.
3. Recheck current visibility before reacting. Use memory for phases and cooldowns. Plan for empty ammo, lost contacts, direct attacks on your base, reinforcements, resuming after defense and breaking stalemates.
4. Use only the API below. Check event names, arities, argument types, null results, resource costs and per-round budgets. No direct handler calls. Timers and signals use e.name. Do not repeat full-map queries inside per-unit callbacks.

## Commander decision requirements

Use reconnaissance to break a stalled assault. Read recon and onReconUpdated alongside building sightings, ammo and losses. Distinguish partial coverage from a clear route. Check byId again before attacking and choose a fallback on lost sight. No visible towers does not imply a safe base. State how a confirmed flank changes orders.
Choose a scout count when using muster. Default openings include autonomous scouts. Explicit ID orders override patrol, so skip SCOUT in ordinary reinforcement handlers. Never count scouts as occupiers.
Implement real branches in named helpers. Use onCommandReview to read getCommandState() once and compare getStrategicReport() with selected previous values in memory. Keep small counters, deadlines and phase names. Never save whole snapshots. Use events for immediate changes, not a separate handler for every tactical combination.
Review threats even without a fresh alert. For faster relief, poll from every("Relief",1). Compare lastHitAt, damage and loss deltas, allies, visible enemies, ammo and travel time. Rank simultaneous requests. Choose whether to assistGroup, how many ready gunners to spare, and how long to commit. Avoid stripping home or diverting the same force twice. Check arrived and cancelAssist if the threat clears, home is attacked or relief cannot arrive in time.
Detect a stalled garrison using defense.safeSeconds, the fraction of ready gunners with sustained idleHomeSeconds, mission and front progress. Exclude supply trips and ongoing relief. Keep a reserve. When safe, choose a weak lane, a contested post or the enemy base. Explain deliberate defense with note. Reassess the result, rotate depleted troops and vary the plan if no progress follows.
Use different entry and exit thresholds and a cooldown to avoid oscillation. Test no contact, simultaneous attacks, lost groups, depleted ammo, a quiet home, renewed danger and rebuilding after a wipe. Every temporary response needs an exit. Only issue changed orders.

### Event API v6 · 79 system events plus signals

- `function onMatchStarted() { attack(ALL, MID); }` — Declare only the handlers you need, each with zero or one parameter. Names are case sensitive. Do not call handlers yourself. Use helper functions or emit.
- `Common fields` — kind: string, domain: string, time: number, deliveredAt: number, chainId: number, depth: number. kind is the handler name. domain is the subject, such as Unit. time is detection time, deliveredAt is current match time, both in seconds. chainId is per side and depth begins at zero. Only additional fields are listed below.
- `Timing` — Due events and signals run in insertion order before timers. All callbacks share this round’s memory. Orders commit after callbacks. Check current snapshots before acting on historical events. Ending a match clears the queue. In onMatchEnded use note only.
- `Payloads` — id is numeric. group is empty for unassigned units. Group size includes suppliers. ratio = lowAmmo / gunners or 0 with no gunners. ally means friendly. For posts, owner, capturer and previous are 1 friendly, 0 none or −1 enemy. progress runs from 0 to 1.

### Match · Match (5)

- `onMatchStarted(e)` — Opening · Immediate. Runs once at time zero. Opening troops are in myUnits and do not produce deployment callbacks. Fields · none
- `onMatchPhaseChanged(e)` — Phase change · 0.2 s. Your phase label changed. name is the new phase. Fields · name: string
- `onMatchIncomeChanged(e)` — Income changed · 0.2 s. Fires once when your income rate changes. previous and income are the old and new rates, posts is the new count and canSustain indicates sustainable full production. Fields · previous: number, income: number, posts: number, canSustain: boolean
- `onMatchFundsReached(e)` — Funds available · 0.2 s. First sample at or above the watchFunds threshold, then on upward crossings. Fields · funds: number
- `onMatchEnded(e)` — Match over · Immediate. Base destroyed. result is 1 for a win, 0 for a draw or −1 for a loss. Manual stops do not count. Fields · result: number

### Factory · Factory (5)

- `onFactoryQueued(e)` — Order accepted · 0.2 s. Paid and reserved a slot. position is one-based at acceptance. Fields · orderId: number, type: string, lane: string, cost: number, buildTime: number, position: number
- `onFactoryStarted(e)` — Training started · 0.2 s. This order reached the front. buildTime includes the map modifier in seconds. Fields · orderId: number, type: string, lane: string, cost: number, buildTime: number
- `onFactoryCompleted(e)` — Training complete · Immediate. The recruit is on the field. Use id to issue orders immediately. Opening troops are excluded. Fields · orderId: number, type: string, lane: string, cost: number, buildTime: number, id: number
- `onFactoryCancelled(e)` — Order cancelled · 0.2 s. refund is the amount returned. active indicates whether training had begun. Fields · orderId: number, type: string, lane: string, cost: number, buildTime: number, refund: number, active: boolean
- `onFactoryReady(e)` — Ready to train · Immediate. First idle sample with a free unit slot and funds for the cheapest soldier. Rearms when the condition clears. Fields · funds: number, capacity: number

### Command · Command (15)

- `onCommandReview(e)` — Command review · Immediate. Runs after each interval. window is the actual sampled duration available. Fields · interval: number, window: number
- `onCommandStalemate(e)` — Stalemate · 0.6 s. No post changed hands, tower fell or combined building HP reached a meaningful new low. Fields · seconds: number
- `onCommandFrontStalled(e)` — Stalled front · 0.6 s. Advance at most one quarter of the threshold, with minForce on both sides in this lane. Fields · lane: string, allies: number, enemies: number, progress: number
- `onCommandBreakthrough(e)` — Breakthrough · 0.6 s. The friendly front advanced by at least advance, with minForce allies now present. Fields · lane: string, allies: number, enemies: number, progress: number
- `onCommandAdvantageGained(e)` — Advantage gained · 0.6 s. Power ratio reaches advantage against at least minForce visible enemies. Fields · ratio: number
- `onCommandAdvantageLost(e)` — Advantage lost · 0.6 s. After a lead, power ratio falls to 1 or below with enough enemies visible. Lost contact alone does not count. Fields · ratio: number
- `onCommandArmyDepleted(e)` — Army depleted · 0.6 s. No living friendly soldiers. queued counts trainees. Canceled if troops arrive before delivery. Fields · funds: number, queued: number
- `onCommandFundsIdle(e)` — Idle funds · 0.6 s. Enough credits and capacity but no new order for idleSeconds. Fields · funds: number, seconds: number
- `onCommandAttritionHigh(e)` — High attrition · 0.6 s. Losses divided by initial strength plus arrivals in this window reach attrition. Fields · ratio: number, casualties: number, window: number
- `onCommandSupplyCrisis(e)` — Supply crisis · 0.6 s. The fraction of low-ammo gunners reaches supply. Fields · ratio: number
- `onCommandSiegeIneffective(e)` — Ineffective siege · 0.6 s. Damage reaches the threshold or a siege lasts at least half the window, yet net HP loss falls short. Fields · dealt: number, net: number, window: number
- `onCommandRebuildPressure(e)` — Rebuild pressure · 0.6 s. Building damage reaches damage and enemy rebuilt HP covers at least rebuildRatio of that damage. Fields · dealt: number, net: number, window: number, enemyRebuiltHP: number
- `onCommandDefenseWeak(e)` — Weak defense · 0.6 s. At least minForce visible enemies in the lane within 360 horizontal units of home. Enemy lane power exceeds allied power times advantage. Fields · lane: string, allies: number, enemies: number
- `onCommandOpportunity(e)` — Local opportunity · 0.6 s. At least minForce allies with a lane ratio at or above advantage. No inferred safety without visible enemy firepower. Fields · lane: string, allies: number, enemies: number, ratio: number
- `onCommandStrategyFailed(e)` — Missed objective · 0.6 s. The goal never reached target by its deadline. actual is the value at expiry. Replacing or canceling a goal invalidates pending notices. Fields · name: string, metric: string, lane: string, target: number, actual: number

### Soldiers · Unit (15)

- `onUnitDeployed(e)` — Reinforcement · 0.2 s. A newly trained unit has entered its spawn lane. Fields · id: number, type: string, group: string, lane: string
- `onUnitDamaged(e)` — Under fire · 0.2 s. Hits on one soldier in a decision round are combined into count and total damage. Fields · id: number, type: string, group: string, count: number, damage: number
- `onUnitHealthLow(e)` — Low HP · 0.2 s. HP fell to 30% or less. Fields · id: number, type: string, group: string
- `onUnitDied(e)` — Unit lost · 0.2 s. Last known group before death. byId can already return null. Fields · id: number, type: string, group: string
- `onUnitAmmoLow(e)` — Low ammo · 0.2 s. Weapon ammo fell to half, 24 MG or 6 pistol rounds. Fields · id: number, type: string, group: string
- `onUnitAmmoDepleted(e)` — Empty weapon · 0.2 s. The weapon ran dry. A supplier carries separate MG cargo. Fields · id: number, type: string, group: string
- `onUnitSupplyReceived(e)` — Ammo received · 0.2 s. This gunner received amount rounds from supplier ID from. Fields · id: number, type: string, group: string, from: number, amount: number
- `onUnitSupplyDelivered(e)` — Delivery complete · 0.2 s. This supplier delivered amount rounds to gunner ID to. Fields · id: number, type: string, group: string, to: number, amount: number
- `onUnitCargoDepleted(e)` — Cargo empty · 0.2 s. The supplier has no MG ammunition left. Fields · id: number, type: string, group: string
- `onUnitCoverReached(e)` — In cover · 0.2 s. Reached a position blocking an incoming line of fire. x and y are observed coordinates. Fields · id: number, type: string, group: string, x: number, y: number
- `onUnitPeekStarted(e)` — Peeking · 0.2 s. Moving to x and y for a firing angle. A shot is not guaranteed. Fields · id: number, type: string, group: string, x: number, y: number
- `onUnitReturnStarted(e)` — Returning · 0.2 s. Heading back to base for ammo. Fields · id: number, type: string, group: string
- `onUnitRestocked(e)` — Reloaded · 0.2 s. Finished reloading at home. Fields · id: number, type: string, group: string
- `onUnitArrived(e)` — Arrived · 0.2 s. Entered a radius of 18 for moveTo or 65 for advance. x and y are order coordinates. Fields · id: number, type: string, group: string, x: number, y: number
- `onUnitMovementBlocked(e)` — Stuck · 0.2 s. Moved at most 6 over 2 seconds while still far from goal. Returns and deliberate hiding are excluded. Fields · id: number, type: string, group: string, x: number, y: number

### Groups · Group (8)

- `onGroupCreated(e)` — Group formed · 0.4 s. The group was first observed. Fields · group: string, size: number, gunners: number, lowAmmo: number, ratio: number
- `onGroupMemberJoined(e)` — Member joined · 0.4 s. One notice per new member, including initial members. Fields · group: string, size: number, gunners: number, lowAmmo: number, ratio: number, id: number
- `onGroupMemberLeft(e)` — Member left · 0.4 s. dead marks a death. Disbanding does not generate individual departures. Fields · group: string, size: number, gunners: number, lowAmmo: number, ratio: number, id: number, dead: boolean
- `onGroupRallied(e)` — Rallied · 0.4 s. The required share reached the rally radius around the group center x and y. Fields · group: string, size: number, gunners: number, lowAmmo: number, ratio: number, x: number, y: number
- `onGroupLossThresholdReached(e)` — Heavy losses · 0.4 s. Accumulated deaths reached the configured ratio. lost resets after the alert. Fields · group: string, size: number, gunners: number, lowAmmo: number, ratio: number, lost: number
- `onGroupAmmoLow(e)` — Group short on ammo · 0.4 s. The ratio exceeded the low threshold. Recovery rearms this notification. Fields · group: string, size: number, gunners: number, lowAmmo: number, ratio: number
- `onGroupAmmoRecovered(e)` — Supply restored · 0.4 s. The ratio fell to or below the recovery line with survivors present. Fields · group: string, size: number, gunners: number, lowAmmo: number, ratio: number
- `onGroupWipedOut(e)` — Group wiped out · 0.4 s. All remaining members died. Transfers or disbanding do not count. Fields · group: string, size: number, gunners: number, lowAmmo: number, ratio: number

### Bases · Base (5)

- `onBaseThreatDetected(e)` — Base alert · 0.6 s. First visible enemy within 300 of home. Fields · id: number, ally: boolean
- `onBaseThreatCleared(e)` — All clear · 0.6 s. No visible enemies remain within 300 of home. Fields · id: number, ally: boolean
- `onBaseExposed(e)` — Last tower lost · 0.6 s. Your side lost its last tower. Bases are always vulnerable. Fields · id: number, ally: boolean
- `onBaseDamaged(e)` — Base hit · 0.6 s. Total hits on your base this round. Fields · id: number, ally: boolean, count: number, damage: number
- `onBaseHealthLow(e)` — Critical base HP · 0.6 s. Your base reached 30% HP or less. Fields · id: number, ally: boolean

### Towers · Tower (8)

- `onTowerDamaged(e)` — Tower hit · 0.6 s. Hits and damage to one friendly tower in a round. Fields · id: number, ally: boolean, count: number, damage: number
- `onTowerReloadStarted(e)` — Tower reloading · 0.6 s. Magazine empty. The tower cannot fire while reloading. Fields · id: number, ally: boolean
- `onTowerReloaded(e)` — Tower ready · 0.6 s. Reload complete. Fields · id: number, ally: boolean
- `onTowerDestroyed(e)` — Tower destroyed · 0.6 s. Use e.id for a friendly rebuild. x,y mark the destroyed tower. Fields · id: number, ally: boolean, x: number, y: number
- `onTowerRebuildStarted(e)` — Construction started · 0.6 s. Your side paid once. workers counts the engineers on site. Fields · id: number, ally: boolean, x: number, y: number, workers: number
- `onTowerRebuildPaused(e)` — Construction paused · 0.6 s. No friendly workers remain active. progress is retained (0–1). Fields · id: number, ally: boolean, x: number, y: number, progress: number
- `onTowerRebuildResumed(e)` — Construction resumed · 0.6 s. Friendly workers returned to a paid site. Fields · id: number, ally: boolean, x: number, y: number, workers: number, progress: number
- `onTowerRebuilt(e)` — Tower rebuilt · 0.6 s. A friendly or observed enemy tower has returned with its original ID, full HP and a full magazine. x,y mark its new position. Fields · id: number, ally: boolean, x: number, y: number

### Reconnaissance · Recon (6)

- `onReconUpdated(e)` — Sector report · 0.6 s. Scout presence, tracked IDs, low-ammo count or trail coverage changed. At most one report per lane per round. Fields · lane: string, count: number, ids: number[], structureIds: number[], ammo: number, maxAmmo: number, lowAmmo: number, scouts: number, trailUntil: number, observedAt: number
- `onReconStructureFound(e)` — Structure sighted · 0.6 s. A scout or trail gained sight of a building. Fields · id: number, x: number, y: number, type: string, hp: number
- `onReconClusterFormed(e)` — Troops concentrated · 0.6 s. At least five troops tracked in one lane, on upward crossing. Fields · lane: string, count: number, ids: number[], structureIds: number[], ammo: number, maxAmmo: number, lowAmmo: number, scouts: number, trailUntil: number, observedAt: number
- `onReconAmmoLow(e)` — Low ammunition · 0.6 s. A tracked soldier or tower first seen at or below 25% ammunition or crossing that threshold. Fields · id: number, x: number, y: number, type: string, ammo: number, maxAmmo: number
- `onReconTrailExpired(e)` — Trail expired · 0.6 s. Last trail sample originating in this lane expired. Other sensors can remain. Fields · lane: string, count: number, ids: number[], structureIds: number[], ammo: number, maxAmmo: number, lowAmmo: number, scouts: number, trailUntil: number, observedAt: number
- `onReconScoutLost(e)` — Scout down · 0.6 s. A friendly scout was killed. Fields · id: number, x: number, y: number

### Contacts · Enemy (4)

- `onEnemySpotted(e)` — Enemy sighted · 0.8 s. First sighting or first sighting after intel expired. Fields · id: number, x: number, y: number, type: string
- `onEnemyLost(e)` — Contact lost · 0.8 s. Last observed position. Loss of vision does not confirm a kill. Fields · id: number, x: number, y: number, type: string
- `onEnemyRediscovered(e)` — Contact restored · 0.8 s. Regained sight before intel expired. Fields · id: number, x: number, y: number, type: string
- `onEnemyIntelExpired(e)` — Intel expired · 0.8 s. Still unseen more than 12 seconds since last sighting. Fields · id: number, x: number, y: number, type: string

### Watch zones · Area (4)

- `onAreaEntered(e)` — Zone entry · 0.8 s. ids lists newly visible enemies inside the area. Fields · name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]
- `onAreaExited(e)` — Zone exit · 0.8 s. ids lists known departures. lost lists contacts no longer visible. Fields · name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[], lost: number[]
- `onAreaClusterFormed(e)` — Concentration detected · 0.8 s. Count reached the threshold. ids lists all visible enemies in the area. Fields · name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]
- `onAreaClusterDispersed(e)` — Concentration dispersed · 0.8 s. Count fell below the threshold. ids contains remaining visible enemies. Fields · name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]

### Posts · Post (3)

- `onPostCaptureStarted(e)` — Capture started · 0.8 s. capturer identifies the side making progress. Fields · lane: string, x: number, y: number, owner: number, capturer: number, progress: number
- `onPostCaptureInterrupted(e)` — Capture interrupted · 0.8 s. capturer identifies the interrupted side. Fields · lane: string, x: number, y: number, owner: number, capturer: number, progress: number
- `onPostOwnerChanged(e)` — Post captured · 0.8 s. previous and owner identify the old and new owners. Fields · lane: string, x: number, y: number, owner: number, capturer: number, progress: number, previous: number

### Timers · Timer (1)

- `onTimerFired(e)` — Timer · Immediate. Runs when a scheduled task is due. Branch on name. Fields · name: string

### Signals · Signal (1)

- `onSignalReceived(e)` — Command signal · 0.2 s. Sent by emit. target identifies the recipient. data defaults to null. A longer delay can be specified. Fields · target: string|number, name: string, data: data

### Scout control and field intelligence

- `muster(SCOUT, TOP, 1), produce(SCOUT, MID)` — A custom opening replaces all defaults. Once deployed, scouts explore independently, favor unobserved routes, evade known fire and return fire in self-defense. No automatic replacement. Sampling and decisions run every 0.2 s. Reuse the behavior seed to replay route choices.
- `autoScout(SCOUT)` — Return scouts to autonomous patrol by type, ID or explicitly assigned group. ALL tactical orders and createGroup with ALL skip scouts. Use moveTo(SCOUT,x,y) to force a route, attackUnit(id,targetId) to engage. Explicit orders to a new recruit by ID override patrol too.
- `reconAt(x,y)` — Returns visible (any friendly observation), scouted (scout sight or trail) and trailSeconds (remaining at this point). Each path sample observes within 80 for 10 s even after the scout leaves or dies. Overlaps refresh locally and do not stack. Cover blocks detection and fire. A trail does not extend weapon range.
- `recon` — Three current rows in TOP, MID, BOTTOM order. lane uses actual y with boundaries 293.5 and 516.5. ids are unique scout-observed enemy soldier IDs, structureIds are observed buildings including the base. Use byId for live positions, hp, velocity, types, ammo and cargo. count is troop count, lowAmmo counts troops at or below 25%, ammo and maxAmmo are summed magazines. scouts counts friendly scouts physically in the lane. trailUntil is the latest expiry originating there, in match seconds or 0. No report guarantees full coverage.
- `onReconUpdated(e)` — Each event describes the observation at observedAt, not delivery time. Recheck recon, reconAt and byId before committing. Use onReconStructureFound or onReconAmmoLow for targets. Reports do not repeat for each shot or movement. Existing onEnemySpotted, onEnemyLost and watchArea still cover all friendly vision.
- `structureContacts` — Stale building records with time and visible=false. Discarded on rediscovery or confirmation of absence. Never live targets. enemyBase coordinates remain public but hp is null out of sight. enemyTowers and enemyFactories list only currently visible structures. Hidden towers and factories return null from byId. The base keeps its public coordinates. Only visible buildings can be targeted by ID. Factory placement checks known information and rechecks real clearance on arrival.

### Command · current state and relief

- `getCommandState()` — Read once per review or timer. Updated every 0.2 s before handlers, even between polls. Read-only. Orders appear next round. All public sensor globals except memory are fields with the same names, including objectives, contacts, myUnits, enemies, home, myTowers, myTowerSites, economy, factory and queue. units is a number. Additional tables below. Cost is 120 + 2 per friendly soldier + 4 per named group.
- `s.myUnits[]` — All friendly unit fields plus homeDistance, homeSeconds, idleHomeSeconds, ready, lastHitAt and missionSeconds. Times are simulation seconds. lastHitAt is null until hit. homeSeconds counts uninterrupted time within 220 of home. missionSeconds tracks the standing order and its destination, even during relief.
- `u.ready and u.idleHomeSeconds` — ready is true for an automatic gunner with over 24 rounds, no current target, supply trip, request or relief assignment. Check mission, HP, location and priority before diverting a unit. idleHomeSeconds counts continuous ready time at home, reset by a hit, leaving, becoming unavailable or a visible enemy within 300 of home. A moving gunner may qualify.
- `s.defense` — radius is 220. ids includes every friendly soldier in that radius. readyIds lists ready gunners there. nearbyEnemies counts visible soldiers within 300 of home. lastHitAt tracks hits to the base, friendly towers or troops in the home radius. lastThreatAt also includes enemy presence within 300. Both start null. safeSeconds measures time since that threat or match start.
- `s.groups[]` — One row per named group, including empty groups. Find by name each poll. size, gunners, carriers, engineers, scouts, hp, maxHp, cargo and gunner-only ammo, maxAmmo are totals. x,y are the living center or null. nearbyEnemies counts visible soldiers within 220 of that center. readyIds lists ready gunner IDs. lowAmmo counts gunners at 24 rounds or less. returning, engaged and atHome count returning troops, troops with a target and troops within the home radius.
- `Group history` — hits, damage (sum of hit values including overkill) and losses accumulate until disbandGroup. lastHitAt, hitX and hitY are null until the first hit. The position is the victim, never a hidden attacker. Compare totals across polls. Check size and recency before committing.
- `assistGroup("Reserve","Vanguard",12,6)` — Temporarily send up to 6 gunners from Reserve. Use distinct existing groups. Optional seconds 1–60, default 12, rounded up to a decision round. Optional integer count 1–200, default 200. No automatic dispatch on damage. One assignment per helper. Reissuing restarts its deadline. Missing or empty groups end the assignment.
- `Relief behavior` — Available gunners nearest the destination go first. They move and fight toward the latest hit for 4 s after impact, then follow the living center. Assigned gunners may keep fighting with low ammo. Supply trips, manual stance and higher-priority task leases take precedence. New eligible members can fill vacancies. Fire mode still applies.
- `Relief progress` — On the helper row assistTarget is the target name or an empty string. assistUntil is the absolute deadline or null. assisting counts dispatched gunners, arrived counts those within 90 of the destination. On a soldier supportGroup is the target name or an empty string.
- `cancelAssist("Reserve")` — Recall this helper early. Expiry, cancellation or loss of either group releases the detachment to its latest standing orders. To send it home explicitly, also issue defend("Reserve", BASE). Use priority for conflicting commands.
- `Polling pattern` — Use onCommandReview for strategy and optionally every("Relief",1) with onTimerFired for urgent decisions. Compare hit times, losses, travel distance, visible enemies, previous reports and safeSeconds. Keep cooldowns and small counters in memory. No callback is required per tactical condition.

### Command · reviews and alerts

- `watchCommand({interval:5, window:15, stalemate:30})` — Handlers work with defaults. Pass a partial object to change thresholds. Changing interval restarts the clock. Times are simulation seconds.
- `interval` — Default 5, range 3–10, integer
- `window` — Default 15, range 3–60, integer
- `cooldown` — Default 15, range 3–120, integer
- `stalemate` — Default 30, range 5–300, integer
- `idleFunds` — Default 300, range 10–1000000, integer
- `idleSeconds` — Default 10, range 1–120, integer
- `advance` — Default 80, range 1–1440, integer
- `damage` — Default 20, range 1–10000, integer
- `minForce` — Default 5, range 1–200, integer
- `advantage` — Default 1.5, range 1.1–10, decimals allowed
- `attrition` — Default 0.35, range 0.01–1, decimals allowed
- `supply` — Default 0.5, range 0.01–1, decimals allowed
- `rebuildRatio` — Default 0.5, range 0.01–1, decimals allowed
- `Schedule` — onCommandReview runs every interval seconds. Other regular alerts are detected then and delivered 0.6 s later. Persistent alerts repeat after cooldown per kind and lane. Advantage changes fire on crossings. Army depletion and goal expiry are checked every 0.2 s independently.
- `Thresholds` — minForce is a headcount, advantage a power multiplier, advance a distance and damage a structure HP threshold. stalemate and idleSeconds are durations. attrition, supply and rebuildRatio are fractions. Front movement, attrition, siege and rebuild alerts need a full window.
- `getStrategicReport(30)` — Read-only latest whole-second sample. Optional integer 1–60 seconds, default window. time is the sample time. window is the actual span and starts at zero. Each read costs 120 operations.
- `units, enemyUnits, posts, funds` — Friendly soldiers, visible opponents, held posts and balance. economicUtilization is total spent / (initial budget + income), from 0 to 1. idleFunds is the balance when deployReady and at least the configured threshold, otherwise 0. idleSeconds counts continuous eligible seconds without ordering.
- `casualties, reinforcements, attrition, supplyPressure` — Friendly losses, arrivals and loss fraction in the window, plus current low-ammo gunner fraction (0 without gunners). ownRebuildCost is reconstruction spending in the window.
- `damageDealt, damageReceived, structureDamage` — Damage to visible soldiers and buildings, friendly damage received and damage to enemy buildings during the window, excluding overkill. enemyTowerNetDamage and enemyBaseNetDamage are net HP decreases and can be negative. enemyRebuiltHP sums the full HP of enemy towers rebuilt in the window. Enemy funds stay private.
- `stalemateSeconds, siegeSeconds` — Stalemate resets on post ownership change, tower destruction or a further combined structure HP drop of damage since last progress. Siege seconds count samples with an armed gunner ordered to attack the base or a building within 260 of the enemy base.
- `fronts.TOP, fronts.MID, fronts.BOTTOM` — Each lane adds allyPower, enemyPower, threats (visible enemies near home), progress and forceRatio to getFrontLine fields. Positive progress means advancing on either side. Missing friendly troops at either endpoint yield null. Overall and lane forceRatio divide friendly by visible enemy power. A zero denominator yields null, never proof of safety.
- `setCommandGoal("Capture", "POSTS", 2, 25)` — One active goal per side. A new goal replaces it. Name 1–32 characters, deadline 1–300 whole seconds from now. POSTS means posts held (1–3), TOWERS counts confirmed tower losses (1–6), DAMAGE counts observed damage to enemy structures (1–10000). First success clears the goal. Only a missed deadline triggers onCommandStrategyFailed.
- `setCommandGoal("Push", "ADVANCE", 90, 18, TOP)` — Only ADVANCE takes a lane. Advance 1–1440 from the initial friendly front, starting at first presence if empty. Targets are positive integers. cancelCommandGoal() cancels a goal and pending failure. Do not reset a goal every review.

### Scheduling and coordination

- `watchGroup("Vanguard",0.3,0.1,0.5,0.8,90)` — Name and low-ammo threshold required. Optional recovery, loss, rally share and radius. Defaults shown for unwatched groups. With a custom low line, omitted recovery is half of low. Loss is deaths since last trigger divided by deaths plus survivors. Disbanding cancels group notifications.
- `watchFunds(140)` — Trigger on reaching funds. Drop below to rearm.
- `watchArea("North",720,182,150,5)` — Up to 16 circles. Name 1–32 characters, radius (0,1800], optional visible enemy threshold 1–200, default 5. Cancel with watchArea("North"). Replacing a zone invalidates old events.
- `emit(BASE,"supply",{team:e.group},0.4)` — Target BASE, ALL, a group name or own soldier ID. Name 1–32 characters. Optional data up to 512 units, depth 5. Delay defaults to 0.2 s, also the minimum. Branch on e.name and e.target in onSignalReceived. A dead recipient or disbanded group cancels delivery.
- `after("check",5), at("push",60), every("scan",2), cancel("scan")` — Relative, absolute future time, repeating or cancel. Seconds rounded up to 0.2 s, minimum periodic interval 1 s. Use e.name in onTimerFired. Up to 32 names of 1–32 characters. Reusing a name replaces the timer.
- `priority(90,3)` — Priority 0–100 applies to subsequent orders in this handler. Optional duration in seconds defaults to this round. Defaults for unit, group and team/role are 60, 40 and 20. At equal priority prefer newer triggers then later writes. Task, logistics, stance, fire, cover and formation are independent.
- `phase("Breach"), note("Send reserves")` — First phase order per round wins, max 32 characters. Note up to 96 characters. Keep notes concise for the live HQ feed, which shows the latest 20 orders and messages per side, newest first. The match report logs up to 1,800 key decisions per side.
- `Timer chains` — after and at inherit the current chain. Waiting does not reset depth. Rescheduling after("train", 0.2) from its own handler starting at time zero hits the depth limit on callback 12 at 2.4 s. Register every("train", 1) once in onMatchStarted. Each firing starts a fresh chain. Branch on e.name in onTimerFired(e).
- `Continuous production` — Use onFactoryReady for an idle factory and onFactoryCompleted to replenish the queue. For periodic checks use every. Check deployReady, queue and funds. Only the first valid request per round succeeds. Preflight flags possible self-renewal. Inspect task, line, chain and depth in the report for actual timer stops.
- `Safety` — 512 event API operations per round. Signals expire after 30 s. Limit 12 levels, 64 children per chain and 2,048 pending events. Same chain, recipient and signal name coalesce within a round.

### Combat and supply

- `Individual variation` — A separate behavior seed varies autonomous marching speed by up to 2.5%, formation offsets by up to 4 units per axis and initial gunner readiness by up to 2 ticks. Use behavior seed 0 to disable variation.
- `Gunner · GUNNER` — Cost 11, training 0.8 s, HP 160, speed 39, range 164, sight 212. Carries 48 rounds. Six shots per 0.8 s burst, two ticks apart, 4 damage each. Range and line of sight are checked for every shot.
- `Supplier · SUPPLY` — Cost 16, training 1.2 s, HP 130, speed 55, sight 152. Pistol range 76, 12 rounds, 7 damage once per second. Carries 144 separate MG rounds. Neither weapon shoots through cover.
- `Scout · SCOUT` — Cost 18, base training 1.6 s, HP 100, speed 65, sight 240. Pistol: 12 rounds, range 76, 7 damage per second. Returns to base when empty. A chevron marks a scout. Scouts never capture, contest or interrupt a post.
- `Engineer · ENGINEER` — Cost 24, training 1.6 s, HP 140, speed 48, sight 152. Pistol only, range 76, 12 rounds, 7 damage once per second. Crossed dots show pistol ammo. Return to base when empty.
- `Continuous production` — Income per second is 9 + 7 per post on standard maps, 11 + 7 per post with boosted income and 12 + 9 per post with rapid training. Without field factories, full production averages 13.33–15 credits/s or 18.33–20 with rapid training. One post sustains base production. With three online factories, sustained training consumes the full income from all three posts. Losing all posts drains reserves. Income arrives once a second. Keep cash for prepaid orders and rebuilding.
- `Field factory · FACTORY` — Start with none. Engineers can build up to three for 450 each. One worker needs 90 seconds, five need 18. Each online building closes a third of the gap between base training throughput and all-post income. Destroying or dismantling all factories restores base speed.
- `Reconstruction` — Bases and standing towers cannot be repaired. After a loss, engineers can rebuild on a new site within 64 and clear line of sight. Work starts when 150 credits are available and charges once. One engineer takes 30 seconds, two take 15. Progress survives interruptions. The tower returns with its original ID, full HP and ammo. Repeat after each loss.
- `Read the dots` — Cyan and orange are gunners. Green and yellow are suppliers. Fill shows remaining MG rounds or cargo. A hollow dot is empty. Firing flashes preserve the fill level. Hover for pistol ammo.
- `Deliveries` — Automatic suppliers coordinate within 275 and prioritize empty gunners over top-ups. Gunners with 24 rounds or fewer can receive ammo even on the way back. A passing supplier can deliver regardless of movement orders. Requires cargo, pistol ammo, clear sight and distance at most 48. Each delivery transfers up to 24 rounds. One recipient per supplier every 0.4 s, at most one delivery per gunner per 0.2 s round.
- `Reloading` — Empty cargo or pistol sends a supplier home. An empty gunner searches within 185, weighing travel direction, stock, cooldown, recent fire and cover. Without a supplier it heads home and keeps looking. After 4 s of pursuit it continues home but can still accept deliveries. A delivery bringing ammo to 24 or more ends the trip. Forced returns and units already loading cannot accept deliveries. Stay within 96 of home for 1.5 s to reload. Returning units do not shoot. Posts do not supply ammo.
- `Base` — Base HP 3,150 or 5,250 for large. Vulnerable from the start. attack(GUNNER, BASE) pushes past towers and prioritizes the base in range. attackUnit(id, enemyBase.id) needs current sight. Use attack(GUNNER, BASE) to approach unseen coordinates. Towers keep firing. Subtract 1 armor, multiply by min(1, 0.58 + 0.2 × owned posts) and round to the nearest integer, minimum 1.
- `MG tower · FORT` — Visible only within allied sight and stationary while alive. HP 1,440 in standard matches or 2,400 in large matches, including rebuilt towers. Destroying a full tower takes 360 or 600 gunner hits respectively. Cover blocks shots in both directions. Range 220. Fires 8 rounds every 0.6 s, 2 ticks apart, 8 damage each. A full magazine holds 120 rounds. When empty the tower stops shooting for 4 s to reload automatically. No field supplies required.
- `Variation` — Automatic stride varies by up to 2.5%, positioning by 4 per axis, first burst by up to 2 ticks. Target choices can vary. Weapon stats and precise orders stay fixed.

### Roster and orders

- `Constants` — GUNNER, SUPPLY, ENGINEER, SCOUT, FORT, FACTORY, BASE, ALL, TOP, MID, BOTTOM, ENEMY, AUTO, HOLD, RETURN_FIRE, LINE, COLUMN, WEDGE, SPREAD, BALANCED, ASSAULT, CAUTIOUS, MANUAL, PREFER, OFF. Quote custom names only.
- `unitLimit` — Read-only per-side cap from match setup. Available in muster counts and all handlers. Standard has 120 slots and 1,500 credits (105 gunners, 12 suppliers and 3 scouts by default). Large has 200 slots and 2,500 credits (174 gunners, 20 suppliers, 6 scouts).
- `muster(ENGINEER, MID, floor(unitLimit / 30));` — Optional top-level declaration. If used, declare the entire roster. Use GUNNER, SUPPLY, SCOUT or ENGINEER and TOP, MID or BOTTOM. Engineers are always available. Decide whether, when and how many to recruit.
- `Opening formulas` — Use positive integers or unitLimit arithmetic, comparisons, ternaries, floor, ceil, round, min and max. Formulas return nonnegative integers, zero skips a row. Both sizes are validated, up to 200 declared. Formulas preserve intentional reserves. Fixed 120-person armies expand proportionally for large games. Smaller fixed counts stay fixed. Rosters exceeding budget or slots shrink proportionally with largest remainders first and declaration order breaking ties.
- `produce(GUNNER, TOP) / produce(SUPPLY, MID) / produce(ENGINEER, BOTTOM)` — One permanent training queue per side. deploy is an alias. First feasible production request per decision wins. Pay in full and reserve a slot immediately. Check deployReady and funds >= quote(type).cost. Only the head trains. Four prepaid orders including the active one. Unaffordable or excess requests are discarded without charge.
- `economy (read-only rates)` — baseIncome is the base rate, perPost the bonus and postIncome = posts × perPost. income = baseIncome + postIncome, identical to global income. incomeAfterLoss projects losing one more post, floored at the base rate.
- `economy.maxSpendPerSecond` — Highest sustained training cost per second at the current online count, including the map modifier. balancePerSecond = income − maxSpendPerSecond. canSustain is true for a nonnegative balance. Use quote(type).costPerSecond for a single unit type or total cost divided by total training time for a mix.
- `economy.reserveSeconds` — If running a deficit at maximum spending, funds / (−balancePerSecond), otherwise null. Check for null first. Excludes queueSeconds of prepaid work, rebuilding and cancellations. Lump-sum orders and one-second payouts can cause earlier stalls. Always check funds >= quote(type).cost.
- `economy.earned, economy.postEarned, economy.rebuildSpent` — Total income excluding the opening budget, the portion earned from posts and total reconstruction spending. Orders and started projects have already been deducted.
- `onMatchIncomeChanged(e)` — Read economy in onMatchStarted, then reconsider captures and production on rate changes. onPostOwnerChanged identifies the lane. Budget site.cost for a planned rebuild only if site.destroyed && !site.paid.
- `factory / queue` — Read-only. factory.busy, ready (idle, free unit slot and gunner affordable), orderId (0 if idle), type, lane, remaining, capacity (4), freeSlots. Each queue item has id, type, model, lane, cost, active, buildTime, remaining, refund. Seconds, full duration while waiting. Global capacity excludes reserved soldiers.
- `cancelProduction(queue[0].id)` — Check queue.length first. Waiting orders refund in full. Active orders refund floor(cost × untrained fraction). Release the slot and start the next immediately. Local order IDs only, stale cancellations do nothing. Observations precede command execution and refunds.
- `Factory events` — Optionally subscribe to onFactoryQueued, onFactoryStarted, onFactoryCompleted, onFactoryCancelled or onFactoryReady. On completion e.orderId identifies the order and e.id the new unit. Choose either onFactoryCompleted or onUnitDeployed for orders. Recruits enter without handlers. Engineers guard the base until ordered.
- `deploy(SUPPLY,MID), quote(GUNNER)` — deployReady checks free queue space and population, not funds. quote returns cost, buildTime, hp, pace, damage, range, vision, ammo, reloadTime and more. Read deployReady and check funds before ordering.
- `createGroup("Vanguard",12,GUNNER,TOP)` — Name, size, optional role (default ALL), optional spawn lane. Keeps eligible members and fills from unassigned soldiers. One group per soldier. Name 1–24 characters, trimmed, no reserved names.
- `setGroup("Guard",[a.id,b.id]), joinGroup("Guard",id), leaveGroup(id), disbandGroup("Guard")` — Replace roster, join, leave or disband. New groups can receive orders immediately. group("Guard") reads the starting snapshot, or an empty array. New reinforcements are unassigned.
- `factoryRules` — maxFactories = 3 including construction. cost = 450, seconds = 90 solo, maxWorkers = 5, range = 64 with clear line of sight. hp is 1800 or 3000 in large games. New matches have zero field factories. Only engineers can start construction during play.
- `buildFactory(ENGINEER,x,y)` — Use a friendly ID, group, ENGINEER or ALL. Only engineers act. The first worker in reach starts the site and pays once when affordable. Other engineers can join using exactly the same x,y. A different mission pauses their work. Idle sites retain progress and damage. A completed or destroyed site releases its builders. Reissue to rebuild from scratch.
- `canPlaceFactory(x,y), findFactorySite(x,y)` — Check a new location or find a legal nearby point. Omit both coordinates to search near home. Returns {x,y} or null. radius 26 must fit inside the playable map and clear cover. Keep minSpacing 60 from factories and all tower slots including ruins, baseDistance 84 from either base, postDistance 80 from objectives. Locations are rechecked on arrival. No reservation during travel.
- `myFactories, enemyFactories` — Own and currently visible enemy sites include construction. Each row has id, i, type (FACTORY), x, y, hp, maxHp, online, workers, progress (0–1), remaining (solo seconds). Use the exact numeric id, which can be negative. Also available through byId and getCommandState(). No weapons or vision. Both unfinished and online plants can be shot. Cover blocks shots. Use attackUnit(GUNNER, enemyFactories[0].id) only if the target exists.
- `demolishFactory(ENGINEER,id)` — Only your own factory or unfinished site. A supplied engineer travels to within 64 with clear access and removes it immediately, with no refund. The slot is freed. A replacement has a new ID. Destruction and demolition never cancel the prepaid queue.
- `factory.activeCount, factory.fullIncome` — Online count and maximum map income per second. At count n, each role spends baseRate + (fullIncome − baseRate) × n / 3 at continuous production. baseRate is cost divided by the base training time after map rounding. quote(type).costPerSecond and buildTime reflect current speed. At three factories all unit mixes consume exactly 30, 32 or 39 credits/s on standard, boosted or rapid maps. Posts fund production but do not directly set speed.
- `Queue timing` — Rate changes preserve trained work. Completions are processed every 0.2 s. Fractional time carries to the next prepaid order. Keep the queue supplied for peak throughput. Cash moves in whole prepaid orders and one-second payouts. A population cap or empty queue reduces actual spending. Read economy.factorySpent separately from economy.rebuildSpent. getStrategicReport() includes activeFactories and enemyFactories (online counts) and ownFactoryCost (window spend).
- `canBuildTower(x,y), buildTower(ENGINEER,x,y)` — Four initial towers, up to two paid additional slots. Check placement before issuing. The first engineer to arrive starts a 150-credit project when funded. Each worker contributes one second of work per second toward 30. After starting, use rebuild with the new slot ID to resume or replace the tower after destruction. Keep 60 from factory centers.
- `towerRules` — At most maxTowers = 6 per side. openingTowers = 4. Each center must be minDistance = 80 through maxDistance = 200 from home, minSpacing = 60 from every other friendly slot (including ruins). Keep radius = 23 clear of walls and inside x 65–1375, y 82–728. Cover blocks gunfire. Use clearLine to assess firing lanes.
- `setTowerLayout(points)` — Only in onMatchStarted. Supply exactly four {x,y} objects in myTowerSites order. First valid layout wins. The whole layout is checked together, swaps allowed. Invalid layouts leave the default unchanged. Free. Enemy placements require sight. No moving live towers afterward. Mirror x offsets with side === 0 ? 1 : -1.
- `canPlaceTower(id,x,y)` — Boolean for one friendly slot against the other current positions at the opening or after destruction before payment. Costs 50 operations. Orders take effect after callbacks.
- `findTowerSite(id), findTowerSite(id,x,y)` — Returns {x,y} or null for the same eligible slots. Without coordinates seeks a different site toward the front. With coordinates tries that point first, then searches nearby candidates. Does not reserve land. Costs 2500 operations.
- `rebuild(ENGINEER, id, x, y)` — Choose a new position for a destroyed friendly slot before payment. Invalid coordinates are ignored. Conflicting placements are resolved in order among winning tasks. Once paid the position is locked until completion. Example function onTowerDestroyed(e) { if (e.ally) { const p = findTowerSite(e.id); if (p) rebuild(ENGINEER, e.id, p.x, p.y); } }
- `rebuild(ENGINEER, AUTO)` — Select an ID, group, type or ALL. Only engineers respond. Omit AUTO for the same ongoing assignment. Paid sites come first, then distance. AUTO seeks a new position once per loss, falling back to the old position. An ID alone reuses the current position as a one-time order. Example function onTowerDestroyed(e) { if (e.ally) rebuild(ENGINEER, e.id); }
- `Rebuild orders` — Other movement orders or holdPosition(ENGINEER) interrupt work. Reissue rebuild to resume. Order new recruits separately. Friendly rebuildId is the target site ID or 0. quote(ENGINEER) includes rebuildRange, rebuildCost and rebuildTime in solo seconds.
- `myTowerSites` — Four to six friendly site snapshots with id, i, x, y, maxHp, destroyed, planned (destination chosen), paid, workers, progress (0–1), remaining (solo seconds), cost, range, seconds and count (completed rebuilds). Attack workers to interrupt construction. Sites cannot be targeted.
- `attack(ALL,BASE), defend(GUNNER,MID,TOP)` — First argument for tactical orders is ALL, role, own ID or group name. Target TOP, MID, BOTTOM, BASE or ENEMY. Optional third argument filters spawn lane. Attack pushes after capture, defense stays. BASE means enemy for attack and home for defense.
- `advance(ALL,x,y), retreat(ALL), moveTo(id,x,y), holdPosition(id), retreatUnit(id)` — Rally, pull back, move precisely, hold or retreat toward home. Orders persist.
- `resupply(id)` — One-time smart refill. A gunner below full ammo seeks a supplier even above 24 rounds, then falls back to home. A supplier or engineer refills missing stock or pistol ammo at home. Full units ignore this request.
- `returnToBase(id)` — Force a trip home and a full reload even when full. No field handoff during this trip. Both logistics commands accept an ID, group, role or ALL and compete on a separate priority channel. The latest standing mission resumes after service. Call once per trip. Use retreatUnit(id) to stay near home.
- `attackUnit(id,targetId), follow(id,allyId), setFormation(ids,LINE)` — Focus a visible target, follow a friendly unit or arrange by ordered IDs. Shapes LINE, COLUMN, WEDGE and SPREAD.
- `setStance(ALL,BALANCED), setFireMode(id,AUTO)` — Optional third stance argument filters spawn lane. BALANCED, CAUTIOUS, ASSAULT or MANUAL. Fire modes AUTO, HOLD and RETURN_FIRE (three seconds after a hit).
- `setCover(ALL,PREFER), findCover(unit,threat,96)` — AUTO, PREFER or OFF. Balanced troops seek cover within 58 after damage or multiple threats. Cautious or preferred search up to 96. Assault normally pushes. Precise orders override. Query accepts units or IDs, radius (0,160], returns {x,y,peek} or null. peek is a firing point or null. Cost 3,000 operations.

### Snapshot and intelligence

- `time, tick, side, seed, unitLimit` — Numbers. Elapsed seconds, simulation tick, side index, map seed and active per-side unit cap.
- `funds, income, capacity, baseHP` — Numbers. Spendable credits, credits per second, free slots after prepaid orders and friendly base health.
- `enemyBaseHP` — Null outside sight or a number when visible. Check enemyBase.visible before reading hp.
- `units, enemyUnits, posts, enemyPosts` — Numbers. Friendly soldiers, visible enemy soldiers and total posts held by each side.
- `gunners, carriers, engineers, scouts, enemyGunners, enemyCarriers, enemyEngineers, enemyScouts` — Numbers. Friendly and visible enemy counts by type. Carriers are SUPPLY units.
- `lowAmmo, emptyAmmo, cargo, returning` — Numbers. Gunners at or below 24 rounds, empty gunners, spare rounds carried by suppliers and soldiers returning to base.
- `frontX, frontY` — Numbers. Coordinates of the friendly soldier furthest along the attack axis, falling back to the friendly base.
- `deployReady, enemyNearBase` — Booleans. Space for a factory order and a free unit slot, and any visible enemy within 300 of home. Check funds separately.
- `objectives` — One entry per lane. owner and capturer are 1 for your side, -1 for the opponent and 0 for neutral or inactive. progress is a fraction from 0 to 1.
- `Globals` — time, tick, side, seed, funds, income, economy, capacity, deployReady, baseHP, enemyBaseHP, units, enemyUnits, posts, enemyPosts, gunners, enemyGunners, carriers, enemyCarriers, engineers, enemyEngineers, scouts, enemyScouts, recon, structureContacts, lowAmmo, emptyAmmo, cargo, returning, frontX, frontY, enemyNearBase, memory, home, enemyBase, myTowers, enemyTowers, myUnits, enemies, objectives, terrain, factoryRules, myFactories, enemyFactories, towerRules, myTowerSites, queue, factory, contacts, unitLimit. Read directly. time is seconds. 30 ticks per second. side 0 starts left, 1 right. capacity is free slots, unitLimit is total cap. seed identifies terrain. Enemy unit counts only include visible soldiers.
- `Coordinates` — Map 1440 × 810, origin top left. Movement x 65–1375, y 82–728. terrain is an array of polygons with {x,y} vertices. objectives contains lane,x,y,owner,capturer,progress. queue holds model,lane,remaining.
- `myUnits, enemies, home, enemyBase, myTowers, enemyTowers` — Unit fields id,type,model,lane,x,y,vx,vy,hp,maxHp,speed,armor,damage,vision,range,minRange,reloadTime,cooldown,ammo,maxAmmo,cargo,maxCargo,direction,aim,fireMode,targetId. Angular values in radians. Base protected is always false. For towers, reloadTime is the burst interval. Check reloading and reloadLeft (seconds) on myTowers or enemyTowers for the current magazine reload. Recheck on delivery of onTowerReloadStarted because the alert is delayed.
- `Your units` — rebuildId, group, stance, coverMode, coverPoint, mission, missionTarget, missionY, supportGroup, returning, supplyOrder, supplyId, action. mission remains the standing task. supplyOrder is resupply, returnToBase or an empty string for no explicit request. supplyId identifies the selected courier or recipient, otherwise 0. Actions · MARCH, CAPTURE, GUARD, ENGAGE, COVER, HIDDEN, PEEK, FLANK, SIEGE, BREACH, DIRECT, AMBUSH, ESCORT, DELIVER, REFILL, RETURN, LOAD, PISTOL, REBUILD, APPROACH, WAIT_FUNDS, STANDBY, CONSTRUCT, DISMANTLE, APPROACH_SITE, INDUSTRY, SCANNING, EVADE
- `contacts` — Last observed id,type,x,y,vx,vy,hp,time for unseen enemies up to 12 s. No confirmed kill. Vision is shared. Base radar reaches 300 through cover.
- `byId(id), nearest(u,array), distance(a,b)` — Use coordinates for distance. Missing lookups return null.
- `clearLine(x1,y1,x2,y2), nextStep(x1,y1,x2,y2)` — Line of sight, or next navigation waypoint for 300 operations.
- `scanArea(x,y,r), getForceRatio(x,y,r)` — Radius (0,1800]. Scan returns allies, enemies, myTowers, enemyTowers, myFactories, enemyFactories arrays. Ratio returns allies and enemies counts, allyPower, enemyPower and ratio, null when enemy power is zero.
- `getFrontLine(lane), getBattleHistory(seconds)` — Omit lane for all fronts. Each has lane,y,allies,enemies,allyX,enemyX,x,gap. Missing coordinates are null. History 0–30 s, default 30, sampled each second. Fields time,units,enemyUnits,lowAmmo,cargo,funds,posts,enemyPosts,baseHP,enemyBaseHP,towers,enemyTowers,fronts.
- `predictPosition(unit,seconds)` — Unit or ID, 0–5 s. Returns x,y,age,visible or null. Stops at obstacles or map edges.
- `getThreatMap(), getControlMap(), getSupplyMap()` — Enemy damage per second, normalized control from −1 to +1, or number of supply sources. Grid fields x0=95,y0=105,step=50,cols=26,rows=13,values[row][col]. Blocked cells are null.
- `findSafePath(from,to,bias)` — Use {x,y} endpoints. Risk 0–10, default 1. Returns waypoints without start, empty if unreachable. Costs 22,000 plus threat grid. Issue movement orders separately. Compute once per group, not per soldier.

### API naming and user text

Use the exact, case-sensitive English identifiers and field names listed here. Do not translate API calls, handler names, parameter keys or enum constants. For custom group names, timer names, signals, command goals, payloads, phase labels and notes, follow the language requested by the player. Chinese and other Unicode text are supported. Use the same string for each reference. The engine never translates player text.

### Budget

UTF-8 up to 128 KiB. Per side per round, all callbacks share 120,000 operations, 512 orders and 12,000 temporary storage units.

### JavaScript subset

- `let, const, var` — No shadowing. Use finite numbers, strings, booleans, null, arrays and plain objects. No destructuring, classes, optional chaining, arrows, imports, asynchronous operations or host access.
- `if / else, for, for of, while` — break, continue, ternary, arithmetic, comparisons, &&, ||, !, ??, **, assignments, compound assignments, ++ and --. Equality is strict. Guard against division by zero.
- `function helper(x) { return x * 2; }` — Named top-level functions only. Maximum call depth 24, 32 arguments and 256 local slots per function. Syntax tree limits are 36,000 nodes and depth 90.
- `a.push(v), a.pop(), a.shift(), a.includes(v), a.indexOf(v), a.slice(i,j)` — Arrays up to 1,024 entries. Strings up to 512 characters. No map, filter, forEach or sort. Only mutate your own arrays, objects and memory.
- `memory.n = (memory.n ?? 0) + 1` — Persists for your team in this match. Maximum 8,192 storage units including keys and strings, 16 levels, no cycles. Store IDs rather than entire snapshots.
- `PI, min, max, abs, sqrt, sin, cos, tan, atan2, hypot, floor, ceil, round, pow, sign, log, exp` — Call math functions directly. Angles in radians. random() gives a map-seeded number in [0,1). Soldier variation uses an independent seed.

## Terrain
Rounded polygon vertices in order. Use terrain at runtime for precise positions.
- Obstacle 1  (386,345) (321,314) (313,295) (325,269) (340,259) (418,297) (420,313) (411,332)
- Obstacle 2  (1029,332) (1020,313) (1022,297) (1100,259) (1115,269) (1127,295) (1119,314) (1054,345)
- Obstacle 3  (538,288) (606,255) (626,257) (641,287) (641,308) (559,346) (544,335) (535,314)
- Obstacle 4  (905,314) (896,335) (881,346) (799,308) (799,287) (814,257) (834,255) (902,288)
- Obstacle 5  (377,564) (333,528) (333,498) (349,478) (368,466) (430,516) (425,534) (403,562)
- Obstacle 6  (1037,562) (1015,534) (1010,516) (1072,466) (1091,478) (1107,498) (1107,528) (1063,564)
- Obstacle 7  (621,542) (564,553) (547,545) (541,515) (546,501) (623,486) (633,498) (638,523)
- Obstacle 8  (802,523) (807,498) (817,486) (894,501) (899,515) (893,545) (876,553) (819,542)

## Independent examples
Do not concatenate these files.
```js
// Take both flanks. Recall mid on alert and resume when clear.
function onMatchStarted() {
  createGroup("North", unitLimit, ALL, TOP);
  createGroup("Center", unitLimit, ALL, MID);
  createGroup("South", unitLimit, ALL, BOTTOM);
  phase("Flank pressure");
  attack(ALL, TOP, TOP);
  defend(ALL, MID, MID);
  attack(ALL, BOTTOM, BOTTOM);
  at("Breakout", 32);
  every("Reinforced", 1);
}
function push() {
  if (memory.push) return;
  memory.push = true;
  phase("Siege");
  setStance(GUNNER, ASSAULT);
  attack(ALL, BASE);
  cancel("Breakout");
}
function onPostOwnerChanged(e) {
  if (posts >= 2 && lowAmmo < gunners / 3) push();
}
function onTimerFired(e) {
  if (e.name === "Breakout") push();
  if (e.name === "Reinforced" && deployReady) {
    const wing = objectives[0].owner === 1 ? TOP : BOTTOM;
    deploy(carriers < unitLimit / 10 || cargo < 144 ? SUPPLY : GUNNER, enemyNearBase ? MID : wing);
  }
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  joinGroup(e.lane === TOP ? "North" : e.lane === MID ? "Center" : "South", e.id);
  if (memory.push && e.type === GUNNER) setStance(e.id, ASSAULT);
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  else if (enemyNearBase) defend(e.id, ENEMY);
  else attack(e.id, memory.push ? BASE : e.lane);
}
function onBaseThreatDetected() {
  if (!enemyNearBase) return;
  phase("Fallback");
  priority(90, 2);
  defend(ALL, ENEMY, MID);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) {
    priority(90);
    phase(memory.push ? "Siege" : "Flank pressure");
    if (memory.push) attack(ALL, BASE);
    else attack(ALL, MID, MID);
  }
}
function onCommandStalemate(e) {
  if (time < 40 || gunners < 6) return;
  const r = getStrategicReport(15);
  if (r.enemyTowerNetDamage + r.enemyBaseNetDamage > 0) return;
  const north = r.fronts.TOP;
  const south = r.fronts.BOTTOM;
  const lane = north.enemyPower < south.enemyPower ? TOP : BOTTOM;
  const next = memory.lastWing === lane ? (lane === TOP ? BOTTOM : TOP) : lane;
  memory.lastWing = next;
  note("Break deadlock via " + next);
  priority(65, 8);
  let left = floor(gunners / (enemyNearBase ? 3 : 2));
  for (const u of myUnits) {
    if (!left) break;
    if (u.type !== GUNNER || u.returning) continue;
    attack(u.id, next);
    left--;
  }
  attack(SUPPLY, next, MID);
}
```

```js
// The vanguard requests supplies above 30% and resets at 10%.
function onMatchStarted() {
  createGroup("Vanguard", 24, GUNNER, TOP);
  createGroup("Supply team", 3, SUPPLY, TOP);
  createGroup("Reserve", 16, GUNNER, MID);
  watchGroup("Vanguard", 0.3, 0.1);
  defend(ALL, MID);
  attack(ALL, BOTTOM, BOTTOM);
  attack("Vanguard", TOP);
  setStance("Vanguard", ASSAULT);
  advance("Reserve", side === 0 ? 560 : 880, 240);
  every("Relief", 1);
  at("Sortie", 32);
}
function onGroupAmmoLow(e) {
  if (e.group === "Vanguard") emit(BASE, "Need supplies", {team: e.group});
}
function onSignalReceived(e) {
  if (e.target !== BASE || e.name !== "Need supplies") return;
  const squad = group(e.data.team);
  let dry = 0;
  for (const u of squad) if (u.ammo <= 24) dry++;
  if (dry <= squad.length * 0.3) return;
  phase("Deliver ammo");
  follow("Supply team", squad[0].id);
  if (deployReady) deploy(SUPPLY, TOP);
  after("Check", 5);
}
function onGroupAmmoRecovered(e) {
  if (e.group !== "Vanguard") return;
  cancel("Check");
  phase("Resume");
  attack("Vanguard", BASE);
}
function reviewSupport() {
  const s = getCommandState();
  let front = null;
  let reserve = null;
  for (const g of s.groups) {
    if (g.name === "Vanguard") front = g;
    if (g.name === "Reserve") reserve = g;
  }
  if (!front || !reserve || !reserve.size) return;
  const danger = front.size > 0 && front.lastHitAt !== null && time - front.lastHitAt <= 4;
  const recall = s.defense.safeSeconds < 3 || !danger;
  if (reserve.assistTarget) {
    if (recall || reserve.lowAmmo * 2 > reserve.gunners) {
      note("Recall relief force");
      cancelAssist("Reserve");
      memory.nextRelief = time + 4;
    }
    return;
  }
  if (recall || time < (memory.nextRelief ?? 0) || reserve.readyIds.length < 3) return;
  const count = floor(reserve.readyIds.length * 2 / 3);
  note("Send " + count + " to the vanguard");
  assistGroup("Reserve", "Vanguard", 18, count);
}
function onTimerFired(e) {
  if (e.name === "Relief") reviewSupport();
  if (e.name === "Sortie") attack(ALL, BASE);
  if (e.name === "Rebuild") {
    if (gunners < unitLimit / 3) restoreArmy();
    else cancel("Rebuild");
  }
  if (e.name === "Check") {
    for (const u of group("Vanguard")) if (!u.ammo) resupply(u.id);
  }
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  if (e.type === SUPPLY) joinGroup("Supply team", e.id);
  attack(e.id, TOP);
}
function onBaseThreatDetected() {
  priority(90, 4);
  cancelAssist("Reserve");
  defend("Reserve", ENEMY);
}
function restoreArmy() {
  if (!deployReady || queue.length > 0) return;
  deploy(gunners >= 8 && carriers < gunners / 10 ? SUPPLY : GUNNER, MID);
}
function onCommandArmyDepleted() {
  note("Army lost, rebuild");
  restoreArmy();
}
function onCommandReview() {
  if (gunners < unitLimit / 3) {
    every("Rebuild", 1);
    restoreArmy();
  }
}
function onCommandStalemate(e) {
  if (time < 40 || gunners < 6) return;
  const r = getStrategicReport(15);
  if (r.enemyTowerNetDamage + r.enemyBaseNetDamage > 0) return;
  const north = r.fronts.TOP;
  const south = r.fronts.BOTTOM;
  const lane = north.enemyPower < south.enemyPower ? TOP : BOTTOM;
  const next = memory.lastWing === lane ? (lane === TOP ? BOTTOM : TOP) : lane;
  memory.lastWing = next;
  note("Break deadlock via " + next);
  priority(65, 8);
  let left = floor(gunners / (enemyNearBase ? 3 : 2));
  for (const u of myUnits) {
    if (!left) break;
    if (u.type !== GUNNER || u.returning) continue;
    attack(u.id, next);
    left--;
  }
  attack(SUPPLY, next, MID);
}
```

## Independent example · strategic reviews and changing lanes after a failed objective

Subscribe to onCommandReview and use getStrategicReport to reassess forces, logistics and siege results. Plan ongoing recovery after losing all troops, provide an alternative for stalemates and change orders only when necessary.

```js
function onMatchStarted() {
  watchCommand({interval: 5, window: 15, stalemate: 25, cooldown: 15});
  createGroup("Mobile reserve", floor(unitLimit / 4), GUNNER, MID);
  attack(ALL, TOP, TOP);
  attack(ALL, BOTTOM, BOTTOM);
  defend(ALL, MID, MID);
  setCommandGoal("Secure posts", "POSTS", 2, 25);
  every("Reinforce", 1);
}
function train() {
  if (!deployReady || queue.length >= 2) return;
  const support = gunners >= 8 && carriers * 9 < gunners;
  if (enemyNearBase && !engineers && !factory.busy && funds >= quote(ENGINEER).cost + 15) {
    produce(ENGINEER, MID);
    return;
  }
  produce(support && funds >= quote(SUPPLY).cost ? SUPPLY : GUNNER, memory.wing ?? MID);
}
function onTimerFired(e) {
  if (e.name === "Reinforce") train();
}
function releaseGarrison(r) {
  const s = getCommandState();
  if (s.defense.safeSeconds < 12 || time < (memory.next ?? 0)) return false;
  const idle = [];
  for (const u of s.myUnits) {
    if (u.ready && u.idleHomeSeconds >= 10) idle.push(u.id);
  }
  if (idle.length < max(6, ceil(gunners / 3))) return false;
  const route = r.fronts.TOP.enemyPower < r.fronts.BOTTOM.enemyPower ? TOP : BOTTOM;
  const count = floor(idle.length * 2 / 3);
  note("Release " + count + " from home via " + route);
  priority(65, 5);
  for (let j = 0; j < count; j++) attack(idle[j], posts >= 2 ? BASE : route);
  memory.next = time + 15;
  memory.wing = route;
  return true;
}
function onCommandReview() {
  const r = getStrategicReport();
  if (units === 0 || r.idleFunds > 0) train();
  if (enemyNearBase || gunners < 6) return;
  if (r.supplyPressure >= 0.6) {
    note("Ammo low, ease pressure");
    setStance(GUNNER, CAUTIOUS);
    memory.push = false;
  } else if (!releaseGarrison(r) && !memory.push && (posts >= 2 || r.enemyTowerNetDamage > 0)) {
    memory.push = true;
    phase("Siege");
    setStance(GUNNER, ASSAULT);
    attack(GUNNER, BASE);
    attack(SUPPLY, BASE);
    setCommandGoal("Siege progress", "DAMAGE", 120, 20);
  }
}
function redirect() {
  if (enemyNearBase || gunners < 6 || time < (memory.next ?? 0)) return;
  const r = getStrategicReport(15);
  const north = r.fronts.TOP;
  const south = r.fronts.BOTTOM;
  const weak = north.enemyPower < south.enemyPower ? TOP : BOTTOM;
  const lane = memory.wing === weak ? (weak === TOP ? BOTTOM : TOP) : weak;
  memory.wing = lane;
  memory.next = time + 15;
  memory.push = false;
  note("Shift reserve to " + lane);
  priority(65, 8);
  createGroup("Mobile reserve", floor(gunners / 3), GUNNER);
  attack("Mobile reserve", lane);
  attack(SUPPLY, lane, MID);
  setCommandGoal("Flank advance", "ADVANCE", 90, 18, lane);
}
function onCommandStrategyFailed(e) {
  note(e.name + " " + e.actual + "/" + e.target);
  redirect();
}
function onCommandStalemate() { redirect(); }
function onCommandArmyDepleted() { train(); }
function onCommandRebuildPressure() {
  if (enemyNearBase || !enemyTowers.length) return;
  let target = enemyTowers[0];
  for (const t of enemyTowers) if (t.hp < target.hp) target = t;
  note("Focus the weakest tower");
  priority(75, 6);
  attackUnit("Mobile reserve", target.id);
}
function onBaseThreatDetected() {
  priority(95, 4);
  defend("Mobile reserve", ENEMY);
}
function onBaseThreatCleared() {
  if (!enemyNearBase) attack("Mobile reserve", memory.wing ?? BASE);
}
function onUnitDeployed(e) {
  if (e.type === SCOUT) return;
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  else if (enemyNearBase) defend(e.id, ENEMY);
  else attack(e.id, memory.push ? BASE : (memory.wing ?? MID));
}
```

## Independent example · Adaptive opening and factory

This example places four towers, assigns automatic relocation to engineers, retakes mid after losing the last post and budgets for one unpaid site when production is sustainable. Construction uses engineers, independently of the factory.

```js
muster(GUNNER, TOP, floor(unitLimit * 0.29));
muster(GUNNER, MID, unitLimit - 2 * floor(unitLimit * 0.29) - 4 * floor(unitLimit / 30));
muster(GUNNER, BOTTOM, floor(unitLimit * 0.29));
muster(SUPPLY, TOP, floor(unitLimit / 30));
muster(SUPPLY, MID, floor(unitLimit / 30));
muster(SUPPLY, BOTTOM, floor(unitLimit / 30));
muster(ENGINEER, MID, floor(unitLimit / 30));
function onMatchStarted() {
  const f = side === 0 ? 1 : -1;
  setTowerLayout([
    {x: home.x + f * 108, y: home.y - 60},
    {x: home.x + f * 108, y: home.y + 60},
    {x: home.x - f * 50, y: home.y - 110},
    {x: home.x - f * 50, y: home.y + 110}
  ]);
  rebuild(ENGINEER, AUTO);
  attack(GUNNER, TOP, TOP);
  attack(GUNNER, BOTTOM, BOTTOM);
  defend(GUNNER, MID, MID);
  every("reserve", 1);
}
function onMatchIncomeChanged(e) {
  if (!economy.canSustain && !enemyNearBase) attack(GUNNER, MID, MID);
}
function onTimerFired() {
  if (!deployReady || factory.busy) return;
  let reserve = 0;
  for (const site of myTowerSites) {
    if (site.destroyed && !site.paid && engineers && economy.canSustain) reserve = site.cost;
  }
  const cash = funds - reserve;
  if (engineers < floor(unitLimit / 30) && enemyNearBase && cash >= quote(ENGINEER).cost + 10) produce(ENGINEER, MID);
  else if (carriers < floor(unitLimit / 15) && cash >= quote(SUPPLY).cost) produce(SUPPLY, MID);
  else if (cash >= quote(GUNNER).cost) produce(GUNNER, MID);
}
function onFactoryCompleted(e) {
  if (e.type === ENGINEER) rebuild(e.id, AUTO);
  if (e.type === GUNNER) attack(e.id, BASE);
}
function onBaseThreatDetected() {
  defend(GUNNER, ENEMY, MID);
}
function onBaseThreatCleared() {
  attack(GUNNER, BASE, MID);
}
```

## Independent example · Industrial expansion

```js
// Open with enough cash for one factory and five engineers.
muster(GUNNER, TOP, floor(unitLimit * 0.2));
muster(GUNNER, MID, floor(unitLimit * 0.2));
muster(GUNNER, BOTTOM, floor(unitLimit * 0.2));
muster(SUPPLY, MID, floor(unitLimit / 20));
muster(ENGINEER, MID, 5);
function expand() {
  if (!engineers) return;
  for (const f of myFactories) {
    if (!f.online) {
      if (!f.workers) buildFactory(ENGINEER, f.x, f.y);
      return;
    }
  }
  if (enemyNearBase) return;
  for (const t of myTowerSites) {
    if (t.destroyed) {
      rebuild(ENGINEER, t.id);
      return;
    }
  }
  if (myFactories.length < factoryRules.maxFactories && funds >= factoryRules.cost &&
      (myFactories.length === 0 || posts > myFactories.length)) {
    const p = findFactorySite(home.x, home.y + (myFactories.length === 1 ? 155 : -155));
    if (p) {
      note("Invest in capacity");
      buildFactory(ENGINEER, p.x, p.y);
    }
    return;
  }
  if (myTowerSites.length < towerRules.maxTowers && funds >= 200) {
    const x = home.x + (side === 0 ? 160 : -160);
    for (const dy of [0, 90, -90]) {
      if (canBuildTower(x, home.y + dy)) {
        buildTower(ENGINEER, x, home.y + dy);
        return;
      }
    }
  }
}
function onMatchStarted() {
  attack(GUNNER, TOP, TOP);
  attack(GUNNER, BOTTOM, BOTTOM);
  attack(GUNNER, MID, MID);
  attack(SUPPLY, MID);
  expand();
  every("Train", 1);
}
function train() {
  if (!deployReady || queue.length >= 3) return;
  if (engineers && !myFactories.length && !enemyNearBase && funds < factoryRules.cost + 24) return;
  if (engineers < 3 && funds >= 24) produce(ENGINEER, MID);
  else produce(carriers * 10 < gunners && funds >= 16 ? SUPPLY : GUNNER, MID);
}
function onTimerFired() { train(); }
function onFactoryCompleted(e) {
  if (e.type !== ENGINEER && e.type !== SCOUT) attack(e.id, enemyNearBase ? ENEMY : BASE);
  train();
}
function onCommandReview() {
  expand();
  if (enemyNearBase) defend(GUNNER, ENEMY, MID);
  else if (enemyFactories.length && posts < 2) attackUnit(GUNNER, enemyFactories[0].id);
  else if (posts >= 2 || time >= 35) attack(GUNNER, BASE);
  else attack(GUNNER, MID, MID);
}
```

### Scouting and flank selection
```js
// Scouts operate independently. Divert only the reserve on fresh evidence.
function onMatchStarted() {
  createGroup("Reserve", floor(unitLimit / 6), GUNNER, MID);
  attack(ALL, MID);
  memory.next = 0;
  memory.wing = TOP;
}
function divert() {
  if (time < memory.next || enemyNearBase || posts >= 2) return;
  let best = null;
  for (const r of recon) {
    if (r.lane === MID || r.count === 0 || r.count > 8) continue;
    let towers = 0;
    for (const id of r.structureIds) {
      const t = byId(id);
      if (t && t.type === FORT) towers++;
    }
    if (towers === 0 && (!best || r.count - r.lowAmmo < best.count - best.lowAmmo)) best = r;
  }
  if (!best) return;
  memory.wing = best.lane;
  memory.next = time + 8;
  note("Probe " + best.lane + " / seen " + best.count);
  attack("Reserve", best.lane);
  attack(SUPPLY, best.lane, TOP);
}
function onReconUpdated(e) { divert(); }
function onReconStructureFound(e) {
  const t = byId(e.id);
  if (t && t.type === FACTORY && !enemyNearBase) {
    note("Factory sighted #" + t.id);
    attackUnit("Reserve", t.id);
    memory.next = time + 8;
  }
}
function onCommandReview() {
  if (enemyNearBase) defend("Reserve", ENEMY);
  else if (posts >= 2) attack(ALL, BASE);
  else divert();
  if (deployReady && scouts < 2 && funds >= 18) produce(SCOUT, memory.wing);
}
function onFactoryReady() {
  if (scouts < 2 && funds >= 18) produce(SCOUT, memory.wing);
  else if (carriers * 10 < gunners && funds >= 16) produce(SUPPLY, memory.wing);
  else produce(GUNNER, memory.wing);
}
function onUnitDeployed(e) {
  if (e.type !== SCOUT) attack(e.id, posts >= 2 ? BASE : memory.wing);
}
```

## Output
Never poll indefinitely by renewing after or at. Use every (minimum 1 s) for periodic checks. For rapid recruitment use onFactoryReady and onFactoryCompleted, checking funds and prepaid orders.
Verify every branch. UTF-8 up to 128 KiB. Per side per round, all callbacks share 120,000 operations, 512 orders and 12,000 temporary storage units. Provide only executable strategy code and optional // comments in the file. No Markdown fences, pseudocode or explanation. If attachments are unavailable, return raw source only. Do not invent a link.
