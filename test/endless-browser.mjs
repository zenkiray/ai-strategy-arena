import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser=await chromium.launch();
try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(new URL('../index.html',import.meta.url).href);
  const seed=()=>p.innerText('#seed'),first=await seed();
  assert.equal(await p.innerText('#clock'),'00:00');
  await p.click('#utility');
  const chosen=await seed();
  assert.notEqual(first,chosen);
  await p.click('#start');
  const source='function decide(c){if(c.phase==="SETUP")return [{action:"muster",type:"GUNNER",lane:"MID",count:1}];if(c.phase==="START")return [{action:"holdPosition",type:"ALL"},{action:"setFireMode",type:"ALL",mode:"HOLD"},{action:"at",name:"late",seconds:121}];for(const e of c.events)if(e.kind==="timer.fired")return [{action:"note",text:"passed 120"}];return []}';
  for(const i of [0,1]){
    await p.setInputFiles('#modal input[data-player="'+i+'"]',{name:'idle'+i+'.js',mimeType:'text/javascript',buffer:Buffer.from(source)});
    await p.waitForSelector('.p'+i+' .filedesc .valid');
  }
  await p.click('#launch');
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='02:02',null,{timeout:180000});
  assert.match(await p.innerText('#stateLabel'),/对战中/);
  await p.click('#utility');await p.click('#stopReport');
  assert.match(await p.innerText('#modal'),/本局未决/);
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#json')]);
  const report=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.match(JSON.stringify(report),/passed 120/);
  assert.equal(report.winner,'未决');
  await p.click('#replay');
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:01');
  for(const sec of [121,2,118]){
    await p.locator('#progress').evaluate((el,t)=>{el.value=String(t);el.dispatchEvent(new Event('input'));},Math.round(sec*report.ticks/report.durationSeconds));
    await p.waitForFunction(t=>document.querySelector('#clock').textContent===t,'0'+Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'));
  }
  await p.click('#utility');await p.click('#again');
  assert.notEqual(await seed(),chosen);
  assert.deepEqual(errors,[]);
  console.log('Long match, timer, report and replay OK');
}finally{await browser.close();}
