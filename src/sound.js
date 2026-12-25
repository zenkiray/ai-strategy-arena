// The spectator plays recorded effects. The simulation and battle report stay silent.
const ArenaSound=(()=>{
  const $=id=>document.getElementById(id);
  const button=$('sound'), slider=$('volume'), panel=$('audioControls');
  const key='code-arena.audio.v1';
  let enabled=true,level=60,ctx,output,limiter,loading,epoch=0,unavailable=false;
  const buffers=new Map(),active=new Set(),last=new Map();
  // Level, minimum interval in real seconds, priority, optional source clip.
  const mix={
    click:[.32,.06,1],start:[.58,.15,4],finish:[1,.15,4],
    hit:[.84,.11,3],point:[.34,.75,3],
    deploy:[.115,3.2,1],rifle:[.24,.17,1],cannon:[.56,.24,2],heavy:[.62,.53,2],
    armor:[.20,.16,1],boom:[.68,.28,3],
    mg:[.34,.046,1],field:[.55,.26,2,'cannon'],shell:[.51,.24,2,'boom']
  };
  function update(save) {
    slider.value=enabled?level:0;
    $('level').textContent=slider.value+'%';
    button.setAttribute('aria-pressed',String(enabled));
    button.title=(enabled?'静音':'开启音效')+' (M) · 滑动调节音量';
    if(output)output.gain.setTargetAtTime(+slider.value/100,ctx.currentTime,.012);
    if(save)try {localStorage.setItem(key,JSON.stringify({enabled,level}));} catch {}
  }
  try {
    const prefs=JSON.parse(localStorage.getItem(key));
    if(prefs && typeof prefs.enabled==='boolean' && prefs.level>0 && prefs.level<=100) {
      enabled=prefs.enabled;level=+prefs.level;
    }
  } catch {} // Some file:// browsers disallow storage.
  update(false);

  function disable() {
    unavailable=true;
    button.disabled=true;button.title='当前浏览器无法播放音效';
    button.setAttribute('aria-pressed','false');slider.disabled=true;
    stop();
  }
  // Called synchronously from a user gesture, including before a lengthy match preflight.
  function unlock() {
    if(!enabled || unavailable)return;
    try {
      if(!ctx) {
        ctx=new (window.AudioContext || window.webkitAudioContext)();
        limiter=ctx.createDynamicsCompressor();
        limiter.threshold.value=-13;limiter.knee.value=9;limiter.ratio.value=6;
        limiter.attack.value=.003;limiter.release.value=.15;
        output=ctx.createGain();output.gain.value=level/100;
        limiter.connect(output);output.connect(ctx.destination);
        loading=Promise.all(Object.keys(soundClips).map(async name=>{
          try {
            const bytes=Uint8Array.from(atob(soundClips[name]),ch=>ch.charCodeAt(0));
            buffers.set(name,await ctx.decodeAudioData(bytes.buffer));
          } catch {} // A missing clip must not interrupt a match.
        })).then(()=>{if(!buffers.size)disable();});
      }
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
      return loading;
    } catch {disable();}
  }
  function fade(voice) {
    active.delete(voice);
    const t=ctx.currentTime;
    voice.gain.gain.setTargetAtTime(0,t,.004);
    voice.source.stop(t+.022);
  }
  function stop() {
    epoch++;
    for(const voice of active)fade(voice);
    last.clear();
  }
  const machineGuns=['mgClose','mgHeavy','mgField'];
  let previousShot;
  function machineGunClip(distance,heavy){
    const preferred=distance>.72?'mgField':heavy?'mgHeavy':'mgClose';
    const pool=machineGuns.filter(k=>k!==previousShot&&buffers.has(k));
    const key=pool.includes(preferred)&&Math.random()<.64?preferred:pool[Math.floor(Math.random()*pool.length)];
    return previousShot=key||machineGuns.find(k=>buffers.has(k))||'rifle';
  }
  function play(name,pan=0,volume=1,delay=0,rate=1,distance=0,heavy=false) {
    const [level,gap,priority,sample=name]=mix[name];
    if(!enabled||document.hidden||ctx?.state!=='running')return;
    const t=ctx.currentTime;
    if(t-(last.get(name)??-1)<gap)return;
    const clip=name==='mg'?machineGunClip(distance,heavy):sample;
    const buffer=buffers.get(clip);
    if(!buffer)return;
    // Cap the combined voices even during a 200 vs 200 barrage.
    if(active.size>=8) {
      let oldest;
      for(const v of active)if(!oldest || v.priority<oldest.priority)oldest=v;
      if(oldest.priority>priority)return;
      fade(oldest);
    }
    last.set(name,t);
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;source.playbackRate.value=rate;
    gain.gain.value=level*volume;
    source.connect(gain);
    if(pan && ctx.createStereoPanner) {
      const stereo=ctx.createStereoPanner();stereo.pan.value=pan;
      gain.connect(stereo);stereo.connect(limiter);
    } else gain.connect(limiter);
    const voice={source,gain,priority};
    active.add(voice);
    source.onended=()=>active.delete(voice);
    if (clip==='rifle') {
      // Use one report from the recorded burst per actual round. A cancelled
      // burst must not leave phantom shots in the spectator audio.
      const offset=name==='mg' ? .093 : 0;
      gain.gain.setValueAtTime(level*volume,t+delay+.055/rate);
      gain.gain.linearRampToValueAtTime(0,t+delay+.089/rate);
      source.start(t+delay,offset,.09);
    } else source.start(t+delay);
  }
  function cue(name,delay=0) {
    const ticket=epoch;
    unlock()?.then(()=>{if(ticket===epoch)play(name,0,1,delay);});
  }
  function toggle() {
    enabled=!enabled;
    update(true);
    if(enabled)cue('click');else stop();
  }
  button.onclick=()=>{button.focus({preventScroll:true});toggle();};
  slider.oninput=()=>{
    enabled=+slider.value>0;
    if(enabled){level=+slider.value;unlock();}else stop();
    update(true);
  };
  slider.onchange=()=>cue('click');
  panel.onpointerleave=e=>{
    if(e.pointerType==='mouse' && !e.buttons && panel.contains(document.activeElement))document.activeElement.blur();
  };
  panel.onkeydown=e=>{if(e.key==='Escape')e.target.blur();};

  // Consume only ticks crossed by playback. Scrubbing and painting a frame never call this.
  function advance(frames,from,to,view,side=-1) {
    if(!enabled || !ctx || ctx.state!=='running' || unavailable)return;
    const batch=new Map();
    const {x,y,zoom}=view||{x:720,y:405,zoom:1};
    // Collapse simultaneous shots. Prefer events near the camera, averaging comparable sources.
    function add(name,pos,volume=1,delay=0,rate=1,heavy=false) {
      const dx=(pos.x-x)*zoom/720,dy=(pos.y-y)*zoom/405;
      const distance=Math.max(Math.abs(dx),Math.abs(dy));
      const weight=volume/(1+Math.max(0,distance-.8)*1.6);
      const pan=Math.max(-.78,Math.min(.78,dx*.75));
      const item=batch.get(name);
      if(!item)batch.set(name,{weight,sum:weight,pan:pan*weight,delay,rate,distance,heavy});
      else {
        item.sum+=weight;item.pan+=pan*weight;
        if(weight>item.weight){item.weight=weight;item.rate=rate;item.distance=distance;item.heavy=heavy;}
      }
    }
    for(let i=from+1;i<=to;i++) {
      const f=frames[i],prev=frames[i-1];
      if(f.posts) {
        for(let j=0;j<f.posts.length;j++) {
          const post=f.posts[j];
          if(post.owner>=0 && post.owner!==prev.posts[j].owner)add('point',post,1.6);
        }
      }
      for(const e of f.events) {
        if(side>=0&&e.i!==side&&!e.spotted)continue;
        const pos=e.point;
        switch(e.kind) {
          case 'deploy':add('deploy',pos,1,0,.82);break;
          case 'shot':
            if(e.type==='GUNNER')add('mg',pos,.85,0,1.02);
            else if(e.type==='FORT')add('mg',pos,1,0,.92,true);
            else add('rifle',pos,.58,0,1.2);
            break;
          case 'impact':
            if(e.type==='BASE')add('boom',pos,.82,0,1.1);
            else if(e.hits?.length) add('hit',pos,.25);
            break;
          case 'boom':if(e.type==='BASE'||e.type==='FORT'||e.type==='FACTORY')add('boom',pos,1);break;
        }
      }
    }
    for(const [name,s] of batch) {
      const variation=(name==='point'||name==='deploy')?1:.95+Math.random()*.1;
      play(name,s.pan/s.sum,s.weight,s.delay,s.rate*variation,s.distance,s.heavy);
    }
  }
  return {unlock,stop,cue,advance,refreshLanguage:()=>update(false)};
})();
