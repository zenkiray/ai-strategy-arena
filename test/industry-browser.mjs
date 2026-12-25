// Verify the bundled template, actual construction, HUD, and both export formats.
import {battlePoint} from './battle-point.mjs';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(process.env.ARENA_URL||new URL('../index.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0729');await p.fill('#behaviorSeed','0');await p.click('#apply');
  await p.click('#start');
  for(const [i,label] of ['工业扩张','三线布防'].entries()){
    await p.click('#write'+i);await p.selectOption('#templates',{label});
    await p.click('#storeCode');
  }
  await p.click('#launch');
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:09');
  await p.mouse.move(...await battlePoint(p,165,250));
  await p.waitForSelector('#unitTip');
  assert.match(await p.innerText('#unitTip'),/施工进度/);
  await p.mouse.move(700,750);
  await p.waitForFunction(()=>document.querySelector('#info0').dataset.factory?.includes('1/3'),null,{timeout:42000});
  await p.click('#utility');await p.click('#stopReport');
  const download=async id=>{
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
    return readFile(await dl.path(),'utf8');
  };
  const report=JSON.parse(await download('json'));
  const team=report.teams[0];
  assert.equal(team.metrics.factoriesBuilt,1);
  assert.equal(team.economy.factorySpent,450);
  assert.equal(team.economy.reinforcements,team.metrics.production);
  assert.equal(team.economy.remaining,team.stats['剩余资金']);
  assert.equal(team.events.stopped,0);
  assert.match(await download('html'),/兵工厂投产/);
  assert.deepEqual(errors,[]);
  console.log('Factory online, exact costs, HUD and both reports verified');
}finally{await browser.close()}
