(() => {
  const $ = id => document.getElementById(id);
  const svg = (name,cl='')=>`<svg class="icon ${cl}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const esc = s => String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  const pad = n => String(n).padStart(2,'0');
  const seedText = n => String(n).padStart(4,'0');
  let game=Games.get('rts');
  let storage;
  try{storage=window.localStorage;}catch{}
  const lib=StrategyLibrary.create(game.compile,storage);
  const teams=lib.teams;
  const dialog=$('modal'),sides=[0,1];
  const maps=MapPool.create(storage);
  const room={seed:maps.draw(),fixedBehavior:null,behaviorSeed:null,files:lib.picks,errors:[null,null],unitLimit:game.engine.limit};
  const models=ModelUI.create(storage,room,esc);
  const limitKey='ai-strategy-arena.unitLimit';
  try{if(storage?.getItem(limitKey)==='200')room.unitLimit=200;}catch{}
  const tip=document.createElement('div');
  tip.id='unitTip';tip.hidden=true;$('arena').append(tip);
  let pointer=null,pinned=null,tap=null;
  const battle=$('battle');
  const orderPanels=OrderPanels.attach($('orders'));
  battle.addEventListener('pointerdown',e=>{
    tap=e.isPrimary&&e.button===0?{x:e.offsetX,y:e.offsetY,id:e.pointerId}:null;
  });
  battle.addEventListener('pointercancel',()=>tap=null);
  battle.addEventListener('pointerup',e=>{
    if(!tap||e.pointerId!==tap.id)return;
    const start=tap;tap=null;
    if(Math.hypot(start.x-e.offsetX,start.y-e.offsetY)>5)return;
    const hit=Paint.pick(perspective(room.frames[room.pos]),start);
    pinned=hit&&(hit.id!==pinned?.id||hit.key!==pinned?.key)?hit:null;
    pointer=null;dirty=true;
  });
  $('battle').onpointermove=e=>{pointer={x:e.offsetX,y:e.offsetY};dirty=true;};
  $('battle').onpointerleave=()=>{pointer=null;dirty=true;};
  let ui='', noticeTimer, last=0, elapsed=0, dirty=true;
  const count = ()=>sides.filter(i=>models.enabled(i)?models.valid(i):room.files[i]&&!room.errors[i]).length;
  const live = ()=>room.phase==='playing' || room.phase==='replay';
  const active = ()=>live() && !room.paused && !dialog.open && !document.hidden;
  const clock = seconds=>pad(Math.floor(seconds/60))+':'+pad(seconds%60);
  const setText=(el,value)=>{ if(el.textContent!==String(value)) el.textContent=value; };
  const btn=(id,text,cls='')=>`<button id="${id}" class="${cls}">${text}</button>`;
  const teamName=i=>`<span class="team p${i}">${svg(i)}${esc(teams[i])}</span>`;
  const fileUI=(i,cls='')=>`<label class="file ${cls}" data-side="${i}">${svg('upload')}上传策略<input type="file" multiple aria-label="${esc(teams[i])} 上传策略" accept=".js,.txt" data-player="${i}"></label>`;
  function notify(text) {
    clearTimeout(noticeTimer); $('notice').hidden=false;setText($('notice'),text);
    noticeTimer=setTimeout(()=>$('notice').hidden=true,3200);
  }
  function show(id,title,body,foot='') {
    if(id!=='result')ArenaSound.stop();
    ui=id;dialog.className=id;
    $('dialogTitle').innerHTML=title;
    $('dialogBody').innerHTML=body;
    $('dialogFoot').innerHTML=foot;
    $('dialogFoot').hidden=!foot;
    if(!dialog.open)dialog.showModal();
    $('dialogBody').scrollTop=0;
    last=performance.now();
  }
  function close() {
    ArenaSound.stop();
    dialog.close();ui=''; last=performance.now();dirty=true;
    $('dialogBody').replaceChildren();$('dialogFoot').replaceChildren();
  }
  $('close').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onclick=e=>{if(e.target===dialog) {
    const b=dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) close();
  }};
  function download(filename,body,mime) {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([body],{type:mime+';charset=utf-8'}));
    a.download=filename;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }
  const templateName=i=>game.id+'-'+['vector','ember'][i]+'.js';
  const exampleFor=i=>room.examples[i];
  function prepare() {
    // The attract view only ever uses the bundled examples.
    const {engine:e}=game;
    RTS.close(room.sim);room.tape=null;
    for(const i of sides)models.reset(i);
    room.phase='ready';room.ending=0;room.paused=false;room.report=null;
    pinned=null;pointer=null;room.sim=null;room.stats=null;room.finalFrame=null;room.seeking=null;
    room.map=game.map(room.seed);
    room.view=game.camera ? {x:720,y:405,zoom:1} : null;
    room.examples=sides.map(i=>game.presets[i].code);
    const s=e.create(room.map,room.examples.map(game.compile),0,room.unitLimit);
    room.lines=room.examples.map(v=>v.split('\n'));
    room.rule=s.rule;room.frames=[e.frame(s)];
    for(let j=0;j<game.previewTicks && !s.done;j++) {e.step(s);room.frames.push(e.frame(s));}
    room.pos=room.frames.length-1;elapsed=0;
  }
  function showMap() {
    $('seed').querySelector('span').textContent=seedText(room.seed);
    $('rules').innerHTML=svg('flag')+(game.engine.objective?'摧毁敌方基地':room.rule.name)+'<span></span>'+svg('fire')+room.rule.extra+svg('next','sm');
    resize();
    controls();
  }
  function resize(){
    pointer=null;
    const layout=Paint.resize(room.map,$('orders').offsetWidth);
    Camera.bind(room.view,layout,()=>{dirty=true;});
  }
  function changeSeed(n) {
    if(n===room.seed) return;
    if(room.phase!=='ready') return;
    room.seed=maps.remember(n); prepare();showMap();
  }
  function controls() {
    dirty=true;
    const ready=room.phase==='ready', done=room.phase==='done', replay=room.phase==='replay';
    const n=count(), canStart=ready && compatible();
    const main=ready?'准备对战':done?'查看战报':room.paused?'继续播放':replay?'暂停回放':'暂停对战';
    const symbol=ready?'code':done?'report':room.paused||ready?'play':'pause';
    const aux=ready?'随机战场':replay?'返回战报':done?'新一局':'结束本局';
    $('utility').innerHTML=svg(ready?'shuffle':replay?'report':'restart');
    $('utility').title=aux;$('utility').setAttribute('aria-label',aux);
    updateNames();setText($('libCount'),lib.items.length);
    $('library').parentElement.hidden=!ready;
    $('stateLabel').innerHTML=ready ? `<i></i>${canStart?'示例预演 · 可开战':'示例预演'}<b>已选 ${n} / 2</b>` :
      done ? (['平局','未决'].includes(room.report.winner)?room.report.winner:esc(room.report.winner)+' 获胜') :
      `<i></i>${room.paused?'已暂停':replay?'战斗回放':'对战中'}`;
    $('start').innerHTML=svg(symbol)+main;
    $('scrub').hidden=!replay;
    $('progress').max=room.report?.ticks||0;
    $('codeCards').innerHTML=sides.map(i=>{
      const file=room.files[i],model=models.enabled(i);
      const action=model?(ready?'配置模型':'模型用量'):(ready?'选择策略':'查看代码');
      return `<section class="snippet p${i}" aria-label="${esc(teams[i])} 策略">
        <div class="filehead"><button class="fileTitle" id="source${i}" title="${model?action:'查看指令与下载策略模板'}">${svg('code')}<b>${esc(models.enabled(i)?models.modelName(i):file?.name || game.presets[i].name)}</b></button>
        <button class="view" id="view${i}">${action}</button></div>
        <button class="preview" id="lines${i}" aria-label="${esc(teams[i])} ${model?action:'策略编辑器'}"></button></section>`;
    }).join('');
    for(const i of sides) for(const id of ['source','lines','view']) {
      const b=$(id+i);
      b.onclick=()=>{
        if(models.enabled(i)){
          if(ready){lobby();$('url'+i).focus();}
          else if(+$('perspective').value<0||+$('perspective').value===i)models.details(i,show,close,teamName(i));
        }else if(ready&&id==='view'){lobby();$('pick'+i).focus();}
        else editor(i);
      };
    }
    $('extras').innerHTML=game.detail?sides.map(i=>`<span id="info${i}" class="p${i}"></span>`).join(''):'';
    paintHud();
  }
  function paintHud() {
    const f=room.frames[room.pos],ready=room.phase==='ready';
    const view=+$('perspective').value;
    const secs=ready?0:Math.floor(f.tick/game.engine.hz);
    setText($('clock'),clock(secs));
    for(const i of sides) {
      const p=f.players[i],meter=$('meter'+i);
      const unknown=view>=0&&view!==i&&!f.bases[i].spotted;
      setText($('score'+i),unknown?'?':p.baseHP!=null ? String(p.baseHP) : pad(ready?0:p.score));
      const amount=ready && p.baseHP==null?100:Math.round(game.meter(p));
      meter.style.width=(unknown?0:amount)+'%';meter.parentElement.title=game.metric+' '+(unknown?'?':amount+'%');
      if(game.detail){
        const info=$('info'+i),visible=view<0||view===i;
        setText(info,visible?game.detail(p):'已发现 '+f.players[view].visible+' 个目标');
        const status=visible?game.factoryStatus(p):'';
        if(info.dataset.factory!==status)info.dataset.factory=status;
        orderPanels.show(i,p.orders,visible,game.engine.hz);
      }
      const el=$('lines'+i),line=p.line || 1;
      if(view>=0&&view!==i){
        delete el.dataset.state;
        if(el.dataset.line!=='hidden'){el.dataset.line='hidden';el.textContent='?';}
        continue;
      }
      if(models.enabled(i)){el.dataset.line='model';models.hud(i,el);continue;}
      if(el.dataset.line===String(line))continue;
      el.dataset.line=line;
      const file=room.files[i],error=room.errors[i];
      if(ready && (file || error)) {
        el.innerHTML=error?`<span class="error">${esc(error)}</span>`:`<span class="valid">${svg('check')} 已通过校验</span><small>${file.source.split('\n').length} 行 · 已就绪</small>`;
      } else {
        const lines=room.lines[i], a=lines[line-2] || '', b=lines[line-1] || '';
        const indent=Math.min(a.search(/\S|$/),b.search(/\S|$/));
        el.innerHTML=`<code>${CodeEditor.highlight(a.slice(indent)) || '&nbsp;'}</code><code class="executing">${svg('play')}${CodeEditor.highlight(b.slice(indent))}</code>`;
      }
    }
    if(room.phase==='replay') $('progress').value=f.tick;
  }
  function scriptError(err){
    if(!Number.isInteger(err.side))throw err;
    const time=((room.sim?.tick||0)/RTS.hz).toFixed(2);
    close();prepare();showMap();
    room.errors[err.side]=`第 ${err.line} 行，${time} 秒 · ${err.message}`;
    controls();lobby();
  }
  function nextBehavior(){
    if(room.fixedBehavior!==null)return room.fixedBehavior;
    const next=1+Math.floor(Math.random()*999999);
    return next===room.behaviorSeed?next%999999+1:next;
  }
  function newSimulation(){
    const programs=sides.map(i=>models.enabled(i)?models.launch(i):room.files[i].program);
    return game.engine.create(room.map,programs,room.behaviorSeed,room.unitLimit);
  }
  function run(){
    if(room.phase!=='ready'||!compatible())return lobby();
    ArenaSound.unlock();
    try{
      room.behaviorSeed=nextBehavior();
      const s=room.sim=newSimulation();
      room.timerNotified=[false,false];
      room.frames=[RTS.frame(s)];
      room.stats=game.report.stream({gameVersion:GameVersion,seed:room.seed,state:s,opening:room.frames[0],names:teams.slice(),
        strategies:sides.map(i=>models.enabled(i)?models.modelName(i):room.files[i].name),
        files:sides.map(i=>models.enabled(i)?'Chat Completions':room.files[i].file),
        sources:sides.map(i=>models.enabled(i)?'':room.files[i].source)});
      room.rule=s.rule;
    }catch(err){return scriptError(err);}
    close();pinned=null;pointer=null;room.phase='playing';room.paused=false;room.pos=0;
    room.lines=sides.map(i=>models.enabled(i)?[]:room.files[i].source.split('\n'));
    elapsed=0;last=performance.now();controls();ArenaSound.cue('start');
  }
  // Only keep a window of full-resolution frames. Rebuild older positions from
  // the seed and committed actions. Never call a decision provider while seeking.
  function appendFrame(s,frames){
    const frame=RTS.frame(s);
    frames.push(frame);
    if(frames.length>RTS.hz*90+1)frames.splice(0,RTS.hz*10);
    return frame;
  }
  async function seekReplay(tick,play=false){
    const token=room.seeking={};
    room.paused=true;room.ending=0;elapsed=0;ArenaSound.stop();
    const frames=room.frames;
    if(tick>=frames[0].tick&&tick<=frames.at(-1).tick){
      room.pos=tick-frames[0].tick;
    }else{
      const s=RTS.replay(room.map,room.tape),next=[RTS.frame(s)];
      let slice=performance.now();
      while(s.tick<tick&&!s.done){
        RTS.step(s);
        if(s.tick>=tick-RTS.hz*2)appendFrame(s,next);
        if(s.tick%16===0&&performance.now()-slice>18){
          setText($('stateLabel'),'定位回放 '+clock(Math.floor(tick/RTS.hz)));
          await new Promise(resolve=>setTimeout(resolve,0));
          if(room.seeking!==token)return;
          slice=performance.now();
        }
      }
      if(next.length>1&&next[1].tick!==1)next.shift();
      room.sim=s;room.frames=next;room.pos=next.length-1;
    }
    room.seeking=null;room.paused=!play;last=performance.now();controls();
    if(play){ArenaSound.unlock();ArenaSound.cue('start');}
  }
  function advanceBattle(ticks){
    const replay=room.phase==='replay',frames=room.frames,s=room.sim;
    const before=frames[room.pos].tick;
    while(ticks-->0){
      if(replay&&frames[room.pos].tick>=room.report.ticks)break;
      if(room.pos+1<frames.length){room.pos++;continue;}
      if(!s||s.done)break;
      RTS.step(s);
      const f=appendFrame(s,frames);
      if(!replay)room.stats.record(f);
      room.pos=frames.length-1;
    }
    const f=frames[room.pos];
    if(!replay){
      const view=+$('perspective').value,alerts=[];
      for(const i of sides){
        const warning=s.players[i].bus.timerWarning;
        if(warning&&!room.timerNotified[i]&&(view<0||view===i)){
          room.timerNotified[i]=true;
          alerts.push(teams[i]+' · '+warning);
        }
      }
      if(alerts.length)notify(alerts.join(' / '));
    }
    paintHud();dirty=true;
    ArenaSound.advance(frames,before-frames[0].tick,room.pos,room.view,+$('perspective').value);
    if(replay?f.tick>=room.report.ticks:s.done){
      if(!replay){room.finalFrame=f;room.tape=RTS.recording(room.sim);RTS.close(room.sim);room.report=room.stats.finish();room.stats=null;}
      if(f.bases.some(b=>!b.hp))room.ending=1;
      else result();
    }
  }
  function fresh(sameMap=false) {
    close();room.errors=[null,null];
    if(!sameMap)room.seed=maps.draw(room.seed);
    prepare();showMap();lobby();
  }
  function result() {
    const r=room.report, [left,right]=r.teams;
    room.phase='done';controls();
    const head=r.winner==='未决'?'本局未决':r.winner==='平局'?'平局':r.winner+' 获胜';
    const keys=Object.keys(left.stats);
    const stats=keys.map(k=>`<tr><td>${left.stats[k]}</td><th>${k}</th><td>${right.stats[k]}</td></tr>`).join('');
    show('result',svg('report')+' 对战结算',`
      <div class="versus"><div>${teamName(0)}<small>${esc(left.strategyName)}</small><b class="a0">${left.baseHP??left.score}</b></div>
      <div><h3>${esc(head)}</h3><small>${esc(r.reason)} · ${clock(Math.floor(r.durationSeconds))}</small></div>
      <div>${teamName(1)}<small>${esc(right.strategyName)}</small><b class="a1">${right.baseHP??right.score}</b></div></div>
      <div class="muted">${r.game==='rts'?'双方基地剩余耐久　/　':''}${game.title} v${r.gameVersion}　/　${room.rule.name}　/　地图种子 ${seedText(room.seed)}　/　行为种子 ${r.behaviorSeed}</div>
      <div class="chainSummary">${r.teams.map((v,i)=>`<span class="a${i}">${Object.values(v.events.counts).reduce((n,k)=>n+k,0)} 次响应 · ${v.events.stopped} 次中止</span>`).join('<b>事件调度</b>')}</div>
      <table>${game.report.economyRows(r.teams)}${game.report.modelRows(r.teams)}</table>
      <small class="fundNote">已用资金 / 可用资金。开局后只算增援与重建，分母扣除开局配兵费用。</small>
      <table>${stats}</table>
      <div class="insights">${r.teams.map((v,i)=>`<p>${teamName(i)}${esc(v.advice[0]||'查看详细战报以分析策略。')}</p>`).join('')}</div>
      <small>JSON 按时间汇总司令指令、执行结果和关键战况，便于模型复盘。HTML 保留详细事件与曲线。</small>`,
      btn('again','新一局')+btn('rematch','同图再战')+btn('replay',svg('play')+'回放')+btn('json','导出 JSON')+btn('html',svg('download')+'导出 HTML 战报','primary'));
    const name='ai-strategy-arena-'+game.id+'-'+seedText(room.seed)+'-'+r.behaviorSeed;
    $('json').onclick=()=>download(name+'.json',BattleReportJSON.stringify(r),'application/json');
    $('html').onclick=()=>download(name+'.html',game.report.html(r),'text/html');
    $('replay').onclick=()=>{close();room.phase='replay';seekReplay(0,true);};
    $('again').onclick=()=>fresh();
    $('rematch').onclick=()=>fresh(true);
  }
  function updateNames(){
    for(const i of sides){
      const name=$('name'+i);
      setText(name,teams[i]);name.title=teams[i];
      setText($('perspective').options[i+1],teams[i]+'视野');
    }
  }
  function storageNote(){
    return `<small class="storage ${lib.warning?'error':''}">${esc(lib.warning||'保存在当前浏览器，换设备或清理数据前请导出备份。')}</small>`;
  }
  function strategyOptions(i){
    return '<option value="">选择策略</option>'+lib.items.map(v=>
      `<option value="${v.id}" ${room.files[i]===v?'selected':''}>${esc(v.name)}</option>`).join('');
  }
  function choose(i,item){
    models.toggle(i,false);
    room.files[i]=item;room.errors[i]=null;
    lib.save();controls();
  }
  function lobby(message=''){
    if(room.phase!=='ready')return;
    show('lobby',svg('code')+' 对战准备',`
      <div class="lobbyInfo"><b>${room.rule.name}　·　${seedText(room.seed)}　·　${room.fixedBehavior===null?'行为随机':'行为种子 '+room.fixedBehavior}</b>
        <div class="tools">${btn('manage','策略库 · '+lib.items.length)}${btn('lobbyGuide','编程规则')}</div></div>
      ${models.any()?'<small id="modelWarning">'+esc(models.warning())+'</small>':''}
      <div class="duo">${sides.map(i=>{
        const f=room.files[i];
        return `<section class="upload p${i}" ${models.enabled(i)?'':'data-drop="'+i+'"'}>
          <label for="team${i}" class="team">${svg(i)}${i?'橙方':'蓝方'}阵营</label>
          <input id="team${i}" class="textField" maxlength="12" value="${esc(teams[i])}" autocomplete="off" placeholder="阵营名称">
          ${models.mode(i)}
          ${models.enabled(i)?models.form(i):`<div class="pickRow"><label for="pick${i}">参赛策略</label>
            ${f?btn('rename'+i,'重命名'):''}
            ${f||room.errors[i]?`<button id="clearPick${i}" title="仅取消本方选择，保留库中策略">清除选择</button>`:''}
          </div>
          <select id="pick${i}">${strategyOptions(i)}</select>
          <div class="filedesc">${room.errors[i]?'<span class="error">'+esc(room.errors[i])+'</span>':f?
            '<span class="valid">'+svg('check')+esc(f.file)+'</span><small class="planInfo">'+esc(game.summary(f.program,room.rule,i,room.map))+'</small>'+
            (f.program.warnings.length?'<small class="timerHint">'+esc(game.timerHint(f.program))+'</small>':''):'可从策略库选择，或拖入多份 .js / .txt'}</div>
          ${fileUI(i,'wide')}
          <div class="filetools">${btn('example'+i,svg('download')+'下载模板')}${btn('write'+i,svg('pen')+(f?'编辑':'编辑示例'))}</div>`}
        </section>`;
      }).join('')}</div>
      <div id="nameError" class="error" role="alert"></div>
      ${message?'<p class="importNote">'+esc(message)+'</p>':''}
      <div class="roomLimits"><label class="sizeMode">每方人数上限<select id="sizeMode"><option value="120">标准局 · 120 人</option><option value="200">大规模 · 200 人</option></select></label>
      ${models.options()}</div>
      ${storageNote()}`,
      '<small id="matchHint"></small>'+btn('benchmark','换边评测 · 6 局')+btn('launch',svg('play')+'开始对战','primary'));
    function update(){
      let issue='';
      try{
        const names=lib.validateTeams(sides.map(i=>$('team'+i).value));
        if(names.some((v,i)=>v!==teams[i])){
          teams.splice(0,2,...names);lib.save();updateNames();controls();
          dialog.querySelector('.storage').outerHTML=storageNote();
        }
      }catch(err){issue=err.message;}
      setText($('nameError'),issue);
      setText($('matchHint'),count()+' / 2　策略已选');
      const interval=$('modelInterval');
      $('launch').disabled=!!issue||!compatible()||!!(interval&&(!interval.value||!interval.validity.valid));
      $('benchmark').hidden=models.any();
      $('benchmark').disabled=models.any()||$('launch').disabled;
    }
    $('manage').onclick=()=>library();
    $('lobbyGuide').onclick=()=>help(true);
    $('sizeMode').value=String(room.unitLimit);
    $('sizeMode').onchange=e=>{
      room.unitLimit=Number(e.target.value);
      try{storage?.setItem(limitKey,String(room.unitLimit));}catch{}
      prepare();showMap();
      for(const i of sides){
        if(models.enabled(i)){models.status(i);continue;}
        const plan=dialog.querySelector('[data-drop="'+i+'"] .planInfo');
        if(plan)setText(plan,game.summary(room.files[i].program,room.rule,i,room.map));
      }
      update();
    };
    models.bindInterval(update);
    $('benchmark').onclick=benchmark;
    $('launch').onclick=run;
    for(const i of sides){
      $('team'+i).oninput=update;
      models.bind(i,()=>{controls();lobby();},()=>{controls();update();});
      if(models.enabled(i))continue;
      $('pick'+i).onchange=e=>{
        choose(i,lib.items.find(v=>v.id===Number(e.target.value))||null);lobby();
      };
      if($('clearPick'+i))$('clearPick'+i).onclick=()=>{
        choose(i,null);lobby();$('pick'+i).focus();
      };
      if($('rename'+i))$('rename'+i).onclick=()=>rename(room.files[i],()=>lobby());
      $('example'+i).onclick=()=>download(templateName(i),exampleFor(i),'text/javascript');
      $('write'+i).onclick=()=>editor(i);
    }
    update();bindDrops();
  }
  function rename(item,back){
    show('naming','重命名策略',`<label for="strategyName">策略名称</label>
      <input class="textField" id="strategyName" maxlength="40" value="${esc(item.name)}">
      <div class="error" id="renameError"></div>`,btn('cancelName','返回')+btn('saveName','保存','primary'));
    $('cancelName').onclick=back;
    $('saveName').onclick=()=>{
      try{lib.rename(item,$('strategyName').value);}
      catch(err){setText($('renameError'),err.message);return;}
      controls();back();
    };
    $('strategyName').select();
    $('strategyName').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('saveName').click();};
  }
  function library(message=''){
    if(room.phase!=='ready')return;
    show('library',svg('code')+' 策略库 · '+lib.items.length,`
      <div class="libraryTop" data-drop="-1">
        <label class="file wide">${svg('upload')}批量上传策略<input type="file" multiple accept=".js,.txt" data-player="-1" aria-label="批量上传策略"></label>
        <span>也可拖入多个 .js 或 .txt 文件，每份最多 128 KiB</span>
        <button id="clearLibrary" class="danger" ${lib.items.length?'':'disabled'}>清空策略库</button>
      </div>
      ${message?'<p class="importNote" role="status">'+esc(message)+'</p>':''}
      <div id="libraryRows">${lib.items.length?lib.items.map(v=>`
        <div class="libraryRow" data-id="${v.id}">
          <div><b>${esc(v.name)}</b><small>${esc(v.file)}　·　${v.source.split('\n').length} 行</small></div>
          <div class="tools">
            ${sides.map(i=>`<button class="p${i}" data-action="pick${i}" aria-pressed="${room.files[i]===v}" title="${esc(teams[i])}">${room.files[i]===v?svg('check'):''}${i?'橙方':'蓝方'}</button>`).join('')}
            <button data-action="edit">编辑</button><button data-action="rename">改名</button>
            <button data-action="download">下载</button><button data-action="delete">删除</button>
          </div>
        </div>`).join(''):'<p class="empty">还没有保存策略。可上传脚本，或在对战准备中编辑示例并保存。</p>'}</div>
      ${storageNote()}`,
      btn('backup',svg('download')+'导出备份')+'<label class="file">导入备份<input type="file" id="restore" aria-label="导入备份" accept=".json"></label>'+btn('toLobby','对战准备','primary'));
    $('toLobby').onclick=()=>lobby();
    $('backup').onclick=()=>download('ai-strategy-arena-strategies.json',lib.snapshot(),'application/json');
    $('clearLibrary').onclick=()=>{
      const total=lib.items.length;
      show('confirm','清空策略库？',`<p>将删除本地保存的全部 ${total} 份策略，并取消双方的参赛选择。此操作无法撤销。</p>
        <p>阵营名、内置模板和已导出的文件会保留。如需保留策略，请先取消并导出备份。</p>`,
        btn('cancelClear','取消')+btn('confirmClear','确认清空','danger'));
      $('cancelClear').onclick=()=>library();
      $('cancelClear').focus();
      $('confirmClear').onclick=()=>{
        lib.clear();room.errors=[null,null];
        controls();library(lib.warning?'仅清空了当前页面的策略，未能保存更改。':'已清空 '+total+' 份策略。');
      };
    };
    $('restore').onchange=async e=>{
      const input=e.target,file=input.files[0];if(!file)return;
      try{
        const text=await file.text();if(!input.isConnected)return;
        const data=lib.parse(text);
        show('confirm','导入策略库备份',`<p>将合并 ${data.records.length} 份策略，并恢复阵营名和参赛选择。</p>
          <p>${esc(data.names.join('　/　'))}</p><small>保留已有策略，同名不同内容会自动编号。</small>`,
          btn('cancelImport','取消')+btn('confirmImport','合并并恢复','primary'));
        $('cancelImport').onclick=()=>library();
        $('confirmImport').onclick=()=>{
          const added=lib.merge(data);
          room.errors=[null,null];
          controls();library('已恢复对战设置，新增 '+added+' 份策略。');
        };
      }catch(err){library('导入失败，原策略库未改变。'+err.message);}
    };
    $('libraryRows').onclick=e=>{
      const b=e.target.closest('[data-action]');if(!b)return;
      const item=lib.items.find(v=>v.id===Number(b.closest('[data-id]').dataset.id));
      const action=b.dataset.action;
      if(action==='edit')return editor(0,item.source,item);
      if(action==='download')return download(item.name+'.js',item.source,'text/javascript');
      if(action==='rename')return rename(item,()=>library());
      if(action==='delete'){
        show('confirm','删除策略？','<p>将从本地策略库移除「'+esc(item.name)+'」，已导出的文件不受影响。</p>',btn('keep','取消')+btn('remove','删除','primary'));
        $('keep').onclick=()=>library();
        $('remove').onclick=()=>{
          for(const i of sides)if(room.files[i]===item)room.errors[i]=null;
          lib.remove(item);controls();library();
        };
        return;
      }
      const i=+action.at(-1),scroll=$('dialogBody').scrollTop;
      choose(i,room.files[i]===item?null:item);
      library();$('dialogBody').scrollTop=scroll;
    };
    bindDrops();
  }
  function bindDrops(){
    for(const el of dialog.querySelectorAll('[data-drop]')){
      el.ondragover=e=>{e.preventDefault();el.classList.add('over');};
      el.ondragleave=()=>el.classList.remove('over');
      el.ondrop=e=>{e.preventDefault();el.classList.remove('over');loadFiles(+el.dataset.drop,[...e.dataTransfer.files]);};
    }
  }
  async function loadFiles(side,files){
    if(!files.length||room.phase!=='ready')return;
    show('loading','正在检查策略','<p id="reading">校验 '+files.length+' 份策略…</p>',btn('stopReading','取消'));
    const progress=$('reading'),accepted=[],failed=[];
    $('stopReading').onclick=close;
    for(const file of files){
      try{
        if(!/\.(js|txt)$/i.test(file.name))throw Error('请选择 .js 或 .txt 文件');
        if(file.size>131072)throw Error('RTS 文件上限 128 KiB');
        const source=(await file.text()).replace(/^\uFEFF/,'').replace(/\r\n?|[\u2028\u2029]/g,'\n');
        if(!progress.isConnected)return;
        accepted.push({file:file.name,source});
      }catch(err){failed.push(file.name+' · '+err.message);}
    }
    if(!progress.isConnected)return;
    const added=[];
    for(const row of accepted){
      try{added.push(lib.add(row.file,row.source));}
      catch(err){failed.push(row.file+' · '+(err.line?'第 '+err.line+' 行 · ':'')+err.message);}
    }
    const summary='已加入 '+added.length+' 份策略。'+failed.join(' / ');
    if(side<0){lib.save();controls();library(summary);}
    else{
      if(added.length)choose(side,added[0]);
      else {room.errors[side]=failed.join(' / ');controls();}
      lobby(added.length&&(files.length>1)?summary+' 本方已选第一份通过校验的策略。':'');
    }
    if(added.length)ArenaSound.cue('click');
  }
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.matches('input[data-player]'))loadFiles(+el.dataset.player,[...el.files]);
  });
  function reference(groups) {
    return groups.map(([heading,group])=>`<section><h4>${esc(heading)}</h4>${
      typeof group==='string' ? '<p>'+esc(group)+'</p>' :
        group.map(([key,desc])=>`<p><code>${esc(key)}</code>${esc(desc)}</p>`).join('')
    }</section>`).join('');
  }
  function shareTools() {
    return `<div class="shareTools">
      <div><b>本局规则与 API · ${seedText(room.seed)} · ${room.unitLimit}</b><small>v${EventCatalog.version} · ${EventCatalog.systemCount} 种系统事件、AI 提示词与示例</small></div>
      <div class="shareActions">
        ${btn('copyForAI',svg('copy')+'复制给 AI')}
        ${btn('exportForAI',svg('download')+'导出 Markdown')}
      </div>
      <div id="manualCopy" hidden><label for="briefText">自动复制不可用，请按 ⌘C 或 Ctrl+C 复制已选中的文字。</label>
        <textarea id="briefText" readonly spellcheck="false"></textarea></div>
    </div>`;
  }
  function bindShareTools() {
    const copy=$('copyForAI'), manual=$('manualCopy'), field=$('briefText');
    const initial=copy.innerHTML;
    let reset;
    copy.setAttribute('aria-live','polite');
    copy.onclick=async()=>{
      const {text}=Guide.forAI(game,room.seed,room.unitLimit===200);
      clearTimeout(reset);
      copy.innerHTML=initial;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // Older browsers and local file pages may deny clipboard access.
        if(!copy.isConnected)return;
        field.value=text;
        manual.hidden=false;
        field.focus({preventScroll:true});
        field.select();
        let copied=false;
        try {copied=document.execCommand('copy');} catch {}
        if(!copied) {
          field.scrollIntoView({block:'nearest'});
          return;
        }
        copy.focus({preventScroll:true});
      }
      if(!copy.isConnected)return;
      manual.hidden=true;
      copy.innerHTML=svg('check')+'已复制';
      reset=setTimeout(()=>copy.innerHTML=initial,2200);
    };
    $('exportForAI').onclick=()=>{
      const {name,text}=Guide.forAI(game,room.seed,room.unitLimit===200);
      download(name,text,'text/markdown');
    };
  }
  const compatible=()=>count()===2;
  async function benchmark(){
    if(models.any()||!compatible())return;
    const files=room.files.slice(),results=[],matches=[];
    // Use three different economic modifiers; preserve the selected map as the first pair.
    for(const n of [0,1,2]){
      const seed=(room.seed%9+3*n)%9+9*((Math.floor(room.seed/9)+317*n)%1111);
      const behaviorSeed=nextBehavior();
      for(const order of [[0,1],[1,0]])matches.push({seed:n?seed:room.seed,behaviorSeed,order});
    }
    show('evaluation','换边评测','<p id="status"></p><progress id="batchProgress" max="6"></progress>',btn('cancelBatch','取消并返回'));
    const progress=$('batchProgress');
    $('cancelBatch').onclick=()=>lobby();
    for(const {seed,behaviorSeed,order} of matches){
      setText($('status'),'第 '+(results.length+1)+' / 6 局　种子 '+seedText(seed)+'　'+(order[0]?'换边':'原位'));
      let s;
      try{
        s=RTS.create(game.map(seed),order.map(i=>files[i].program),behaviorSeed,room.unitLimit);
        let slice=performance.now();
        while(!s.done){
          RTS.step(s);
          if(s.tick%8===0&&performance.now()-slice>24){
            progress.value=results.length;setText($('status'),'第 '+(results.length+1)+' / 6 局 · '+seedText(seed)+' · '+clock(Math.floor(s.tick/RTS.hz))+' · 基地 '+s.bases.map(b=>b.hp).join(' / '));
            await new Promise(r=>setTimeout(r,0));
            if($('batchProgress')!==progress)return;
            slice=performance.now();
          }
        }
      }catch(err){
        const i=order[err.side??0];
        room.errors[i]='种子 '+seedText(seed)+' · 第 '+(err.line||1)+' 行 · '+err.message;
        controls();return lobby();
      }
      results.push({seed,behaviorSeed,rule:s.rule.extra,blue:order[0],winner:s.winner<0?-1:order[s.winner],seconds:+(s.tick/RTS.hz).toFixed(2),
        players:order.map(j=>({hp:s.bases[j].hp,economy:game.report.economy(s.rule.budget,s.players[j].stats,s.players[j].metrics.rebuildCost,s.players[j].metrics.factorySpent),funds:s.players[j].funds,...s.players[j].stats,...s.players[j].metrics}))});
    }
    const wins=sides.map(i=>results.filter(r=>r.winner===i).length);
    const data={gameVersion:GameVersion,apiVersion:EventCatalog.version,teams:teams.slice(),strategies:files.map(f=>f.name),files:files.map(f=>f.file),limit:room.unitLimit,wins,draws:6-wins[0]-wins[1],results};
    const rows=results.map(r=>'<tr>'+[seedText(r.seed),r.behaviorSeed,r.rule,r.blue?'B':'A',r.seconds+' s',r.players.map(p=>p.hp).join(' / '),r.winner===-1?'平局':r.winner?'B':'A'].map(v=>'<td>'+v+'</td>').join('')+'</tr>');
    show('evaluation','换边评测 · 6 局',
      '<h3>A 胜 '+wins[0]+'　 B 胜 '+wins[1]+'　 平局 '+data.draws+'</h3><p>A　'+esc(teams[0]+' · '+files[0].name)+'<br>B　'+esc(teams[1]+' · '+files[1].name)+'</p>'+
      '<div class="dataWrap"><table><thead><tr><th>地图</th><th>行为种子</th><th>规则</th><th>蓝方</th><th>时长</th><th>基地 A / B</th><th>胜者</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'+
      '<p>同图两局共用行为种子，双方互换起点和士兵的行为差异。每局清空记忆。A、B 始终对应初始蓝方和橙方，双方基地同帧被摧毁才判平局。</p>',
      btn('batchBack','返回准备')+btn('batchSave','导出评测 JSON','primary'));
    $('batchBack').onclick=()=>lobby();
    $('batchSave').onclick=()=>download('ai-strategy-arena-rts-evaluation-'+seedText(room.seed)+'.json',JSON.stringify(data,null,2),'application/json');
  }
  function perspective(frame){
    const i=+$('perspective').value;
    if(!game.camera||i<0)return frame;
    const seen=u=>u.i===i||u.spotted;
    const units=frame.units.filter(seen),forts=frame.forts.filter(seen),factories=frame.factories.filter(seen);
    const bases=frame.bases.map(b=>seen(b)?b:{...b,hp:null});
    return {...frame,units,forts,factories,bases,sites:frame.sites.filter(site=>site.i===i),perspective:i,
      detected:new Set([...units,...forts,...factories,...bases.filter(seen)].map(u=>u.id))};
  }
  $('showActions').onclick=()=>{
    pinned=null;pointer=null;const b=$('showActions');b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));dirty=true;
  };
  $('perspective').onchange=()=>{pinned=null;pointer=null;dirty=true;paintHud();};
  function editor(i,draft,original) {
    const mode=game,initial=draft??room.files[i]?.source??exampleFor(i);
    const editable=room.phase==='ready';
    const current=original||room.files[i];
    const proposed=current?(current.name.slice(0,36)+' 副本'):game.presets[i].name;
    show('editor',original?'编辑策略 · '+esc(original.name):teamName(i)+' 策略编辑器',`
      <div class="editArea p${i}"><div class="editorMain"><div class="editTools"><b>${mode.title}</b>
      <select id="templates" aria-label="切换示例"><option value="">载入策略模板</option>${mode.presets.map((t,j)=>`<option value="${j}">${t.name}</option>`).join('')}</select></div>
      <div id="editorBox"></div><div id="check"></div></div>
      <div id="ref" class="reference">${shareTools()}<h3>Strategy API</h3>${reference(mode.reference)}
      <h3>JavaScript subset</h3>${reference(game.syntax||Guide.syntax)}
      <h3>试玩与上传</h3>${reference(Guide.upload)}</div></div>`,
      (editable?`<input id="saveAs" class="textField" aria-label="新策略名称" maxlength="40" placeholder="新策略名称" value="${esc(proposed)}">`:'')+
      btn('back','返回')+btn('save',svg('download')+'下载代码')+
      (editable?btn('storeCode',current?'另存为新策略':'保存到策略库','primary'):''));
    bindShareTools();
    let editor;

    function validate(text) {
      let error,program;
      try {program=mode.compile(text);}catch(err){error=err;}
      const hint=error?'':mode.timerHint(program);
      $('check').className=error?'error':hint?'timerHint':'valid';$('save').disabled=!!error;
      if(editable)$('storeCode').disabled=!!error;
      const summary=error?'第 '+error.line+' 行 · '+error.message:'✓　'+(mode.summary?.(program,room.rule,i,room.map) || '语法检查通过');
      setText($('check'),hint?hint+'　'+summary:summary);
      editor.error(error?.line || 0);
    }
    editor=CodeEditor.mount($('editorBox'),validate);editor.set(initial);validate(initial);
    $('templates').onchange=e=>{
      if(e.target.value==='')return;
      const preset=game.presets[+e.target.value],src=preset.code;if(editable)$('saveAs').value=preset.name;editor.set(src);validate(src);e.target.value='';
    };
    $('save').onclick=()=>download(templateName(i),editor.get(),'text/javascript');
    if(editable)$('storeCode').onclick=()=>{
      try{
        const name=$('saveAs').value.trim();
        const item=lib.add(name+'.js',editor.get(),name);
        if(original){lib.save();controls();library('已另存为「'+item.name+'」');}
        else{choose(i,item);lobby();}
      }catch(err){setText($('check'),err.message);$('check').className='error';}
    };
    $('back').onclick=()=>original?library():editable?lobby():close();
  }
  function mapPreview(map){
    const routeNames=['上路','中路','下路'],open=[];
    const routes=[182,405,628].map((y,i)=>{
      const direct=Geo.passable(map,{x:230,y},{x:1210,y});
      if(direct)open.push(routeNames[i]);
      return `<path d="M230 ${y}H1210" stroke="${direct?'#54d3bf':'#465c6d'}" stroke-width="4" stroke-dasharray="13 12"/>
        <circle cx="720" cy="${y}" r="80" fill="#102736" stroke="#9fbccc" stroke-width="4"/>
        <text x="720" y="${y+16}" text-anchor="middle" fill="#e5f6ff" font-size="48" font-weight="bold">${'ABC'[i]}</text>`;
    }).join('');
    const bases=[165,1275].map((x,i)=>`<g fill="${i?'#ff983f':'#43e4f6'}">
      <circle cx="${x}" cy="405" r="48"/>${[[-70,78],[70,78],[-70,-78],[70,-78]].map(([dx,dy])=>
        `<rect x="${x+dx-14}" y="${405+dy-14}" width="28" height="28"/>`).join('')}</g>`).join('');
    const cover=map.walls.map(w=>'<polygon points="'+w.points.map(p=>Math.round(p.x)+','+Math.round(p.y)).join(' ')+'"/>').join('');
    return `<div class="fieldPreview">
      <svg viewBox="40 60 1360 690" role="img" aria-label="战场掩体预览">${routes}${bases}
        <g fill="#506476" stroke="#93a7b7" stroke-width="3">${cover}</g></svg>
      <div><b>${map.seed===729?'示例地图 · ':''}${map.walls.length} 块掩体</b>
      <span>可直达据点</span>${open.join('、')}<span>需要绕行</span>${routeNames.filter(n=>!open.includes(n)).join('、')||'无'}</div>
    </div>`;
  }
  function options() {
    const ready=room.phase==='ready';
    show('options',svg('dice')+' 战场设置',`
      <div class="seedCtl"><label for="number">地图种子</label>
      <input id="number" value="${seedText(room.seed)}" maxlength="4" inputmode="numeric" ${ready?'':'readonly'}>
      ${ready?btn('random',svg('shuffle')+'随机'):''}</div>
      <div class="seedCtl behaviorCtl"><label for="behaviorSeed">行为种子</label>
      <input id="behaviorSeed" value="${ready?room.fixedBehavior??'':room.behaviorSeed}" placeholder="每局随机" maxlength="6" inputmode="numeric" ${ready?'':'readonly'}>
      ${ready?btn('autoBehavior','自动'):''}</div>
      <small class="behaviorHelp">${ready?'留空每局随机，填 1–999999 可复现，填 0 关闭个体差异。':'相同地图、行为种子和双方策略可复现本局。'}</small>
      <div id="description"></div>${game.table?.()||''}`,btn('apply',ready?'应用战场':'返回','primary'));
    function sync(){
      const raw=$('number').value;
      const valid=/^\d{1,4}$/.test(raw);
      const behaviorValid=/^\d{0,6}$/.test($('behaviorSeed').value);
      $('behaviorSeed').setAttribute('aria-invalid',String(!behaviorValid));
      $('apply').disabled=!valid||!behaviorValid;
      const r=game.engine.rules(+raw || 0,room.unitLimit);
      $('description').innerHTML=valid?`${mapPreview(game.map(+raw))}<h3>${r.name} · ${r.extra}</h3>
        <p>${r.desc}${r.effect}</p><p>${game.engine.objective}</p>
        <p>${game.tip}</p>`:'<p class="error">种子范围为 0000 到 9999</p>';
    }
    if(ready)$('random').onclick=()=>{$('number').value=seedText(maps.draw(+$('number').value||0));sync();};
    if(ready)$('autoBehavior').onclick=()=>{$('behaviorSeed').value='';sync();};
    $('behaviorSeed').oninput=$('number').oninput=sync;sync();
    $('behaviorSeed').onkeydown=$('number').onkeydown=e=>{if(e.key==='Enter')$('apply').click();};
    $('apply').onclick=()=>{
      const n=+$('number').value,raw=$('behaviorSeed').value;
      close();
      if(ready){
        room.fixedBehavior=raw===''?null:Number(raw);
        changeSeed(n);
      }
    };
  }
  function help(fromLobby=false) {
    const starter=Guide.starterFor(game,room.unitLimit===200);
    const pages=[
      ['入门示例',`<p>${esc(game.intro||Guide.intro)} ${esc(starter.intro)}</p>
        <div class="sampleHead"><b>${game.id}-starter.js</b>${btn('downloadSample',svg('download')+'下载示例')}</div>
        <pre><code>${CodeEditor.highlight(starter.code)}</code></pre>
        <p>${esc(starter.tip)}</p>
        <p>Upload this script directly. Each side can also download its own template from Match setup.</p>`],
      ['指令与数据',reference(game.reference.slice(Handbook.events.length))],
      ['通用语法',reference(game.syntax||Guide.syntax)],
      ['试玩与上传',reference(Guide.upload)],
      ['事件目录',`<input class="textField" id="eventSearch" type="search" aria-label="搜索事件" placeholder="Search events, descriptions or fields"><div id="eventResults">${reference(Handbook.events)}</div>`],
      ['机制手册',`<div class="sampleHead"><b>${esc(Mechanics.summary)}</b>${btn('getManual','下载手册')}</div>${reference(Mechanics.sections)}`]
    ];
    const ready=room.phase==='ready';
    show('help',svg('code')+' 编程规则 · '+game.name,
      `<div class="guideTabs">${[0,5,4,1,2,3].map(i=>`<button data-page="${i}">${pages[i][0]}</button>`).join('')}</div>
       ${shareTools()}
       <div id="guideContent" class="reference">${pages.map(([,body])=>`<div hidden>${body}</div>`).join('')}</div>`,
      btn('guideRules','本局规则')+btn('ok',ready?(fromLobby?'返回准备':'准备对战'):'返回战场','primary'));
    function page(i) {
      for(const b of document.querySelectorAll('.guideTabs button')) b.setAttribute('aria-pressed',+b.dataset.page===i);
      Array.from($('guideContent').children).forEach((el,k)=>el.hidden=k!==i);
      $('dialogBody').scrollTop=0;
    }
    for(const b of document.querySelectorAll('.guideTabs button')) b.onclick=()=>page(+b.dataset.page);
    $('eventSearch').oninput=e=>{
      const term=e.target.value.trim().toLowerCase();
      const matches=Handbook.events.map(([title,rows])=>[title,rows.filter(row=>
        (title+' '+row.join(' ')).toLowerCase().includes(term))]).filter(([,rows])=>rows.length);
      $('eventResults').innerHTML=matches.length?reference(matches):'<p>No matching events</p>';
    };
    $('getManual').onclick=()=>download(Locale.en?'MECHANICS.en.md':'MECHANICS.md',Mechanics.markdown(),'text/markdown');
    page(0);
    bindShareTools();
    $('downloadSample').onclick=()=>download(game.id+'-starter.js',starter.code+'\n','text/javascript');
    $('ok').onclick=ready?()=>lobby():close;
    $('guideRules').onclick=options;
  }
  function main(){
    if(room.seeking)return;
    if(room.phase==='ready') {
      lobby();ArenaSound.cue('click');
    }
    else if(room.phase==='done') result();
    else {
      room.paused=!room.paused;
      if(room.paused)ArenaSound.stop();else ArenaSound.unlock();
      controls();
    }
  }
  $('start').onclick=main;
  $('progress').oninput=e=>{ArenaSound.stop();seekReplay(+e.target.value);};
  $('utility').onclick=()=>{
    if(room.phase==='ready') {changeSeed(maps.draw(room.seed));ArenaSound.cue('click');notify('新战场 · '+room.map.walls.length+' 块掩体 · '+room.rule.name+' / '+room.rule.extra);}
    else if(room.phase==='replay') {room.seeking=null;if(room.frames.at(-1)!==room.finalFrame)room.frames=[room.finalFrame];room.pos=room.frames.length-1;result();}
    else if(room.phase==='done')fresh();
    else {
      show('confirm','结束本局？','<p>手动结束不会判定胜负。可先查看战报，或直接开始新一局。</p>',btn('stay','继续对局')+btn('stopReport','结束并查看战报')+btn('reset','结束本局','primary'));
      $('stopReport').onclick=()=>{
        if(!room.report){room.finalFrame=room.frames[room.pos];room.tape=RTS.recording(room.sim);RTS.close(room.sim);room.report=room.stats.finish();room.stats=null;}
        room.ending=0;result();
      };
      $('stay').onclick=close;$('reset').onclick=()=>fresh();
    }
  };
  $('seed').onclick=$('rules').onclick=options;
  $('gameVersion').onclick=()=>{
    const language=Locale.en?'en':'zh';
    const sections=Releases.map((entry,i)=>{
      const label=entry.version?'v'+entry.version:entry.commit;
      const archive=entry.commit&&Releases[i-1].version?'<h3>版本编号启用前</h3>':'';
      const items=entry[language].map(line=>`<li>${esc(line)}</li>`).join('');
      return `${archive}<section><h3>${esc(label)} <small>${esc(entry.date)}</small></h3><ul>${items}</ul></section>`;
    });
    show('changelog','更新日志',sections.join(''));
  };
  $('help').onclick=()=>help();
  $('full').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{notify('当前浏览器不支持全屏');}
  };
  if(!document.fullscreenEnabled)$('full').hidden=true;
  document.addEventListener('keydown',e=>{
    if(dialog.open || e.repeat || e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.code==='Escape'){pinned=null;pointer=null;dirty=true;}
    if(e.code==='KeyM'){$('sound').click();$('sound').blur();return;}
    if(e.code==='Space' && !e.target.matches('input')) {e.preventDefault();main();}
  });
  $('language').onclick=()=>{
    Locale.toggle();
    reloadResources();
    game=Games.get('rts');
    // Keep the simulation, active subscriptions and the uploaded code intact.
    if(room.phase==='ready')prepare();
    else room.rule=game.engine.rules(room.seed,room.unitLimit);
    showMap();
    ArenaSound.refreshLanguage();
  };
  $('library').onclick=()=>library();
  $('setup').onclick=()=>lobby();
  addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{
    last=performance.now();
    if(document.hidden)ArenaSound.stop();else if(active())ArenaSound.unlock();
  });
  function draw(now) {
    const dt=Math.max(0,Math.min(250,now-last));last=now;
    // The final blast is presentation-only. Keep the clock and battle log
    // on the actual destruction tick.
    if(active() && room.ending) {
      room.ending+=dt;
      dirty=true;
      if(room.ending>=1000) {result();ArenaSound.cue('finish');}
    } else if(active()) {
      elapsed+=dt*game.engine.hz/1000;
      const ticks=Math.floor(elapsed);elapsed-=ticks;
      if(ticks>0) {
        try{advanceBattle(ticks);}catch(err){scriptError(err);}
      }
    }
    const preview=room.phase==='ready';
    if(dirty || preview && !dialog.open) {
      const shown=perspective(room.frames[room.pos]);
      game.draw(room.frames,room.pos,preview?now*.001:shown.tick/game.engine.hz,preview,room.rule,room.ending,shown);
      Paint.behaviors(shown,$('showActions').getAttribute('aria-pressed')==='true');
      Camera.overview(shown);
      const inspect=!Camera.dragging&&!dialog.open;
      const info=inspect&&game.inspect(shown,pointer,pinned);
      if(inspect&&!info)pinned=null;
      tip.hidden=!info;
      if(info){
        const text=(pinned?'◆ ':'')+info.title+'　'+info.hp+'\n'+info.details+'\n'+info.range;
        if(tip.textContent!==text)setText(tip,text);
        tip.className='p'+info.side;
        const rect=$('field').getBoundingClientRect();
        const x=rect.left+info.x,y=rect.top+info.y;
        tip.hidden=x<0||x>innerWidth||y<0||y>innerHeight;
        tip.style.left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-5,x-tip.offsetWidth/2))+'px';
        tip.style.top=Math.max(5,Math.min(innerHeight-tip.offsetHeight-5,y>=tip.offsetHeight+24?y-tip.offsetHeight-18:y+18))+'px';
      }
      dirty=false;
    }
    requestAnimationFrame(draw);
  }
  $('arena').dataset.game='rts';prepare();showMap();
  requestAnimationFrame(draw);
})();
