// Optional browser check of live 120 vs 120 playback, camera gestures and the exported economy.
import {battlePoint} from './battle-point.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile,mkdtemp} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const output=await mkdtemp(join(tmpdir(),'arena-large-'));
const browser=await chromium.launch();
console.log('Browser artifacts',output);
try{
  const p=await browser.newPage({viewport:{width:1440,height:850},hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  // Count actual battle re-paints, not idle browser animation callbacks.
  await p.addInitScript(()=>{
    const clear=CanvasRenderingContext2D.prototype.clearRect;
    window.samples=[];
    CanvasRenderingContext2D.prototype.clearRect=function(...args) {
      if(this.canvas.id==='battle' && window.measure){
        const count=i=>Number(document.getElementById('info'+i).textContent.match(/\d+/)[0]);
        window.samples.push([performance.now(),count(0),count(1)]);
      }
      return clear.apply(this,args);
    };
  });
  const shot=name=>p.screenshot({path:join(output,name+'.png')});
  const zoom=async()=>parseInt(await p.innerText('#zoomReset'));
  await p.goto(new URL('../index.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0729');await p.fill('#behaviorSeed','0');await p.click('#apply');
  assert(await p.isVisible('#camera'));
  const script=fileURLToPath(new URL('../examples/rts-vector.js',import.meta.url));
  const upload=(i,f)=>p.setInputFiles('#modal input[data-player="'+i+'"]',f);
  await p.click('#start');await p.click('#write0');
  const check=await p.locator('#check').boundingBox();
  const body=await p.locator('#dialogBody').boundingBox();
  assert(check.y >= body.y && check.y+check.height<=body.y+body.height+1);
  await shot('editor');await p.click('#back');
  await upload(0,{name:'large.js',mimeType:'text/plain',buffer:Buffer.from('function decide(context){return context.phase==="SETUP"?[{action:"muster",type:"SUPPLY",lane:"TOP",count:110}]:[]}')});
  await p.waitForSelector('.p0 .planInfo');
  assert.match(await p.innerText('.p0 .planInfo'),/按比例调整.*93 \/ 120.*1488/);
  await upload(0,{name:'invalid.js',mimeType:'text/plain',buffer:Buffer.from('function decide(context){return context.phase==="SETUP"?[{action:"muster",type:"SUPPLY",lane:"TOP",count:201}]:[]}')});
  await p.waitForSelector('.upload .error');assert.match(await p.innerText('.upload .error'),/INVALID_ROSTER/);
  await upload(0,script);
  await p.waitForSelector('.p0 .planInfo');assert.match(await p.innerText('.p0 .planInfo'),/1401/);
  assert(await p.isDisabled('#launch'));
  await upload(1,fileURLToPath(new URL('../examples/rts-ember.js',import.meta.url)));await p.waitForSelector('.p1 .planInfo');
  await shot('budget');
  const begin=Date.now();
  await p.click('#launch');
  await p.waitForSelector('dialog[open]',{state:'hidden'});
  console.log('start ms',Date.now()-begin);
  for (const side of [0,1]) assert.match(await p.innerText('#info'+side),/120\/120/);
  await p.waitForTimeout(3200);
  await p.evaluate(()=>window.measure=true);
  await p.waitForTimeout(3850);
  const samples=await p.evaluate(()=>{window.measure=false;return window.samples});
  const fps=(samples.length-1)*1000/(samples.at(-1)[0]-samples[0][0]);
  const floor=Math.min(...samples.map(([t,a,b])=>Math.min(a,b)));
  console.log('battle canvas draws/s',fps.toFixed(1),'minimum count per team',floor);
  assert(floor>=50 && samples.length>50);
  await shot('live');
  await p.keyboard.press('Space');
  const frozen=await p.innerText('#clock');
  await p.mouse.move(710,406);await p.mouse.wheel(0,-350);
  await p.waitForSelector('#overview');assert(await zoom()>100);
  await p.mouse.move(0,0);await p.waitForTimeout(150);await shot('zoom');
  const pose=()=>p.locator('#terrain').evaluate(el=>el.style.transform);
  const before=await pose();
  await p.mouse.move(680,370);await p.mouse.down();
  await p.mouse.move(820,180,{steps:10});await p.mouse.up();
  assert.notEqual(await pose(),before);
  const dragged=await pose();
  await p.click('#overview',{position:{x:18,y:55}});
  assert.notEqual(await pose(),dragged);
  for(let j=0;j<8 && await p.isEnabled('#zoomIn');j++)await p.click('#zoomIn');
  assert.equal(await zoom(),400);
  await p.click('#zoomOut');assert(await zoom()<400);
  await p.click('#zoomReset');assert.equal(await zoom(),100);
  await p.mouse.move(...await battlePoint(p,165,405));await p.waitForSelector('#unitTip');
  assert.match(await p.innerText('#unitTip'),/基地/);
  assert.equal(await p.innerText('#clock'),frozen);
  await p.keyboard.press('Space');
  assert.equal(await p.locator('#speed').count(),0);
  await p.waitForSelector('#json',{timeout:240000});
  for(const ext of ['json','html']) {
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#'+ext)]);
    await dl.saveAs(join(output,'ai-strategy-arena-rts-0729.'+ext));
  }
  const report=JSON.parse(await readFile(join(output,'ai-strategy-arena-rts-0729.json'),'utf8'));
  assert(report.both50Seconds>7);
  assert(report.teams.some(t=>t.stats['机枪塔命中']>0));
  assert(report.teams.every(t=>t.decisions.accepted>0&&t.decisions.rejected===0));
  const survivor=report.teams.find(t=>t.baseHP>0);
  assert.equal(report.teams.filter(t=>!t.baseHP).length,1);
  assert.equal(report.winner,survivor.name);
  for(const i of [0,1])assert.equal(await p.innerText('#score'+i),String(report.teams[i].baseHP));
  assert.match(await p.innerText('#dialogBody'),/基地被摧毁/);
  for(const team of report.teams){
    assert.equal(team.stats['开局兵力'],120);
    assert.equal(team.economy.remaining,team.stats['剩余资金']);
    assert.equal(team.economy.utilizationPct,Math.round(team.stats['总支出']*1000/team.economy.available)/10);
    assert((await p.innerText('#dialogBody')).includes(team.economy.utilizationPct.toFixed(1)+'%'));
    assert.equal(team.stats['峰值兵力'],120);
    assert.equal(team.stats['开局预算']+team.stats['新增收入'],team.stats['总支出']+team.stats['剩余资金']);
    assert.equal(team.forces.filter(u=>u.initial).length,3);
    assert(team.forces.filter(u=>u.initial&&u.type!=='SCOUT').every(u=>u.shots>0 && u.directDamage>0));
    assert(team.metrics.supplies>0 && team.metrics.depotLoads>0);
    assert.deepEqual(team.forces.map(u=>u.type),['GUNNER','SUPPLY','SCOUT','ENGINEER']);
  }
  console.log('both teams >=50, seconds', report.both50Seconds,'events',report.timeline.length);
  await p.click('#replay');await p.click('#zoomIn');
  await p.locator('#progress').evaluate(el=>{el.value=320;el.dispatchEvent(new Event('input'));});
  assert(await zoom()>100);
  await p.click('#zoomReset');
  await p.setViewportSize({width:390,height:844});
  await p.waitForTimeout(150);
  const session=await p.context().newCDPSession(p);
  const pinch=(type,d)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:d?[{x:195-d,y:390,id:1},{x:195+d,y:390,id:2}]:[]});
  await pinch('touchStart',35);
  for(let r=40;r<140;r+=15)await pinch('touchMove',r);
  await pinch('touchEnd',0);
  assert(await zoom()>200);
  await shot('mobile');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
