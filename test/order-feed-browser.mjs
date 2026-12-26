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
    const code='function decide(c){if(c.phase==="SETUP")return [{action:"muster",type:"GUNNER",lane:"MID",count:1}];const out=[];if(c.phase==="START"){out.push({action:"holdPosition",type:"ALL"});for(let j=0;j<24;j++)out.push({action:"note",text:"Team'+i+'-"+j});out.push({action:"every",name:"Check",seconds:1})}for(const e of c.events)if(e.kind==="timer.fired")out.push({action:"note",text:"<b>Check</b> "+c.time});return out}';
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
  // Measure rendered rows, not just the counter. A short scroll area used to
  // contain all 20 nodes while displaying only the first two and part of a third.
  await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.target.matches('.order-scroll ol')).map(a=>a.finished)));
  async function checkFit(width,height){
    await p.setViewportSize({width,height});
    await p.mouse.move(width/2,height/2);
    const compact=height>width||height<380;
    for(const i of [0,1]){
      const panel=p.locator('.order-panel.p'+i);
      if(compact)await panel.locator('summary').click();
      const fit=await panel.evaluate((el,i)=>{
        const rect=el.getBoundingClientRect(),list=el.querySelector('.order-scroll');
        const bounds=list.getBoundingClientRect(),card=document.querySelector('.snippet.p'+i).getBoundingClientRect();
        const rows=Array.from(list.querySelectorAll('li'),li=>li.getBoundingClientRect());
        return {
          inside:rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth,
          noScroll:list.scrollHeight<=list.clientHeight+1,
          clear:rect.bottom<=card.top,
          visible:rows.filter(row=>row.height>0&&row.top>=bounds.top-0.1&&row.bottom<=bounds.bottom+0.1&&
            el.contains(document.elementFromPoint(row.x+row.width/2,row.y+row.height/2))).length
        };
      },i);
      const label=width+'x'+height+' team '+i;
      assert.ok(fit.inside&&fit.noScroll,label+' '+JSON.stringify(fit));
      if(!compact)assert.ok(fit.clear,label);
      assert.equal(fit.visible,20,label);
      if(compact)await panel.locator('summary').click();
    }
  }
  for(const size of [[1505,724],[1440,850],[1280,720],[1920,1080],[844,390],[390,844],[568,320],[1280,720]])await checkFit(...size);
  await p.click('#zoomIn');await checkFit(1280,720);await p.click('#zoomReset');
  await p.selectOption('#perspective','1');
  assert.equal(await rows(0).count(),0);
  assert.equal(await rows(1).count(),20);
  await p.selectOption('#perspective','-1');
  await p.click('#language');
  assert.equal(await p.locator('.order-panel.p0 .order-heading b').innerText(),'HQ orders');
  await checkFit(1505,724);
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
