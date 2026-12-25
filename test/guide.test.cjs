const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const definitions=['vendor/acorn','intel','event-catalog','strategic-intel','command','event-sources','events','timer-check','commander','brain','factory','construction','ops','tactics','handbook','strategy','geometry','rts','games','guide']
  .map(name=>read('src/'+name+'.js')).join('\n;\n');
const {Games,Guide}=vm.runInNewContext(definitions+'\n;({Games,Guide})',{GameVersion:require('../src/releases.json')[0].version,Paint:{},BattleReport:{}});

for(const game of Games.values()) {
  test(game.id+' requests a checked script attachment, with plain text as a fallback',()=>{
    const {text}=Guide.forAI(game,4);
    if(game.id==='rts'){
      assert.match(text,/摧毁敌方基地是唯一胜利条件/);
      assert.match(text,/机枪塔/);
      assert.doesNotMatch(text,/按.*总分判胜|400 分|undefined/);
    }
    assert(text.includes(game.id+'-0004-strategy.js'));
    assert.match(text,/可下载的 .*\.js.*附件/);
    assert.match(text,/无法生成附件，直接回复完整纯源码/);
    assert.match(text,game.id==="rts"?/128 KiB/:/8192 个字符、1024 个词法单元、48 层嵌套/);
    assert.match(text,game.id==='rts'?/1500 资金和 120 人/:/canFire 和 canBounce/);
  });
  test(game.id+' AI reference lists the actual sensor names and types and ships a working example',()=>{
    const {text,name}=Guide.forAI(game,729);
    assert.equal(text,read('examples/'+name));
    const source=text.split('```js\n')[1].split('```')[0];
    const s=game.engine.create(game.map(729),[game.compile(source),game.compile(source)]);
    const env=game.id==='rts'?game.engine.sense(s,0):game.engine.sense(s,...s.players);
    const types={};
    for(const [label,group] of game.reference) {
      if(!label.startsWith('只读战场数据'))continue;
      for(const [fields] of group)for(const key of fields.split(', ')) {
        types[key]=label.endsWith('布尔值')?'boolean':'number';
        assert(text.includes(key));
      }
    }
    assert.deepEqual(types,Object.fromEntries(Object.entries(env).map(([k,v])=>[k,typeof v])));
    for(let i=0;i<game.engine.hz;i++)game.engine.step(s);
  });
  test(game.id+' AI reference follows the selected map, scoring and modifiers',()=>{
    for(const seed of [0,1,2,3,4,5,6,7,8,729,9999]) {
      const {text}=Guide.forAI(game,seed),r=game.engine.rules(seed);
      assert(text.includes(r.name+' · '+r.extra));
      assert(text.includes(r.desc+r.effect));
      assert.ok(text.includes([0,1,2,3].map(n=>r.income+n*r.postIncome).join(' / ')));
      const walls=game.map(seed).walls;
      assert.equal(text.match(/^- 障碍 /gm).length,walls.length);
      assert.equal((text.match(/　镜面 \(/g)||[]).length,walls.filter(w=>w.mirror>=0).length);
      for(const {points} of walls)for(const p of points)assert(text.includes('('+Math.round(p.x)+','+Math.round(p.y)+')'));
    }
  });
}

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
      for(const field of ['economy.canSustain','quote(type).costPerSecond','economy.reserveSeconds','economy.rebuildSpent','onMatchIncomeChanged','myTowerSites','rebuild(ENGINEER','9 / 16 / 23 / 30'])assert.ok(brief.includes(field),field);
      for(const hint of ['after','every','onFactoryReady','onFactoryCompleted','onTimerFired'])assert.ok(brief.includes(hint));
      assert.match(brief,lang?/Never poll indefinitely/:/自我续约实现无限轮询/);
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
