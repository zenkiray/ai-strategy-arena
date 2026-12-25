const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const definitions=['vendor/acorn','intel','event-catalog','strategic-intel','command','group-support','command-state','recon','event-sources','order-feed','events','timer-check','factory','construction','industry','commander','brain','ops','tactics','handbook','strategy','geometry','rts','games','guide']
  .map(name=>read('src/'+name+'.js')).join('\n;\n');
const {Games,Guide}=vm.runInNewContext(definitions+'\n;({Games,Guide})',{GameVersion:require('../src/releases.json')[0].version,Paint:{},BattleReport:{}});


const game=Games.get('rts');
const catalog=require('../src/event-catalog.js');
const Commander=require('../src/commander.js');
const {api}=require('../src/events.js');
const englishOnly=text=>assert.doesNotMatch(text,/\p{Script=Han}/u);

test('API identifiers and canonical event descriptions stay in English',()=>{
  const text=read('STRATEGY.md');
  englishOnly(text);
  assert.equal(text,read('STRATEGY.en.md'));
  const symbols=[...Commander.constants,...Commander.sensors,...Commander.math,
    ...Object.keys({...Commander.commands,...Commander.queries,...api}),...Object.keys(catalog.common)];
  for(const e of catalog.all){
    symbols.push(e.name,e.domain,...Object.keys(e.fields));
    englishOnly(e.label+e.description);
    assert.ok(text.includes(e.name+'(e)'),e.name);
  }
  for(const name of new Set(symbols)){
    assert.match(name,/^[A-Za-z][A-Za-z0-9_]*$/);
    assert.ok(text.includes(name),name);
  }
  for(const {code} of game.presets)englishOnly(code);
});

test('brief includes actual map data, delivery requirements and complete examples',()=>{
  for(const seed of [0,1,2,3,4,5,6,7,8,729,9999])for(const large of [false,true]){
    const {text,name}=Guide.forAI(game,seed,large),r=game.engine.rules(seed,large?200:120);
    englishOnly(text);
    assert.match(text,/Destroy the enemy base to win/);
    for(const token of ['Commander decision requirements','getCommandState()','idleHomeSeconds','assistGroup(','cancelAssist(','safeSeconds'])
      assert.ok(text.includes(token),token);
    assert.match(text,/downloadable UTF-8 file named/);
    assert.match(text,/return raw source only/);
    assert.match(text,/128 KiB/);
    assert.match(text,large?/2,500 credits and 200 slots/:/1,500 credits and 120 slots/);
    assert.ok(text.includes(name.replace('-api.md','-strategy.js')));
    assert.ok(text.includes('Earn '+r.income+' credits per second plus '+r.postIncome));
    assert.ok(text.includes([0,1,2,3].map(n=>r.income+n*r.postIncome).join(' / ')));
    assert.ok(text.includes('Each kill gives '+r.kill));
    assert.ok(text.includes('Each post gives '+r.control));
    assert.ok(text.includes('Chinese and other Unicode text are supported'));
    assert.doesNotMatch(text,/undefined|\bleague\(/);
    const walls=game.map(seed).walls;
    assert.equal(text.match(/^- Obstacle /gm).length,walls.length);
    assert.equal((text.match(/  Mirror \(/g)||[]).length,walls.filter(w=>w.mirror>=0).length);
    for(const {points} of walls)for(const p of points)assert.ok(text.includes('('+Math.round(p.x)+','+Math.round(p.y)+')'));
    if(seed!==729)continue;
    assert.equal(text,read('examples/'+name));
    const source=text.split('```js\n')[1].split('```')[0];
    const state=game.engine.create(game.map(seed),[game.compile(source),game.compile(source)],0,r.limit);
    const sensors=game.engine.sense(state,0);
    const fields=game.reference.find(([title])=>title==='Snapshot and intelligence')[1];
    for(const [key,value] of Object.entries(sensors)){
      const row=fields.find(([keys])=>keys.split(', ').includes(key));
      assert.ok(row,key);
      assert.ok(row[1].toLowerCase().startsWith(value===null?'null':typeof value),key);
    }
    for(let i=0;i<game.engine.hz;i++)game.engine.step(state);
  }
});

test('both languages cover all events and both match sizes ship compilable AI examples',()=>{
  const catalog=require('../src/event-catalog.js');
  for(const lang of ['','.en']){
    const api=read('STRATEGY'+lang+'.md'),manual=read('MECHANICS'+lang+'.md');
    for(const e of catalog.all){
      assert.ok(api.includes(e.name+'(e)'),e.name);
      assert.ok(manual.includes('`'+e.name+'`'),e.name);
    }
    for(const size of ['','200-']){
      const brief=read('examples/ai-strategy-arena-rts-'+size+'0729-api'+lang+'.md');
      for(const e of catalog.all)assert.ok(brief.includes(e.name+'(e)'),e.name);
      for(const field of ['economy.canSustain','quote(type).costPerSecond','economy.reserveSeconds','economy.rebuildSpent','factory.activeCount','economy.factorySpent','buildTower(','buildFactory(','demolishFactory(','canPlaceFactory','findFactorySite','enemyFactories','onMatchIncomeChanged','myTowerSites','rebuild(ENGINEER','9 / 16 / 23 / 30'])assert.ok(brief.includes(field),field);
      for(const hint of ['after','every','onFactoryReady','onFactoryCompleted','onTimerFired'])assert.ok(brief.includes(hint));
      assert.match(brief,/Never poll indefinitely/);
      const snippets=[...brief.matchAll(/```js\n([\s\S]+?)```/g)];
      assert.ok(snippets.length>=2);
      for(const [,code] of snippets){
        const program=Games.get('rts').compile(code);
        assert.doesNotMatch(code,/league\s*\(/);
        assert.match(brief,/onFactoryCompleted/);
        assert.match(brief,/cancelProduction/);
        assert.equal(program.apiVersion,catalog.version);
      }
    }
  }
});
