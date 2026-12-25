// Advisory only. Follow the timer handler and statically named helpers without
// evaluating strategies. Dynamic task names are resolved by the dispatcher.
function timerWarnings(functions){
  const handler=functions.get('onTimerFired')?.n;
  if(!handler)return [];
  const results=new Map(),active=new Set();
  let budget=36000;
  const event=handler.params[0]?.name;
  function isName(node){
    return event&&node?.type==='MemberExpression'&&node.object.name===event&&
      (node.computed?node.property.value:node.property.name)==='name';
  }
  function branch(state,test,truth){
    if(!state||active.size!==1||test.type!=='BinaryExpression'||!['===','!==','==','!='].includes(test.operator))return state;
    const name=isName(test.left)?test.right.value:isName(test.right)?test.left.value:null;
    if(typeof name!=='string')return state;
    if(truth===test.operator.startsWith('='))return accepts(state,name)?{only:name}:null;
    if(state.only!==undefined)return state.only===name?null:state;
    return {except:new Set([...state.except,name])};
  }
  function accepts(state,name){
    return state.only!==undefined?state.only===name:!state.except.has(name);
  }
  function visit(n,state){
    if(!n||!state||--budget<0||results.size>=8)return state;
    if(n.type==='BlockStatement'){
      for(const item of n.body){
        state=visit(item,state);
        if(!state||budget<0)break;
      }
      return state;
    }
    if(n.type==='LogicalExpression'&&n.operator!=='??'){
      visit(n.left,state);
      visit(n.right,branch(state,n.left,n.operator==='&&'));
      return state;
    }
    if(n.type==='ConditionalExpression'){
      visit(n.test,state);
      visit(n.consequent,branch(state,n.test,true));
      visit(n.alternate,branch(state,n.test,false));
      return state;
    }
    if(n.type==='IfStatement'){
      visit(n.test,state);
      const yes=visit(n.consequent,branch(state,n.test,true));
      const no=visit(n.alternate,branch(state,n.test,false));
      return yes&&no?state:yes||no;
    }
    if(n.type==='CallExpression'){
      const api=n.callee.name,arg=n.arguments[0];
      if(api==='after'||api==='at'){
        const same=active.size===1&&isName(arg);
        const task=same?state.only??event+'.name':arg?.value;
        if(typeof task==='string'&&(same||accepts(state,task)))
          results.set(n.start,{code:'TIMER_RENEWAL',api,task,line:n.loc.start.line});
      }else if(functions.has(api)&&!active.has(api)&&active.size<16){
        active.add(api);
        visit(functions.get(api).n.body,state);
        active.delete(api);
      }
    }
    for(const key of Object.keys(n)){
      const child=n[key];
      if(Array.isArray(child)){
        for(const item of child){if(budget<0)break;visit(item,state);}
      }else if(child?.type)visit(child,state);
    }
    return n.type==='ReturnStatement'?null:state;
  }
  active.add(handler.id.name);
  visit(handler.body,{except:new Set()});
  return [...results.values()].sort((a,b)=>a.line-b.line);
}
if(typeof module!=='undefined')module.exports=timerWarnings;
