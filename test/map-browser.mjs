// Copy just the distributable file, then exercise the new map picker offline.
import {createRequire} from 'node:module';
import {copyFile,mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const dir=await mkdtemp(join(tmpdir(),'arena-maps-')),file=join(dir,'index.html');
await copyFile(new URL('../index.html',import.meta.url),file);
const browser=await chromium.launch();
try{
  const context=await browser.newContext({offline:true,viewport:{width:1440,height:850}});
  const p=await context.newPage(),errors=[],seen=new Set();
  p.on('pageerror',e=>errors.push(e.message));
  const shot=name=>p.screenshot({path:join(dir,name+'.png')});
  await p.goto(pathToFileURL(file).href);
  console.log(dir);
  const check=async selector=>{
    const seed=selector?await p.inputValue(selector):(await p.innerText('#seed')).trim();
    assert(!seen.has(seed)&&seed!=='0729');seen.add(seed);
  };
  await check();await p.click('#utility');await check();await p.reload();await check();
  await p.click('#seed');
  for(let i=0;i<20;i++){
    await p.click('#random');await check('#number');
    const n=await p.locator('.fieldPreview polygon').count();
    assert(n>=10&&n<=18&&!(n%2));
  }
  await p.fill('#number','0017');
  const points=()=>p.locator('.fieldPreview polygon').evaluateAll(polys=>polys.map(poly=>poly.getAttribute('points')));
  const template=await points();
  assert.equal(template.length,18);
  await shot('preview');
  await p.setViewportSize({width:390,height:844});await shot('mobile');
  assert(await p.locator('.fieldPreview').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await p.setViewportSize({width:1440,height:850});
  await p.click('#apply');
  await p.click('#seed');assert.deepEqual(await points(),template);
  await p.click('#apply');await p.click('#showActions');await p.mouse.move(0,0);
  await shot('dense');
  await p.click('#help');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#exportForAI')]);
  const rules=await readFile(await dl.path(),'utf8');
  for(const poly of template) assert(rules.includes(poly.split(' ').map(pair=>'('+pair+')').join(' ')));
  await p.click('#ok');
  await p.selectOption('#sizeMode','200');
  for(const i of [0,1]){
    await p.click('#write'+i);await p.selectOption('#templates',String(i));await p.click('#storeCode');
  }
  await p.click('#launch');
  for(const i of [0,1])assert.match(await p.innerText('#info'+i),/200\/200/);
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:07');
  await shot('battle');
  assert.deepEqual(errors,[]);
  console.log('Offline map shuffle, preview, terrain export and 400-unit match OK');
}finally{await browser.close()}
