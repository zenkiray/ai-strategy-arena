# AI Strategy Arena · Command Front · API v7

Game v5.1.5

Write a complete legal strategy for one side in the restricted JavaScript dialect below. It must work on either side. Deliver a downloadable UTF-8 file named `ai-strategy-arena-rts-200-0729-strategy.js`.
Keep API identifiers in English. Follow the player’s language for custom names, messages, tactical orders and notes. Chinese is allowed in these values.

## Match 0729 · Three lanes · Standard

Capture a post by holding it alone for one second. Scouts neither capture nor contest posts. Each post gives 1 points every 2 seconds. Each kill gives 4 points. Score does not decide the winner.
Earn 9 credits per second plus 7 per owned post. Training is sequential.
On this map, holding 0 / 1 / 2 / 3 posts earns 9 / 16 / 23 / 30 credits per second. Base production costs up to 15 per second. One post covers the base rate. Three online factories consume 30 credits per second at full utilization. Keep the prepaid queue supplied.
Choose between explicit produce orders and setProductionPlan for sustained reinforcement. Check context.economy.productionPlan and use a fresh planId only when changing plans. Reserve construction funds. Cancel a plan separately from prepaid orders.
Compare context.battlefield.casualties.last10s.byLane with post control and getStrategicReport(10).structureDamage. Replacements can hide costly attacks. Consider when to regroup, resupply, change lanes or press on.
Plan the first capture, defense of the last post and recovery after losing it. Check economy.canSustain and income - quote(type).costPerSecond. Recheck ownership in match.incomeChanged. Check deployReady and cash before ordering and reserve funds for planned rebuilds.
Treat factories as high-value targets. Compare the 450-credit investment and 90 worker-seconds against losses, idle capacity and post security. Check factory.activeCount, myFactories, enemyFactories and economy.canSustain on reviews. Choose legal, defensible positions, protect builders, consider expanding from four to six towers, and plan for lost production. Factory events describe training orders. Poll the state table for buildings.
Destroy the enemy base to win. There is no time limit. Simultaneous destruction is a draw.
Large game. Each side has 2,500 credits and 200 slots. Default roster is 174 gunners, 20 suppliers and 6 scouts, leaving 158 credits.
Bases at (165,405) and (1275,405). Posts A / TOP, B / MID and C / BOTTOM at x=720 and y=182,405,628 respectively. Radius 80. Contested capture resets progress. The owner earns income until ownership changes. No friendly fire.

## Design and validation

1. Use context.rules.unitLimit for both sizes. Decide how many engineers to muster or produce. Manage the factory queue, post income, supply and rebuilding costs. No template or switch required. Verify opening costs and slots including suppliers. Never rely on score to win.
2. Define function decide(context) as the sole entrypoint. Return an array on every path. SETUP returns only roster and layout or []. START assigns missions. In BATTLE iterate context.events using e.kind and e.data. END returns [] or note actions. Use named helper functions if useful.
3. Recheck current visibility before reacting. Use memory for phases and cooldowns. Plan for empty ammo, lost contacts, direct attacks on your base, reinforcements, resuming after defense and breaking stalemates.
4. Use only documented fields, queries and actions. Never call actions as functions. Reference an earlier command id with requires for dependent memory writes. Use context.results and context.history to recover from stale orders. No global state, network, async syntax, event handlers or top-level statements.

## Commander decision requirements

Use reconnaissance to break a stalled assault. Read recon and recon.updated alongside building sightings, ammo and losses. Distinguish partial coverage from a clear route. Check byId again before attacking and choose a fallback on lost sight. No visible towers does not imply a safe base. State how a confirmed flank changes orders.
Choose a scout count when using muster. Default openings include autonomous scouts. Explicit ID orders override patrol, so skip SCOUT in ordinary reinforcement orders. Never count scouts as occupiers.
On command.review read getCommandState() once. Compare getStrategicReport() with selected values in context.memory. Keep compact counters and deadlines. Use setMemory. Review urgent base damage even during an offensive.
Review threats even without a fresh alert. For faster relief, schedule {action:"every",name:"Relief",seconds:1}. Compare lastHitAt, damage and loss deltas, allies, visible enemies, ammo and travel time. Rank simultaneous requests. Choose whether to assistGroup, how many ready gunners to spare, and how long to commit. Avoid stripping home or diverting the same force twice. Check arrived and cancelAssist if the threat clears, home is attacked or relief cannot arrive in time.
Detect a stalled garrison using defense.safeSeconds, the fraction of ready gunners with sustained idleHomeSeconds, mission and front progress. Exclude supply trips and ongoing relief. Keep a reserve. When safe, choose a weak lane, a contested post or the enemy base. Explain deliberate defense with note. Reassess the result, rotate depleted troops and vary the plan if no progress follows.
Use different entry and exit thresholds and a cooldown to avoid oscillation. Test no contact, simultaneous attacks, lost groups, depleted ammo, a quiet home, renewed danger and rebuilding after a wipe. Every temporary response needs an exit. Only issue changed orders.

### Match · Match (5)

- `match.started` — Opening · Immediate. Runs once at time zero. Opening troops are in context.units and do not produce deployment events. data · none
- `match.phaseChanged` — Phase change · 0.2 s. Your phase label changed. name is the new phase. data · name: string
- `match.incomeChanged` — Income changed · 0.2 s. Fires once when your income rate changes. previous and income are the old and new rates, posts is the new count and canSustain indicates sustainable full production. data · previous: number, income: number, posts: number, canSustain: boolean
- `match.fundsReached` — Funds available · 0.2 s. First sample at or above the watchFunds threshold, then on upward crossings. data · funds: number
- `match.ended` — Match over · Immediate. Base destroyed. result is 1 for a win, 0 for a draw or −1 for a loss. Manual stops do not count. data · result: number

### Factory · Factory (5)

- `factory.queued` — Order accepted · 0.2 s. Paid and reserved a slot. position is one-based at acceptance. data · orderId: number, type: string, lane: string, cost: number, buildTime: number, position: number
- `factory.started` — Training started · 0.2 s. This order reached the front. buildTime includes the map modifier in seconds. data · orderId: number, type: string, lane: string, cost: number, buildTime: number
- `factory.completed` — Training complete · Immediate. The recruit is on the field. Use id to issue orders immediately. Opening troops are excluded. data · orderId: number, type: string, lane: string, cost: number, buildTime: number, id: number
- `factory.cancelled` — Order cancelled · 0.2 s. refund is the amount returned. active indicates whether training had begun. data · orderId: number, type: string, lane: string, cost: number, buildTime: number, refund: number, active: boolean
- `factory.ready` — Ready to train · Immediate. First idle sample with a free unit slot and funds for the cheapest soldier. Rearms when the condition clears. data · funds: number, capacity: number

### Command · Command (15)

- `command.review` — Command review · Immediate. Periodic budget snapshot. window is the sampled duration. funds excludes prepaid orders, income is per second, freeSlots excludes queued troops and idleSeconds tracks unused funds above the configured threshold. Read context.economy for current values. data · interval: number, window: number, funds: number, income: number, freeSlots: number, queued: number, idleSeconds: number
- `command.stalemate` — Stalemate · 0.6 s. No post changed hands, tower fell or combined building HP reached a meaningful new low. data · seconds: number
- `command.frontStalled` — Stalled front · 0.6 s. Advance at most one quarter of the threshold, with minForce on both sides in this lane. data · lane: string, allies: number, enemies: number, progress: number
- `command.breakthrough` — Breakthrough · 0.6 s. The friendly front advanced by at least advance, with minForce allies now present. data · lane: string, allies: number, enemies: number, progress: number
- `command.advantageGained` — Advantage gained · 0.6 s. Power ratio reaches advantage against at least minForce visible enemies. data · ratio: number
- `command.advantageLost` — Advantage lost · 0.6 s. After a lead, power ratio falls to 1 or below with enough enemies visible. Lost contact alone does not count. data · ratio: number
- `command.armyDepleted` — Army depleted · 0.6 s. No living friendly soldiers. queued counts trainees. Canceled if troops arrive before delivery. data · funds: number, queued: number
- `command.fundsIdle` — Idle funds · 0.6 s. Enough credits and capacity but no new order for idleSeconds. data · funds: number, seconds: number
- `command.attritionHigh` — High attrition · 0.6 s. Losses divided by initial strength plus arrivals in this window reach attrition. data · ratio: number, casualties: number, window: number
- `command.supplyCrisis` — Supply crisis · 0.6 s. The fraction of low-ammo gunners reaches supply. data · ratio: number
- `command.siegeIneffective` — Ineffective siege · 0.6 s. Damage reaches the threshold or a siege lasts at least half the window, yet net HP loss falls short. data · dealt: number, net: number, window: number
- `command.rebuildPressure` — Rebuild pressure · 0.6 s. Building damage reaches damage and enemy rebuilt HP covers at least rebuildRatio of that damage. data · dealt: number, net: number, window: number, enemyRebuiltHP: number
- `command.defenseWeak` — Weak defense · 0.6 s. At least minForce visible enemies in the lane within 360 horizontal units of home. Enemy lane power exceeds allied power times advantage. data · lane: string, allies: number, enemies: number
- `command.opportunity` — Local opportunity · 0.6 s. At least minForce allies with a lane ratio at or above advantage. No inferred safety without visible enemy firepower. data · lane: string, allies: number, enemies: number, ratio: number
- `command.strategyFailed` — Missed objective · 0.6 s. The goal never reached target by its deadline. actual is the value at expiry. Replacing or canceling a goal invalidates pending notices. data · name: string, metric: string, lane: string, target: number, actual: number

