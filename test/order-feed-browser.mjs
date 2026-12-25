import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1505,height:724}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(process.env.ARENA_URL||new URL('../index.html',import.meta.url).href);
  const rows=i=>p.locator('.order-panel.p'+i+' li');
  const newest=i=>rows(i).first().innerText();
  for(const i of [0,1]){
    const box=await p.locator('.order-panel.p'+i).boundingBox();
    assert.ok(box.y>160&&box.y+box.height<540);
    assert.ok(i?box.x>1300:box.x+box.width<190);
    assert.ok(await rows(i).count()>0);
  }
  await p.click('#start');
  for(const i of [0,1]){
    const code='muster(GUNNER,MID,1);function onMatchStarted(){holdPosition(ALL);for(let j=0;j<24;j++)note("Team'+i+'-"+j);every("Check",1)}function onTimerFired(){note("<b>Check</b> "+time)}';
    await p.setInputFiles('.upload.p'+i+' input[type=file]',{name:'team'+i+'.js',mimeType:'text/javascript',buffer:Buffer.from(code)});
    await p.waitForSelector('.upload.p'+i+' .valid');
  }
  await p.click('#launch');
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:02');
  await p.click('#start');
  for(const i of [0,1]){
    assert.equal(await rows(i).count(),20);
    assert.match(await newest(i),/00:00:02.*<b>Check<\/b> 2/s);
    assert.ok((await rows(i).last().innerText()).includes('Team'+i+'-6'));
  }
  await p.selectOption('#perspective','1');
  assert.equal(await rows(0).count(),0);
  assert.equal(await rows(1).count(),20);
  await p.selectOption('#perspective','-1');
  await p.click('#language');
  assert.equal(await p.locator('.order-panel.p0 .order-heading b').innerText(),'HQ orders');
  await p.click('#language');
  await p.click('#utility');await p.click('#stopReport');await p.click('#replay');
  const seek=t=>p.locator('#progress').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('input'));},t);
  await seek(1);assert.match(await newest(0),/00:00:00.*Team0-23/s);
  await seek(31);assert.match(await newest(0),/00:00:01.*Check/s);
  await seek(0);assert.equal(await rows(0).count(),0);
  await seek(61);assert.match(await newest(0),/00:00:02.*Check/s);
  assert.deepEqual(errors,[]);
  console.log('Both order panels, cap, chronology, privacy, language, pause and replay OK');
}finally{await browser.close()}
