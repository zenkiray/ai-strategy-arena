import {createRequire} from 'node:module';
import {copyFile,mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const dir=await mkdtemp(join(tmpdir(),'arena-variation-'));
const file=join(dir,'index.html');
await copyFile(new URL('../index.html',import.meta.url),file);
console.log(dir);
const browser=await chromium.launch();
try{
  const p=await browser.newPage({offline:true,viewport:{width:1440,height:850}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const shot=name=>p.screenshot({path:join(dir,name+'.png')});
  const download=async id=>{
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click(id)]);
    return JSON.parse(await readFile(await dl.path(),'utf8'));
  };
  await p.goto(pathToFileURL(file).href);
  await p.click('#seed');await p.fill('#number','0729');
  assert.equal(await p.inputValue('#behaviorSeed'),'');
  await p.fill('#behaviorSeed','xyz');assert(await p.isDisabled('#apply'));
  await p.click('#autoBehavior');await shot('settings');
  await p.click('#apply');await p.click('#start');
  async function select(i,j){
    await p.click('#write'+i);await p.selectOption('#templates',String(j));await p.click('#storeCode');
  }
  await select(0,4);await select(1,4);
  async function startStop(){
    await p.click('#launch');
    await p.waitForFunction(()=>document.querySelector('#clock').textContent==='00:01');
    await p.click('#utility');await p.click('#stopReport');
    const r=await download('#json');
    assert.equal(r.seed,729);assert(r.behaviorSeed>0);
    assert.equal(r.teams[0].version,r.teams[1].version);
    assert((await p.innerText('#dialogBody')).includes('行为种子 '+r.behaviorSeed));
    return r.behaviorSeed;
  }
  const first=await startStop();await shot('result');
  await p.click('#rematch');
  const second=await startStop();assert.notEqual(first,second);
  await p.click('#replay');await p.click('#seed');
  assert.equal(await p.inputValue('#behaviorSeed'),String(second));
  await p.click('#apply');await p.click('#utility');await p.click('#rematch');
  await p.click('#close');await p.click('#seed');await p.fill('#behaviorSeed','123456');
  await p.setViewportSize({width:390,height:844});await shot('mobile');
  assert(await p.locator('#behaviorSeed').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await p.setViewportSize({width:1440,height:850});await p.click('#apply');await p.click('#start');
  assert.equal(await startStop(),123456);
  await p.click('#rematch');await select(1,6);
  await p.click('#benchmark');await p.waitForSelector('#batchSave',{timeout:65000});
  const data=await download('#batchSave');
  for(let i=0;i<6;i+=2){
    const [a,b]=data.results.slice(i);
    assert.equal(a.seed,b.seed);assert.notEqual(a.blue,b.blue);
    assert.equal(a.behaviorSeed,123456);assert.equal(a.behaviorSeed,b.behaviorSeed);
  }
  assert.deepEqual(errors,[]);
  console.log('Same strategy rematch, fixed seed, replay, paired evaluation OK',first,second);
}finally{await browser.close()}