### Soldiers · Unit (15)

- `unit.deployed` — Reinforcement · 0.2 s. A newly trained unit has entered its spawn lane. data · id: number, type: string, group: string, lane: string
- `unit.damaged` — Under fire · 0.2 s. Hits on one soldier in a decision round are combined into count and total damage. data · id: number, type: string, group: string, count: number, damage: number
- `unit.healthLow` — Low HP · 0.2 s. HP fell to 30% or less. data · id: number, type: string, group: string
- `unit.died` — Unit lost · 0.2 s. Last known group before death. byId can already return null. data · id: number, type: string, group: string
- `unit.ammoLow` — Low ammo · 0.2 s. Weapon ammo fell to half, 24 MG or 6 pistol rounds. data · id: number, type: string, group: string
- `unit.ammoDepleted` — Empty weapon · 0.2 s. The weapon ran dry. A supplier carries separate MG cargo. data · id: number, type: string, group: string
- `unit.supplyReceived` — Ammo received · 0.2 s. This gunner received amount rounds from supplier ID from. data · id: number, type: string, group: string, from: number, amount: number
- `unit.supplyDelivered` — Delivery complete · 0.2 s. This supplier delivered amount rounds to gunner ID to. data · id: number, type: string, group: string, to: number, amount: number
- `unit.cargoDepleted` — Cargo empty · 0.2 s. The supplier has no MG ammunition left. data · id: number, type: string, group: string
- `unit.coverReached` — In cover · 0.2 s. Reached a position blocking an incoming line of fire. x and y are observed coordinates. data · id: number, type: string, group: string, x: number, y: number
- `unit.peekStarted` — Peeking · 0.2 s. Moving to x and y for a firing angle. A shot is not guaranteed. data · id: number, type: string, group: string, x: number, y: number
- `unit.returnStarted` — Returning · 0.2 s. Heading back to base for ammo. data · id: number, type: string, group: string
- `unit.restocked` — Reloaded · 0.2 s. Finished reloading at home. data · id: number, type: string, group: string
- `unit.arrived` — Arrived · 0.2 s. Entered a radius of 18 for moveTo or 65 for advance. x and y are order coordinates. data · id: number, type: string, group: string, x: number, y: number
- `unit.movementBlocked` — Stuck · 0.2 s. Moved at most 6 over 2 seconds while still far from goal. Returns and deliberate hiding are excluded. data · id: number, type: string, group: string, x: number, y: number

### Groups · Group (8)

- `group.created` — Group formed · 0.4 s. The group was first observed. data · group: string, size: number, gunners: number, lowAmmo: number, ratio: number
- `group.memberJoined` — Member joined · 0.4 s. One notice per new member, including initial members. data · group: string, size: number, gunners: number, lowAmmo: number, ratio: number, id: number
- `group.memberLeft` — Member left · 0.4 s. dead marks a death. Disbanding does not generate individual departures. data · group: string, size: number, gunners: number, lowAmmo: number, ratio: number, id: number, dead: boolean
- `group.rallied` — Rallied · 0.4 s. The required share reached the rally radius around the group center x and y. data · group: string, size: number, gunners: number, lowAmmo: number, ratio: number, x: number, y: number
- `group.lossThresholdReached` — Heavy losses · 0.4 s. Accumulated deaths reached the configured ratio. lost resets after the alert. data · group: string, size: number, gunners: number, lowAmmo: number, ratio: number, lost: number
- `group.ammoLow` — Group short on ammo · 0.4 s. The ratio exceeded the low threshold. Recovery rearms this notification. data · group: string, size: number, gunners: number, lowAmmo: number, ratio: number
- `group.ammoRecovered` — Supply restored · 0.4 s. The ratio fell to or below the recovery line with survivors present. data · group: string, size: number, gunners: number, lowAmmo: number, ratio: number
- `group.wipedOut` — Group wiped out · 0.4 s. All remaining members died. Transfers or disbanding do not count. data · group: string, size: number, gunners: number, lowAmmo: number, ratio: number

### Bases · Base (5)

- `base.threatDetected` — Base alert · 0.6 s. First visible enemy within 300 of home. data · id: number, ally: boolean
- `base.threatCleared` — All clear · 0.6 s. No visible enemies remain within 300 of home. data · id: number, ally: boolean
- `base.exposed` — Last tower lost · Urgent · Immediate. Your side lost its last tower. Bases are always vulnerable. data · id: number, ally: boolean
- `base.damaged` — Base hit · Urgent · Immediate. Total hits on your base this round. data · id: number, ally: boolean, count: number, damage: number
- `base.healthLow` — Critical base HP · Urgent · Immediate. Your base reached 30% HP or less. data · id: number, ally: boolean

### Towers · Tower (8)

- `tower.damaged` — Tower hit · 0.6 s. Hits and damage to one friendly tower in a round. data · id: number, ally: boolean, count: number, damage: number
- `tower.reloadStarted` — Tower reloading · 0.6 s. Magazine empty. The tower cannot fire while reloading. data · id: number, ally: boolean
- `tower.reloaded` — Tower ready · 0.6 s. Reload complete. data · id: number, ally: boolean
- `tower.destroyed` — Tower destroyed · 0.6 s. Use e.data.id for a friendly rebuild. x,y mark the destroyed tower. data · id: number, ally: boolean, x: number, y: number
- `tower.rebuildStarted` — Construction started · 0.6 s. Your side paid once. workers counts the engineers on site. data · id: number, ally: boolean, x: number, y: number, workers: number
- `tower.rebuildPaused` — Construction paused · 0.6 s. No friendly workers remain active. progress is retained (0–1). data · id: number, ally: boolean, x: number, y: number, progress: number
- `tower.rebuildResumed` — Construction resumed · 0.6 s. Friendly workers returned to a paid site. data · id: number, ally: boolean, x: number, y: number, workers: number, progress: number
- `tower.rebuilt` — Tower rebuilt · 0.6 s. A friendly or observed enemy tower has returned with its original ID, full HP and a full magazine. x,y mark its new position. data · id: number, ally: boolean, x: number, y: number

### Reconnaissance · Recon (6)

- `recon.updated` — Sector report · 0.6 s. Scout presence, tracked IDs, low-ammo count or trail coverage changed. At most one report per lane per round. data · lane: string, count: number, ids: number[], structureIds: number[], ammo: number, maxAmmo: number, lowAmmo: number, scouts: number, trailUntil: number, observedAt: number
- `recon.structureFound` — Structure sighted · 0.6 s. A scout or trail gained sight of a building. data · id: number, x: number, y: number, type: string, hp: number
- `recon.clusterFormed` — Troops concentrated · 0.6 s. At least five troops tracked in one lane, on upward crossing. data · lane: string, count: number, ids: number[], structureIds: number[], ammo: number, maxAmmo: number, lowAmmo: number, scouts: number, trailUntil: number, observedAt: number
- `recon.ammoLow` — Low ammunition · 0.6 s. A tracked soldier or tower first seen at or below 25% ammunition or crossing that threshold. data · id: number, x: number, y: number, type: string, ammo: number, maxAmmo: number
- `recon.trailExpired` — Trail expired · 0.6 s. Last trail sample originating in this lane expired. Other sensors can remain. data · lane: string, count: number, ids: number[], structureIds: number[], ammo: number, maxAmmo: number, lowAmmo: number, scouts: number, trailUntil: number, observedAt: number
- `recon.scoutLost` — Scout down · 0.6 s. A friendly scout was killed. data · id: number, x: number, y: number

### Contacts · Enemy (4)

- `enemy.spotted` — Enemy sighted · 0.8 s. First sighting or first sighting after intel expired. data · id: number, x: number, y: number, type: string
- `enemy.lost` — Contact lost · 0.8 s. Last observed position. Loss of vision does not confirm a kill. data · id: number, x: number, y: number, type: string
- `enemy.rediscovered` — Contact restored · 0.8 s. Regained sight before intel expired. data · id: number, x: number, y: number, type: string
- `enemy.intelExpired` — Intel expired · 0.8 s. Still unseen more than 12 seconds since last sighting. data · id: number, x: number, y: number, type: string

