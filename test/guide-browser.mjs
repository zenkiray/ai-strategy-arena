// Exercise the published instructions with real downloads and the normal upload gate.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const output=await mkdtemp(join(tmpdir(),'arena-guide-'));
const browser=await chromium.launch();
console.log(output);
try {
  const p=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(5000);
  const shot=name=>p.screenshot({path:join(output,name+'.png')});
  const guide=await readFile(new URL('../STRATEGY.md',import.meta.url),'utf8');
  await p.goto(new URL('../src/page.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0729');await p.click('#apply');
  await p.waitForURL('**/index.html');
  // Capture the exact payload without touching the user's system clipboard.
  await p.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if(window.denyClipboard)throw new Error('clipboard unavailable');
      window.copied=text;
    }}});
    const exec=document.execCommand.bind(document);
    document.execCommand=(cmd,...args)=>cmd==='copy'?false:exec(cmd,...args);
  });
  async function exportAPI(id,seed) {
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#exportForAI')]);
    assert.equal(dl.suggestedFilename(),'ai-strategy-arena-'+id+'-'+seed+'-api.md');
    const file=join(output,dl.suggestedFilename());
    await dl.saveAs(file);
    return readFile(file,'utf8');
  }
  for(const id of ['rts']){
    await p.click('#help');
    const brief=await exportAPI(id,'0729');
    assert.equal(brief,await readFile(new URL('../examples/ai-strategy-arena-'+id+'-0729-api.md',import.meta.url),'utf8'));
    await p.click('#copyForAI');
    assert.equal(await p.evaluate(()=>window.copied),brief);
    assert.match(await p.innerText('#copyForAI'),/已复制/);
    assert(brief.includes(id==='rts'?'deployReady':'canBounce'));
    assert(!brief.includes(id==='rts'?'canBounce':'muster'));
    const sample=await p.innerText('#guideContent pre');
    assert(guide.includes(sample) && brief.includes(sample));
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#downloadSample')]);
    const script=join(output,dl.suggestedFilename());
    await dl.saveAs(script);
    assert.equal((await readFile(script,'utf8')).trim(),sample.trim());
    await shot(id);
    await p.click('[data-page="1"]');
    assert((await p.innerText('#guideContent')).includes(id==='rts'?'enemyNearBase':'canBounce'));
    await shot(id+'-ref');
    await p.click('[data-page="4"]');
    assert.match(await p.innerText('#guideContent'),/onGroupAmmoLow/);
    await shot('events');
    await p.click('[data-page="2"]');
    assert.match(await p.innerText('#guideContent'),/JavaScript/);
    await p.click('[data-page="3"]');
    assert.match(await p.innerText('#guideContent'),/Library/);
    await p.click('#ok');
    const upload=i=>p.setInputFiles('#modal input[data-player="'+i+'"]',
      i?script:{name:'private.js',mimeType:'text/plain',buffer:Buffer.from('// private marker\n'+sample)});
    await upload(0);await p.waitForSelector('.p0 .filedesc .valid');
    assert(await p.isDisabled('#launch'));
    await p.click('#write0');
    const draft=sample+'\n// unsaved marker';
    await p.fill('#editorBox textarea',draft);
    await p.evaluate(()=>window.denyClipboard=true);
    await p.click('#copyForAI');
    assert.deepEqual(await p.locator('#briefText').evaluate(e=>[e.value,e.selectionStart,e.selectionEnd]),[brief,0,brief.length]);
    assert.equal(await exportAPI(id,'0729'),brief);
    assert.equal(await p.inputValue('#editorBox textarea'),draft);
    await p.evaluate(()=>window.denyClipboard=false);
    await p.click('#back');
    await p.click('#lobbyGuide');await p.click('#ok');
    assert(await p.isVisible('.p0 .filedesc .valid'));
    await upload(1);await p.waitForSelector('.p1 .filedesc .valid');
    await shot(id+'-lobby');
    await p.click('#launch');
    await p.getByText('暂停对战').waitFor();
    await p.keyboard.press('Space');
    console.log(id,'starter match OK');
  }
  await p.click('#utility');await p.click('#reset');await p.click('#close');
  await p.click('#seed');await p.fill('#number','0004');await p.click('#apply');
  await p.click('#help');
  const changed=await exportAPI('rts','0004');
  assert.match(changed,/Match 0004 · Elimination · Boosted income/);
  assert.match(changed,/Earn 11 credits per second/);
  await p.click('#copyForAI');
  assert.equal(await p.evaluate(()=>window.copied),changed);
  await p.click('#close');
  for(const [width,height] of [[1440,850],[1251,740],[1121,700],[961,650],[844,390],[720,410],[568,320],[390,844],[360,780],[320,568]]){
    await p.setViewportSize({width,height});
    const dims=await p.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      return [Math.round(box('aside').left-box('header').right),Math.round(box('aside').left-box('.score-strip').right),box('aside').bottom<=box('.score-strip').top];
    });
    console.log(width,dims);
    assert(dims[0]>=0 && (dims[1]>=0 || dims[2]));
    await shot('screen'+width);
    await p.click('#help');
    await shot('guide'+width);
    for(const num of [0,1,2,3,4]){
      await p.click('[data-page="'+num+'"]');
      assert(await p.locator('#dialogBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await p.click('#close');
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
