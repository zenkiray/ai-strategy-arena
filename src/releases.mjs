// Numbered releases precede the original, unversioned commit history.
const versionPattern=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const byVersion=new Intl.Collator('en',{numeric:true});

export function validateReleases(entries){
  if(!Array.isArray(entries)||!entries[0]?.version)throw Error('A current game version is required');
  const commits=new Set();
  for(const [index,entry] of entries.entries()){
    const {version,commit,date,zh,en}=entry;
    const previous=entries[index-1];
    const fail=message=>{throw Error('releases.json entry '+(index+1)+': '+message)};
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
       new Date(date).toISOString().slice(0,10)!==date||date>previous?.date)fail('invalid date or order');
    if(version!==undefined){
      if(typeof version!=='string'||!versionPattern.test(version)||commit!==undefined)fail('expected a major.minor.patch version');
      if(previous&&(!previous.version||byVersion.compare(version,previous.version)>=0))fail('versions must decrease strictly');
    }else{
      if(!/^[a-f0-9]{7,40}$/.test(commit)||commits.has(commit))fail('invalid or duplicate historical commit');
      commits.add(commit);
    }
    if(![zh,en].every(lines=>Array.isArray(lines)&&lines.length&&lines.every(line=>
      typeof line==='string'&&line.trim()&&!/[\r\n]/.test(line)))||zh.length!==en.length)fail('pair every change in Chinese and English');
  }
}

export function changelog(entries){
  const lines=['# 更新日志 · Changelog','','[AI 弈场 · AI Strategy Arena](README.md)',''];
  for(const [i,entry] of entries.entries()){
    const ref=entry.version?'v'+entry.version:
      '[`'+entry.commit+'`](https://github.com/zenkiray/ai-strategy-arena/commit/'+entry.commit+')';
    if(entry.commit&&entries[i-1].version)
      lines.push('## 版本编号启用前 · Before versioning','');
    lines.push((entry.version?'## ':'### ')+ref+' · '+entry.date,'');
    for(const [lang,title] of [['zh','中文'],['en','English']]){
      lines.push('**'+title+'**','',...entry[lang].map(line=>'- '+line),'');
    }
  }
  return lines.join('\n');
}