### Watch zones · Area (4)

- `area.entered` — Zone entry · 0.8 s. ids lists newly visible enemies inside the area. data · name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]
- `area.exited` — Zone exit · 0.8 s. ids lists known departures. lost lists contacts no longer visible. data · name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[], lost: number[]
- `area.clusterFormed` — Concentration detected · 0.8 s. Count reached the threshold. ids lists all visible enemies in the area. data · name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]
- `area.clusterDispersed` — Concentration dispersed · 0.8 s. Count fell below the threshold. ids contains remaining visible enemies. data · name: string, x: number, y: number, radius: number, threshold: number, count: number, ids: number[]

### Posts · Post (3)

- `post.captureStarted` — Capture started · 0.8 s. capturer identifies the side making progress. data · lane: string, x: number, y: number, owner: number, capturer: number, progress: number
- `post.captureInterrupted` — Capture interrupted · 0.8 s. capturer identifies the interrupted side. data · lane: string, x: number, y: number, owner: number, capturer: number, progress: number
- `post.ownerChanged` — Post captured · 0.8 s. previous and owner identify the old and new owners. data · lane: string, x: number, y: number, owner: number, capturer: number, progress: number, previous: number

### Timers · Timer (1)

- `timer.fired` — Timer · Immediate. Runs when a scheduled task is due. Branch on name. data · name: string

### Signals · Signal (1)

- `signal.received` — Command signal · 0.2 s. Sent by emit. target identifies the recipient. data defaults to null. A longer delay can be specified. data · target: string|number, name: string, data: data

### Decision API v7

- `function decide(context)` — API v7. Implement function decide(context) and return an ordered array of command objects. Return [] to wait. Only named helper functions may accompany it. The engine delivers every visible event to this one entrypoint.
- `SETUP` — Before deployment. Return [] for defaults or muster rows with type, lane and count. An optional setTowerLayout sets four initial points. Only these two actions are legal. Use context.rules.unitLimit (120 or 200), rules.budget, rules.units[type].cost, side, terrain and battlefield.base. No live queries or unit IDs. Stay within budget and slots.
- `START` — The match.started batch contains the deployed army with real IDs in context.units. Create groups and set opening missions here. Commands apply in list order after the snapshot.
- `BATTLE` — The engine observes both sides every 0.2 s. It calls decide only for due events. Iterate context.events. A batch may contain different kinds. No subscriptions. A unit acts autonomously between orders.
- `END` — match.ended supplies the result. Only synchronous note actions are accepted. Outstanding requests are cancelled when the match ends.
- `Event shape` — {id,kind,observedTick,chainId,depth,data}. Compare e.kind to a case-sensitive string below. e.id identifies the event, e.data.id identifies a subject if listed. Repeated hits can merge with total damage, count and lastTick. Timers and signals have e.data.name. Signal payload is e.data.data.
- `Request` — context.phase, requestId, urgent, tick, time (seconds), seed, side (0 left or 1 right). Outside SETUP, ordinary events accumulate while a request is in flight. First base hit in a burst, low base HP and loss of the last tower use one parallel urgent slot. No simulated decision latency.
- `World` — context.rules includes unitLimit, budget, income, postIncome, queueCapacity, units by type, towers, factories, postRadius, width and height. context.terrain is an array of polygons. context.units and context.groups are arrays. context.battlefield has base (including underAttack), defense, objectives, towers, towerSites, factories, enemyNearBase, phase, posts and enemyPosts.
- `Economy and vision` — context.economy includes funds, freeSlots, queue, factory and deployReady. context.intel contains lanes, enemies, enemyBase, towers, factories, contacts and structureContacts. Lanes include visibleTowers and owner. Only current allied vision reveals live enemy data.
- `Return format` — Return [{id:"move",action:"attack",group:"Reserve",target:"TOP"},{action:"setMemory",key:"wing",value:"TOP",requires:"move"}]. Commands use named fields. Do not call actions as functions. Supply JSON values only. Optional id is a unique string within this response. Default ID is its zero-based index as a string. requires refers to an earlier accepted command ID.
- `Attribution` — Optional eventId links an action to one e.id in this batch. Otherwise the deepest event is used. Optional note up to 96 characters describes the mission. Use action note with text for a standalone message.
- `Tactical priority` — Optional priority 0–100 and lease in seconds (0–300) protect an order from lower ranks. Defaults are unit 60, group 40, type 20 for one round. These fields never allow a late decision to override a newer task.
- `Arbitration` — Each command is checked against the live state. Newer observations win on the same unit and order channel or memory key. At equal tick urgent wins. A group can partially succeed. Independent legal production still runs. A rejected command does not roll back previous commands.
- `Construction receipts` — NO_ELIGIBLE_ENGINEER means no selected engineer could take the task. INVALID_TOWER_SITE or INVALID_FACTORY_SITE means choose another point. TOWER_LIMIT and FACTORY_LIMIT count sites including unfinished ones. TOWER_UNAVAILABLE or FACTORY_UNAVAILABLE means recheck the ID. Acceptance assigns workers. Payment and construction require arrival, funds and a clear valid site.
- `Results` — context.results contains up to 1024 recent unreported receipts. context.history contains the latest 64. Neither triggers decide. Fields include id, requestId, observedTick, tick, trigger, action, line, status (accepted, rejected, skipped), and where available command, count, targets, orderId and reason. STALE_ORDER means superseded. DEPENDENCY_FAILED skips a dependent action.
- `Selectors` — Replace selector with exactly one of unitId (friendly integer), group (existing name), type (role or ALL), or unitIds for setFormation. Optional fields end in ?. Supply earlier optional fields first. All enum values can be quoted. Custom names must be strings.
- `Constants` — GUNNER, SUPPLY, ENGINEER, SCOUT, FORT, FACTORY, BASE, ALL, TOP, MID, BOTTOM, ENEMY, AUTO, HOLD, RETURN_FIRE, LINE, COLUMN, WEDGE, SPREAD, BALANCED, ASSAULT, CAUTIOUS, MANUAL, PREFER, OFF
- `Offline read-only queries` — canPlaceFactory, findFactorySite, canBuildTower, scanArea, getForceRatio, getThreatMap, getControlMap, getSupplyMap, getFrontLine, getBattleHistory, predictPosition, findSafePath, getStrategicReport, group, reconAt, getCommandState, canPlaceTower, findTowerSite, findCover, distance, nearest, clearLine, nextStep, quote, random, byId. Available after SETUP. Use group(name) for members, random() for a seeded fraction and getCommandState() for the full observation.

### Command list · action and fields

- `muster` — setup · type lane count
- `setTowerLayout` — setup · points
- `createGroup` — world · group count type? lane?
- `setGroup` — world · group unitIds
- `joinGroup` — world · group unitId
- `leaveGroup` — world · unitId
- `disbandGroup` — world · group
- `cancelAssist` — world · group
- `assistGroup` — world · group target seconds? count?
- `attack` — world · selector target lane?
- `defend` — world · selector target lane?
- `setStance` — world · selector stance lane?
- `setCover` — world · selector mode
- `setFireMode` — world · selector mode
- `setFormation` — world · selector shape
- `follow` — world · selector targetId
- `attackUnit` — world · selector targetId
- `autoScout` — world · selector
- `retreat` — world · selector
- `retreatUnit` — world · selector
- `holdPosition` — world · selector
- `resupply` — world · selector
- `returnToBase` — world · selector
- `moveTo` — world · selector x y
- `advance` — world · selector x y
- `buildTower` — world · selector x y
- `buildFactory` — world · selector x y
- `demolishFactory` — world · selector factoryId
- `rebuild` — world · selector towerId? x? y?
- `setProductionPlan` — world · planId cycle reserve maxCount duration
- `cancelProductionPlan` — world · planId
- `produce` — world · type lane
- `cancelProduction` — world · orderId
- `phase` — world · name
- `watchCommand` — control · options
- `setCommandGoal` — control · name metric target seconds lane?
- `cancelCommandGoal` — control · no fields
- `watchGroup` — control · group low recover? loss? ready? radius?
- `watchFunds` — control · amount
- `watchArea` — control · name x? y? radius? threshold?
- `after` — control · name seconds
- `every` — control · name seconds
- `at` — control · name seconds
- `cancel` — control · name
- `emit` — control · target name data? delay?
- `note` — control · text
- `setMemory` — memory · key value
- `deleteMemory` — memory · key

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
- `Base` — Base HP 3,150 or 5,250 for large. Vulnerable from the start. A gunner attack targeting BASE pushes past towers and prioritizes the base in range. attackUnit needs current sight. Use {action:"attack",type:"GUNNER",target:"BASE"} to approach unseen coordinates. Towers keep firing. Subtract 1 armor, multiply by min(1, 0.58 + 0.2 × owned posts) and round to the nearest integer, minimum 1.
- `MG tower · FORT` — Visible only within allied sight and stationary while alive. HP 1,440 in standard matches or 2,400 in large matches, including rebuilt towers. Destroying a full tower takes 360 or 600 gunner hits respectively. Cover blocks shots in both directions. Range 220. Fires 8 rounds every 0.6 s, 2 ticks apart, 8 damage each. A full magazine holds 120 rounds. When empty the tower stops shooting for 4 s to reload automatically. No field supplies required.
- `Variation` — Automatic stride varies by up to 2.5%, positioning by 4 per axis, first burst by up to 2 ticks. Target choices can vary. Weapon stats and precise orders stay fixed.

