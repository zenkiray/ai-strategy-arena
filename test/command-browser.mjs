// Run the published strategy through the editor, clock and both report formats.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.goto(process.env.ARENA_URL||new URL('../index.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0729');await p.fill('#behaviorSeed','1234');await p.click('#apply');
  await p.click('#help');await p.click('[data-page="4"]');
  await p.fill('#eventSearch','onCommand');
  const text=await p.innerText('#eventResults');
  const names=new Set(text.match(/onCommand[A-Z]\w+/g));
  assert.equal(names.size,15);
  await p.click('#close');await p.click('#start');
  for(const [i,label] of ['司令部应变','工事防卫'].entries()){
    await p.click('#write'+i);await p.selectOption('#templates',{label});
    await p.click('#storeCode');
  }
  await p.click('#launch');
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:06');
  await p.click('#utility');await p.click('#stopReport');
  const download=async id=>{
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
    return readFile(await dl.path(),'utf8');
  };
  const report=JSON.parse(await download('json'));
  assert.equal('v'+report.gameVersion,await p.innerText('#gameVersion'));
  assert.equal(report.teams[0].events.counts.onCommandReview,1);
  assert.equal(report.teams[1].events.counts.onCommandReview,undefined);
  assert.equal(report.teams[0].events.stopped,0);
  const html=await download('html');
  assert.match(html,/onCommandReview/);
  assert.ok(html.includes('v'+report.gameVersion));
  assert.deepEqual(errors,[]);
  console.log('Command catalog, both templates, scheduled review and report exports OK');
}finally{await browser.close()}
