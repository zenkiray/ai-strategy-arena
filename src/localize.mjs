// Compile only developer-authored UI literals. Interpolated values (team names,
// uploaded code, notes) never enter the phrase translator.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const acorn=createRequire(import.meta.url)('./vendor/acorn.js');
const read=name=>JSON.parse(readFileSync(new URL('./locales/'+name+'.en.json',import.meta.url),'utf8'));
const words=Object.assign({},read('ui'),read('engine'),read('report'),read('examples'));
const han=/[\u4e00-\u9fff]+(?:[\u4e00-\u9fff，。、《》【】「」？！：；（）]*[\u4e00-\u9fff。？！：])?/gu;
export function english(text){
  return text.replace(han,key=>{
    if(!Object.hasOwn(words,key))throw Error('Missing English text: '+key);
    return words[key];
  }).replaceAll('「','“').replaceAll('」','”').replaceAll('，',', ').replaceAll('、',', ').replaceAll('。','. ').replaceAll('（',' (').replaceAll('）',')').replaceAll('：',': ').replaceAll('　','  ');
}
export function bilingual(source){
  const changes=[];
  function walk(node,parent){
    if(!node||typeof node!=='object')return;
    if(node.type==='Literal'&&typeof node.value==='string'&&/[\p{Script=Han}，、。【】「」（）]/u.test(node.value)){
      const value='(Locale.en?'+JSON.stringify(english(node.value))+':'+JSON.stringify(node.value)+')';
      const key=parent.type==='Property'&&parent.key===node&&!parent.computed;
      changes.push([node.start,node.end,key?'['+value+']':value]);
    }else if(node.type==='TemplateElement'){
      const raw=node.value.raw;
      const value=raw.replace(han,w=>'${Locale.en?'+JSON.stringify(english(w))+':'+JSON.stringify(w)+'}');
      if(value!==raw)changes.push([node.start,node.end,value]);
    }else for(const v of Object.values(node))walk(v,node);
  }
  walk(acorn.parse(source,{ecmaVersion:2022}));
  for(const [a,b,text] of changes.sort((a,b)=>b[0]-a[0]))source=source.slice(0,a)+text+source.slice(b);
  return source;
}
export function pageLabels(html){
  const labels={};
  for(const m of html.matchAll(han))labels[m[0]]=english(m[0]);
  return labels;
}