### Scout control and field intelligence

- `muster / produce` — A custom opening replaces all defaults. Once deployed, scouts explore independently, favor unobserved routes, evade known fire and return fire in self-defense. No automatic replacement. Sampling and decisions run every 0.2 s. Reuse the behavior seed to replay route choices.
- `autoScout` — Return scouts to autonomous patrol by type, ID or explicitly assigned group. ALL tactical orders and createGroup with ALL skip scouts. Use moveTo to force a route, attackUnit to engage. Explicit orders to a new recruit by ID override patrol too.
- `reconAt(x,y)` — Returns visible (any friendly observation), scouted (scout sight or trail) and trailSeconds (remaining at this point). Each path sample observes within 80 for 10 s even after the scout leaves or dies. Overlaps refresh locally and do not stack. Cover blocks detection and fire. A trail does not extend weapon range.
- `recon` — Three current rows in TOP, MID, BOTTOM order. lane uses actual y with boundaries 293.5 and 516.5. ids are unique scout-observed enemy soldier IDs, structureIds are observed buildings including the base. Use byId for live positions, hp, velocity, types, ammo and cargo. count is troop count, lowAmmo counts troops at or below 25%, ammo and maxAmmo are summed magazines. scouts counts friendly scouts physically in the lane. trailUntil is the latest expiry originating there, in match seconds or 0. No report guarantees full coverage.
- `recon.updated` — Each event describes the observation at observedAt, not delivery time. Recheck recon, reconAt and byId before committing. Use recon.structureFound or recon.ammoLow for targets. Reports do not repeat for each shot or movement. Existing enemy.spotted, enemy.lost and watchArea still cover all friendly vision.
- `structureContacts` — Stale building records with time and visible=false. Discarded on rediscovery or confirmation of absence. Never live targets. enemyBase coordinates remain public but hp is null out of sight. enemyTowers and enemyFactories list only currently visible structures. Hidden towers and factories return null from byId. The base keeps its public coordinates. Only visible buildings can be targeted by ID. Factory placement checks known information and rechecks real clearance on arrival.

### Command · current state and relief

- `getCommandState()` — Read once per review or timer. Updated every 0.2 s before decide, even between polls. Read-only. Orders appear next round. All public sensor names except memory are fields with the same names, including objectives, contacts, myUnits, enemies, home, myTowers, myTowerSites, economy, factory and queue. units is a number. Additional tables below. Cost is 120 + 2 per friendly soldier + 4 per named group.
- `s.myUnits[]` — All friendly unit fields plus homeDistance, homeSeconds, idleHomeSeconds, ready, lastHitAt and missionSeconds. Times are simulation seconds. lastHitAt is null until hit. homeSeconds counts uninterrupted time within 220 of home. missionSeconds tracks the standing order and its destination, even during relief.
- `u.ready and u.idleHomeSeconds` — ready is true for an automatic gunner with over 24 rounds, no current target, supply trip, request or relief assignment. Check mission, HP, location and priority before diverting a unit. idleHomeSeconds counts continuous ready time at home, reset by a hit, leaving, becoming unavailable or a visible enemy within 300 of home. A moving gunner may qualify.
- `s.defense` — radius is 220. ids includes every friendly soldier in that radius. readyIds lists ready gunners there. nearbyEnemies counts visible soldiers within 300 of home. lastHitAt tracks hits to the base, friendly towers or troops in the home radius. lastThreatAt also includes enemy presence within 300. Both start null. safeSeconds measures time since that threat or match start.
- `s.groups[]` — One row per named group, including empty groups. Find by name each poll. size, gunners, carriers, engineers, scouts, hp, maxHp, cargo and gunner-only ammo, maxAmmo are totals. x,y are the living center or null. nearbyEnemies counts visible soldiers within 220 of that center. readyIds lists ready gunner IDs. lowAmmo counts gunners at 24 rounds or less. returning, engaged and atHome count returning troops, troops with a target and troops within the home radius.
- `Group history` — hits, damage (sum of hit values including overkill) and losses accumulate until disbandGroup. lastHitAt, hitX and hitY are null until the first hit. The position is the victim, never a hidden attacker. Compare totals across polls. Check size and recency before committing.
- `{action:"assistGroup",group:"Reserve",target:"Vanguard",seconds:12,count:6}` — Temporarily send up to 6 gunners from Reserve. Use distinct existing groups. Optional seconds 1–60, default 12, rounded up to a decision round. Optional integer count 1–200, default 200. No automatic dispatch on damage. One assignment per helper. Reissuing restarts its deadline. Missing or empty groups end the assignment.
- `Relief behavior` — Available gunners nearest the destination go first. They move and fight toward the latest hit for 4 s after impact, then follow the living center. Assigned gunners may keep fighting with low ammo. Supply trips, manual stance and higher-priority task leases take precedence. New eligible members can fill vacancies. Fire mode still applies.
- `Relief progress` — On the helper row assistTarget is the target name or an empty string. assistUntil is the absolute deadline or null. assisting counts dispatched gunners, arrived counts those within 90 of the destination. On a soldier supportGroup is the target name or an empty string.
- `cancelAssist` — Recall this helper early. Expiry, cancellation or loss of either group releases the detachment to its latest standing orders. To send it home explicitly, also issue {action:"defend",group:"Reserve",target:"BASE"}. Use priority for conflicting commands.

### Command · reviews and alerts

- `watchCommand · options` — Reviews run with defaults. Pass a partial object to change thresholds. Changing interval restarts the clock. Times are simulation seconds.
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
- `Schedule` — command.review runs every interval seconds. Other regular alerts are detected then and delivered 0.6 s later. Persistent alerts repeat after cooldown per kind and lane. Advantage changes fire on crossings. Army depletion and goal expiry are checked every 0.2 s independently.
- `Thresholds` — minForce is a headcount, advantage a power multiplier, advance a distance and damage a structure HP threshold. stalemate and idleSeconds are durations. attrition, supply and rebuildRatio are fractions. Front movement, attrition, siege and rebuild alerts need a full window.
- `getStrategicReport(30)` — Read-only latest whole-second sample. Optional integer 1–60 seconds, default window. time is the sample time. window is the actual span and starts at zero. Each read costs 120 operations.
- `units, enemyUnits, posts, funds` — Friendly soldiers, visible opponents, held posts and balance. economicUtilization is total spent / (initial budget + income), from 0 to 1. idleFunds is the balance when deployReady and at least the configured threshold, otherwise 0. idleSeconds counts continuous eligible seconds without ordering.
- `casualties, reinforcements, attrition, supplyPressure` — Friendly losses, arrivals and loss fraction in the window, plus current low-ammo gunner fraction (0 without gunners). ownRebuildCost is reconstruction spending in the window.
- `damageDealt, damageReceived, structureDamage` — Damage to visible soldiers and buildings, friendly damage received and damage to enemy buildings during the window, excluding overkill. enemyTowerNetDamage and enemyBaseNetDamage are net HP decreases and can be negative. enemyRebuiltHP sums the full HP of enemy towers rebuilt in the window. Enemy funds stay private.
- `stalemateSeconds, siegeSeconds` — Stalemate resets on post ownership change, tower destruction or a further combined structure HP drop of damage since last progress. Siege seconds count samples with an armed gunner ordered to attack the base or a building within 260 of the enemy base.
- `fronts.TOP, fronts.MID, fronts.BOTTOM` — Each lane adds allyPower, enemyPower, threats (visible enemies near home), progress and forceRatio to getFrontLine fields. Positive progress means advancing on either side. Missing friendly troops at either endpoint yield null. Overall and lane forceRatio divide friendly by visible enemy power. A zero denominator yields null, never proof of safety.
- `setCommandGoal · metric` — One active goal per side. A new goal replaces it. Name 1–32 characters, deadline 1–300 whole seconds from now. POSTS means posts held (1–3), TOWERS counts confirmed tower losses (1–6), DAMAGE counts observed damage to enemy structures (1–10000). First success clears the goal. Only a missed deadline triggers command.strategyFailed.
- `ADVANCE` — Only ADVANCE takes a lane. Advance 1–1440 from the initial friendly front, starting at first presence if empty. Targets are positive integers. cancelCommandGoal cancels a goal and pending failure. Do not reset a goal every review.

