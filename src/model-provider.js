// One policy per side per match. All rates use match time, independent of render FPS.
const ModelProvider=(()=>{
  function program(cfg,interval,usage,opening={roster:[]}){
    const policy={
      usage,sites:ModelContext.sites,errorCode:ModelClient.errorCode,unlockAt:0,normalAt:0,retryAt:0,failures:0,locked:false,
      allowed(tick,urgent){
        return !this.locked&&tick>=this.retryAt&&(urgent||tick>=this.normalAt);
      },
      started(job){
        this.lastStarted=job.id;
        if(!job.urgent)this.normalAt=job.tick+interval*EventCatalog.hz;
      },
      settled(tick,job,error){
        if(job.id<=this.unlockAt||job.id<(this.latest||0))return;
        this.latest=job.id;
        if(!error){this.failures=0;this.retryAt=0;return;}
        if(error.message==='AUTH'){this.locked=true;return;}
        const delay=Math.max(error.retry||0,Math.min(30,5*2**Math.min(3,this.failures++)));
        this.retryAt=tick+Math.ceil(delay*EventCatalog.hz);
      },
      unlock(){this.unlockAt=this.lastStarted||0;this.locked=false;this.retryAt=0;this.failures=0;}
    };
    const adapter=BattleOps.provider((c,signal)=>ModelClient.request(cfg,ModelContext.messages(c,cfg.prompt),
      c.urgent?'URGENT':c.phase,usage,signal),30);
    return {...adapter,opening,policy};
  }
  async function setup(cfg,map,rule,side,usage,signal){
    const c=DecisionRuntime.opening(map,rule,BattleOps.book,side);
    const list=await ModelClient.request(cfg,ModelContext.messages(c,cfg.prompt),'SETUP',usage,signal);
    try{
      const opening=DecisionRuntime.deployment(list);
      BattleOps.roster(opening,rule);
      // Exercise placement, overlap and terrain checks without stepping the match.
      const programs=[0,1].map(i=>({...BattleOps.provider(()=>[]),opening:i===side?opening:{roster:[]}}));
      const sim=RTS.create(map,programs,0,rule.limit);
      if(sim.players[side].setupError)throw Error();
      return opening;
    }catch{usage.failed++;usage.lastError='SETUP';throw Error('SETUP');}
  }
  async function test(cfg,signal){
    const usage=ModelClient.metrics();
    const list=await ModelClient.request(cfg,[{role:'user',content:'Reply with exactly this JSON array and no other text: [{"action":"note","text":"OK"}]'}],'TEST',usage,signal);
    try{if(!list.length)throw Error();list.forEach((row,i)=>DecisionContract.parse(row,i));}
    catch{throw Error('FORMAT');}
    return usage;
  }
  return {program,setup,test};
})();
if(typeof module!=='undefined')module.exports=ModelProvider;
