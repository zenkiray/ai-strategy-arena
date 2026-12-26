// Model configuration belongs to the room. Never put a key in generated HTML.
const ModelUI=(()=>{
  const t=(zh,en)=>Locale.en?en:zh;
  const $=id=>document.getElementById(id);
  function issue(code){
    return ({
      PARAMS:t('额外参数需为有效的 JSON 对象','Extra parameters must be a valid JSON object'),
      RESERVED:t('不能覆盖 model、messages、stream 或认证字段','Model, messages, stream and credentials are reserved'),
      WRAPPER:t('请直接填写 extra_body 内的字段','Enter the fields inside extra_body directly'),
      CONFLICT:t('已有自定义思考参数，请选择「服务默认」或移除冲突字段','Remove custom thinking fields or select Service default'),
      AUTH:t('鉴权失败，请更新密钥','Authorization failed. Update the key.'),
      NETWORK:t('连接失败，请检查地址、跨域和浏览器权限','Check URL, CORS and browser permissions'),
      TIMEOUT:t('请求超时','Request timed out'),
      LIMIT:t('服务限流','Rate limited'),
      FORMAT:t('回复需要 JSON 命令数组','Expected a JSON command array'),
      HTTP:t('请求被拒绝，请检查模型、地址和额外参数','Check model, URL and extra parameters'),
      CONTEXT:t('模型上下文不足','Model context too small'),
      SETUP:t('部署不合法，将使用默认编制','Invalid deployment. Defaults will apply.')
    })[code]||code;
  }
  function create(storage,room,esc){
    const settings=ModelClient.settings(storage),configs=settings.sides;
    const stages=[{},{}];
    let unsaved=false;
    const enabled=i=>configs[i].enabled;
    const any=()=>configs.some(c=>c.enabled);
    const modelName=i=>configs[i].model.trim()||t('大模型','Model');
    function valid(i){
      try{
        ModelClient.resolveParameters(configs[i]);
        return !!(configs[i].model.trim()&&ModelClient.endpoint(configs[i].url));
      }catch{return false;}
    }
    function reset(i,keep=false){
      const old=stages[i];
      old.controller?.abort();
      stages[i]={usage:keep?old.usage:undefined};
    }
    function save(i){
      unsaved=!settings.save(i);
      if($('modelWarning'))$('modelWarning').textContent=warning();
    }
    function warning(){
      return (unsaved?t('保存失败，仅本页有效。','Storage unavailable. Session only. '):'')+
        t('密钥在此浏览器明文保存，同源脚本可读取。请仅使用可信地址。连接测试、部署和作战可能计费。',
          'Keys are saved in plaintext and accessible to same-origin scripts. Use trusted URLs. Tests, deployments and battles can incur charges.');
    }
    function mode(i){
      return `<div class="controllerMode" role="group" aria-label="${t('指挥方式','Controller')}">
        <button id="scriptMode${i}" aria-pressed="${!enabled(i)}">${t('策略脚本','Script')}</button>
        <button id="modelMode${i}" aria-pressed="${enabled(i)}">${t('大模型','AI model')}</button></div>`;
    }
    function form(i){
      return `<div class="modelForm">
        <label>API URL<input class="textField" id="url${i}" type="url" spellcheck="false" placeholder="https://…/v1" autocomplete="off"></label>
        <label>${t('模型名称','Model ID')}<input class="textField" id="model${i}" autocomplete="off" placeholder="model-id" maxlength="160"></label>
        <label>API Key · ${t('可选','optional')}<button id="forget${i}">${t('清除密钥','Clear key')}</button><input class="textField" id="key${i}" type="password" autocomplete="new-password"></label>
        <label>${t('战术提示词','Tactical instructions')}<textarea id="prompt${i}" class="textField" maxlength="4096" placeholder="${t('留空由模型自主决策','Leave blank for autonomous command')}"></textarea></label>
        <div class="modelParams">
          <label for="thinkingMode${i}">${t('关闭深度思考','Disable thinking')}</label>
          <select id="thinkingMode${i}">
            <option value="auto"></option>
            <option value="deepseek">DeepSeek · thinking</option>
            <option value="qwen">Qwen · enable_thinking</option>
            <option value="vllm">vLLM · chat_template_kwargs</option>
            <option value="effort">OpenAI · reasoning_effort</option>
            <option value="think">think = false</option>
            <option value="default">${t('服务默认','Service default')}</option>
          </select>
          <button type="button" id="editExtra${i}" aria-controls="extraBox${i}" aria-expanded="false"></button>
        </div>
        <div id="extraBox${i}" class="extraBox" hidden>
          <label>${t('额外请求参数 · JSON 对象','Extra request parameters · JSON object')}
            <textarea id="extra${i}" class="textField" rows="3" spellcheck="false" placeholder='{"temperature":0.3,"max_tokens":512}'></textarea>
          </label>
          <small>${t('直接写请求体字段，无需 extra_body。请勿填写密钥。','Use top-level fields without extra_body. Do not enter credentials.')}</small>
        </div>
        <div class="modelTools tools"><button id="test${i}">${t('测试连接','Test connection')}</button>
        <button id="deploy${i}">${t('战前部署','Plan deployment')}</button></div>
        <small role="status" id="connection${i}"></small></div>`;
    }
    function options(){
      if(!any())return '';
      return `<label class="sizeMode">${t('普通决策间隔 · 双方统一（秒）','Model decision interval · both sides (s)')}
        <input type="number" min="1" max="120" step="1" id="modelInterval" value="${settings.interval}"></label>`;
    }
    function status(i){
      if(!$('connection'+i))return;
      const a=stages[i],cfg=configs[i];
      const select=$('thinkingMode'+i),extra=$('extra'+i);
      let problem='',resolved;
      try{resolved=ModelClient.resolveParameters(cfg);}catch(e){problem=issue(e.message);}
      const hint={custom:t('自定义','Custom'),default:t('请选接口','Select API'),qwen:'Qwen',deepseek:'DeepSeek'};
      select.options[0].textContent=t('自动','Auto')+(cfg.thinkingMode==='auto'&&resolved?' · '+hint[resolved.mode]:'');
      select.title=problem||select.selectedOptions[0].textContent;
      extra.setCustomValidity(problem);
      const edit=$('editExtra'+i);
      edit.textContent=t('额外参数','Extra JSON')+(cfg.extra.trim()?' •':'')+(edit.getAttribute('aria-expanded')==='true'?' ▴':' ▾');
      edit.classList.toggle('error',!!problem);
      const disabled=!!(problem||a.controller)||!valid(i);
      for(const id of ['test','deploy'])$(id+i).disabled=disabled;
      const msg=$('connection'+i);
      msg.className=a.error||problem?'error':a.opening||a.test?'valid':'';
      let url=t('填写服务地址和模型名称','Enter URL and model ID');
      if(cfg.url)try{url=ModelClient.endpoint(cfg.url);}catch{url=t('请填写完整 HTTP(S) 地址','Enter a complete HTTP(S) URL');}
      msg.title=url;
      const parts=[];
      if(problem)parts.push(problem);
      if(a.error)parts.push(issue(a.error));
      if(a.controller)parts.push(t('请求中，开战无需等待…','Request pending. Start anytime…'));
      if(a.test)parts.push(t('已连接','Connected')+' · '+a.test.averageMs+' ms · '+tokens(a.test));
      if(a.opening){
        const r=BattleOps.roster(a.opening,room.rule);
        parts.push(t('部署就绪','Deployed')+' · '+r.total+'/'+room.unitLimit+' · '+r.cost+'/'+room.rule.budget);
      }
      msg.textContent=parts.join(' / ')||url;
    }
    async function send(i,setup){
      const a=stages[i],cfg=configs[i];
      if(a.controller||!valid(i))return;
      const {signal}=a.controller=new AbortController();
      a.error=null;
      if(setup)a.opening=null;else a.test=null;
      status(i);
      try{
        if(setup)a.opening=await ModelProvider.setup(cfg,room.map,room.rule,i,a.usage??=ModelClient.metrics(),signal);
        else a.test=await ModelProvider.test(cfg,signal);
      }catch(e){a.error=ModelClient.errorCode(e);}
      finally{
        if(stages[i]===a){
          a.controller=null;status(i);
          if(room.phase==='ready'&&$('lines'+i))hud(i,$('lines'+i));
        }
      }
    }
    function toggle(i,on){
      if(enabled(i)===on)return;
      configs[i].enabled=on;reset(i,true);save(i);
    }
    function bind(i,refresh,update){
      $('modelMode'+i).onclick=()=>{toggle(i,true);refresh();};
      $('scriptMode'+i).onclick=()=>{toggle(i,false);refresh();};
      if(!enabled(i))return;
      const cfg=configs[i];
      $('editExtra'+i).onclick=()=>{
        const box=$('extraBox'+i);
        box.hidden=!box.hidden;
        $('editExtra'+i).setAttribute('aria-expanded',String(!box.hidden));
        status(i);
        if(!box.hidden)$('extra'+i).focus();
      };
      for(const name of ['url','model','key','prompt','thinkingMode','extra']){
        const el=$(name+i);
        el.value=cfg[name];
        el.oninput=()=>{
          if(name==='url'&&cfg.url!==el.value)cfg.key=$('key'+i).value='';
          cfg[name]=el.value;reset(i,true);save(i);status(i);update();
        };
      }
      $('forget'+i).onclick=()=>{$('key'+i).value='';$('key'+i).oninput();};
      $('test'+i).onclick=()=>send(i,false);
      $('deploy'+i).onclick=()=>send(i,true);
      status(i);
    }
    function bindInterval(update){
      const el=$('modelInterval');
      if(el)el.oninput=()=>{
        if(el.value&&el.validity.valid){
          if(!settings.setInterval(el.valueAsNumber)){unsaved=true;$('modelWarning').textContent=warning();}
          for(const i of [0,1])if(enabled(i))hud(i,$('lines'+i));
        }
        update();
      };
    }
    function launch(i){
      const a=stages[i],usage=a.usage||ModelClient.metrics();
      reset(i);
      return ModelProvider.program(configs[i],settings.interval,usage,a.opening||undefined);
    }
    const tokens=m=>(m.unknown||m.pending?(m.totalTokens?m.totalTokens+' + ?':'?'):m.totalTokens)+' tokens';
    function hud(i,el){
      const m=room.report?.teams[i].modelUsage||room.sim?.programs[i].policy?.usage;
      const a=stages[i];
      const retry=room.sim?.programs[i]?.policy?.retryAt-room.sim?.tick;
      const state=room.phase==='ready'?(a.opening?t('部署就绪','Deployed'):valid(i)?t('准备就绪','Ready'):t('待配置','Setup needed')):
        room.report?t('本局用量','Match usage'):m?.lastError?issue(m.lastError)+(retry>0?' · '+Math.ceil(retry/RTS.hz)+t(' 秒后重试','s to retry'):''):m?.pending?t('决策中','Thinking'):t('执行中','Active');
      const info=m?m.requests+t(' 次 · ',' calls · ')+tokens(m)+' · '+(m.averageMs??'—')+' ms':
        t('决策间隔 ','Interval ')+settings.interval+' s · '+(configs[i].prompt.trim()?t('自定义战术','Custom tactics'):t('自主决策','Autonomous'));
      if(el.dataset.state===state+info)return;
      el.dataset.state=state+info;
      el.innerHTML=`<span class="${m?.lastError?'error':'valid'}">${esc(state)}</span><small>${esc(info)}</small>`;
    }
    function details(i,show,close,team){
      const p=room.sim?.programs[i].policy;
      const m=room.report?.teams[i].modelUsage||p?.usage;
      if(!m)return;
      const auth=room.phase==='playing'&&!room.report;
      show('modelDetails',team,`<h3>${esc(modelName(i))}</h3>
        <p>${esc(issue(m.lastError))}</p><p>${m.requests}${t(' 次请求',' calls')} · ${tokens(m)} · ${m.averageMs??'—'} ms</p>
        <p>${t('输入 / 输出 / 用量未知','Input / output / unknown usage')}　${m.inputTokens} / ${m.outputTokens} / ${m.unknown}</p>
        <p>${t('失败 / 超时 / 取消','Failures / timeouts / cancellations')}　${m.failed} / ${m.timeouts} / ${m.cancelled}</p>
        ${auth?'<label>API Key · '+esc(new URL(configs[i].url).host)+'<input id="newKey" class="textField" type="password" autocomplete="new-password"></label>':''}`,
        auth?'<button class="primary" id="retryKey">'+t('更新密钥并恢复','Update key and resume')+'</button>':'');
      if(auth)$('retryKey').onclick=()=>{
        configs[i].key=$('newKey').value.trim();save(i);p.unlock();close();
      };
    }
    return {enabled,any,valid,modelName,reset,mode,form,options,warning,toggle,bind,bindInterval,status,launch,hud,details};
  }
  return {create};
})();
