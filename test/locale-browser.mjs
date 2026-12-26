import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile,mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const dir=await mkdtemp(join(tmpdir(),'ai-arena-'));
console.log(dir);
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1440,height:850},offline:!process.env.ARENA_URL});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
  p.setDefaultTimeout(8000);
  const shot=name=>p.screenshot({path:join(dir,name+'.png')});
  const click=id=>p.click('#'+id);
  const download=async id=>{
    const [dl]=await Promise.all([p.waitForEvent('download'),click(id)]);
    return readFile(await dl.path(),'utf8');
  };
  const language=()=>p.locator('html').getAttribute('lang');
  await p.goto(process.env.ARENA_URL||new URL('../index.html',import.meta.url).href);
  await click('seed');await p.fill('#number','0729');await p.fill('#behaviorSeed','0');await click('apply');
  await shot('zh');
  await click('help');
  const zhAPI=await download('exportForAI');
  assert.doesNotMatch(zhAPI,/\p{Script=Han}/u);
  const zhExample=await download('downloadSample');
  for(const page of [1,2,4]){
    await p.click('[data-page="'+page+'"]');
    assert.doesNotMatch(await p.innerText('#guideContent'),/\p{Script=Han}/u);
  }
  await p.click('[data-page="5"]');
  const zhManual=await download('getManual');
  assert.match(zhManual,/游戏机制手册/);
  await click('close');
  await click('language');
  assert.equal(await language(),'en');
  assert.match(await p.innerText('#start'),/Set up/);
  await shot('en');
  await click('help');
  await p.click('[data-page="4"]');await p.fill('#eventSearch','supplydelivered');
  assert.match(await p.innerText('#eventResults'),/unit\.supplyDelivered/);
  await p.fill('#eventSearch','command.strategyFailed');
  assert.match(await p.innerText('#eventResults'),/command\.strategyFailed/);
  await p.fill('#eventSearch','');await shot('events-en');
  await p.click('[data-page="5"]');
  const manual=await download('getManual');
  assert.equal(manual,await readFile(new URL('../MECHANICS.en.md',import.meta.url),'utf8'));
  await shot('manual');
  const api=await download('exportForAI');
  assert.equal(api,zhAPI);
  await p.click('[data-page="0"]');
  assert.equal(await download('downloadSample'),zhExample);
  const expected=await readFile(new URL('../examples/ai-strategy-arena-rts-0729-api.en.md',import.meta.url),'utf8');
  if(api!==expected)console.log('API difference',api.split('\n').filter((v,i)=>v!==expected.split('\n')[i]).slice(0,3));
  assert.ok(api===expected);
  await click('ok');
  for(const i of [0,1]){
    const src=fileURLToPath(new URL('../examples/rts-'+(i?'ember':'engineer')+'.en.js',import.meta.url));
    await p.setInputFiles('.upload.p'+i+' input[type=file]',src);
    await p.waitForSelector('#clearPick'+i);
  }
  await shot('lobby-en');
  await p.fill('#team0','先锋');
  await click('launch');
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:01');
  await click('language');
  assert.equal(await language(),'zh-Hans');
  assert.equal(await p.innerText('#name0'),'先锋');
  assert.match(await p.innerText('#start'),/暂停/);
  await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:02');
  await click('language');
  await click('utility');await click('stopReport');
  assert.match(await p.innerText('#dialogBody'),/Budget utilization/);
  const r=JSON.parse(await download('json'));
  assert.equal(r.teams[0].forces.find(u=>u.type==='ENGINEER').initial,4);
  assert.equal(r.teams[0].economy.available,r.teams[0].economy.remaining+r.teams[0].economy.spent);
  assert.equal(r.apiVersion,7);
  assert.ok(r.teams.every(t=>t.events.counts['match.started']===1));
  assert.equal(r.teams[0].name,'先锋');
  const html=await download('html');
  assert.match(html,/Battle report/);
  assert.match(html,/Rebuild cost/);
  assert.match(html,/Post-opening utilization/);
  assert.ok(html.includes(r.teams[0].economy.utilizationPct.toFixed(1)+'%'));
  await shot('report');
  await p.reload();await p.waitForSelector('#language');
  assert.equal(await language(),'en');
  for(const [width,height] of [[1121,740],[960,680],[844,390],[568,320],[390,844],[320,568]]){
    await p.setViewportSize({width,height});
    const margin=await p.evaluate(()=>{
      const box=id=>document.querySelector(id).getBoundingClientRect();
      const a=box('#language'),b=box('.score-strip');
      return [box('aside').left-box('header').right,a.bottom<=b.top||a.right<=b.left];
    });
    await shot('screen'+width);console.log(width,margin);
    assert.ok(margin[0]>=0&&margin[1]);
    await click('help');await p.click('[data-page="4"]');
    assert.ok(await p.locator('#dialogBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await click('close');
  }
  assert.deepEqual(errors,[]);
  console.log('Locale, guide exports, live language switching, strategy upload and reports OK');
}finally{await browser.close()}
