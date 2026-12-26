// Persist source text and selections only. All imports pass the same compiler
// as new uploads. IDs stay stable when strategies are renamed or reordered.
const StrategyLibrary=(()=>{
  const previousKey='ai-strategy-arena.rts.library.events.v5';
  const key='ai-strategy-arena.rts.library.decide.v7';
  const defaults=['VECTOR','EMBER'];
  function validateTeams(names){
    if(!Array.isArray(names)||names.length!==2||names.some(n=>typeof n!=='string'||!n.trim()||n.length>12||/[\x00-\x1f]/.test(n)))
      throw Error('阵营名请填写 1 至 12 个字符');
    const clean=names.map(n=>n.trim());
    if(clean[0]===clean[1]||clean.includes('平局'))throw Error('请使用不同的阵营名，不能使用“平局”');
    return clean;
  }
  function label(name){
    if(typeof name!=='string'||!name.trim()||name.length>40||/[\x00-\x1f]/.test(name))throw Error('策略名请填写 1 至 40 个字符');
    return name.trim();
  }
  function unique(items,base){
    let title=base;
    for(let n=2;items.some(v=>v.name===title);n++){
      const suffix=' ('+n+')';
      title=base.slice(0,40-suffix.length)+suffix;
    }
    return title;
  }
  function create(compile,storage){
    let items=[],teams=defaults.slice(),picks=[null,null],next=1,previous=null,warning='';
    function snapshot(){
      return JSON.stringify({format:key,teams,picks:picks.map(v=>v?.id??null),
        items:items.map(({id,name,file,source})=>({id,name,file,source}))});
    }
    function save(){
      try{
        if(storage.getItem(key)!==previous){
          warning='另一页面已更新策略库。请先导出本页备份，再刷新并合并。';return;
        }
        const json=snapshot();
        storage.setItem(key,json);previous=json;warning='';
      }catch{warning='本次修改仅在当前页面有效。请导出备份，避免刷新后丢失。';}
    }
    function parse(text){
      const data=JSON.parse(text);
      if(data?.format!==key||!Array.isArray(data.items)||!Array.isArray(data.picks)||data.picks.length!==2)throw Error('请选择本游戏导出的策略库备份');
      const names=validateTeams(data.teams),ids=new Map(),labels=new Set();
      const records=data.items.map(row=>{
        const {id,file,source}=row,name=label(row.name);
        if(!Number.isSafeInteger(id)||id<1||id>1e9||ids.has(id)||labels.has(name)||typeof file!=='string'||file.length>255||typeof source!=='string')throw Error('备份中的策略记录无效');
        const entry={id,name,file,source,program:compile(source)};
        ids.set(id,entry);labels.add(name);
        return entry;
      });
      const selected=data.picks.map(id=>{
        if(id===null)return null;
        if(!ids.has(id))throw Error('备份中的对战选择无效');
        return ids.get(id);
      });
      return {names,records,selected};
    }
    try{
      const raw=storage.getItem(key);
      if(raw===null&&storage.getItem(previousKey)){
        const old=JSON.parse(storage.getItem(previousKey));
        teams=validateTeams(old.teams);
        warning='API v7 · 旧策略保留在原库，请用 decide(context) 重写。';
      }
      if(raw!==null){
        const data=parse(raw);
        items=data.records;teams=data.names;picks=data.selected;previous=raw;
        for(const item of items)next=Math.max(next,item.id+1);
      }
    }catch{warning='无法读取本地策略库，当前为临时模式。请导出备份。';}
    function add(file,source,name){
      const program=compile(source);
      const base=name===undefined?(file.replace(/\.(js|txt)$/i,'').trim().slice(0,40)||'未命名策略'):label(name);
      const item={id:next++,name:unique(items,base),file,source,program};
      items.push(item);return item;
    }
    function merge(data){
      const mapped=new Map();
      let added=0;
      for(const row of data.records){
        let item=items.find(v=>v.name===row.name&&v.source===row.source);
        if(!item){
          item={...row,id:next++,name:unique(items,row.name)};
          items.push(item);added++;
        }
        mapped.set(row,item);
      }
      teams.splice(0,2,...data.names);
      picks.splice(0,2,...data.selected.map(v=>mapped.get(v)||null));
      save();return added;
    }
    function rename(item,value){
      const name=label(value);
      if(items.some(v=>v!==item&&v.name===name))throw Error('策略名已存在，请换一个名称');
      item.name=name;save();
    }
    function remove(item){
      const idx=items.indexOf(item);
      if(idx<0)return;
      items.splice(idx,1);
      for(const i of [0,1])if(picks[i]===item)picks[i]=null;
      save();
    }
    function clear(){
      // The room holds references to these arrays. Persist the reset in one write.
      items.length=0;
      picks.fill(null);
      save();
    }
    return {items,teams,picks,save,add,merge,parse,rename,remove,clear,snapshot,validateTeams,get warning(){return warning;}};
  }
  return {create};
})();
if(typeof module!=='undefined')module.exports=StrategyLibrary;