### Scheduling and coordination

- `watchGroup` — Name and low-ammo threshold required. Optional recovery, loss, rally share and radius. Defaults shown for unwatched groups. With a custom low line, omitted recovery is half of low. Loss is deaths since last trigger divided by deaths plus survivors. Disbanding cancels group notifications.
- `watchFunds` — Trigger on reaching funds. Drop below to rearm.
- `watchArea` — Up to 16 circles. Name 1–32 characters, radius (0,1800], optional visible enemy threshold 1–200, default 5. Cancel with watchArea with name only. Replacing a zone invalidates old events.
- `emit` — Target BASE, ALL, a group name or own soldier ID. Name 1–32 characters. Optional data up to 512 units, depth 5. Delay defaults to 0.2 s, also the minimum. Branch on e.data.name and e.data.target in signal.received. A dead recipient or disbanded group cancels delivery.
- `after / at / every / cancel` — Relative, absolute future time, repeating or cancel. Seconds rounded up to 0.2 s, minimum periodic interval 1 s. Use e.data.name in timer.fired. Up to 32 names of 1–32 characters. Reusing a name replaces the timer.
- `Timer chains` — after and at inherit depth. Waiting does not reset depth. Register {action:"every", name:"train", seconds:1} once during START. Each firing starts a fresh chain. Use eventId on follow-ups.
- `Continuous production` — Use factory.ready for an idle factory and factory.completed to replenish the queue. For periodic checks use every. Check deployReady, queue and funds. Each accepted order immediately reserves capacity. Preflight flags possible self-renewal. Inspect task, line, chain and depth in the report for actual timer stops.
- `Safety` — 512 actions per decision. Signals expire after 30 s. Limit 12 levels, 64 children per chain and 2,048 pending events. Same chain, recipient and signal name coalesce within a round.

### Roster and orders

