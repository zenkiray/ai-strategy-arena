import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1505,height:724}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(process.env.ARENA_URL||new URL('../index.html?lang=zh',import.meta.url).href);
  await p.click('#seed');
  await p.fill('#number','5083');
  await p.fill('#behaviorSeed','0');
  await p.click('#apply');
  await p.click('#start');
  for(const [i,label] of ['侦察迂回','三线布防'].entries()){
    await p.click('#write'+i);
    await p.selectOption('#templates',{label});
    await p.click('#storeCode');
  }
  await p.click('#launch');
  await p.mouse.move(750,687);
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:02');
  for(const i of [0,1]){
    await p.selectOption('#perspective',String(i));
    await p.waitForFunction(j=>document.querySelector('#score'+j).textContent==='?',1-i);
    assert.match(await p.innerText('#info'+i),/侦察兵/);
    assert.match(await p.innerText('#info'+(1-i)),/已发现/);
    assert(await p.locator('.order-panel.p'+(1-i)).isHidden());
    assert(await p.locator('.order-panel.p'+i).isVisible());
  }
  await p.selectOption('#perspective','0');
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:07');
  if(process.env.ARENA_SCREENSHOT)await p.screenshot({path:process.env.ARENA_SCREENSHOT});
  await p.selectOption('#perspective','-1');
  await p.waitForFunction(()=>document.querySelector('#score1').textContent!=='?');
  assert.deepEqual(errors,[]);
  console.log('Scout template, both fog views, protected HUD and public view verified');
}finally{await browser.close()}
