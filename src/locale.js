const Locale=(()=>{
  const key='ai-strategy-arena.language';
  const query=new URLSearchParams(location.search).get('lang');
  let selected=query;
  if(!['en','zh'].includes(selected))try{selected=localStorage.getItem(key);}catch{}
  let en=selected==='en';
  const labels=/* STATIC_LABELS */{};
  const updates=[];
  // Bind the original static nodes once, before any player content exists.
  function bind(value,set){
    if(value==="中文"||!value||!/\p{Script=Han}/u.test(value))return;
    const translated=value.replace(/[\u4e00-\u9fff]+(?:[\u4e00-\u9fff，。、《》【】「」？！：；（）]*[\u4e00-\u9fff。？！：])?/gu,t=>labels[t]||t);
    updates.push(()=>set(en?translated:value));
  }
  for(const el of document.querySelectorAll('main,main *,dialog,dialog *')){
    for(const attr of ['title','aria-label'])bind(el.getAttribute(attr),v=>el.setAttribute(attr,v));
    for(const n of el.childNodes)if(n.nodeType===3)bind(n.data,v=>n.data=v);
  }
  function apply(){
    document.documentElement.lang=en?'en':'zh-Hans';
    document.title=en?'AI Strategy Arena · Command Front':'AI 弈场 · 指令前线';
    for(const update of updates)update();
    document.getElementById('language').setAttribute('aria-label',en?'切换至中文':'Switch to English');
  }
  function toggle(){
    en=!en;
    try{localStorage.setItem(key,en?'en':'zh');}catch{}
    if(query)try{
      const url=new URL(location.href);url.searchParams.set('lang',en?'en':'zh');history.replaceState(null,'',url);
    }catch{}
    apply();
  }
  apply();
  return {get en(){return en;},toggle};
})();
