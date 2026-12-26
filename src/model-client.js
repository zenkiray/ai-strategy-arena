// The only module that reads credentials or issues model requests.
const ModelClient=(()=>{
  const prefix='ai-strategy-arena.models.';
  function endpoint(raw){
    const u=new URL(raw.trim());
    if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.hash)throw Error('URL');
    u.pathname=u.pathname.replace(/\/+$/,'');
    if(!u.pathname.endsWith('/chat/completions')){
      u.pathname=(u.pathname==='/'?'/v1':u.pathname)+'/chat/completions';
    }
    return u.href;
  }
  function settings(storage){
    function read(key){
      try{return storage?.getItem(prefix+key);}catch{return null;}
    }
    function write(key,value){
      try{if(storage){storage.setItem(prefix+key,value);return true;}}catch{}
      return false;
    }
    const sides=[0,1].map(i=>{
      let data;
      try{data=JSON.parse(read(i));}catch{}
      const cfg={enabled:data?.enabled===true};
      for(const k of ['url','key','model','prompt'])cfg[k]=typeof data?.[k]==='string'?data[k]:'';
      return cfg;
    });
    const interval=Number(read('interval'));
    return {sides,interval:Number.isInteger(interval)&&interval>=1&&interval<=120?interval:5,
      save(i){return write(i,JSON.stringify(sides[i]));},
      setInterval(n){this.interval=n;return write('interval',String(n));}};
  }
  function metrics(){
    return {requests:0,stages:{SETUP:0,START:0,BATTLE:0,URGENT:0,TEST:0},responses:0,
      inputTokens:0,outputTokens:0,totalTokens:0,unknown:0,latencyMs:0,averageMs:null,
      failed:0,timeouts:0,cancelled:0,pending:0,lastError:''};
  }
  function usage(m,u){
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    const input=u?.prompt_tokens,output=u?.completion_tokens;
    if(valid(input))m.inputTokens+=input;
    if(valid(output))m.outputTokens+=output;
    if(valid(u?.total_tokens))m.totalTokens+=u.total_tokens;
    else if(valid(input)&&valid(output))m.totalTokens+=input+output;
    if(!valid(input)||!valid(output))m.unknown++;
  }
  const codes=['AUTH','LIMIT','NETWORK','TIMEOUT','HTTP','FORMAT','CANCELLED','CONTEXT','SETUP'];
  const errorCode=err=>codes.includes(err?.message)?err.message:'NETWORK';
  async function request(cfg,messages,stage,m,signal,timeout=30000){
    const url=endpoint(cfg.url),headers={'Content-Type':'application/json'};
    if(cfg.key)headers.Authorization='Bearer '+cfg.key;
    const controller=new AbortController(),begin=performance.now();
    const abort=()=>controller.abort();
    if(signal?.aborted)throw Error('CANCELLED');
    signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,timeout);
    m.requests++;m.stages[stage]++;m.pending++;
    let parsed;
    try{
      const response=await fetch(url,{method:'POST',headers,redirect:'error',credentials:'omit',
        referrerPolicy:'no-referrer',signal:controller.signal,
        body:JSON.stringify({model:cfg.model.trim(),messages,stream:false})});
      const raw=await response.text();
      if(controller.signal.aborted)throw Error('CANCELLED');
      m.latencyMs+=performance.now()-begin;m.responses++;m.averageMs=Math.round(m.latencyMs/m.responses);
      try{parsed=JSON.parse(raw);}catch{}
      if(!response.ok){
        if([401,403].includes(response.status))throw Error('AUTH');
        if(response.status===429){
          const err=Error('LIMIT'),delay=response.headers.get('Retry-After');
          if(delay)err.retry=Math.max(0,Number.isFinite(Number(delay))?Number(delay):((Date.parse(delay)-Date.now())/1000)||0);
          throw err;
        }
        if(response.status===413||parsed?.error?.code==='context_length_exceeded')throw Error('CONTEXT');
        throw Error('HTTP');
      }
      let list;
      try{list=JSON.parse(parsed?.choices?.[0]?.message?.content);}catch{}
      if(!Array.isArray(list)||list.length>DecisionContract.limit)throw Error('FORMAT');
      m.lastError='';
      return list;
    }catch(err){
      const code=signal?.aborted?(signal.reason==='TIMEOUT'?'TIMEOUT':'CANCELLED'):
        controller.signal.aborted?'TIMEOUT':errorCode(err);
      if(code==='CANCELLED')m.cancelled++;
      else {m.failed++;m.lastError=code;if(code==='TIMEOUT')m.timeouts++;}
      throw Object.assign(Error(code),{retry:err.retry||0});
    }finally{
      usage(m,parsed?.usage);m.pending--;
      clearTimeout(timer);signal?.removeEventListener('abort',abort);
    }
  }
  return {settings,endpoint,metrics,request,errorCode};
})();
if(typeof module!=='undefined')module.exports=ModelClient;
