import {battlePoint} from './battle-point.mjs';
import {createRequire} from 'node:module';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const output=await mkdtemp(join(tmpdir(),'arena-studio-'));
console.log(output);
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  p.setDefaultTimeout(90000);
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
  const shot=name=>p.screenshot({path:join(output,name+'.png')});
  await p.goto(new URL('../index.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0729');await p.fill('#behaviorSeed','0');await p.click('#apply');
  await shot('dots');

  const overlay=p.locator('#showActions');
  await overlay.click();assert.equal(await overlay.getAttribute('aria-pressed'),'false');
  await overlay.click();assert.equal(await overlay.getAttribute('aria-pressed'),'true');
  const supply=await battlePoint(p,583,178);
  await p.mouse.move(...supply);
  await p.waitForSelector('#unitTip');
  assert.match(await p.innerText('#unitTip'),/任务.*当前.*手枪.*携行机枪弹/s);
  await p.mouse.click(...supply);
  await p.mouse.move(0,0);
  await p.waitForFunction(()=>document.querySelector('#unitTip').textContent.startsWith('◆'));
  assert.match(await p.innerText('#unitTip'),/兵团.*来源.*开局部署/s);
  await shot('behaviors');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#unitTip',{state:'hidden'});
  await p.selectOption('#perspective','0');
  assert.match(await p.innerText('#info1'),/已发现/);
  await shot('vision');
  await p.selectOption('#perspective','-1');
  await p.click('#start');await p.click('#write0');
  const source=await p.inputValue('#editorBox textarea');
  assert.equal(await p.locator('#designer').count(),0);
  assert.match(source,/GUNNER/);assert.match(source,/SUPPLY/);
  await shot('strategy');
  assert(await p.isEnabled('#save'));await p.click('#back');
  async function upload(i,name){
    await p.setInputFiles('#modal input[data-player="'+i+'"]',fileURLToPath(new URL('../examples/rts-'+name+'.js',import.meta.url)));
    await p.waitForFunction(({i,name})=>document.querySelector('.upload.p'+i+' .valid')?.textContent.includes('rts-'+name),{i,name});
  }
  await upload(0,'vector');await upload(1,'ember');
  await p.click('#benchmark');await p.click('#cancelBatch');
  await p.click('#benchmark');await p.waitForSelector('#batchSave');
  await shot('evaluation');
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#batchSave')]);
  const data=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(data.results.length,6);
  assert.equal(new Set(data.results.map(v=>v.rule)).size,3);
  for(let i=0;i<6;i+=2){
    const [a,b]=data.results.slice(i);
    assert.equal(a.seed,b.seed);assert.equal(a.behaviorSeed,0);assert.equal(a.behaviorSeed,b.behaviorSeed);assert.notEqual(a.blue,b.blue);
    assert.equal(a.winner,b.winner);assert.deepEqual(a.players.map(u=>u.hp),b.players.map(u=>u.hp));
  }
  console.log(data.wins,data.draws);
  await file.saveAs(join(output,'evaluation.json'));
  await p.click('#batchBack');
  await p.selectOption('#sizeMode','200');await p.click('#lobbyGuide');
  const [api]=await Promise.all([p.waitForEvent('download'),p.click('#exportForAI')]);
  assert.equal(await readFile(await api.path(),'utf8'),await readFile(new URL('../examples/ai-strategy-arena-rts-200-0729-api.md',import.meta.url),'utf8'));
  await p.click('#ok');
  assert(await p.isEnabled('#launch'));assert(await p.isEnabled('#benchmark'));
  for(const i of [0,1])assert.match(await p.innerText('.upload.p'+i+' .planInfo'),/200 \/ 200/);
  const start=Date.now();
  await p.click('#launch');await p.waitForSelector('dialog[open]',{state:'hidden'});
  console.log('400 units preflight ms',Date.now()-start);
  for(const i of [0,1])assert.match(await p.innerText('#info'+i),/200\/200/);
  await p.waitForTimeout(7500);await shot('mass');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
