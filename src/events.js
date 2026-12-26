// One isolated dispatcher per player. Subscribers, chain budgets and timers
// are independent of both the battlefield detectors and the script interpreter.
const BattleEvents=(()=>{
  const catalog=typeof EventCatalog==='undefined'?require('./event-catalog.js'):EventCatalog;
  const Feed=typeof OrderFeed==='undefined'?require('./order-feed.js'):OrderFeed;
  const Sources=typeof EventSources==='undefined'?require('./event-sources.js'):EventSources;
  const field=typeof FieldIntel==='undefined'?require('./intel.js'):FieldIntel;
  const {keys:K,hz,period:round,byName}=catalog;
  const api={...Sources.commandAPI,watchArea:[1,4,5],note:1,emit:[2,3,4],after:2,every:2,at:2,cancel:1,priority:[1,2],watchGroup:[2,3,4,5,6],watchFunds:1};
  const fail=(line,message)=>{throw Object.assign(Error(message),{line});};
  const ratio=n=>Number.isFinite(n)&&n>=0&&n<=1;
  const nameOk=v=>typeof v==='string'&&v.trim()&&v.length<=32;
  function duration(seconds,line){
    if(!Number.isFinite(seconds)||seconds<0||seconds>Number.MAX_SAFE_INTEGER/hz)fail(line,'时间须为有效的非负秒数');
    return Math.ceil(seconds*(hz/round))*round;
  }
  function payload(data,line){
    let left=512;
    function copy(v,d){
      if(d>5||(left-=1+(typeof v==='string'?v.length:0))<0)fail(line,'信号数据超过 512 项或 5 层');
      if(!v||typeof v!=='object')return v;
      const out=Array.isArray(v)?[]:Object.create(null);
      for(const key of Object.keys(v)){left-=key.length;out[key]=copy(v[key],d+1);}
      return out;
    }
    return copy(data,0);
  }
  class Dispatch{
    constructor(program){
      this.handlers=program?.handlers??new Set(catalog.all.map(e=>e.name));
      this.unified=!program;
      this.sources=new Sources(this.handlers,(kind,fields,observed)=>this.system(kind,fields,observed));
      this.pending=[];this.timers=new Map();this.gen=new Map();this.serial=0;
      this.feed=new Feed();
      this.log=[];this.stats={counts:Object.create(null),peak:0,stopped:0,omitted:0};
    }
    get history(){return this.sources.history;}
    get command(){return this.sources.command;}
    trace(event,action,line=0,details){
      const row={time:this.now/hz,chain:event.chain.id,depth:event.depth,trigger:event.data.time,event:event.data.kind,
        subject:event.data.name||event.data.group||event.data.id||event.data.lane||'',action,line,...details};
      if(this.log.length<1800)this.log.push(row);
      else{this.stats.omitted++;if(details?.stopped)this.log[1799]=row;}
    }
    stop(event,reason,line=event.line||0,timer){
      this.stats.stopped++;
      // An unrelated dropped signal must not hide the rejected timer call.
      const key=timer?'timerWarned':'warned';
      if(event.chain[key])return;
      event.chain[key]=true;
      const task=timer?timer.api+'('+JSON.stringify(timer.task)+') · ':'';
      const action='中止 · '+task+reason;
      this.trace(event,action,line,{stopped:true,...timer});
      if(timer&&!this.timerWarning)this.timerWarning='L'+line+' · '+action;
    }
    root(kind,fields={},tick=this.now){
      return {data:{kind,time:tick/hz,...fields},chain:{id:++this.serial,start:tick,children:0},depth:0,origin:tick};
    }
    enqueue(e,due){
      if(this.pending.length>=2048)return this.stop(e,'事件队列已满');
      e.due=due;this.pending.push(e);
      this.stats.peak=Math.max(this.stats.peak,this.pending.length);
    }
    system(kind,fields,observed=this.now){
      if(!byName[kind])throw Error('未定义的事件 '+kind);
      if(!this.handlers.has(kind))return;
      const e=this.root(kind,fields,observed);
      e.gen=this.gen.get(fields?.group)||0;
      this.enqueue(e,this.unified&&byName[kind].urgent?observed:observed+round*byName[kind].delay);
    }
    child(c,kind,fields,line,api){
      const p=c.current,chain=p.chain;
      if(p.depth>=12||++chain.children>64){
        const reason=p.depth>=12?'事件链深度已达 12':'后续事件已达 64';
        this.stop(p,reason,line,api?{api,task:fields.name}:undefined);return;
      }
      return {data:{kind,time:this.now/hz,...fields},origin:this.now,chain,depth:p.depth+1,line};
    }
    call(c,fn,args,line){
      if(fn==='note'){
        if(typeof args[0]!=='string'||args[0].length>96)fail(line,'战报标注最多 96 字');
        this.feed.message(c.orders.length,fn,args);
        c.current.note=args[0];this.trace(c.current,args[0],line);return;
      }
      if(this.ended)return;
      const [a,b,d,e,f,g]=args;
      if(++this.calls>512)fail(line,'每轮最多 512 次事件 API 调用');
      if(Object.hasOwn(Sources.commandAPI,fn)){
        const value=this.command.call(c,fn,args,line);
        if(fn==='setCommandGoal'||fn==='cancelCommandGoal')this.feed.message(c.orders.length,fn,args);
        return value;
      }
      if(fn==='priority'){
        if(!Number.isInteger(a)||a<0||a>100)fail(line,'优先级应为 0 至 100 的整数');
        c.rank=a;c.lease=b===undefined?0:duration(b,line);return;
      }
      if(fn==='watchArea'){
        if(!nameOk(a))fail(line,'区域名限 1 至 32 字');
        if(args.length===1)return this.sources.zones.delete(a);
        if(![b,d,e].every(Number.isFinite)||b<0||b>1440||d<0||d>810||e<=0||e>1800||
           !Number.isInteger(f??5)||(f??5)<1||(f??5)>200)fail(line,'请检查区域中心、半径和人数阈值');
        const last=this.sources.zones.get(a);
        if(!last&&this.sources.zones.size>=16)fail(line,'最多监听 16 个区域');
        if(last&&last.x===b&&last.y===d&&last.radius===e&&last.threshold===(f??5))return;
        this.sources.zones.set(a,{x:b,y:d,radius:e,threshold:f??5,version:++this.sources.areaSeq,seen:new Set()});
        return;
      }
      if(fn==='watchFunds'){
        if(!Number.isFinite(a)||a<0)fail(line,'资金阈值应为非负数');
        this.sources.fund=a;return;
      }
      if(fn==='watchGroup'){
        const cfg={low:b,recover:d??b/2,loss:e??.5,ready:f??.8,radius:g??90};
        if(!nameOk(a)||a.length>24||![b,cfg.recover,cfg.loss,cfg.ready].every(ratio)||cfg.recover>=b||
           !cfg.loss||!cfg.ready||!Number.isFinite(cfg.radius)||cfg.radius<1||cfg.radius>1500)fail(line,'检查组名、比例和集结半径，恢复线须低于缺弹线');
        if(!this.sources.watch.has(a)&&this.sources.watch.size>=200)fail(line,'最多监听 200 个兵团');
        this.sources.watch.set(a,cfg);return;
      }
      if(fn==='emit'){
        if(!(nameOk(a)||Number.isInteger(a))||!nameOk(b))fail(line,'emit 需要目标与信号名');
        const delay=Math.max(round*byName[K.SignalReceived].delay,duration(e??0,line));
        const key=JSON.stringify([c.current.chain.id,a,b]);
        if(this.signals.has(key))return;
        this.signals.add(key);
        const next=this.child(c,K.SignalReceived,{target:a,name:b},line);
        if(!next)return;
        next.data.data=payload(d??null,line);
        next.generation=this.gen.get(a)||0;
        next.deadline=(c.current.deadline??this.now+30*hz);
        this.enqueue(next,this.now+delay);this.trace(c.current,'发送 '+b+' → '+a,line);return;
      }
      if(!nameOk(a))fail(line,'定时任务名应为 1 至 32 字符');
      if(fn==='cancel')return this.timers.delete(a);
      if(!this.timers.has(a)&&this.timers.size>=32)return this.stop(c.current,'最多 32 个任务',line,{api:fn,task:a});
      const ticks=duration(b,line);
      if(fn==='at'&&b*hz<=this.now)fail(line,'at 必须指定未来时刻');
      if(fn==='every'&&b<1)fail(line,'周期至少 1 秒');
      const next=this.child(c,K.TimerFired,{name:a},line,fn);
      if(!next)return;
      next.due=fn==='at'?ticks:this.now+Math.max(round,ticks);
      next.interval=fn==='every'?ticks:0;
      this.timers.set(a,next);
    }
    disband(name){
      this.gen.set(name,(this.gen.get(name)||0)+1);
      this.sources.disband(name);
    }
    phaseChanged(parent,name){
      if(!this.handlers.has(K.MatchPhaseChanged))return;
      const next=this.child({current:parent},K.MatchPhaseChanged,{name},0);
      if(next)this.enqueue(next,this.now+round*byName[K.MatchPhaseChanged].delay);
    }
    prepare(p,env,result){
      this.now=env.tick;this.calls=0;this.signals=new Set();this.ready=[];
      if(result!==undefined){
        this.ended=true;this.pending=[];this.timers.clear();
        this.ready.push(this.root(K.MatchEnded,{result}));return;
      }
      if(!env.tick)this.ready.push(this.root(K.MatchStarted));
      this.sources.observe(p,env);
      const waiting=[];
      for(const event of this.pending){
        if(event.due>this.now){waiting.push(event);continue;}
        const target=event.data.target,group=event.data.group;
        if(event.deadline!==undefined&&event.deadline<this.now){
          this.stop(event,'信号已过期');continue;
        }
        if(event.data.kind===K.SignalReceived&&target!=='ALL'&&target!=='BASE'){
          if(typeof target==='string'?(!p.groups.has(target)||event.generation!==(this.gen.get(target)||0)):!this.sources.prev.mine.has(target)){
            this.stop(event,'收件对象失效');continue;
          }
        }
        if(group&&byName[event.data.kind].domain==='Group'&&event.gen!==(this.gen.get(group)||0))continue;
        if(group&&event.data.kind===K.GroupAmmoLow&&!this.sources.groups.get(group)?.low)continue;
        if(group&&event.data.kind===K.GroupAmmoRecovered&&this.sources.groups.get(group)?.low)continue;
        this.ready.push(event);
      }
      this.pending=waiting;
    }
    dispatch(c,run){
      const deliver=e=>{
        const k=e.data.kind;
        if(byName[k].domain==='Command'&&!this.command.valid(e.data))return;
        if(byName[k].domain==='Area'&&this.sources.zones.get(e.data.name)?.version!==e.data.version)return;
        if(!this.handlers.has(k))return;
        c.current=e;c.rank=undefined;c.lease=0;
        this.stats.counts[k]=(this.stats.counts[k]||0)+1;
        const data={kind:k,domain:byName[k].domain,time:e.data.time,deliveredAt:this.now/hz,
          chainId:e.chain.id,depth:e.depth,...catalog.project(k,e.data)};
        run(k,data);
      };
      for(const e of this.ready)deliver(e);
      // Earlier callbacks may cancel or replace a timer already due this round.
      for(const [key,t] of Array.from(this.timers)){
        if(t.due>this.now||this.timers.get(key)!==t)continue;
        let event=t;
        if(t.interval){
          t.due+=t.interval;
          event=this.root(K.TimerFired,{name:key});
        }else this.timers.delete(key);
        event.origin=this.now;event.data.time=this.now/hz;
        deliver(event);
      }
    }
  }
  return {Dispatch,api,catalog,field};
})();
if(typeof module!=='undefined')module.exports=BattleEvents;