- `Opening` — An empty roster uses defaults including scouts. Custom muster rows replace all defaults. A fixed 120-soldier roster expands proportionally in a 200-slot room. A roster over the room cap or budget can be scaled down. More than 200 soldiers is invalid. Read the deployed units at START.
- `setProductionPlan` — Available to scripts and models in START and BATTLE. Example {"action":"setProductionPlan","planId":"wave1","cycle":[{"type":"GUNNER","lane":"MID","count":4},{"type":"SUPPLY","lane":"TOP","count":1}],"reserve":150,"maxCount":10,"duration":30}. All five fields required. The plan repeats 1–32 rows in order. Each row has a concrete soldier type, lane and positive integer count. reserve is a nonnegative integer, maxCount a positive integer of new paid orders, duration positive simulation seconds. Both limits apply.
- `Plan lifecycle` — Use a unique planId of 1–64 characters. One plan per side. A fresh ID replaces the active plan. Reissuing an identical active plan keeps progress. A finished or cancelled ID cannot be reused. Every 0.2 s after explicit orders, fill the existing prepaid queue until capacity, population, funds or a limit prevents it. A blocked row waits without skipping. reserve applies only to automatic orders. Construction and explicit produce can spend it.
- `cancelProductionPlan` — Send {"action":"cancelProductionPlan","planId":"wave1"} to stop additions. Replacement, expiry and cancellation leave paid orders intact. Use cancelProduction for individual refunds. Refunds do not restore the plan count. Automatic orders emit the same factory and deployment events.
- `context.economy.productionPlan` — Null before the first plan. Otherwise planId, cycle, reserve, maxCount, duration, queued (cumulative paid orders), index (zero-based row), inRow, remaining (seconds), status (ACTIVE, QUEUE_FULL, UNIT_LIMIT, FUNDS, COMPLETE, CANCELLED or EXPIRED). Newer plan changes supersede stale replies.
- `produce` — One permanent training queue per side. Set ifQueueEmpty:true to require an empty queue at commit. Pay in full and reserve a slot immediately. Check deployReady and funds >= quote(type).cost. Only the head trains. Four prepaid orders including the active one. Unaffordable or excess requests are discarded without charge.
- `economy (read-only rates)` — baseIncome is the base rate, perPost the bonus and postIncome = posts × perPost. income = baseIncome + postIncome, also available in getCommandState(). incomeAfterLoss projects losing one more post, floored at the base rate.
- `economy.maxSpendPerSecond` — Highest sustained training cost per second at the current online count, including the map modifier. balancePerSecond = income − maxSpendPerSecond. canSustain is true for a nonnegative balance. Use quote(type).costPerSecond for a single unit type or total cost divided by total training time for a mix.
- `economy.reserveSeconds` — If running a deficit at maximum spending, funds / (−balancePerSecond), otherwise null. Check for null first. Excludes queueSeconds of prepaid work, rebuilding and cancellations. Lump-sum orders and one-second payouts can cause earlier stalls. Always check funds >= quote(type).cost.
- `economy.earned, economy.postEarned, economy.rebuildSpent` — Total income excluding the opening budget, the portion earned from posts and total reconstruction spending. Orders and started projects have already been deducted.
- `match.incomeChanged` — Read economy in match.started, then reconsider captures and production on rate changes. post.ownerChanged identifies the lane. Budget site.cost for a planned rebuild only if site.destroyed && !site.paid.
- `factory / queue` — Read-only. factory.busy, ready (idle, free unit slot and gunner affordable), orderId (0 if idle), type, lane, remaining, capacity (4), freeSlots. Each queue item has id, type, model, lane, cost, active, buildTime, remaining, refund. Seconds, full duration while waiting. The capacity sensor excludes reserved soldiers.
- `cancelProduction` — Check queue.length first. Waiting orders refund in full. Active orders refund floor(cost × untrained fraction). Release the slot and start the next immediately. Local order IDs only, stale cancellations do nothing. Observations precede command execution and refunds.
- `quote(GUNNER)` — deployReady checks free queue space and population, not funds. quote returns cost, buildTime, hp, pace, damage, range, vision, ammo, reloadTime and more. Read deployReady and check funds before ordering.
- `createGroup` — Name, size, optional role (default ALL), optional spawn lane. Keeps eligible members and fills from unassigned soldiers. One group per soldier. Name 1–24 characters, trimmed, no reserved names.
- `setGroup / joinGroup / leaveGroup / disbandGroup` — Replace roster, join, leave or disband. New groups can receive orders immediately. group("Guard") reads the starting snapshot, or an empty array. New reinforcements are unassigned.
- `context.battlefield.casualties` — After SETUP, also available as getCommandState().casualties. Friendly troops only. total and byType (GUNNER, SUPPLY, ENGINEER, SCOUT) count deaths since the start. last10s.lost and last10s.reinforced count deaths and completed reinforcements in (time − 10, time], including partial opening windows. Excludes buildings, starting troops from reinforcement counts and pending orders. last10s.byLane (TOP, MID, BOTTOM) counts deaths where they occurred, regardless of assigned route.
- `context.battlefield.construction` — After SETUP, the same project list is available as getCommandState().construction. Friendly sites only, paused first. Rows contain type (FACTORY or FORT), x, y, optional id, status, progressPct (0–100), assigned (engineers tasked) and workers (actually building). Completed or destroyed projects leave this list. Check battlefield.factories, towers and towerSites for structures.
- `Construction status` — Before payment expect EN_ROUTE, RESUPPLYING or WAITING_FUNDS with cost and any fundingGap. BUILDING includes etaSeconds at the current worker count. PAUSED means paid and zero workers. Read pausedSeconds and reason (NO_ENGINEERS, UNASSIGNED, RESUPPLYING or NOT_IN_POSITION). Check again on command.review.
- `Resuming work` — If offered, project.resume is an optional ready-to-return command for one engineer. You may choose a different crew. Resume FACTORY with buildFactory at the exact original x,y or FORT with rebuild and towerId. Paid progress is retained. ALL orders can redirect builders, so target combat types or groups to keep workers on site.
- `factoryRules` — maxFactories = 3 including construction. cost = 450, seconds = 90 solo, maxWorkers = 5, range = 64 with clear line of sight. hp is 1800 or 3000 in large games. New matches have zero field factories. Only engineers can start construction during play.
- `buildFactory` — Use a friendly ID, group, ENGINEER or ALL. Only engineers act. The first worker in reach starts the site and pays once when affordable. Other engineers can join using exactly the same x,y. A different mission pauses their work. Idle sites retain progress and damage. A completed or destroyed site releases its builders. Reissue to rebuild from scratch.
- `canPlaceFactory(x,y), findFactorySite(x,y)` — Check a new location or find a legal nearby point. Omit both coordinates to search near home. Returns {x,y} or null. radius 26 must fit inside the playable map and clear cover. Keep minSpacing 60 from factories and all tower slots including ruins, baseDistance 84 from either base, postDistance 80 from objectives. Locations are rechecked on arrival. No reservation during travel.
- `myFactories, enemyFactories` — Own and currently visible enemy sites include construction. Each row has id, i, type (FACTORY), x, y, hp, maxHp, online, workers, progress (0–1), remaining (solo seconds). Use the exact numeric id, which can be negative. Also available through byId and getCommandState(). No weapons or vision. Both unfinished and online plants can be shot. Cover blocks shots. Use attackUnit(GUNNER, enemyFactories[0].id) only if the target exists.
- `demolishFactory` — Only your own factory or unfinished site. A supplied engineer travels to within 64 with clear access and removes it immediately, with no refund. The slot is freed. A replacement has a new ID. Destruction and demolition never cancel the prepaid queue.
- `factory.activeCount, factory.fullIncome` — Online count and maximum map income per second. At count n, each role spends baseRate + (fullIncome − baseRate) × n / 3 at continuous production. baseRate is cost divided by the base training time after map rounding. quote(type).costPerSecond and buildTime reflect current speed. At three factories all unit mixes consume exactly 30, 32 or 39 credits/s on standard, boosted or rapid maps. Posts fund production but do not directly set speed.
- `Queue timing` — Rate changes preserve trained work. Completions are processed every 0.2 s. Fractional time carries to the next prepaid order. Keep the queue supplied for peak throughput. Cash moves in whole prepaid orders and one-second payouts. A population cap or empty queue reduces actual spending. Read economy.factorySpent separately from economy.rebuildSpent. getStrategicReport() includes activeFactories and enemyFactories (online counts) and ownFactoryCost (window spend).
- `canBuildTower(x,y) / buildTower` — Four initial towers, up to two paid additional slots. Check placement before issuing. The first engineer to arrive starts a 150-credit project when funded. Each worker contributes one second of work per second toward 30. After starting, use rebuild with the new slot ID to resume or replace the tower after destruction. Keep 60 from factory centers.
- `towerRules` — At most maxTowers = 6 per side. openingTowers = 4. Each center must be minDistance = 80 through maxDistance = 200 from home, minSpacing = 60 from every other friendly slot (including ruins). Keep radius = 23 clear of walls and inside x 65–1375, y 82–728. Cover blocks gunfire. Use clearLine to assess firing lanes.
- `setTowerLayout` — Only in SETUP. Supply exactly four {x,y} objects in a single points array. The whole layout is checked together, swaps allowed. Invalid layouts leave the default unchanged. Free. Enemy placements require sight. No moving live towers afterward. Mirror x offsets with side === 0 ? 1 : -1.
- `canPlaceTower(id,x,y)` — Boolean for one friendly slot against the other current positions at the opening or after destruction before payment. Costs 50 operations. Orders take effect after decide.
- `findTowerSite(id), findTowerSite(id,x,y)` — Returns {x,y} or null for the same eligible slots. Without coordinates seeks a different site toward the front. With coordinates tries that point first, then searches nearby candidates. Does not reserve land. Costs 2500 operations.
- `rebuild · towerId, x, y` — Choose a new position for a destroyed friendly slot before payment. Invalid coordinates are ignored. Conflicting placements are resolved in order among winning tasks. Once paid the position is locked until completion.
- `rebuild · AUTO` — Select an ID, group, type or ALL. Only engineers respond. Omit AUTO for the same ongoing assignment. Paid sites come first, then distance. AUTO seeks a new position once per loss, falling back to the old position. An ID alone reuses the current position as a one-time order.
- `Rebuild orders` — Other movement orders or holdPosition interrupt work. Reissue rebuild to resume. Order new recruits separately. Friendly rebuildId is the target site ID or 0. quote(ENGINEER) includes rebuildRange, rebuildCost and rebuildTime in solo seconds.
- `myTowerSites` — Four to six friendly site snapshots with id, i, x, y, maxHp, destroyed, planned (destination chosen), paid, workers, progress (0–1), remaining (solo seconds), cost, range, seconds and count (completed rebuilds). Attack workers to interrupt construction. Sites cannot be targeted.
- `attack / defend` — The selector is ALL, role, own ID or group name. Target TOP, MID, BOTTOM, BASE or ENEMY. Optional lane filters spawn lane. Attack pushes after capture, defense stays. BASE means enemy for attack and home for defense.
- `advance / retreat / moveTo / holdPosition / retreatUnit` — Rally, pull back, move precisely, hold or retreat toward home. Orders persist.
- `resupply` — One-time smart refill. A gunner below full ammo seeks a supplier even above 24 rounds, then falls back to home. A supplier or engineer refills missing stock or pistol ammo at home. Full units ignore this request.
- `returnToBase` — Force a trip home and a full reload even when full. No field handoff during this trip. Both logistics commands accept an ID, group, role or ALL and compete on a separate priority channel. The latest standing mission resumes after service. Call once per trip. Use retreatUnit to stay near home.
- `attackUnit / follow / setFormation` — Focus a visible target, follow a friendly unit or arrange by ordered IDs. Shapes LINE, COLUMN, WEDGE and SPREAD.
- `setStance / setFireMode` — Optional lane filters spawn lane. BALANCED, CAUTIOUS, ASSAULT or MANUAL. Fire modes AUTO, HOLD and RETURN_FIRE (three seconds after a hit).
- `setCover / findCover(unit,threat,96)` — AUTO, PREFER or OFF. Balanced troops seek cover within 58 after damage or multiple threats. Cautious or preferred search up to 96. Assault normally pushes. Precise orders override. Query accepts units or IDs, radius (0,160], returns {x,y,peek} or null. peek is a firing point or null. Cost 3,000 operations.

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
- `getCommandState() fields` — time, tick, side, seed, funds, income, economy, capacity, deployReady, baseHP, enemyBaseHP, units, enemyUnits, posts, enemyPosts, gunners, enemyGunners, carriers, enemyCarriers, engineers, enemyEngineers, scouts, enemyScouts, recon, structureContacts, lowAmmo, emptyAmmo, cargo, returning, frontX, frontY, enemyNearBase, home, enemyBase, myTowers, enemyTowers, myUnits, enemies, objectives, terrain, factoryRules, myFactories, enemyFactories, towerRules, myTowerSites, queue, factory, contacts, unitLimit. Read via getCommandState(). time is seconds. 30 ticks per second. side 0 starts left, 1 right. capacity is free slots, unitLimit is total cap. seed identifies terrain. Enemy unit counts only include visible soldiers.
- `Coordinates` — Map 1440 × 810, origin top left. Movement x 65–1375, y 82–728. terrain is an array of polygons with {x,y} vertices. objectives contains lane,x,y,owner,capturer,progress. queue holds model,lane,remaining.
- `myUnits, enemies, home, enemyBase, myTowers, enemyTowers` — Unit fields id,type,model,lane,x,y,vx,vy,hp,maxHp,speed,armor,damage,vision,range,minRange,reloadTime,cooldown,ammo,maxAmmo,cargo,maxCargo,direction,aim,fireMode,targetId. Angular values in radians. Base protected is always false. For towers, reloadTime is the burst interval. Check reloading and reloadLeft (seconds) on myTowers or enemyTowers for the current magazine reload. Recheck on delivery of tower.reloadStarted because the alert is delayed.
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

Use the exact, case-sensitive English identifiers and field names listed here. Do not translate API calls, event kinds, parameter keys or enum constants. For custom group names, timer names, signals, command goals, payloads, phase labels and notes, follow the language requested by the player. Chinese and other Unicode text are supported. Use the same string for each reference. The engine never translates player text.

### Budget

UTF-8 up to 128 KiB. Each decision has 120,000 operations, 512 orders and 12,000 temporary storage units.

### JavaScript subset

