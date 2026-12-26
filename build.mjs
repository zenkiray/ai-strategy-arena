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
// API definitions, examples and AI briefs are shared across all UI languages.
const core=[source('vendor/acorn'),source('event-catalog'),
  bundle(['intel','strategic-intel','command','group-support','command-state','recon','event-sources','order-feed','events','production-plan','decision-contract','decision','factory','construction','industry','commander','brain','ops','geometry','rts']),
  ...['tactics','handbook','guide','locales/events.zh'].map(source)].join('\n;\n');

const resources=`
let Games,Mechanics;
function reloadResources(){
  UnitAI.refreshLanguage();
  const material=(function(){
    ${source('mechanics')}
    ${bundle(['games'])}
    return {Games,Mechanics};
  })();
  ({Games,Mechanics}=material);
}
reloadResources();`;
const js=['"use strict";','/* '+read('vendor/acorn.LICENSE')+' */','const soundClips='+JSON.stringify(clips),
  'const Releases='+JSON.stringify(releases),'const GameVersion=Releases[0].version',
  locale,core,bundle(['terrain','units','editor','paint','camera','order-panel','report','sound','library','map-pool']),resources,...['report-json','model-client','model-context','model-provider','model-ui'].map(source),bundle(['app'])].join('\n;\n');
new Script(js,{filename:'index.html'});
const html=page.replace('/* ARENA_CSS */',()=>read('ui.css')).replace('/* ARENA_JS */',()=>js.replace(/<\/script/gi,'<\\/script'));
let reference;
for(const en of [false,true]){
  const {guide,manual,briefs,examples}=runInNewContext(core+'\n;\n'+resources+`
    const game=Games.get('rts');
    for(const {code} of game.presets)game.compile(code);
    const briefs=[false,true].map(large=>Guide.forAI(game,729,large));
    // Keep historical download paths while showing each universal template only once.
    const scripts={vector:Tactics.flank,ember:Tactics.line,mass:Tactics.flank,reserve:Tactics.line,
      siege:Tactics.siege,commander:Tactics.drill,groups:Tactics.groups,awareness:Tactics.aware,
      cover:Tactics.cover,engineer:Tactics.engineering,headquarters:Tactics.headquarters,industry:Tactics.industry,recon:Tactics.recon,production:Tactics.production};
    const examples=Object.entries(scripts).map(([key,text])=>({name:'rts-'+key+(Locale.en?'.en':'')+'.js',text}));
    ({guide:Guide.markdown(Games.values()),manual:Mechanics.markdown(),briefs,examples})
  `,{GameVersion:gameVersion,Locale:{en},Paint:{},BattleReport:{}});
  const contract=JSON.stringify([guide,briefs,examples.map(item=>item.text)]);
  if(/\p{Script=Han}/u.test(contract)||reference&&contract!==reference)
    throw Error('Strategy API must be English and identical across locales');
  reference=contract;
  for(const {name,text} of examples)write('examples/'+name,text);
  for(const {name,text} of briefs)write('examples/'+(en?name.replace('.md','.en.md'):name),text);
  write(en?'STRATEGY.en.md':'STRATEGY.md',guide);
  write(en?'MECHANICS.en.md':'MECHANICS.md',manual);
}
write('CHANGELOG.md',changelog(releases));
write('index.html',html);
