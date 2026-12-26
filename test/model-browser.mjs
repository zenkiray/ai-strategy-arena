// OpenAI-compatible fixtures only. No external service or paid API required.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const html=await readFile(new URL('../index.html',import.meta.url));
const requests=[],errors=[];
const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.end(html);return;}
  if(req.url.startsWith('/deny/')){res.writeHead(403).end();return;}
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
  if(req.method==='OPTIONS'){res.end();return;}
  if(req.method!=='POST'){res.writeHead(404).end();return;}
  let text='';
  for await(const data of req)text+=data;
  const {model,messages,stream,...extra}=JSON.parse(text);
  const c=messages.length>1?JSON.parse(messages.at(-1).content.split('\n').at(-1)):null;
  requests.push({path:req.url,auth:req.headers.authorization,model,messages,c,stream,extra});
  let list=[{action:'note',text:'OK'}];
  if(c?.phase==='SETUP'){
    if(c.side===1)await new Promise(resolve=>setTimeout(resolve,3000));
    list=[{action:'muster',type:'GUNNER',lane:'MID',count:12}];
  }else if(c){
    if(c.side===1&&req.headers.authorization!=='Bearer corrected'){res.writeHead(401).end();return;}
    list=[{action:'attack',type:'GUNNER',target:'MID'},{action:'note',text:'reinforce MID'}];
    if(c.phase==='START')list.push({action:'setProductionPlan',planId:'p',cycle:[{type:'GUNNER',lane:'MID',count:1}],reserve:0,maxCount:5,duration:10});
  }
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(list)}}],usage:{prompt_tokens:110,completion_tokens:10,total_tokens:120}}));
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  p.on('pageerror',e=>{errors.push(e.message);console.error(e);});
  p.setDefaultTimeout(9000);
  const click=id=>p.click('#'+id),fill=(id,text)=>p.fill('#'+id,text);
  const wait=(id,text)=>p.locator('#'+id).filter({hasText:text}).waitFor();
  const game=new URL('../index.html?lang=zh',import.meta.url).href;
  await p.goto(game);await click('start');
  for(const i of [0,1]){
    await click('modelMode'+i);
    await fill('url'+i,url+'/'+i+'/v1'+(i?'/chat/completions':''));
    await fill('model'+i,'commander-'+i);
    await fill('key'+i,'private-'+i);
    if(!i)await fill('prompt0','优先中路');
  }
  await fill('url0',url+'/deny');await click('test0');await wait('connection0','跨域');
  await fill('url0',url+'/0/v1');await fill('key0','private-0');
  await p.selectOption('#thinkingMode0','deepseek');
  await p.selectOption('#thinkingMode1','qwen');
  await click('editExtra0');await fill('extra0','{"model":"blocked"}');
  assert.ok(await p.isDisabled('#launch'));assert.ok(await p.isDisabled('#deploy0'));
  await fill('extra0','{');assert.ok(await p.isDisabled('#test0'));
  await fill('extra0','{"temperature":0.3,"stop":["END_OF_REPLY"]}');
  await fill('modelInterval','1');
  await p.reload();await click('start');
  assert.equal(await p.inputValue('#modelInterval'),'1');
  assert.equal(requests.length,0);
  assert.equal(await p.inputValue('#thinkingMode0'),'deepseek');
  assert.equal(await p.inputValue('#thinkingMode1'),'qwen');
  assert.equal(JSON.parse(await p.inputValue('#extra0')).temperature,0.3);
  await click('test0');await wait('connection0','120 tokens');
  await click('deploy0');await wait('connection0','12/120');
  await click('deploy1');await click('launch');
  await wait('lines1','鉴权失败');
  await click('view1');await fill('newKey','corrected');await click('retryKey');
  await wait('lines1',/[1-9]\d* \+ \? tokens/);
  await p.waitForFunction(()=>document.querySelector('#clock').textContent>='00:04');
  assert.ok(requests.some(r=>r.c?.side===1&&r.c.phase==='START'&&r.c.units.rows.length===120));
  assert.ok(requests.some(r=>r.c?.side===0&&r.c.phase==='START'&&r.c.units.rows.length===12));
  assert.ok(requests.some(r=>r.c?.economy.productionPlan?.queued===5));
  for(const r of requests){
    const i=Number(r.model.at(-1));
    assert.equal(r.stream,false);
    assert.deepEqual(r.extra,i?{enable_thinking:false}:{temperature:0.3,stop:['END_OF_REPLY'],thinking:{type:'disabled'}});
    assert.equal(r.path,'/'+i+'/v1/chat/completions');
    assert.ok(r.auth==='Bearer private-'+i||i===1&&r.auth==='Bearer corrected');
    const text=JSON.stringify(r.messages);
    assert.doesNotMatch(text,/private-|corrected/);
    if(r.c)assert.equal(text.includes('优先中路'),i===0);
  }
  await click('utility');await click('stopReport');
  const calls=requests.length;
  for(const id of ['json','html']){
    const [dl]=await Promise.all([p.waitForEvent('download'),click(id)]);
    const data=await readFile(await dl.path(),'utf8');
    assert.doesNotMatch(data,/private-|corrected|优先中路|END_OF_REPLY/);
    if(id==='json'){
      const [blue,orange]=JSON.parse(data).teams;
      assert.equal(blue.modelUsage.requests+orange.modelUsage.requests,calls-1);
      assert.equal(blue.modelUsage.inputTokens,blue.modelUsage.requests*110);
      assert.ok(orange.modelUsage.failed>=1);
      assert.equal(blue.modelUsage.stages.SETUP,1);
    }else assert.match(data,/模型请求/);
  }
  await click('replay');await p.waitForTimeout(600);assert.equal(requests.length,calls);
  await click('utility');await click('rematch');await fill('url0',url+'/v2');assert.equal(await p.inputValue('#key0'),'');
  await click('forget1');assert.equal(await p.inputValue('#key1'),'');
  await click('close');await click('language');await click('start');
  assert.doesNotMatch(await p.innerText('#dialogBody'),/\p{Script=Han}/u);
  await click('scriptMode0');
  await p.setInputFiles('input[data-player="0"]',{name:'simple.js',mimeType:'text/javascript',buffer:Buffer.from('function decide(c){return []}')});
  await click('launch');await wait('lines1','Authorization');await click('utility');await click('reset');
  await click('modelMode0');await click('scriptMode1');
  await p.setInputFiles('input[data-player="1"]',{name:'simple.js',mimeType:'text/javascript',buffer:Buffer.from('function decide(c){return []}')});
  await click('launch');await wait('lines0','120 tokens');
  await click('utility');await click('reset');
  await p.route('https://arena.test/**',route=>route.fulfill({body:html,contentType:'text/html'}));
  await p.goto('https://arena.test/?lang=en');await click('start');
  await click('modelMode0');await fill('url0','https://mock.test/v1');await fill('model0','test');
  await p.route('https://mock.test/**',route=>route.fulfill({json:{choices:[{message:{content:'[{"action":"note","text":"OK"}]'}}]}}));
  await click('test0');await wait('connection0','Connected');
  await p.setViewportSize({width:390,height:844});
  assert.ok(await p.evaluate(()=>document.querySelector('#dialogBody').scrollWidth<=document.querySelector('#dialogBody').clientWidth));
  assert.deepEqual(errors,[]);
  console.log('Model matches, deployment, auth recovery, billing, replay, both mixed modes and HTTPS fixture passed.');
}finally{await browser.close();server.closeAllConnections();server.close();}
