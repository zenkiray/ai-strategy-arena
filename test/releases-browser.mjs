import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const releases=require('../src/releases.json');
const browser=await chromium.launch();
try {
  const p=await browser.newPage();
  p.setDefaultTimeout(5000);
  await p.goto(process.env.ARENA_URL||new URL('../index.html',import.meta.url).href);
  // Seed 0732 selects the longest English modifier, Boosted income.
  await p.click('#seed');
  await p.fill('#number','0732');
  await p.click('#apply');
  for(const lang of ['zh','en']){
    if(!((await p.locator('html').getAttribute('lang')).startsWith(lang)))await p.click('#language');
    if(lang==='en')assert.match(await p.innerText('#rules'),/Boosted income/);
    assert.equal(await p.innerText('#gameVersion'),'v'+releases[0].version);
    for(const [width,height] of [[1440,900],[1321,800],[1161,800],[1024,768],[901,755],[844,390],[568,320],[480,320],[390,844],[320,568]]){
      await p.setViewportSize({width,height});
      await p.waitForFunction(w=>window.innerWidth===w,width);
      const hit=await p.locator('#gameVersion').evaluate(el=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return [x+5,x+width-5].flatMap(a=>[y+4,y+height-4].map(b=>document.elementFromPoint(a,b)?.id));
      });
      assert.deepEqual(hit,Array(4).fill('gameVersion'),lang+' version button obscured at '+width);
      await p.click('#gameVersion');
      assert.equal(await p.innerText('#dialogTitle'),lang==='zh'?'更新日志':'Changelog');
      assert.deepEqual(await p.locator('#dialogBody li').allTextContents(),releases.flatMap(e=>e[lang]));
      assert.ok(await p.locator('#dialogBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await p.keyboard.press('Escape');
    }
  }
  console.log('Changelog and game version verified in both languages at 10 viewport sizes');
}finally{await browser.close()}
