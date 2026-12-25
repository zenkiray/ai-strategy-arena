// Strategy interpreter. Acorn only parses syntax. Player text never becomes
// native JS. Calls resolve to a closed table, data has no prototype access.
const Commander=(()=>{
  const checkTimers=typeof timerWarnings==='undefined'?require('./timer-check.js'):timerWarnings;
  const dispatcher=typeof BattleEvents==='undefined'?require('./events.js'):BattleEvents;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const constants='GUNNER SUPPLY ENGINEER FORT BASE ALL TOP MID BOTTOM ENEMY AUTO HOLD RETURN_FIRE LINE COLUMN WEDGE SPREAD BALANCED ASSAULT CAUTIOUS MANUAL PREFER OFF'.split(' ');
  const sensors='time tick side seed funds income economy capacity deployReady baseHP enemyBaseHP units enemyUnits posts enemyPosts gunners enemyGunners carriers enemyCarriers engineers enemyEngineers lowAmmo emptyAmmo cargo returning frontX frontY enemyNearBase memory home enemyBase myTowers enemyTowers myUnits enemies objectives terrain myTowerSites queue factory contacts unitLimit'.split(' ');
  const commands={createGroup:[2,3,4],setGroup:2,joinGroup:2,leaveGroup:1,disbandGroup:1,setStance:[2,3],deploy:2,produce:2,cancelProduction:1,attack:[2,3],defend:[2,3],retreat:1,advance:3,moveTo:3,attackUnit:2,holdPosition:1,follow:2,retreatUnit:1,setFormation:2,setFireMode:2,setCover:2,resupply:1,rebuild:[1,2],repair:[1,2],phase:1};
  const queries={...dispatcher.field.api,getStrategicReport:[0,1],group:1,findCover:[2,3],distance:2,nearest:2,clearLine:4,nextStep:4,quote:1,random:0,byId:1};
  const math='min max abs sqrt sin cos tan atan2 hypot floor ceil round pow sign log exp'.split(' ');
  const valueSet=new Set([...constants,...sensors,'undefined','PI']);
  const arity=(n,w)=>Array.isArray(w)?w.includes(n):n===w;
  function fail(line,message){throw Object.assign(Error(message),{line});}
  function safeKey(k,line){
    if(typeof k!=='string' && !Number.isInteger(k))fail(line,'下标须为整数或字符串');
    if(k==='constructor'||k==='prototype'||k==='__proto__'||String(k).length>96)fail(line,'无效字段名');
    return k;
  }
  function primitive(v,l){
    if(typeof v==='object' && v!==null)fail(l,'运算需要标量');
    return v;
  }
  function check(v,l){
    if(typeof v==='number'&&!Number.isFinite(v))fail(l,'计算结果无效，请检查除数和数值范围');
    if(typeof v==='string'&&v.length>512)fail(l,'字符串最多 512 字符');
    return v;
  }
  function binary(op,a,b,l){
    if(op==='==='||op==='==')return a===b;
    if(op==='!=='||op==='!=')return a!==b;
    primitive(a,l);primitive(b,l);
    switch(op){
      case '+':return check(a+b,l);case '-':return check(a-b,l);
      case '*':return check(a*b,l);case '/':return check(a/b,l);case '%':return check(a%b,l);
      case '**':return check(a**b,l);case '>':return a>b;case '<':return a<b;
      case '>=':return a>=b;case '<=':return a<=b;
      default:fail(l,'不支持运算符 '+op);
    }
  }
  function literal(n,l){
    if(!n)fail(l,'数组不能包含空位');
    if(n.type==='Literal'&&!n.regex&&!n.bigint)return check(n.value,l);
    if(n.type==='Identifier'&&constants.includes(n.name))return n.name;
    if(n.type==='UnaryExpression'&&n.operator==='-'&&n.argument.type==='Literal'&&typeof n.argument.value==='number')return check(-n.argument.value,l);
    fail(l,'编制与规模只接受 GUNNER、SUPPLY、ENGINEER、路线常量和数字');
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
        // Before the site API, the built-in squad strategy used rebuild() for recruitment.
        const legacyRoster=n.id.name==='rebuild'&&!n.params.length;
        if(n.async||n.generator||functions.has(n.id.name)||valueSet.has(n.id.name)||(!legacyRoster&&own(commands,n.id.name))||own(queries,n.id.name)||own(dispatcher.api,n.id.name))fail(l,'函数名称无效或重复');
        functions.set(n.id.name,{n});continue;
      }
      const call=n.type==='ExpressionStatement'&&n.expression.type==='CallExpression'?n.expression:null;
      const name=call?.callee.name;
      if(name==='league'){
        if(call.arguments.length!==1||literal(call.arguments[0],l)!==200)fail(l,'旧版规模声明仅接受 league(200)');
        // Older uploads may include a size declaration. The lobby now owns the match rules.
        continue;
      }
      if(name==='design')fail(l,'步兵对抗暂不支持自定义兵种，只可使用 GUNNER、SUPPLY 和 ENGINEER');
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
    let obsoleteRepair=false;
    for(const [key,{n}] of functions){
      // Keep existing libraries readable. Retired repair calls never spend money.
      if(key==='onCommandRepairPressure'){obsoleteRepair=true;continue;}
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
    // Each variable resolves at parse time to a slot in a per-call frame.
    let scope=new Map(),slots=0,local=false,loops=0;
    const BREAK=Symbol(),CONTINUE=Symbol(),VOID=Symbol();
    function declare(n,constant){
      const name=n.name,l=n.loc.start.line;
      if(n.type!=='Identifier'||valueSet.has(name)||functions.has(name)||scope.has(name))fail(l,'变量名冲突或不支持解构 '+(name||''));
      const entry={slot:slots++,local,constant};scope.set(name,entry);return entry.slot;
    }
    function resolve(n,write=false){
      const l=n.loc.start.line;
      if(n.type==='Identifier'){
        const v=scope.get(n.name);
        if(!v||write&&v.constant)fail(l,'未知变量或不能改写 '+n.name);
        return c=>[v.local?c.vars:c.root,v.slot];
      }
      if(n.type!=='MemberExpression'||n.optional)fail(l,'无效字段访问');
      const object=expr(n.object),key=n.computed?expr(n.property):()=>n.property.name;
      if(!n.computed)safeKey(n.property.name,l);
      return c=>{
        const obj=object(c),k=safeKey(key(c),l);
        if(obj==null||!['object','string'].includes(typeof obj))fail(l,'无法访问字段 '+k);
        if(write){
          if(!c.mutable.has(obj))fail(l,'只能改写自建对象、数组和 memory');
          if(Array.isArray(obj)&&(!Number.isInteger(k)||k<0||k>obj.length||k>=1024))fail(l,'数组只可顺序写入，最多 1024 项');
          if(!own(obj,k))c.allocate(1,l);
        }
        return [obj,k];
      };
    }
    function expr(n){
      if(!n)fail(1,'请检查表达式或数组空位');
      const l=n.loc.start.line,run=expression(n,l);
      return c=>{c.charge(1,l);return run(c);};
    }
    function expression(n,l){
      const op=n.operator;
      switch(n.type){
        case 'Literal':{const v=literal(n,l);return ()=>v;}
        case 'Identifier':{
          if(constants.includes(n.name))return ()=>n.name;
          if(n.name==='PI')return ()=>Math.PI;
          if(n.name==='undefined')return ()=>undefined;
          if(valueSet.has(n.name))return c=>c.env[n.name];
          const slot=resolve(n);return c=>{const [a,k]=slot(c);return a[k];};
        }
        case 'MemberExpression':{
          const ref=resolve(n);return c=>{const [a,k]=ref(c);return own(a,k)?a[k]:undefined;};
        }
        case 'ArrayExpression':{
          if(n.elements.length>1024)fail(l,'数组过长');
          const items=n.elements.map(expr);
          return c=>c.create(items.map(fn=>fn(c)),items.length,l);
        }
        case 'ObjectExpression':{
          const fields=n.properties.map(p=>{
            if(p.type!=='Property'||p.kind!=='init'||p.computed||p.method)fail(l,'仅支持普通数据字段');
            return [safeKey(p.key.name??p.key.value,l),expr(p.value)];
          });
          return c=>{const a=c.create(Object.create(null),fields.length,l);for(const [k,f] of fields)a[k]=f(c);return a;};
        }
        case 'BinaryExpression':case 'LogicalExpression':{
          const a=expr(n.left),b=expr(n.right);
          if(op==='&&')return c=>a(c)&&b(c);
          if(op==='||')return c=>a(c)||b(c);
          if(op==='??')return c=>a(c)??b(c);
          return c=>binary(op,a(c),b(c),l);
        }
        case 'UnaryExpression':{
          const a=expr(n.argument);
          if(op==='!')return c=>!a(c);
          if(op==='-'||op==='+')return c=>check(primitive(a(c),l)*(op==='-'?-1:1),l);
          fail(l,'不支持运算符 '+op);break;
        }
        case 'ConditionalExpression':{
          const t=expr(n.test),a=expr(n.consequent),b=expr(n.alternate);return c=>t(c)?a(c):b(c);
        }
        case 'UpdateExpression':case 'AssignmentExpression':{
          const ref=resolve(n.left||n.argument,true),right=n.right?expr(n.right):()=>1;
          return c=>{
            const [o,k]=ref(c),v=own(o,k)?o[k]:undefined;
            if(op==='??='&&v!=null)return v;
            const value=right(c);
            o[k]=op==='='||op==='??='?value:binary(op.slice(0,-1),v,value,l);
            return n.right||n.prefix?o[k]:v;
          };
        }
        case 'CallExpression':{
          const cal=n.callee;
          if(n.optional||n.arguments.length>32)fail(l,'调用形式不受支持');
          const args=n.arguments.map(expr),values=c=>args.map(f=>f(c));
          let name=cal.name;
          if(name==='repair')obsoleteRepair=true;
          if((name==='deploy'||name==='produce')&&n.arguments[0]?.name==='FORT')fail(l,'机枪塔不可生产');
          if(cal.type==='MemberExpression'&&!cal.computed){
            name=cal.property.name;
            if(cal.object.name!=='Math'){
              const object=expr(cal.object);
              if(!['push','pop','includes','slice','indexOf','shift'].includes(name))fail(l,'不支持该数组操作 '+name);
              return c=>{
                const a=object(c),v=values(c);if(!Array.isArray(a))fail(l,'需要数组');
                if(name!=='push')c.charge(a.length,l);
                if(name==='includes'||name==='indexOf')return a[name](v[0]);
                if(name==='slice'){
                  if(!v.every(Number.isInteger))fail(l,'slice 需要整数');
                  return c.create(a.slice(...v),a.length,l);
                }
                if(!c.mutable.has(a))fail(l,'战场数组只读');
                if(name==='push'){
                  if(a.length+v.length>1024)fail(l,'数组最多 1024 项');
                  c.allocate(v.length,l);return a.push(...v);
                }
                return name==='pop'?a.pop():a.shift();
              };
            }
            if(!math.includes(name))fail(l,'不支持该 Math 方法');
          }else if(cal.type!=='Identifier')fail(l,'只允许按名称调用函数');
          if(handlers.has(name))fail(l,'事件函数由系统调度，请用 emit 或辅助函数');
          if(own(dispatcher.api,name)){
            if(!arity(args.length,dispatcher.api[name]))fail(l,'参数数量不匹配 '+name);
            return c=>c.bus.call(c,name,values(c),l);
          }
          if(functions.has(name)&&(name!=='rebuild'||!args.length))return c=>invoke(c,functions.get(name),values(c),l);
          if(math.includes(name))return c=>{
            const v=values(c);
            if(!v.every(Number.isFinite))fail(l,'数学函数需要数字');
            return check(Math[name](...v),l);
          };
          const table=own(commands,name)?commands:queries;
          if(!own(table,name)||!arity(args.length,table[name]))fail(l,'未知指令或参数数量不匹配 '+name);
          if(table===commands)return c=>{
            if(c.orders.length>=512)fail(l,'每轮最多 512 条指令');
            const a=values(c);
            if(name==='setGroup'||name==='setFormation'&&Array.isArray(a[0])){
              const k=name==='setGroup'?1:0;
              if(!Array.isArray(a[k])||!a[k].every(Number.isInteger))fail(l,'需要单位 ID 数组');
              c.charge(a[k].length*6,l);a[k]=a[k].slice();
            }else if(a.some(v=>typeof v==='object'))fail(l,'指令参数需要 ID、名称或数值');
            if(!c.bus.ended)c.orders.push({name,args:a,line:l,source:c.current,rank:c.rank,lease:c.lease});
          };
          return c=>c.query(name,values(c),l,c);
        }
        default:fail(l,'不支持的表达式 '+n.type);
      }
    }
    function invoke(c,f,params,l){
      if(++c.depth>24)fail(l,'函数调用超过 24 层');
      c.charge(f.size+3,l);
      const old=c.vars;c.vars=params;c.vars.length=f.size;
      const result=f.run(c);c.vars=old;c.depth--;
      return result===VOID?undefined:result?.value;
    }
    function block(list){
      const saved=scope;scope=new Map(scope);
      const seq=list.map(statement);scope=saved;
      return c=>{for(const run of seq){const value=run(c);if(value!==undefined)return value;}};
    }
    function statement(n){
      const l=n.loc.start.line;
      switch(n.type){
        case 'EmptyStatement':return ()=>{};
        case 'BlockStatement':return block(n.body);
        case 'VariableDeclaration':{
          const inside=local,entries=n.declarations.map(d=>[declare(d.id,n.kind==='const'),d.init?expr(d.init):()=>undefined]);
          return c=>{for(const [k,run] of entries)(inside?c.vars:c.root)[k]=run(c);};
        }
        case 'ExpressionStatement':{
          const run=expr(n.expression);return c=>{run(c);};
        }
        case 'ReturnStatement':{
          if(!local)fail(l,'return 只能在函数内');
          const run=n.argument&&expr(n.argument);return c=>run?{value:run(c)}:VOID;
        }
        case 'IfStatement':{
          const t=expr(n.test),yes=statement(n.consequent),no=n.alternate&&statement(n.alternate);
          return c=>t(c)?yes(c):no?no(c):undefined;
        }
        case 'BreakStatement':case 'ContinueStatement':
          if(!loops||n.label)fail(l,'无效跳转');
          return ()=>n.type==='BreakStatement'?BREAK:CONTINUE;
        case 'WhileStatement':case 'ForStatement':case 'ForOfStatement':{
          const saved=scope;scope=new Map(scope);
          let init=null,arr,k;
          if(n.type==='ForOfStatement'){
            if(n.left.type!=='VariableDeclaration'||n.left.declarations.length!==1)fail(l,'使用 for (const u of myUnits)');
            arr=expr(n.right);k=declare(n.left.declarations[0].id,n.left.kind==='const');
          }else if(n.init)init=n.init.type==='VariableDeclaration'?statement(n.init):expr(n.init);
          const test=n.test&&expr(n.test),update=n.update&&expr(n.update),inside=local;
          loops++;const body=statement(n.body);loops--;scope=saved;
          return c=>{
            if(init)init(c);
            const items=arr&&arr(c);
            if(arr&&!Array.isArray(items))fail(l,'for of 需要数组');
            for(let j=0;arr?j<items.length:!test||test(c);j++){
              c.charge(3,l);if(arr)(inside?c.vars:c.root)[k]=items[j];
              const v=body(c);
              if(v===BREAK)break;
              if(v!==undefined&&v!==CONTINUE)return v;
              if(update)update(c);
            }
          };
        }
        default:fail(l,'不支持的语句 '+n.type);
      }
    }
    const rootSize=slots,globalScope=scope;
    local=true;
    for(const f of functions.values()){
      slots=0;scope=new Map(globalScope);
      f.n.params.forEach(p=>declare(p,false));
      f.run=statement(f.n.body);f.size=slots;
      if(f.size>256)fail(f.n.loc.start.line,'函数局部变量过多');
    }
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
    return Object.assign(program,{v2:true,apiVersion:dispatcher.catalog.version,roster,handlers,obsoleteRepair,warnings:checkTimers(functions),createBus:()=>new dispatcher.Dispatch(program)});
  }
  return {compile,constants,sensors,commands,queries,math,catalog:dispatcher.catalog,field:dispatcher.field};
})();
if(typeof module!=='undefined')module.exports=Commander;
