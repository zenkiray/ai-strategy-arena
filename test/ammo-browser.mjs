// Check the renderer bundled into the distributable file and export its legend.
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser=await chromium.launch();
try {
  const page=await browser.newPage({offline:true});
  await page.goto(new URL('../index.html',import.meta.url).href);
  const {png,rows}=await page.evaluate(()=>{
    const c=document.createElement('canvas'),ctx=c.getContext('2d');
    c.width=1520;c.height=552;ctx.scale(2,2);
    ctx.fillStyle='#081824';ctx.fillRect(0,0,760,276);
    ctx.font='500 15px system-ui';ctx.textAlign='center';
    ctx.fillStyle='#a9c0d3';
    const labels=['满弹','75%','50%','25%','耗尽','开火 · 半弹'];
    labels.forEach((t,i)=>ctx.fillText(t,202+97*i,30));
    const rows=[];
    ['蓝方 · 机枪兵','蓝方 · 补给兵','橙方 · 机枪兵','橙方 · 补给兵'].forEach((name,j)=>{
      const y=75+j*55,pack=j%2===1;
      ctx.fillStyle='#20374a';ctx.fillRect(24,y-29,712,.6);
      ctx.fillStyle='#e3eff7';ctx.fillText(name,84,y+5);
      const row=[];
      for(const [k,r] of [1,.75,.5,.25,0,.5].entries()){
        const x=202+97*k;
        ctx.save();ctx.translate(x,y);ctx.scale(3.6,3.6);
        Units.draw(ctx,{x:0,y:0,type:pack?'SUPPLY':'GUNNER',i:j>>1,ammo:pack?12:48*r,cargo:r*144,spec:{ammo:48,cargo:144}},1,k===5?1:0);
        ctx.restore();
        const sample=(dx,dy)=>Array.from(ctx.getImageData(x*2+dx,y*2+dy,1,1).data).slice(0,3);
        const width=Array.from({length:90},(_,n)=>sample(n-45,0)).filter(rgb=>Math.max(...rgb)>100).length;
        const fill=Array.from({length:52},(_,n)=>sample(0,n-26)).filter(rgb=>Math.max(...rgb)>100).length;
        row.push({fill,width,color:sample(0,8)});
      }
      rows.push(row);
    });
    return {rows,png:c.toDataURL().split(',')[1]};
  });
  assert.equal(new Set(rows.map(row=>row[0].color.join())).size,4);
  for(const row of rows){
    assert.equal(row[0].width,rows[0][0].width);
    assert.deepEqual(row.map(v=>v.fill),[52,40,26,12,0,26]);
    assert.ok(row[4].width>0&&row[4].width<row[0].width/3);
    assert.notDeepEqual(row[5].color,row[2].color);
  }
  await writeFile(new URL('../examples/rts-ammo.png',import.meta.url),Buffer.from(png,'base64'));
  console.log('Ammo levels, rims, role colors, dimensions and firing flashes OK');
} finally {await browser.close()}
