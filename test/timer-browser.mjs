// A preflight hint must survive upload, stay non-blocking, and point to
// the same line as the live alert and the two downloaded reports.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1366,height:850}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(10000);
  await p.goto(process.env.ARENA_URL||new URL('../index.html',import.meta.url).href);
  await p.click('#start');await p.click('#write0');
  const code=`function decide(c){
  if(c.phase==="SETUP")return [{action:"muster",type:"GUNNER",lane:"MID",count:1}];
  if(c.phase==="START")return [{action:"holdPosition",type:"ALL"},{action:"after",name:"开工<em>",seconds:0.2},{action:"every",name:"巡视",seconds:1}];
  for(const e of c.events)if(e.kind==="timer.fired"&&e.data.name==="开工<em>"){
    return [{action:"after",name:"开工<em>",seconds:0.2,eventId:e.id}];
  }
  return [];
}`;
  await p.fill('#editorBox textarea',code);
  await p.waitForSelector('#check.timerHint');
  assert.match(await p.innerText('#check'),/L5.*开工<em>.*every.*factory\.ready/);
  assert.ok(await p.isEnabled('#storeCode'));
  await p.click('#back');
  for(const [i,source] of [code,'function decide(c){return []}'].entries()){
    await p.setInputFiles('.upload.p'+i+' input[type=file]',{name:i+'.js',mimeType:'text/javascript',buffer:Buffer.from(source)});
  }
  assert.match(await p.innerText('.upload.p0 .timerHint'),/L5.*开工<em>/);
  assert.equal(await p.locator('.upload .timerHint em, .upload.p1 .timerHint').count(),0);
  await p.click('#launch');
  await p.waitForFunction(()=>document.querySelector('#notice').textContent.includes('开工'));
  assert.match(await p.innerText('#notice'),/L5.*after.*开工.*12/);
  await p.click('#utility');await p.click('#stopReport');
  assert.match(await p.innerText('#dialogBody'),/L5.*开工/);
  async function download(id){
    const [file]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
    return readFile(await file.path(),'utf8');
  }
  const stop=JSON.parse(await download('json')).teams[0].events.decisions.find(e=>e.stopped);
  assert.deepEqual([stop.api,stop.task,stop.line,stop.depth],['after','开工<em>',5,12]);
  const html=await download('html');
  assert.match(html,/L5.*开工&lt;em&gt;/);
  assert.doesNotMatch(html,/开工<em>/);
  assert.deepEqual(errors,[]);
  console.log('Timer preflight, match notification, result and both exports verified');
}finally{await browser.close()}
