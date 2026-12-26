// PLAYWRIGHT_PATH=$HOME/ai_project/auto_browser/node_modules/playwright-core node test/sound-browser.mjs
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
// Mute the browser process, never the user's system. Keep native Web Audio intact.
const browser=await chromium.launch({headless:true,args:['--mute-audio']});
try {
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  p.setDefaultTimeout(12000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    const counts=window.audioProbe={decoded:0,starts:0,valid:0};
    const buffers=new WeakSet();
    function mark(buffer) {
      if(!buffer?.length || !buffer.duration || buffers.has(buffer))return;
      for(let i=0;i<buffer.numberOfChannels;i++) {
        if(buffer.getChannelData(i).some(v=>Number.isFinite(v) && Math.abs(v)>1e-6)) {
          buffers.add(buffer);counts.decoded++;return;
        }
      }
    }
    // Observe both callback and Promise forms, before the app consumes a buffer.
    const decode=BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData=function(...args) {
      const success=args[1];
      if(typeof success==='function')args[1]=b=>{mark(b);success(b);};
      const pending=decode.apply(this,args);
      pending?.then(mark,()=>{});
      return pending;
    };
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args) {
      const result=start.apply(this,args);
      counts.starts++;
      if(this.context.state==='running' && buffers.has(this.buffer))counts.valid++;
      return result;
    };
  });

  await p.goto(new URL('../index.html',import.meta.url).href);
  await p.click('#seed');await p.fill('#number','0729');await p.click('#apply');
  const toggle=p.locator('#audioControls #sound'), volume=p.locator('#audioControls #volume');
  const pressed=()=>toggle.getAttribute('aria-pressed');
  const counts=()=>p.evaluate(()=>({...window.audioProbe}));
  const state=()=>p.innerText('#stateLabel');
  async function setSound(enabled) {
    if(await pressed()!==String(enabled))await toggle.click();
    assert.equal(await pressed(),String(enabled));
  }
  async function expectSource(label) {
    // A sound caused by the preceding button click does not satisfy this check.
    const before=await counts();
    try {
      await p.waitForFunction(n=>window.audioProbe.valid>n,before.valid);
    } catch {
      assert.fail(label+' expected a new nonempty decoded source on a running AudioContext. '+
        JSON.stringify({before,after:await counts(),state:await state(),errors}));
    }
  }


  // Check user-facing persistence across real reloads, independent of storage keys.
  await setSound(true);
  await toggle.hover();
  await volume.waitFor({state:'visible'});
  const level=await volume.inputValue()==='40'?'70':'40';
  await volume.fill(level);
  await p.reload();
  assert.equal(await pressed(),'true');
  await p.mouse.move(0,0);
  await toggle.focus();
  await volume.waitFor({state:'visible'});
  assert.equal(await volume.inputValue(),level);
  await setSound(false);
  await p.reload();
  assert.equal(await pressed(),'false');
  await setSound(true);
  assert.equal(await volume.inputValue(),level);

  const strategies={
    rts:'function decide(context){return context.phase==="START"?[{action:"attack",type:"ALL",target:"BASE"}]:[]}'
  };
  for(const [id,source] of Object.entries(strategies)) {
    await p.reload();
    assert.equal(await pressed(),'true');
    assert.equal(await volume.inputValue(),level);
    await p.click('#start');
    for(const i of [0,1]) {
      await p.setInputFiles('#modal input[data-player="'+i+'"]',{
        name:id+'-'+i+'.js',mimeType:'text/javascript',buffer:Buffer.from(source)
      });
      await p.waitForSelector('.p'+i+' .filedesc .valid');
    }
    await p.click('#launch');
    await p.waitForFunction(()=>document.querySelector('#stateLabel').textContent.includes('对战中'));
    await expectSource(id+' live');

    await p.click('#start');
    assert.match(await state(),/暂停/);
    const paused=await counts(), clock=await p.innerText('#clock');
    await p.waitForTimeout(1800);
    assert.equal(await p.innerText('#clock'),clock);
    assert.equal((await counts()).starts,paused.starts,id+' produced audio while paused');
    await p.click('#start');
    await expectSource(id+' resumed');

    await setSound(false);
    const muted=await counts();
    // Let at least three game seconds elapse so the mute check spans several shots.
    await p.waitForFunction(initial=>{
      const seconds=t=>t.split(':').reduce((a,b)=>a*60+Number(b),0);
      return seconds(document.querySelector('#clock').textContent)-seconds(initial)>=4;
    },await p.innerText('#clock'));
    assert.match(await state(),/对战中/);
    assert.equal((await counts()).starts,muted.starts,id+' produced audio while muted');
    await setSound(true);
    await expectSource(id+' unmuted');


    await p.click('#utility');await p.click('#stopReport');
    await p.waitForSelector('#replay',{timeout:160000});
    await p.click('#replay');

    await expectSource(id+' replay');
    const progress=p.locator('#progress');
    const beforeSeek=await progress.evaluate(el=>{
      const starts=window.audioProbe.starts;
      el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));
      return starts;
    });
    assert.match(await state(),/暂停/);
    const {x,y,width,height}=await progress.boundingBox();
    await p.mouse.move(x+6,y+height/2);
    await p.mouse.down();
    await p.mouse.move(x+width*.45,y+height/2,{steps:24});
    assert.ok(Number(await progress.inputValue())>0,'drag must change the replay position');
    await p.mouse.move(x+2,y+height/2,{steps:24});
    await p.mouse.up();
    await p.waitForTimeout(450);
    assert.match(await state(),/暂停/);
    assert.equal((await counts()).starts,beforeSeek,id+' produced audio while seeking');
    await p.click('#start');
    await expectSource(id+' resumed replay');
    console.log(id,await counts());
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
