// Check an old size declaration against a formula-based script in the same room.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({args:['--mute-audio']});
try{
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(15000);
  await p.addInitScript(()=>{
    window.shots=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      const ms=Math.round(this.buffer.duration*1000);
      if([240,265,370].includes(ms))window.shots.push(ms);
      return start.apply(this,args);
    };
  });
  await p.goto(process.env.ARENA_URL||new URL('../index.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0729');await p.fill('#behaviorSeed','0');await p.click('#apply');
  await p.click('#start');
  const source=`
    function decide(c){
      if(c.phase==="SETUP")return [{action:"muster",type:"GUNNER",lane:"TOP",count:c.rules.unitLimit-10}];
      if(c.phase==="START")return [{action:"produce",type:"ENGINEER",lane:"MID"},{action:"after",name:"second",seconds:0.2},{action:"after",name:"cancel",seconds:0.4}];
      const out=[];
      for(const e of c.events){
        if(e.kind==="timer.fired" && e.data.name==="second")out.push({action:"produce",type:"SUPPLY",lane:"MID"});
        if(e.kind==="timer.fired" && e.data.name==="cancel"){
          out.push({action:"cancelProduction",orderId:c.economy.queue[1].id});
          out.push({action:"produce",type:"GUNNER",lane:"BOTTOM"});
        }
        if(e.kind==="factory.completed"&&e.data.type==="ENGINEER")out.push({action:"rebuild",unitId:e.data.id,towerId:"AUTO"});
        if(e.kind==="factory.cancelled")out.push({action:"note",text:"refund "+e.data.refund});
      }
      return out;
    }`;
  await p.setInputFiles('.upload.p0 input[type=file]',{name:'factory.js',mimeType:'text/javascript',buffer:Buffer.from(source)});
  await p.waitForSelector('.p0 .planInfo');
  await p.click('#write1');await p.selectOption('#templates',{label:'工事防卫'});await p.click('#storeCode');
  const ids=()=>Promise.all([0,1].map(i=>p.inputValue('#pick'+i)));
  const picks=await ids();
  for(const size of [200,120,200]){
    await p.selectOption('#sizeMode',String(size));
    assert.deepEqual(await ids(),picks);
    assert.ok((await p.innerText('.p0 .planInfo')).includes((size-10)+' / '+size));
    assert.match(await p.innerText('.p1 .planInfo'),size===200?/工兵 6/:/工兵 4/);
  }
  await p.reload();await p.click('#start');
  assert.equal(await p.inputValue('#sizeMode'),'200');
  assert.deepEqual(await ids(),picks);
  await p.click('#launch');
  await p.waitForFunction(()=>document.querySelector('#info0').dataset.factory?.includes('工兵'));
  assert.match(await p.getAttribute('#info0','data-factory'),/资金 \d+ \(\+\d+\/s\)/);
  await p.waitForFunction(()=>new Set(window.shots).size===3);
  await p.waitForFunction(()=>document.querySelector('#clock').textContent>='00:06');
  const shots=await p.evaluate(()=>window.shots);
  assert.ok(shots.every((x,i)=>!i||x!==shots[i-1]));
  await p.click('#utility');await p.click('#stopReport');
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#json')]);
  const r=JSON.parse(await readFile(await file.path(),'utf8')),team=r.teams[0];
  assert.equal(r.rule.limit,200);
  assert.equal(team.events.counts['factory.completed'],2);
  assert.equal(team.events.counts['factory.cancelled'],1);
  assert.equal(team.stats['退还资金'],16);
  assert.equal(team.economy.reinforcements,35);
  assert.equal(team.events.stopped,0);
  assert.deepEqual(errors,[]);
  console.log('Roster switching, settings persistence, mixed orders, refunds, three distinct gunshot samples and report verified',shots.length);
}finally{await browser.close()}
