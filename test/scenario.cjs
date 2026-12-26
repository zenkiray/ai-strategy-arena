// Test-only adapter for the original scripted physics and event-source fixtures.
// Never bundled. New strategies and all browser tests use BattleOps.compile directly.
const dispatcher=require('../src/events.js');
const checkTimers=require('../src/timer-check.js');
const {binary,constants,sensors,math,queries}=Commander;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const State=require('../src/command-state.js'),Industry=require('../src/industry.js');
  const commands={createGroup:[2,3,4],setGroup:2,joinGroup:2,leaveGroup:1,disbandGroup:1,...State.commands,...Industry.commands,autoScout:1,setStance:[2,3],deploy:2,produce:2,cancelProduction:1,attack:[2,3],defend:[2,3],retreat:1,advance:3,moveTo:3,attackUnit:2,holdPosition:1,follow:2,retreatUnit:1,setFormation:2,setFireMode:2,setCover:2,resupply:1,returnToBase:1,setTowerLayout:1,rebuild:[1,2,4],phase:1};
  const valueSet=new Set([...constants,...sensors,'undefined','PI']);
  const arity=(n,w)=>Array.isArray(w)?w.includes(n):n===w;
  function fail(line,message){throw Object.assign(Error(message),{line});}
  function check(v,l){
    if(typeof v==='number'&&!Number.isFinite(v))fail(l,'计算结果无效，请检查除数和数值范围');
    if(typeof v==='string'&&v.length>512)fail(l,'字符串最多 512 字符');
    return v;
  }
  function literal(n,l){
    if(!n)fail(l,'数组不能包含空位');
    if(n.type==='Literal'&&!n.regex&&!n.bigint)return check(n.value,l);
    if(n.type==='Identifier'&&constants.includes(n.name))return n.name;
    if(n.type==='UnaryExpression'&&n.operator==='-'&&n.argument.type==='Literal'&&typeof n.argument.value==='number')return check(-n.argument.value,l);
    fail(l,'编制与规模只接受 GUNNER、SUPPLY、ENGINEER、SCOUT、路线常量和数字');
  }
  function checkpoint(mem){
    let size=0;
    function copy(v,depth){
      if(depth>16 || (size+=1+(typeof v==='string'?v.length:0))>8192)fail(1,'memory 超过 8192 个存储单位，或嵌套超过 16 层');
      if(!v||typeof v!=='object')return v;
      const result=Array.isArray(v)?[]:Object.create(null);
      for(const k of Object.keys(v)){size+=k.length;result[k]=copy(v[k],depth+1);}
      return result;
    }
    return copy(mem,0);
  }
  // Opening expressions have no access to battlefield queries, orders or mutable state.
  function musterCount(n,line){
    if(n.type==='Literal'&&typeof n.value==='number')return ()=>check(n.value,line);
    if(n.type==='Identifier'&&n.name==='unitLimit')return limit=>limit;
    if(n.type==='BinaryExpression'){
      const left=musterCount(n.left,line),right=musterCount(n.right,line);
      return limit=>binary(n.operator,left(limit),right(limit),line);
    }
    if(n.type==='ConditionalExpression'){
      const test=musterCount(n.test,line),yes=musterCount(n.consequent,line),no=musterCount(n.alternate,line);
      return limit=>test(limit)?yes(limit):no(limit);
    }
    if(n.type==='CallExpression'){
      const cal=n.callee;
      const name=cal.type==='Identifier'?cal.name:
        cal.type==='MemberExpression'&&!cal.computed&&cal.object.name==='Math'?cal.property.name:null;
      if(['floor','ceil','round','min','max'].includes(name)){
        const args=n.arguments.map(arg=>musterCount(arg,line));
        return limit=>check(Math[name](...args.map(f=>f(limit))),line);
      }
    }
    fail(line,'开局人数只支持数字、unitLimit、算术、比较、条件表达式和取整或极值函数');
  }
  function compile(src){
    if(typeof src!=='string'||src.length>131072)fail(1,'RTS 策略最多 128 KiB');
    if(src.length>43690){
      let bytes=0;
      for(const ch of src)bytes+=ch.length>1?4:ch.charCodeAt(0)<128?1:ch.charCodeAt(0)<2048?2:3;
      if(bytes>131072)fail(1,'RTS 策略最多 128 KiB');
    }
    let ast;
    try{ast=acorn.parse(src,{ecmaVersion:2022,locations:true,allowHashBang:false});}
    catch(e){fail(e.loc?.line||1,'语法错误 '+e.message);}
    if(!ast.body.length)fail(1,'请至少写一条指令');
    let nodes=0;
    function inspect(n,d){
      if(!n||typeof n!=='object')return;
      if(d>90||++nodes>36000)fail(n.loc?.start.line||1,'程序结构过大或嵌套过深');
      for(const k of Object.keys(n))if(k!=='loc')inspect(n[k],d+1);
    }
    inspect(ast,0);
    const functions=new Map(),roster=[],steps=[];
    for(const n of ast.body){if(n.type==='EmptyStatement')continue;
      const l=n.loc.start.line;
      if(n.type==='FunctionDeclaration'){
        if(n.async||n.generator||functions.has(n.id.name)||valueSet.has(n.id.name)||own(commands,n.id.name)||own(queries,n.id.name)||own(dispatcher.api,n.id.name))fail(l,'函数名称无效或重复');
        functions.set(n.id.name,{n});continue;
      }
      const call=n.type==='ExpressionStatement'&&n.expression.type==='CallExpression'?n.expression:null;
      const name=call?.callee.name;
      if(name==='design')fail(l,'步兵对抗暂不支持自定义兵种，只可使用 GUNNER、SUPPLY、ENGINEER 和 SCOUT');
      if(name==='muster'){
        if(call.arguments.length!==3)fail(l,name+' 需要 3 个参数');
        const [unit,lane,amount]=call.arguments;
        const type=literal(unit,l),route=literal(lane,l);
        const count=amount.type==='Literal'?literal(amount,l):musterCount(amount,l);
        if(!['TOP','MID','BOTTOM'].includes(route)||typeof count!=='function'&&(!Number.isInteger(count)||count<1))
          fail(l,'请检查编制的路线和正整数数量');
        roster.push({type,lane:route,count,line:l});
      }else steps.push(n);
    }
    const handlers=new Set();
    for(const [key,{n}] of functions){
      if(key==='decide')fail(n.loc.start.line,'旧版 decide 已停用，请改写为事件函数');
      if(Object.hasOwn(dispatcher.catalog.byName,key)){
        if(n.params.length>1)fail(n.loc.start.line,'事件函数只接受一个事件对象');
        handlers.add(key);
      }else if(/^on[A-Z_]/.test(key)||dispatcher.catalog.all.some(e=>e.name.toLowerCase()===key.toLowerCase())){
        const near=dispatcher.catalog.all.find(e=>e.name.toLowerCase()===key.toLowerCase());
        fail(n.loc.start.line,'未知事件函数 '+key+'。'+(near?'请使用 '+near.name:
          '请查阅事件表 v'+dispatcher.catalog.version+'，例如 onMatchStarted。自定义信号由 onSignalReceived 接收。'));
      }
    }
    if(steps.length)fail(steps[0].loc.start.line,'顶层只允许 muster 和具名函数，请将指令放入 onMatchStarted 等事件函数');
    if(!handlers.size)fail(1,'至少声明一个系统事件函数，例如 function onMatchStarted() {}');
    const {invoke,rootSize}=Commander.instructions(functions,handlers,[],new Set(sensors),(name,args,values,l)=>{
          if(own(dispatcher.api,name)){
            if(!arity(args.length,dispatcher.api[name]))fail(l,'参数数量不匹配 '+name);
            return c=>c.bus.call(c,name,values(c),l);
          }
          const table=own(commands,name)?commands:queries;
          if(!own(table,name)||!arity(args.length,table[name]))fail(l,'未知指令或参数数量不匹配 '+name);
          if(table===commands)return c=>{
            if(c.orders.length>=512)fail(l,'每轮最多 512 条指令');
            const a=values(c);
            if(name==='setTowerLayout'){
              const points=a[0];
              a[0]=Array.isArray(points)&&points.length===c.env.towerRules.openingTowers
                ?points.map(p=>({x:p?.x,y:p?.y})):[];
            }else if(name==='setGroup'||name==='setFormation'&&Array.isArray(a[0])){
              const k=name==='setGroup'?1:0;
              if(!Array.isArray(a[k])||!a[k].every(Number.isInteger))fail(l,'需要单位 ID 数组');
              c.charge(a[k].length*6,l);a[k]=a[k].slice();
            }else if(a.some(v=>typeof v==='object'))fail(l,'指令参数需要 ID、名称或数值');
            if(!c.bus.ended)c.orders.push({name,args:a,line:l,source:c.current,rank:c.rank,lease:c.lease});
          };

    });
    function program(env,query,bus){
      let ops=0,allocated=0;
      const mutable=new WeakSet();
      function allow(v){if(v&&typeof v==='object'){mutable.add(v);for(const a of Object.values(v))allow(a);}}
      allow(env.memory);
      const c={bus,env,query,mutable,orders:[],root:new Array(rootSize),depth:0,
        charge(n,l){if((ops+=n)>120000)fail(l,'每轮运算超过 120000 步，请缩小搜索范围');},
        allocate(n,l){if((allocated+=n+1)>12000)fail(l,'每轮临时存储超过 12000 项');},
        create(a,n,l){this.allocate(n,l);mutable.add(a);return a;}};
      bus.dispatch(c,(name,event)=>invoke(c,functions.get(name),[event],functions.get(name).n.loc.start.line));
      return {orders:c.orders,ops,memory:checkpoint(env.memory)};
    }
    return Object.assign(program,{v2:true,apiVersion:dispatcher.catalog.version,roster,handlers,warnings:checkTimers(functions),createBus:()=>new dispatcher.Dispatch(program)});
  }

// Exercise the unchanged battlefield with a prescribed stream of historical
// inputs. Only test fixtures can supply this scheduler, never uploaded code.
function scenario(source){
  if(source.includes('function decide(context)'))return BattleOps.compile(source);
  const fn=compile(source);
  fn.book=BattleOps.book;
  for(const row of fn.roster)if(!BattleOps.models.includes(row.type))throw Error('invalid model');
  for(const n of [120,200])BattleOps.roster(fn,BattleOps.rules(0,n));
  fn.createScheduler=()=>({
    pending:new Map(),completed:[],clear(){},
    collect(s,i,e,q,end){
      const p=s.players[i],result=fn(e,q,p.bus);
      p.memory=result.memory;
      const m=p.metrics;
      m.steps+=result.ops;m.maxSteps=Math.max(m.maxSteps,result.ops);m.decisions++;m.orders+=result.orders.length;
      this.next=result.orders;
    },
    take(){const list=this.next;this.next=null;return list?[list]:[];},
    apply(s,i,orders,execute){execute(orders);}
  });
  return fn;
}
module.exports=scenario;