- `let, const, var` — No shadowing. Use finite numbers, strings, booleans, null, arrays and plain objects. No destructuring, classes, optional chaining, arrows, imports, asynchronous operations or host access.
- `if / else, for, for of, while` — break, continue, ternary, arithmetic, comparisons, &&, ||, !, ??, **, assignments, compound assignments, ++ and --. Equality is strict. Guard against division by zero.
- `function helper(x) { return x * 2; }` — Named top-level functions only. Maximum call depth 24, 32 arguments and 256 local slots per function. Syntax tree limits are 36,000 nodes and depth 90.
- `a.push(v), a.pop(), a.shift(), a.includes(v), a.indexOf(v), a.slice(i,j)` — Arrays up to 1,024 entries. Strings up to 512 characters. No map, filter, forEach or sort. Only mutate your own arrays and objects.
- `context.memory` — Read-only. Return {action:"setMemory", key:"n", value:(context.memory.n ?? 0) + 1}. Values are JSON data, up to 16 levels deep. Total memory budget 8192 including keys, values and containers. Clears on restart.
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
// Flank pressure
function decide(context) {
  if (context.phase === "SETUP") return [];
  if (context.phase === "END") return [];
  const out = [];
  const start = context.phase === "START";
  const field = context.battlefield;
  const eco = context.economy;
  const n = context.rules.unitLimit;
  const danger = field.base.underAttack || field.enemyNearBase;
  let review = false;
  let carriers = 0;
  let guns = 0;
  for (const u of context.units) {
    if (u.type === "SUPPLY") carriers++;
    if (u.type === "GUNNER") guns++;
  }
  const push = context.time >= 32 || field.posts >= 2;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Flank pressure"});
    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});
  }
  for (const e of context.events) {
    if (e.kind === "command.review" || e.kind === "command.stalemate") review = true;
    if (e.kind !== "unit.deployed" || e.data.type === "SCOUT") continue;
    const unit = e.data;
    if (push && unit.type === "GUNNER") out.push({action:"setStance", unitId:unit.id, stance:"ASSAULT"});
    const group = unit.lane === "MID" ? "Center" : unit.lane === "TOP" ? "North" : "South";
    out.push({action:"joinGroup", group:group, unitId:unit.id});
    out.push({action:"attack", unitId:unit.id, target:push ? "BASE" : unit.lane});
  }
  const mode = danger ? "Relief" : push ? "Siege" : "Hold";
  if (!start && mode !== context.memory.mode) {
    out.push({action:"phase", name:mode});
    if (danger) out.push({action:"defend", group:"Center", target:"ENEMY"});
    else if (push) {
      out.push({action:"setStance", type:"GUNNER", stance:"ASSAULT"});
      out.push({action:"attack", type:"ALL", target:"BASE"});
    } else out.push({action:"defend", group:"Center", target:"MID"});
  }
  if (mode !== context.memory.mode) out.push({action:"setMemory", key:"mode", value:mode});

  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = 0;
  if (eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}
```

```js
// Mutual support
function decide(context) {
  if (context.phase === "SETUP") return [];
  if (context.phase === "END") return [];
  const out = [];
  const start = context.phase === "START";
  const field = context.battlefield;
  const eco = context.economy;
  const n = context.rules.unitLimit;
  const danger = field.base.underAttack || field.enemyNearBase;
  let review = false;
  let carriers = 0;
  let guns = 0;
  for (const u of context.units) {
    if (u.type === "SUPPLY") carriers++;
    if (u.type === "GUNNER") guns++;
  }
  const push = context.time >= 36 || field.posts >= 2;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Mutual support"});
    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});
  }
  for (const e of context.events) {
    if (e.kind === "command.review" || e.kind === "command.stalemate") review = true;
    if (e.kind !== "unit.deployed" || e.data.type === "SCOUT") continue;
    const unit = e.data;
    if (push && unit.type === "GUNNER") out.push({action:"setStance", unitId:unit.id, stance:"ASSAULT"});
    const group = unit.lane === "MID" ? "Center" : unit.lane === "TOP" ? "North" : "South";
    out.push({action:"joinGroup", group:group, unitId:unit.id});
    out.push({action:"attack", unitId:unit.id, target:push ? "BASE" : unit.lane});
  }
  const mode = danger ? "Relief" : push ? "Siege" : "Hold";
  if (!start && mode !== context.memory.mode) {
    out.push({action:"phase", name:mode});
    if (danger) out.push({action:"defend", group:"Center", target:"ENEMY"});
    else if (push) {
      out.push({action:"setStance", type:"GUNNER", stance:"ASSAULT"});
      out.push({action:"attack", type:"ALL", target:"BASE"});
    } else out.push({action:"defend", group:"Center", target:"MID"});
  }
  if (mode !== context.memory.mode) out.push({action:"setMemory", key:"mode", value:mode});
  for (const e of context.events) {
    if (e.kind === "group.ammoLow") {
      out.push({action:"emit", target:"BASE", name:"Restock", data:{group:e.data.group}, eventId:e.id});
    }
    if (e.kind === "signal.received" && e.data.name === "Restock") {
      out.push({action:"resupply", group:e.data.data.group, eventId:e.id});
    }
  }
  if (review && !danger) {
    for (const g of context.groups) {
      if (g.name !== "Center" && g.size && g.nearbyEnemies > g.gunners &&
          g.lastHitAt !== null && context.time - g.lastHitAt < 4) {
        out.push({action:"assistGroup", group:"Center", target:g.name, seconds:12, count:10});
        break;
      }
    }
  }
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = 0;
  if (eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}
```

## Independent example · strategic reviews and changing lanes after a failed objective

Review command.review batches and use getStrategicReport to reassign reserves.
```js
// Adaptive command
function decide(context) {
  if (context.phase === "SETUP") return [];
  if (context.phase === "END") return [];
  const out = [];
  const start = context.phase === "START";
  const field = context.battlefield;
  const eco = context.economy;
  const n = context.rules.unitLimit;
  const danger = field.base.underAttack || field.enemyNearBase;
  let review = false;
  let carriers = 0;
  let guns = 0;
  for (const u of context.units) {
    if (u.type === "SUPPLY") carriers++;
    if (u.type === "GUNNER") guns++;
  }
  const push = context.time >= 48 || field.posts >= 2;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Adaptive command"});
    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});
  }
  for (const e of context.events) {
    if (e.kind === "command.review" || e.kind === "command.stalemate") review = true;
    if (e.kind !== "unit.deployed" || e.data.type === "SCOUT") continue;
    const unit = e.data;
    if (push && unit.type === "GUNNER") out.push({action:"setStance", unitId:unit.id, stance:"ASSAULT"});
    const group = unit.lane === "MID" ? "Center" : unit.lane === "TOP" ? "North" : "South";
    out.push({action:"joinGroup", group:group, unitId:unit.id});
    out.push({action:"attack", unitId:unit.id, target:push ? "BASE" : unit.lane});
  }
  const mode = danger ? "Relief" : push ? "Siege" : "Hold";
  if (!start && mode !== context.memory.mode) {
    out.push({action:"phase", name:mode});
    if (danger) out.push({action:"defend", group:"Center", target:"ENEMY"});
    else if (push) {
      out.push({action:"setStance", type:"GUNNER", stance:"ASSAULT"});
      out.push({action:"attack", type:"ALL", target:"BASE"});
    } else out.push({action:"defend", group:"Center", target:"MID"});
  }
  if (mode !== context.memory.mode) out.push({action:"setMemory", key:"mode", value:mode});
  if (start) {
    out.push({action:"watchCommand", options:{interval:4, stalemate:16}});
    out.push({action:"setCommandGoal", name:"Capture", metric:"POSTS", target:2, seconds:20});
  }
  if (review && !danger && !push) {
    const idle = [];
    let waiting = false;
    for (const u of context.units) {
      if (u.ready && u.idleHomeSeconds > 0) waiting = true;
      if (u.ready && u.idleHomeSeconds >= 10) idle.push(u.id);
    }
    const report = getStrategicReport(12);
    const north = report.fronts.TOP;
    const south = report.fronts.BOTTOM;
    let wing = north.enemyPower < south.enemyPower ? "TOP" : "BOTTOM";
    if (report.stalemateSeconds >= 16 && wing === context.memory.lastWing) {
      wing = wing === "TOP" ? "BOTTOM" : "TOP";
    }
    if (waiting) {
      for (let k = 0; k < floor(idle.length * 2 / 3); k++) {
        out.push({action:"attack", unitId:idle[k], target:wing});
      }
    } else if (wing !== context.memory.lastWing) {
      out.push({id:"shift", action:"attack", group:"Center", target:wing});
      out.push({action:"setMemory", key:"lastWing", value:wing, requires:"shift"});
      out.push({action:"note", text:"Redirect reserve to " + wing});
    }
  }
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = 0;
  if (eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}
