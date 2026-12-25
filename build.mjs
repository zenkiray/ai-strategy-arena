// Build a single offline file and both sets of documentation from the game contract.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {bilingual,pageLabels} from './src/localize.mjs';
import {validateReleases,changelog} from './src/releases.mjs';
const read=file=>readFileSync(new URL('src/'+file,import.meta.url),'utf8');
const write=(file,text)=>writeFileSync(new URL(file,import.meta.url),text);
const releases=JSON.parse(read('releases.json'));
validateReleases(releases);
const gameVersion=releases[0].version;
const source=name=>read(name+'.js');
const bundle=names=>names.map(name=>bilingual(source(name))).join('\n;\n');
const page=read('page.html').replaceAll('{{GAME_VERSION}}',gameVersion).replace(/<meta [^>]*data-template-only>\n/,'');
const locale=source('locale').replace('/* STATIC_LABELS */{}',()=>JSON.stringify(pageLabels(page)));
const effects=new URL('src/sfx/',import.meta.url);
const clips=Object.fromEntries(readdirSync(effects).filter(name=>name.endsWith('.mp3')&&!['laser.mp3','reflect.mp3','charge.mp3','shield.mp3'].includes(name))
  .sort().map(name=>[name.slice(0,-4),readFileSync(new URL(name,effects),'base64')]));
const core=[source('vendor/acorn'),source('event-catalog'),source('locales/events.en'),
  bundle(['intel','strategic-intel','command','event-sources','events','timer-check','commander','brain','factory','construction','ops','geometry','rts'])].join('\n;\n');

const resources=`
let Games,Guide,Handbook,Mechanics,Tactics,DisplayCatalog;
function reloadResources(){
  UnitAI.refreshLanguage();
  DisplayCatalog=Locale.en?englishCatalog(EventCatalog):EventCatalog;
  const material=(function(EventCatalog){
    ${bundle(['tactics'])}
    const Handbook=Locale.en?(()=>{${source('locales/handbook.en')};return Handbook;})():(()=>{${source('handbook')};return Handbook;})();
    ${bundle(['games'])}
    const Guide=Locale.en?(()=>{${source('locales/guide.en')};return Guide;})():(()=>{${source('guide')};return Guide;})();
    ${source('mechanics')}
    return {Games,Guide,Handbook,Mechanics,Tactics};
  })(DisplayCatalog);
  ({Games,Guide,Handbook,Mechanics,Tactics}=material);
}
reloadResources();`;
const js=['"use strict";','/* '+read('vendor/acorn.LICENSE')+' */','const soundClips='+JSON.stringify(clips),
  'const Releases='+JSON.stringify(releases),'const GameVersion=Releases[0].version',
  locale,core,bundle(['terrain','units','editor','paint','camera','report','sound','library','map-pool']),resources,bundle(['app'])].join('\n;\n');
new Script(js,{filename:'index.html'});
const html=page.replace('/* ARENA_CSS */',()=>read('ui.css')).replace('/* ARENA_JS */',()=>js.replace(/<\/script/gi,'<\\/script'));
for(const en of [false,true]){
  const {guide,manual,briefs,examples}=runInNewContext(core+'\n;\n'+resources+`
    const game=Games.get('rts');
    for(const {code} of game.presets)game.compile(code);
    const briefs=[false,true].map(large=>Guide.forAI(game,729,large));
    // Keep historical download paths while showing each universal template only once.
    const scripts={vector:Tactics.flank,ember:Tactics.line,mass:Tactics.flank,reserve:Tactics.line,
      siege:Tactics.siege,commander:Tactics.drill,groups:Tactics.groups,awareness:Tactics.aware,
      cover:Tactics.cover,engineer:Tactics.engineering,headquarters:Tactics.headquarters};
    const examples=Object.entries(scripts).map(([key,text])=>({name:'rts-'+key+(Locale.en?'.en':'')+'.js',text}));
    ({guide:Guide.markdown(Games.values()),manual:Mechanics.markdown(),briefs,examples})
  `,{GameVersion:gameVersion,Locale:{en},Paint:{},BattleReport:{}});
  for(const {name,text} of [...briefs,...examples])write('examples/'+name,text);
  write(en?'STRATEGY.en.md':'STRATEGY.md',guide);
  write(en?'MECHANICS.en.md':'MECHANICS.md',manual);
}
write('CHANGELOG.md',changelog(releases));
write('index.html',html);
