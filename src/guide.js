const Guide=(()=>{
  const {intro,syntax,limits}=Handbook;
  const modes=['Three lanes','Elimination','Control points'];
  const modifiers=['Standard','Boosted income','Fast training'];
  const upload=[
    ['Start','Open Match setup, name both teams and choose a saved strategy for each. Use Edit sample and save a template, or upload one or more UTF-8 .js or .txt files.'],
    ['Model play','Choose AI model on either side for live decisions via an OpenAI-compatible Chat Completions URL. Optional tactics are private to that side. Test the connection and optionally plan deployment before launching. Model output must be a JSON command array. Uploaded scripts never access the network.'],
    ['Library','Strategies stay in the current browser. Clear deselects one side. Clear library permanently deletes saved strategies after confirmation. Export a backup before moving to a new site or browser.'],
    ['Observe','Hover or pin soldiers and groups. Scroll or pinch to zoom. Space pauses, M toggles sound. A manual stop leaves the result unresolved.'],
    ['Review','Replay or export a report. Reuse the map seed, behavior seed, sides and scripts to reproduce a match. Behavior seed 0 disables individual variation.']
  ];
  const sections=groups=>groups.flatMap(([title,body])=>['### '+title,'',...(typeof body==='string'?[body]:body.map(([name,text])=>'- `'+name+'` — '+text)),'']);
  function starterFor(game,large){
    return large?{...game.starter,code:Tactics.flank,intro:'Large game. Each side has 2,500 credits and 200 slots. Default roster is 174 gunners, 20 suppliers and 6 scouts, leaving 158 credits.'}:game.starter;
  }
  function forAI(game,seed,large=false){
    const n=String(seed).padStart(4,'0'),base='ai-strategy-arena-rts-'+(large?'200-':'')+n;
    const file=base+'-strategy.js',starter=starterFor(game,large),rule=game.engine.rules(seed,large?200:120);
    const text=['# AI Strategy Arena · Command Front · API v'+EventCatalog.version,'','Game v'+GameVersion,'',
      'Write a complete legal strategy for one side in the restricted JavaScript dialect below. It must work on either side. Deliver a downloadable UTF-8 file named `'+file+'`.',
      'Keep API identifiers in English. Follow the player’s language for custom names, messages, tactical orders and notes. Chinese is allowed in these values.','',
      '## Match '+n+' · '+modes[rule.mode]+' · '+modifiers[rule.mod],'','Capture a post by holding it alone for one second. Scouts neither capture nor contest posts. Each post gives '+rule.control+' points every 2 seconds. Each kill gives '+rule.kill+' points. Score does not decide the winner.',
      'Earn '+rule.income+' credits per second plus '+rule.postIncome+' per owned post. Training is sequential.'+(rule.mod===2?' Fast training multiplies time by 2/3 and rounds up to the next 0.2 s.':''),
      'On this map, holding 0 / 1 / 2 / 3 posts earns '+[0,1,2,3].map(n=>rule.income+n*rule.postIncome).join(' / ')+' credits per second. Base production costs up to '+rule.maxSpendPerSecond+' per second. One post covers the base rate. Three online factories consume '+(rule.income+3*rule.postIncome)+' credits per second at full utilization. Keep the prepaid queue supplied.',
      'Choose between explicit produce orders and setProductionPlan for sustained reinforcement. Check context.economy.productionPlan and use a fresh planId only when changing plans. Reserve construction funds. Cancel a plan separately from prepaid orders.',
      'Compare context.battlefield.casualties.last10s.byLane with post control and getStrategicReport(10).structureDamage. Replacements can hide costly attacks. Consider when to regroup, resupply, change lanes or press on.',
      'Plan the first capture, defense of the last post and recovery after losing it. Check economy.canSustain and income - quote(type).costPerSecond. Recheck ownership in match.incomeChanged. Check deployReady and cash before ordering and reserve funds for planned rebuilds.',
      'Treat factories as high-value targets. Compare the 450-credit investment and 90 worker-seconds against losses, idle capacity and post security. Check factory.activeCount, myFactories, enemyFactories and economy.canSustain on reviews. Choose legal, defensible positions, protect builders, consider expanding from four to six towers, and plan for lost production. Factory events describe training orders. Poll the state table for buildings.',
      'Destroy the enemy base to win. There is no time limit. Simultaneous destruction is a draw.',starter.intro,
      'Bases at (165,405) and (1275,405). Posts A / TOP, B / MID and C / BOTTOM at x=720 and y=182,405,628 respectively. Radius '+game.engine.postRadius+'. Contested capture resets progress. The owner earns income until ownership changes. No friendly fire.','',
      '## Design and validation','',
      '1. Use context.rules.unitLimit for both sizes. Decide how many engineers to muster or produce. Manage the factory queue, post income, supply and rebuilding costs. No template or switch required. Verify opening costs and slots including suppliers. Never rely on score to win.',
      '2. Define function decide(context) as the sole entrypoint. Return an array on every path. SETUP returns only roster and layout or []. START assigns missions. In BATTLE iterate context.events using e.kind and e.data. END returns [] or note actions. Use named helper functions if useful.',
      '3. Recheck current visibility before reacting. Use memory for phases and cooldowns. Plan for empty ammo, lost contacts, direct attacks on your base, reinforcements, resuming after defense and breaking stalemates.',
      '4. Use only documented fields, queries and actions. Never call actions as functions. Reference an earlier command id with requires for dependent memory writes. Use context.results and context.history to recover from stale orders. No global state, network, async syntax, event handlers or top-level statements.', '',
      '## Commander decision requirements','',
      'Use reconnaissance to break a stalled assault. Read recon and recon.updated alongside building sightings, ammo and losses. Distinguish partial coverage from a clear route. Check byId again before attacking and choose a fallback on lost sight. No visible towers does not imply a safe base. State how a confirmed flank changes orders.',
      'Choose a scout count when using muster. Default openings include autonomous scouts. Explicit ID orders override patrol, so skip SCOUT in ordinary reinforcement orders. Never count scouts as occupiers.',
      'On command.review read getCommandState() once. Compare getStrategicReport() with selected values in context.memory. Keep compact counters and deadlines. Use setMemory. Review urgent base damage even during an offensive.',
      'Review threats even without a fresh alert. For faster relief, schedule {action:"every",name:"Relief",seconds:1}. Compare lastHitAt, damage and loss deltas, allies, visible enemies, ammo and travel time. Rank simultaneous requests. Choose whether to assistGroup, how many ready gunners to spare, and how long to commit. Avoid stripping home or diverting the same force twice. Check arrived and cancelAssist if the threat clears, home is attacked or relief cannot arrive in time.',
      'Detect a stalled garrison using defense.safeSeconds, the fraction of ready gunners with sustained idleHomeSeconds, mission and front progress. Exclude supply trips and ongoing relief. Keep a reserve. When safe, choose a weak lane, a contested post or the enemy base. Explain deliberate defense with note. Reassess the result, rotate depleted troops and vary the plan if no progress follows.',
      'Use different entry and exit thresholds and a cooldown to avoid oscillation. Test no contact, simultaneous attacks, lost groups, depleted ammo, a quiet home, renewed danger and rebuilding after a wipe. Every temporary response needs an exit. Only issue changed orders.','',
      ...sections(game.reference),...sections(syntax),
      '## Terrain','Rounded polygon vertices in order. Use terrain at runtime for precise positions.',
      ...game.map(seed).walls.map(({points,mirror},i)=>{
        const xy=p=>'('+Math.round(p.x)+','+Math.round(p.y)+')';
        return '- Obstacle '+(i+1)+'  '+points.map(xy).join(' ')+(mirror>=0?'  Mirror '+xy(points[mirror])+' to '+xy(points[(mirror+1)%points.length]):'');
      }),
      '','## Independent examples','Do not concatenate these files.','```js',starter.code,'```','','```js',Tactics.groups,'```','',
      '## Independent example · strategic reviews and changing lanes after a failed objective','',
      'Review command.review batches and use getStrategicReport to reassign reserves.',
      '```js',Tactics.headquarters,'```','',
      '## Independent example · Adaptive opening and factory','',
      'The opening includes engineers and an initial tower layout. Engineers resume reconstruction when needed.',
      '```js',Tactics.engineering,'```','',
      '## Independent example · Industrial expansion','',
      '```js',Tactics.industry,'```','',
      '### Scouting and flank selection','```js',Tactics.recon,'```','',
      '## Output','Never poll indefinitely by renewing after or at. Use every (minimum 1 s) for periodic checks. For rapid recruitment use factory.ready and factory.completed, checking funds and prepaid orders.','Verify every branch. '+limits+' Provide only executable strategy code and optional // comments in the file. No Markdown fences, pseudocode or explanation. If attachments are unavailable, return raw source only. Do not invent a link.',''].join('\n');
    return {name:base+'-api.md',text};
  }
  function markdown(games){
    const [game]=games;
    return ['# AI Strategy Arena · Strategy reference v'+EventCatalog.version,'','Game v'+GameVersion+' · Strategy API v'+EventCatalog.version,'','[Game mechanics](MECHANICS.en.md)','',intro,'',...sections(upload),'```js',game.starter.code,'```','',...sections(game.reference),...sections(syntax)].join('\n');
  }
  return {intro,syntax,upload,starterFor,forAI,markdown};
})();
