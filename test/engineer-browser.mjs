// Exercise real reconstruction, not just a roster entry or a manually stopped match.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const dir=await mkdtemp(join(tmpdir(),'engineer-'));
console.log(dir);
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(process.env.ARENA_URL||new URL('../index.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0732');await p.fill('#behaviorSeed','0');await p.click('#apply');
  await p.click('#start');await p.click('#write0');
  await p.selectOption('#templates',{label:'工事防卫'});
  assert.match(await p.innerText('#check'),/1432/);
  await p.click('#storeCode');
  // A bounded siege wave breaks a tower and leaves a window for reconstruction.
  const wave=(await readFile(new URL('../examples/rts-siege.js',import.meta.url),'utf8'))
    .replace('if (eco.freeSlots','if (context.time < 30 && eco.freeSlots');
  await p.setInputFiles('.upload.p1 input[type=file]',{name:'wave.js',mimeType:'text/javascript',buffer:Buffer.from(wave)});
  await p.click('#launch');
  await p.waitForSelector('#json',{timeout:150000});
  await p.screenshot({path:join(dir,'report.png')});
  const download=async ext=>{
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#'+ext)]);
    await dl.saveAs(join(dir,'rts-engineer.'+ext));
    return readFile(await dl.path(),'utf8');
  };
  const r=JSON.parse(await download('json')),html=await download('html');
  assert.ok(r.teams.some(t=>t.baseHP===0));
  const t=r.teams[0],f=t.economy;
  assert.equal(t.forces.find(u=>u.type==='ENGINEER').initial,4);
  assert.ok(t.metrics.towersRebuilt>0);
  assert.equal(f.rebuilding,t.metrics.rebuildCost);
  assert.ok(t.stats['其中据点收入']>0);
  assert.equal(t.stats['新增收入'],t.stats['其中据点收入']+Math.floor(r.durationSeconds)*r.rule.income);
  assert.equal(f.spent,t.stats['开局配兵开销']+f.reinforcements+f.rebuilding);
  assert.equal(f.available,f.spent+f.remaining);
  for(const text of [html,await p.innerText('#dialogBody')]){
    assert.match(text,/经济利用率/);
    assert.match(text,/重建开销/);
    assert.match(text,/其中据点收入/);
    assert.ok(text.includes(f.utilizationPct.toFixed(1)+'%'));
  }
  await p.click('#replay');await p.waitForSelector('#progress');
  assert.deepEqual(errors,[]);
  console.log('Engineer match, spending, exports and replay OK',r.durationSeconds,f);
}finally{await browser.close()}
