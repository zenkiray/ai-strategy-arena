const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.join(__dirname,'..');
const read=file=>readFileSync(path.join(root,file),'utf8');
const releases=require('../src/releases.json');
const version=releases[0].version;

test('release notes are bilingual, dated, and in descending semantic version order',async()=>{
  const {validateReleases,changelog}=await import('../src/releases.mjs');
  validateReleases(releases);
  assert.equal(changelog(releases),read('CHANGELOG.md'));
  const entry={version:'1.9.0',date:'2026-12-25',zh:['修复'],en:['Fix']};
  const next={...entry,version:'1.10.0'};
  validateReleases([next,entry]);
  for(const invalid of [[],[entry,next],[entry,entry],[{...entry,version:'1.2'}],
      [{...entry,date:'2026-02-30'}],[{...entry,en:[]}],[{...entry,zh:[' ']}]]){
    assert.throws(()=>validateReleases(invalid));
  }
});

test('game, changelog, both guides and every prompt use the current game version',()=>{
  assert.ok(read('index.html').includes('<meta name="game-version" content="'+version+'">'));
  assert.ok(read('CHANGELOG.md').includes('## v'+version+' · '));
  for(const lang of ['','.en']){
    for(const file of ['MECHANICS','STRATEGY','examples/ai-strategy-arena-rts-0729-api','examples/ai-strategy-arena-rts-200-0729-api']){
      const header=read(file+lang+'.md').split('\n').slice(0,4).join('\n');
      assert.ok(header.includes(' v'+version),file+lang);
    }
  }
});

// Compare a PR's merge result or a main push with its base. Local builds need no Git history.
if(process.env.ARENA_BASE_SHA)test('game changes include a new version and keep earlier notes',()=>{
  const base=process.env.ARENA_BASE_SHA;
  assert.match(base,/^[a-f0-9]{40}$/);
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'});
  if(!git('diff','--name-only',base,'--','src','build.mjs','index.html'))return;
  if(!git('ls-tree','--name-only',base,'src/releases.json'))return;
  const previous=JSON.parse(git('show',base+':src/releases.json'));
  assert.ok(releases.length>previous.length,'Add a new bilingual release to src/releases.json');
  assert.deepEqual(releases.slice(-previous.length),previous,'Preserve earlier releases');
});
