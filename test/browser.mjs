// Optional full browser smoke test. Set PLAYWRIGHT_PATH to a local playwright installation.
import {battlePoint} from './battle-point.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const output=await mkdtemp(join(tmpdir(),'arena-'));
console.log('Browser artifacts',output);
const browser=await chromium.launch();
try {
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  const errors=[];
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  await p.goto(new URL('../index.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0729');await p.fill('#behaviorSeed','246802');await p.click('#apply');
  const shot=async name=>{await p.waitForTimeout(100);await p.screenshot({path:join(output,name+'.png')});};
  const save=async selector=>{
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);
    const file=join(output,dl.suggestedFilename());await dl.saveAs(file);return file;
  };
  const upload=(i,source)=>p.setInputFiles('#modal input[data-player="'+i+'"]',source);
  const file=(name,s)=>({name,mimeType:'text/plain',buffer:Buffer.from(s)});
  for(const id of ['rts']){
    await shot(id);
    if(id==='rts') {
      await p.mouse.move(...await battlePoint(p,165,405));
      await p.waitForSelector('#unitTip');
      assert((await p.innerText('#unitTip')).includes('基地'));
      await p.mouse.move(0,0);
    }
    await p.click('#utility');await p.click('#seed');
    await p.fill('#number','99999');
    await p.fill('#number','x');assert(await p.isDisabled('#apply'));
    await p.fill('#number','0729');await p.fill('#behaviorSeed','246802');await p.click('#apply');
    await p.click('#start');assert(await p.isDisabled('#launch'));
    await p.click('#write0');await p.fill('#editorBox textarea','window.alert()');
    assert(await p.isDisabled('#save'));
    await p.selectOption('#templates','0');
    assert(await p.isEnabled('#save'));
    const left=await save('#save');await p.click('#back');
    const right=await save('#example1');
    await upload(1,file('wrong.js','document.cookie;'));
    await p.waitForSelector('.upload .error');
    assert(await p.isDisabled('#launch'));
    await upload(1,right);
    await p.waitForSelector('.p1 .filedesc .valid');
    assert(await p.isDisabled('#launch'));
    await upload(0,file('old.js','function onMatchStarted(){}'));
    await p.waitForSelector('.upload.p0 .error');
    assert.match(await p.innerText('.upload.p0 .error'),/decide/);
    assert(await p.isDisabled('#launch'));
    await upload(0,left);await p.click('#launch');await p.waitForSelector('dialog[open]',{state:'hidden',timeout:20000});
    await p.waitForTimeout(600);
    await p.keyboard.press('Space');await p.waitForTimeout(100);
    const t=await p.innerText('#clock');await p.waitForTimeout(100);
    assert.equal(await p.innerText('#clock'),t);
    assert.equal(await p.locator('#speed').count(),0);
    await p.click('#start');
    await p.waitForTimeout(1600);await shot(id+'-live');
    const fps=await p.evaluate(async()=>{const start=performance.now();let n=0;while(performance.now()-start<1000){await new Promise(requestAnimationFrame);n++;}return n;});
    await p.waitForSelector('#html',{timeout:160000});await shot(id+'-result');
    const json=JSON.parse(await readFile(await save('#json'),'utf8')), html=await save('#html');
    assert.equal(json.game,id);
    assert.equal(json.seed,729);assert.equal(json.behaviorSeed,246802);
    assert(json.teams.every(t=>t.decisions.accepted>0 && t.events.counts['match.started']===1));
    assert(!json.baseCurve && !json.curve && json.teams.every(t=>!t.decisions.history));
    for(const side of ['blue','orange'])assert(json.timeline.some(r=>r.side===side && r.orders?.length));
    assert(json.timeline.some(r=>r.event==='baseDestroyed'));
    assert((await readFile(html,'utf8')).includes('事件决策链'));
    assert(json.timeline.length>10 && json.timeline.some(r=>r.orders?.some(o=>o.line>0)));
    console.log(id,json.winner,json.teams.map(s=>s.score),'timeline',json.timeline.length,'rAF/s',fps);
    const tab=await browser.newPage();
    await tab.goto('file://'+html);assert((await tab.innerText('main')).includes(json.winner));await tab.close();
    await p.click('#replay');await p.waitForTimeout(180);
    await p.locator('#progress').evaluate(el=>{el.value=Math.round(Number(el.max)/2);el.dispatchEvent(new Event('input'));});
    assert((await p.innerText('#stateLabel')).includes('暂停'));
    await shot(id+'-replay');
    await p.click('#utility');await p.click('#again');
    assert(await p.isEnabled('#launch'));await p.click('#close');
  }
  for(const [width,height] of [[1280,720],[844,390],[390,844],[1024,768]]){
    await p.setViewportSize({width,height});await shot('size'+width);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