```

## Independent example · Adaptive opening and factory

The opening includes engineers and an initial tower layout. Engineers resume reconstruction when needed.
```js
// Reconstruction
function decide(context) {
  if (context.phase === "SETUP") {
    const n = context.rules.unitLimit;
    const crew = floor(n / 30);
    const wing = floor(n * 0.29);
    const x = context.battlefield.base.x;
    const d = context.side ? -1 : 1;
    return [
      {action:"muster", type:"GUNNER", lane:"TOP", count:wing},
      {action:"muster", type:"GUNNER", lane:"BOTTOM", count:wing},
      {action:"muster", type:"GUNNER", lane:"MID", count:n - 2 * wing - 4 * crew},
      {action:"muster", type:"SUPPLY", lane:"TOP", count:crew},
      {action:"muster", type:"SUPPLY", lane:"MID", count:crew},
      {action:"muster", type:"SUPPLY", lane:"BOTTOM", count:crew},
      {action:"muster", type:"ENGINEER", lane:"MID", count:crew},
      {action:"setTowerLayout", points:[
        {x:x+d*108,y:345},{x:x+d*108,y:465},{x:x-d*50,y:295},{x:x-d*50,y:515}
      ]}
    ];
  }
  if (context.phase === "END") return [];
  const out = [];
  const start = context.phase === "START";
  const field = context.battlefield;
  const eco = context.economy;
  const n = context.rules.unitLimit;
  const danger = field.base.underAttack || field.enemyNearBase;
  let review = false;
  let carriers = 0;
  let guns = 0;
  for (const u of context.units) {
    if (u.type === "SUPPLY") carriers++;
    if (u.type === "GUNNER") guns++;
  }
  const push = context.time >= 35;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Reconstruction"});
    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});
    out.push({action:"rebuild", type:"ENGINEER", towerId:"AUTO"});
  }
  for (const e of context.events) {
    if (e.kind === "command.review" || e.kind === "command.stalemate") review = true;
    if (e.kind !== "unit.deployed" || e.data.type === "SCOUT") continue;
    const unit = e.data;
    if (push && unit.type === "GUNNER") out.push({action:"setStance", unitId:unit.id, stance:"ASSAULT"});
    const group = unit.lane === "MID" ? "Center" : unit.lane === "TOP" ? "North" : "South";
    out.push({action:"joinGroup", group:group, unitId:unit.id});
    out.push({action:"attack", unitId:unit.id, target:push ? "BASE" : unit.lane});
  }
  const mode = danger ? "Relief" : push ? "Siege" : "Hold";
  if (!start && mode !== context.memory.mode) {
    out.push({action:"phase", name:mode});
    if (danger) out.push({action:"defend", group:"Center", target:"ENEMY"});
    else if (push) {
      out.push({action:"setStance", type:"GUNNER", stance:"ASSAULT"});
      out.push({action:"attack", type:"ALL", target:"BASE"});
    } else out.push({action:"defend", group:"Center", target:"MID"});
  }
  if (mode !== context.memory.mode) out.push({action:"setMemory", key:"mode", value:mode});
  if (review || (push && context.memory.mode !== mode)) out.push({action:"rebuild", type:"ENGINEER", towerId:"AUTO"});
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = 0;
  if (eco.funds >= 165 && eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}
```

## Independent example · Industrial expansion

```js
// Industrial expansion
function decide(context) {
  if (context.phase === "SETUP") {
    const n = context.rules.unitLimit;
    const wing = floor(n / 5);
    return [
      {action:"muster", type:"GUNNER", lane:"TOP", count:wing},
      {action:"muster", type:"GUNNER", lane:"MID", count:wing},
      {action:"muster", type:"GUNNER", lane:"BOTTOM", count:wing},
      {action:"muster", type:"SUPPLY", lane:"MID", count:floor(n / 20)},
      {action:"muster", type:"ENGINEER", lane:"MID", count:5}
    ];
  }
  if (context.phase === "END") return [];
  const out = [];
  const start = context.phase === "START";
  const field = context.battlefield;
  const eco = context.economy;
  const n = context.rules.unitLimit;
  const danger = field.base.underAttack || field.enemyNearBase;
  let review = false;
  let carriers = 0;
  let guns = 0;
  for (const u of context.units) {
    if (u.type === "SUPPLY") carriers++;
    if (u.type === "GUNNER") guns++;
  }
  const push = context.time >= 36 || field.posts >= 2;
  if (start) {
    out.push({action:"createGroup", group:"North", count:n, type:"ALL", lane:"TOP"});
    out.push({action:"createGroup", group:"Center", count:n, type:"ALL", lane:"MID"});
    out.push({action:"createGroup", group:"South", count:n, type:"ALL", lane:"BOTTOM"});
    out.push({action:"phase", name:"Industrial expansion"});
    out.push({action:"attack", type:"ALL", lane:"TOP", target:"TOP"});
    out.push({action:"defend", type:"ALL", lane:"MID", target:"MID"});
    out.push({action:"attack", type:"ALL", lane:"BOTTOM", target:"BOTTOM"});
  }
  for (const e of context.events) {
    if (e.kind === "command.review" || e.kind === "command.stalemate") review = true;
    if (e.kind !== "unit.deployed" || e.data.type === "SCOUT") continue;
    const unit = e.data;
    if (push && unit.type === "GUNNER") out.push({action:"setStance", unitId:unit.id, stance:"ASSAULT"});
    const group = unit.lane === "MID" ? "Center" : unit.lane === "TOP" ? "North" : "South";
    out.push({action:"joinGroup", group:group, unitId:unit.id});
    out.push({action:"attack", unitId:unit.id, target:push ? "BASE" : unit.lane});
  }
  const mode = danger ? "Relief" : push ? "Siege" : "Hold";
  if (!start && mode !== context.memory.mode) {
    out.push({action:"phase", name:mode});
    if (danger) out.push({action:"defend", group:"Center", target:"ENEMY"});
    else if (push) {
      out.push({action:"setStance", type:"GUNNER", stance:"ASSAULT"});
      out.push({action:"attack", type:"ALL", target:"BASE"});
    } else out.push({action:"defend", group:"Center", target:"MID"});
  }
  if (mode !== context.memory.mode) out.push({action:"setMemory", key:"mode", value:mode});
  if (start || review) {
    const plants = field.factories;
    const site = findFactorySite(field.base.x,250);
    if (!field.enemyNearBase && plants.length < 3 && site && eco.funds >= 450 &&
        (!plants.length || plants[plants.length-1].online)) {
      out.push({action:"buildFactory", type:"ENGINEER", x:site.x, y:site.y});
    } else if (plants.length && !plants[plants.length-1].online) {
      const f = plants[plants.length-1];
      out.push({action:"buildFactory", type:"ENGINEER", x:f.x, y:f.y});
    } else if (plants.length && field.towerSites.length < 6 && eco.funds >= 200) {
      const x = field.base.x + (context.side ? -160 : 160);
      if (canBuildTower(x,405)) out.push({action:"buildTower", type:"ENGINEER", x:x, y:405});
    }
  }
  const type = carriers * 10 < guns ? "SUPPLY" : "GUNNER";
  const reserve = field.factories.length || danger ? 0 : 450;
  if (eco.freeSlots && !eco.queue.length && eco.funds >= reserve + context.rules.units[type].cost) {
    out.push({action:"produce", type:type, lane:danger ? "MID" : field.objectives[0].owner === 1 ? "BOTTOM" : "TOP", ifQueueEmpty:true});
  }
  return out;
}
```

### Scouting and flank selection
```js
function decide(context) {
  const orders = [];
  if (context.phase === "SETUP" || context.phase === "END") {
    return orders;
  }

  if (context.phase === "START") {
    orders.push({
      id: "form", action: "createGroup", group: "Reserve",
      type: "GUNNER", lane: "MID",
      count: floor(context.rules.unitLimit / 6)
    });
    orders.push({
      action: "defend", group: "Reserve", target: "BASE",
      requires: "form"
    });
    orders.push({action: "attack", type: "GUNNER", lane: "TOP", target: "TOP"});
    orders.push({action: "attack", type: "GUNNER", lane: "BOTTOM", target: "BOTTOM"});
    return orders;
  }

  let hit = false;
  let review = false;
  for (const e of context.events) {
    if (e.kind === "base.damaged") hit = true;
    if (e.kind === "recon.updated" || e.kind === "command.review") {
      review = true;
    }
  }

  let target = "";
  if (hit || context.battlefield.base.underAttack) {
    target = "BASE";
  } else if (review) {
    let best = 9;
    for (const r of context.intel.lanes) {
      if (r.lane === "MID" || r.count < 1 || r.count >= best) continue;
      if (r.visibleTowers > 0 || r.owner === 1) continue;
      best = r.count;
      target = r.lane;
    }
  }

  if (target !== "" && target !== context.memory.reserveTarget) {
    orders.push({
      id: "task", action: target === "BASE" ? "defend" : "attack",
      group: "Reserve", target: target
    });
    orders.push({
      action: "setMemory", key: "reserveTarget",
      value: target, requires: "task"
    });
  }

  const eco = context.economy;
  if (eco.freeSlots > 0 && eco.queue.length === 0 &&
      eco.funds >= context.rules.units.GUNNER.cost) {
    orders.push({
      action: "produce", type: "GUNNER", lane: "MID",
      ifQueueEmpty: true
    });
  }
  return orders;
}
```

## Output
Never poll indefinitely by renewing after or at. Use every (minimum 1 s) for periodic checks. For rapid recruitment use factory.ready and factory.completed, checking funds and prepaid orders.
Verify every branch. UTF-8 up to 128 KiB. Each decision has 120,000 operations, 512 orders and 12,000 temporary storage units. Provide only executable strategy code and optional // comments in the file. No Markdown fences, pseudocode or explanation. If attachments are unavailable, return raw source only. Do not invent a link.
