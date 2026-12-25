// Dynamic layers are regenerated from frame history. Seeking never mutates the match.
const Paint = (() => {
  const bg = document.querySelector('#terrain'), fg = document.querySelector('#battle');
  const c = fg.getContext('2d'), rock = bg.getContext('2d');
  const tau = Math.PI*2;
  const colors = ['#13eefc','#ff8b31'];
  let map, scale, ox, oy, ratio, layout, zoom=1;
  const clamp = n => Math.min(1,Math.max(0,n));
  const point = (a,b,f) => ({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f});
  const rnd = n => { const x = Math.sin(83.23*n+27.75)*44328.35; return x-Math.floor(x); };
  function resize(m,gutter=0) {
    if (m) map=m;
    if (!map) return;
    const w=fg.clientWidth,h=fg.clientHeight;
    ratio = Math.min(2,devicePixelRatio || 1,Math.sqrt(5e6/(w*h)));
    const reserved = h>600 ? 103 : h>455 ? 65 : 45;
    // Fit the outer tower edges (x=65 and x=1375) between the HUD columns.
    scale = Math.min(w/1395,(h-reserved)/735,(w-2*gutter)/1310);
    ox=w/2-scale*720;
    oy=(h/2-(h>600?13:4))-scale*405;
    for (const layer of [rock,c]) {
      const dpr=layer===rock && m?.clearance ? Math.min(2,Math.sqrt(6e6/(w*h))) : ratio;
      layer.canvas.width = Math.round(w*dpr); layer.canvas.height = Math.round(h*dpr);
      layer.setTransform(scale*dpr,0,0,scale*dpr,ox*dpr,oy*dpr);
      layer.lineCap='round'; layer.lineJoin='round';
    }
    Terrain.draw(rock,map);
    return layout={w,h,scale,ox,oy};
  }
  function setView(z,tx,ty) {
    scale=layout.scale*z; ox=tx;oy=ty;zoom=z;
    c.setTransform(scale*ratio,0,0,scale*ratio,ox*ratio,oy*ratio);
    bg.style.transform=z===1?'none':'translate('+(tx-layout.ox*z)+'px,'+(ty-layout.oy*z)+'px) scale('+z+')';
  }
  function clear() {
    c.save(); c.resetTransform(); c.clearRect(0,0,fg.width,fg.height); c.restore();
  }
  function polygon(points,fill,stroke,width=1) {
    c.beginPath();
    points.forEach(([x,y],i)=>i ? c.lineTo(x,y):c.moveTo(x,y));
    if (fill) {c.closePath(); c.fillStyle=fill; c.fill();}
    if (stroke) {c.strokeStyle=stroke; c.lineWidth=width; c.stroke();}
  }
  function ring(x,y,r,color,width=1,start=0,end=tau) {
    c.beginPath(); c.arc(x,y,r,start,end); c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  function halo(x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
  }
  function light(x,y,r,color) {
    c.save(); c.globalCompositeOperation='lighter';
    halo(x,y,r,color+'aa'); halo(x,y,r*.33,'#fffdeea0');
    c.restore();
  }
  function stroke(x,y,x2,y2,color,width) {polygon([[x,y],[x2,y2]],null,color,width);}
  function flash(x,y,color,size=1) {
    light(x,y,61*size,color);
    c.save();c.translate(x,y);c.scale(size,size);c.rotate(-.18);
    polygon([[-43,0],[-4,-2],[0,-17],[3,-2],[40,0],[3,2],[0,19],[-3,2]],'#fffef6');
    c.restore();
  }
  // Individual particle positions are sampled analytically. A shard follows
  // the same trajectory during playback at every speed and after a seek.
  function sparks(at,color,age,seed,count,power=1,loop=false) {
    c.save(); c.translate(at.x,at.y);
    for(let n=0;n<count;n++) {
      const k=seed+n*8, life=.25+.56*rnd(k+3);
      const f=loop ? (rnd(k+6)+age/2.9)%1 : age/life;
      if(f>1 || f<0) continue;
      const a=tau*rnd(k), x=Math.cos(a),y=Math.sin(a);
      const d=power*(18+rnd(k+1)**1.65*131)*(2*f-f*f);
      const size=(.95+rnd(k+2)*3.3)*(1-f*.7)*power;
      const bright=rnd(k+4);
      c.globalAlpha=(1-Math.pow(f,2))*(.70+bright*.30);
      const ink=bright>.79?'#fffbdc':bright>.42?color:'#ffc144';
      if (n%6===0) {
        const s=size*1.85;
        polygon([[d*x+s,d*y+s],[d*x-2*s*x,d*y-s],[d*x-s,d*y+s*y*3]],ink,'#ffffdfbf',.65);
      } else {
        const L=1+size*rnd(k+5)*5;
        stroke(x*d,y*d,x*(d+L),y*(d+L),ink,size*.58);
      }
    }
    c.restore();
  }
  function post(p,j,t,rule) {
    const ink=colors[p.owner] || '#ceebff';
    c.save();c.translate(p.x,p.y);
    halo(0,0,85,ink+'33');ring(0,0,RTS.postRadius,ink+'65',1.5);
    c.setLineDash([25,7]);c.lineDashOffset=-t*9;
    ring(0,0,RTS.postRadius-5,ink+'cc',3);c.setLineDash([]);
    if(p.capturer>=0) ring(0,0,RTS.postRadius,colors[p.capturer],5,-Math.PI/2,tau*p.progress-Math.PI/2);
    polygon([[-21,0],[-10,-18],[10,-18],[21,0],[10,18],[-10,18]],'#081927ac',ink,1.6);
    c.fillStyle=ink;c.font='bold 21px Menlo, monospace';c.textAlign='center';c.fillText('ABC'[j],0,7);
    if(p.owner>=0){
      c.font='bold 14px Menlo, monospace';
      c.fillStyle='#081927dc';c.fillRect(-25,21,50,19);
      c.fillStyle=ink;c.fillText('+'+rule.postIncome+'/s',0,35);
    }
    c.restore();
  }
  function drawFactory(f,tick){
    const color=colors[f.i],ink=f.online?color:'#ffd376';
    c.save();c.translate(f.x,f.y);
    c.fillStyle='#071421';c.strokeStyle=ink;c.lineWidth=1.6;
    c.fillRect(-19,-17,38,34);c.strokeRect(-19,-17,38,34);
    c.fillStyle=ink+'24';c.fillRect(-16,-14,32,28);
    // Sawtooth roof, stack and a moving row of production lights.
    c.fillStyle=ink;c.fillRect(8,-12,5,16);
    c.beginPath();c.moveTo(-13,6);c.lineTo(-13,-3);c.lineTo(-4,-9);
    c.lineTo(-4,-3);c.lineTo(5,-9);c.lineTo(5,-3);c.lineTo(13,-3);c.lineTo(13,6);c.fill();
    for(let j=0;j<4;j++){
      c.fillStyle=f.online?(Math.floor(tick/6)%4===j?'#fff':color+'88'):j<f.progress*4?ink:'#35414d';
      c.fillRect(-13+7*j,9,5,3);
    }
    if(!f.online)ring(0,0,26,ink,3,-Math.PI/2,tau*f.progress-Math.PI/2);
    c.fillStyle='#0c1421';c.fillRect(-19,-24,38,4);
    c.fillStyle=color;c.fillRect(-19,-24,38*f.hp/f.maxHp,4);
    c.restore();
  }
  function describe(frame,unit){
    const spec=unit.spec || BattleOps.book[unit.type] || RTS.baseStats, color=colors[unit.i];
    c.save();
    c.translate(unit.x,unit.y);
    c.beginPath();c.arc(0,0,spec.range,0,tau);
    if(spec.minRange)c.arc(0,0,spec.minRange,0,tau,true);
    c.fillStyle=color+'12'; c.fill('evenodd');
    c.setLineDash([6,5]);
    ring(0,0,spec.range,color+'cc',1.4);
    if(spec.minRange)ring(0,0,spec.minRange,'#ffba78',1.4);
    c.restore();
    const intel=unit.action&&(frame.perspective==null||unit.i===frame.perspective);
    if(intel&&Math.hypot(unit.goalX-unit.x,unit.goalY-unit.y)>12){
      c.save();c.setLineDash([6/scale,5/scale]);c.strokeStyle=color;c.lineWidth=1.6/scale;
      c.beginPath();c.moveTo(unit.x,unit.y);c.lineTo(unit.goalX,unit.goalY);c.stroke();
      c.setLineDash([]);ring(unit.goalX,unit.goalY,6/scale,color,1.4/scale);c.restore();
    }
    if((intel&&(unit.type==='SUPPLY'||unit.type==='ENGINEER'))||unit.type==='BASE'){
      c.save();c.setLineDash([3/scale,3/scale]);
      ring(unit.x,unit.y,unit.type==='BASE'?96:spec.rebuildRange||48,'#8affc8',1.4/scale);
      if(unit.type==='BASE'){
        const {minDistance,maxDistance}=BattleOps.construction.rules;
        c.setLineDash([8/scale,5/scale]);
        for(const r of [minDistance,maxDistance])ring(unit.x,unit.y,r,'#ffd37c',1.2/scale);
      }
      c.restore();
    }
    const stance={BALANCED:'均衡',CAUTIOUS:'谨慎',ASSAULT:'强攻',MANUAL:'手动'};
    if(unit.type==='BASE')return {side:unit.i,title:'基地',hp:unit.hp==null?'?':unit.hp+'/'+unit.maxHp,
      details:'可直接攻击 · 机枪塔 '+frame.forts.filter(v=>v.i===unit.i).length+'/'+BattleOps.construction.rules.maxTowers,
      range:'绿圈补弹 · 黄圈之间可布塔'};
    if(unit.type==='FACTORY')return {side:unit.i,title:'兵工厂 #'+unit.id,hp:unit.hp+'/'+unit.maxHp,
      details:unit.online?'已投产':('施工进度 '+Math.floor(unit.progress*100)+'% · 工兵 '+unit.workers),
      range:'投产数量 '+frame.factories.filter(f=>f.i===unit.i&&f.online).length+'/3'};
    if(unit.type==='FORT')return {side:unit.i,title:'机枪塔 #'+unit.id,hp:unit.hp+'/'+unit.maxHp,
      details:unit.reloadLeft?'装弹中 · 剩余 '+(unit.reloadLeft/RTS.hz).toFixed(1)+' 秒':'弹量 '+unit.ammo+'/'+spec.ammo+' · 打空后自动装弹 '+spec.reloadTicks/RTS.hz+' 秒',
      range:'射程 '+spec.range+' · 每发 '+spec.damage+' · '+spec.burst+' 连射'};
    const squad=intel&&squads.get(unit.i+':'+unit.group);
    const order=unit.decision,why=reason(unit);
    const behavior=intel?(squad?'兵团　'+squad.name+' · '+taskSummary(squad)+'\n':'')+
      '任务　'+UnitAI.tasks[unit.task]+' · '+stance[unit.stance]+(order?' · '+order.target+' P'+order.rank:'')+
      '\n当前　'+UnitAI.states[unit.action]+(why?' · '+why:'')+
      '\n来源　'+origin(order)+(order?.note?'\n标注　'+order.note:'')+'\n':'';
    const supply=unit.type==='SUPPLY';
    const weapon=unit.type!=='GUNNER'?'手枪 · 单发':'机枪 · '+spec.burst+' 连射';
    const ammo=unit.ammo!=null?' · 弹药 '+unit.ammo+'/'+spec.ammo+(supply?'\n携行机枪弹 '+unit.cargo+'/'+spec.cargo+' · 补给距离 48':''):'';
    return {side:unit.i,title:(unit.type==='SUPPLY'?'补给兵':unit.type==='GUNNER'?'机枪兵':spec.name||'基地')+' #'+unit.id,hp:unit.hp+'/'+unit.maxHp,
      details:behavior+weapon+ammo+(unit.type==='ENGINEER'?'\n重建距离 64 · 单人 30 秒':''),range:'射程 '+spec.range+' · 每发 '+spec.damage+' · 间隔 '+Number(spec.reload.toFixed(2))+' 秒'};
  }

  // Reuse small soft sprites for smoke and hot gases. Only a few lit particles
  // need to be drawn per shell, even at full zoom in a 400-unit engagement.
  const sprites=new Map();
  function puff(x,y,r,ink,alpha) {
    if(alpha<=0 || r<=0)return;
    if(!sprites.has(ink)) {
      const img=document.createElement('canvas');
      img.width=img.height=80;
      const g=img.getContext('2d'),fade=g.createRadialGradient(40,40,0,40,40,40);
      fade.addColorStop(0,ink);fade.addColorStop(.42,ink+'ac');fade.addColorStop(1,ink+'00');
      g.fillStyle=fade;g.fillRect(0,0,80,80);
      sprites.set(ink,img);
    }
    const a=c.globalAlpha;
    c.globalAlpha=a*clamp(alpha);
    c.drawImage(sprites.get(ink),x-r,y-r,2*r,2*r);
    c.globalAlpha=a;
  }

  // Keep small arms fire under one CSS pixel even at full spectator zoom.
  function tracerWidth() {
    return Math.min(.86,.68+.07*(zoom-1))/scale;
  }
  // Sample the burst at its launch tick so zoom, replays and seeking agree.
  // The shooter ID already incorporates the map seed and the side.
  function tracer(e,dt,tick,gun) {
    const startTick=tick-e.round*gun.burstGap;
    const key=e.id*8192+startTick;
    const first=Math.floor(rnd(key)*gun.burst);
    if(e.round!==first){
      // Occasionally light a second round, leaving an unlit round between.
      if(rnd(key+1)>=.45)return;
      const gap=2+Math.floor(rnd(key+2)*(gun.burst-3));
      if(e.round!==(first+gap)%gun.burst)return;
    }
    const seed=key+e.round*17;
    const a=e.point,b=e.end,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    if(!d)return;
    const head=d*clamp((dt+.85)/e.flight),span=Math.min(44+25*rnd(seed+3),d*.7);
    const width=tracerWidth(),drift=(rnd(seed+4)-.5)*4;
    const tone=e.i?'#ffae42':'#68e9ff';
    c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(dy,dx));
    c.globalAlpha=.78+.22*rnd(seed+5);
    if(dt>=e.flight)c.globalAlpha*=dt===e.flight?.57:.22;
    const start=Math.max(0,head-span),y=drift*head/d;
    stroke(start,y,head,y,tone+'20',width*2);
    stroke(start,y,head,y,tone+'ba',width*.72);
    stroke(Math.max(0,head-span*.56),y,head,y,tone,width);
    stroke(Math.max(0,head-10),y,head,y,'#fffde3',width*1.12);
    c.restore();
  }
  function bulletHit(e,dt,seed,budget) {
    const victim=e.hits[0],steel=victim?.type==='BASE'||victim?.type==='FORT'||victim?.type==='FACTORY';
    const v=victim || e.point,back=Math.atan2(e.origin.y-v.y,e.origin.x-v.x);
    const radius=steel?8:victim?3:0;
    const x=v.x+Math.cos(back)*radius,y=v.y+Math.sin(back)*radius;
    const f=dt/9;
    puff(x+f*3,y-f*7,3+f*8,steel?'#a1aebd':'#c9a777',(1-f)*.6);
    if(!victim)return 0;
    if (dt<3) puff(x,y,7-dt,'#ffb33a',.94-dt*.24);
    const count=Math.min(budget,zoom>=1.7?4:2);
    c.save();
    for(let k=0;k<count;k++) {
      const key=seed+k*9, t=(dt+1)/(5+rnd(key)*5);
      if(t>=1)continue;
      const a=back+(rnd(key+1)-.5)*(steel?3.4:5.9);
      const len=(steel?19:13)*(.48+rnd(key+2)*.63)*(2*t-t*t);
      const vx=Math.cos(a),vy=Math.sin(a);
      const reach=len+(1-t)*(steel?5:3);
      c.globalAlpha=1-t*t;
      stroke(x+len*vx,y+len*vy+7*t*t,x+reach*vx,y+reach*vy+7*t*t,
        k%3===0?'#fff7cc':steel?'#ffc555':'#ffa64c',.55+rnd(key+3)*.6);
    }
    c.restore();
    return count;
  }

  const weaponSpec=type=>type==='FORT'?BattleOps.tower:BattleOps.book[type];
  function projectile(e,dt,tick) {
    const gun=weaponSpec(e.type) || RTS.baseStats, mg=!!gun.burst;
    const high=gun.indirect, shell=!!gun.splash;
    const start=e.point, end=e.end, u=dt/e.flight;
    if(gun.guided) {
      if(dt<9) {
        puff(start.x,start.y,10+dt,'#dee0d6',.66*(1-dt/9));
        if(dt<3)flash(start.x,start.y,'#ff962e',.46-dt*.1);
      }
      return;
    }
    const dx=end.x-start.x,dy=end.y-start.y;
    const height=high ? Math.min(84,Math.hypot(dx,dy)*.36) : 0;
    function pos(k) {
      const p=point(start,end,k);
      p.y-=4*height*k*(1-k);
      return p;
    }
    const a=pos(u);
    if (shell && dt<10) {
      const t=dt/10;
      c.save();c.translate(start.x,start.y);c.rotate(Math.atan2(dy,dx));
      for(const side of [-1,1]) {
        // The flat gun's muzzle brake vents to the sides.
        puff(t*(high?10:4),side*t*(high?10:19),4+t*9,'#dcd5c1',.48*(1-t));
      }
      c.restore();
    }
    if(dt<(shell?3:mg?1:2)) {
      const size=mg?.27:.21;
      c.save();c.translate(start.x,start.y);
      c.rotate(Math.atan2(dy-4*height,dx));
      c.scale(size,size);c.globalAlpha=1-dt*.29;
      puff(4,0,20,'#ff9e2d',.93);
      polygon([[-3,0],[4,-4],[2,-9],[9,-3],[24,0],[10,2],[4,7],[4,3]],'#ffcc55');
      polygon([[-2,0],[6,-2.6],[18,0],[6,2.6]],'#ffffea');
      c.restore();
    }
    if(mg) {tracer(e,dt,tick,gun);return;}
    // Pistols usually show just the muzzle flash and impact.
    if((e.type==='SUPPLY'||e.type==='ENGINEER'||e.type==='SCOUT')&&rnd(e.id*8192+tick)>=.1)return;
    if(high) {
      const shadow=point(start,end,u);
      puff(shadow.x,shadow.y+3,7,'#030811',.85);
      // A fading curved smoke trail follows the actual shell in flight.
      let prev=a;
      for(let k=1;k<=11 && k<=dt;k++) {
        const b=pos(u-k/e.flight), f=1-k/12;
        puff(b.x,b.y-k*.24,3+k*.43,'#dad9cf',f*.32);
        c.globalAlpha=f;
        stroke(b.x,b.y,prev.x,prev.y,k<4?'#ffd084':'#f0e7d1a8',k<3?1.8:1);
        prev=b;
      }
      c.globalAlpha=1;
      puff(a.x,a.y,11,'#ff932c',.88);
      stroke(a.x,a.y,a.x+.1,a.y,'#fffbe2',4.5);
    } else if(dt>0) {
      const tank=e.type==='TANK';
      const head=a;
      const b=pos(Math.max(0,u-(tank?.79:.52)/e.flight));
      const ink=shell?'#ff7523':tank?colors[e.i]:'#f1ce99';
      if(shell) {
        const trail=pos(Math.max(0,u-1.55/e.flight));
        const g=c.createLinearGradient(trail.x,trail.y,a.x,a.y);
        g.addColorStop(0,'#ff9f3100');g.addColorStop(.74,'#ff8b274f');g.addColorStop(1,'#ffb539da');
        stroke(trail.x,trail.y,a.x,a.y,g,3);
        puff(a.x,a.y,10,ink,.92);
        stroke(b.x,b.y,a.x,a.y,'#ffb749',3.2);
        const nose=point(b,a,.42);
        stroke(nose.x,nose.y,a.x,a.y,'#fffde9',2.2);
      } else {
        const width=tank?1.7:tracerWidth()*.84;
        stroke(b.x,b.y,head.x,head.y,ink+'28',width*2);
        stroke(b.x,b.y,head.x,head.y,ink,width);
        const tip=point(b,head,.65);
        stroke(tip.x,tip.y,head.x,head.y,'#fffde4',width*.71);
      }
    }
  }

  // A fragment wave stops at the near face of each obstacle. Cache the
  // clipping path per impact, so replay seeks do not require a new ray fan.
  const footprints=new WeakMap();
  function footprint(e,r) {
    if (footprints.has(e)) return footprints.get(e);
    const path=new Path2D(), p=e.point;
    for(let j=0;j<72;j++) {
      const x=Math.cos(j*tau/72), y=Math.sin(j*tau/72);
      const hit=Geo.ray(map,p,{x,y});
      const d=Math.min(r+1,Math.hypot(hit.x-p.x,hit.y-p.y));
      path.lineTo(p.x+x*d,p.y+y*d);
    }
    path.closePath();
    footprints.set(e,path);
    return path;
  }

  function explosion(e,dt,seed,r) {
    const {x,y}=e.point, wave=clamp(dt/12), heat=clamp(1-dt/11);
    const smoke=clamp(dt/30), size=r*(.15+.85*(1-(1-wave)**2));
    const high=e.type==='ARTILLERY';
    c.save();
    if (e.kind==='impact') c.clip(footprint(e,r));
    if(dt<13) {
      c.globalAlpha=(1-wave)**.72;
      ring(x,y,size,'#f9b3654d',5);
      ring(x,y,size,'#ffedaf',1.25);
      for(let k=0;k<15;k++) {
        const key=seed+7*k, a=rnd(key)*tau, dx=Math.cos(a), dy=Math.sin(a);
        const d=size*(.60+.39*rnd(key+2)), length=(1-wave)*(.09+.25*rnd(key+1))*r;
        stroke(x+dx*(d-length),y+dy*(d-length),x+dx*d,y+dy*d,k%3?'#ffab46':'#fff2bc',k%2?1.2:.7);
      }
      c.globalAlpha=1;
    }
    for(let k=0;k<8;k++) {
      const key=seed+k*5, a=rnd(key)*tau;
      const d=r*(.08+smoke*.48)*(.45+rnd(key+4));
      const px=x+Math.cos(a)*d+6*smoke,py=y+Math.sin(a)*d-r*smoke*(high?.75:.29);
      puff(px,py,r*(.16+.29*smoke),k%3?'#29282a':'#a09b90',.70*(1-smoke));
      if(heat>0) puff(px,py,r*(.08+.17*heat),k%2?'#ff6121':'#ffab32',heat);
    }
    if(heat>0) {
      puff(x,y,r*.47,'#ff781d',heat);
      puff(x,y,r*.33,'#ffed9e',Math.sqrt(heat));
      puff(x,y,r*.18,'#ffffff',heat);
    }
    c.restore();
  }

  function wounds(e,dt,labels) {
    if (dt>14) return;
    for(const h of e.hits) {
      const col=h.splash?'#ffc16b':'#fff1ca';
      if(dt<7) {
        c.globalAlpha=1-dt/7;
        ring(h.x,h.y,6+dt*.68,col,1.5);
        c.globalAlpha=1;
      }
      if(zoom>=2.25 && !labels.has(h.id))labels.set(h.id,{...h,dt});
    }
  }

  function ruins(p) {
    c.save(); c.translate(p.x,p.y);
    puff(0,0,80,'#08080c',.98);
    for(let k=0;k<26;k++) {
      const a=3.88*k, d=11+rnd(k)*49, x=d*Math.cos(a),y=d*Math.sin(a);
      c.save();c.translate(x,y);c.rotate(a);
      polygon([[-12,-5],[5,-7],[14,3],[-3,8]],k%3?'#24272a':'#394048','#101419',2);
      if(k%4===1)puff(7,3,11,'#fb7421',.84);
      c.restore();
    }
    c.restore();
  }

  // Cached per observation, independent of the camera and replay direction.
  const sweepPaths=new WeakMap();
  function sweep(p,r){
    if(sweepPaths.has(p))return sweepPaths.get(p);
    const path=new Path2D();
    for(let j=0;j<48;j++){
      const dir={x:Math.cos(j*tau/48),y:Math.sin(j*tau/48)};
      const edge=Geo.ray(map,p,dir);
      const d=Math.min(r,Math.hypot(edge.x-p.x,edge.y-p.y));
      path.lineTo(p.x+dir.x*d,p.y+dir.y*d);
    }
    path.closePath();sweepPaths.set(p,path);return path;
  }
  function rts(frames,n,t,preview,rule,ending=0,view) {
    clear();
    const f=view||frames[n];
    const left=-ox/scale,top=-oy/scale,right=left+layout.w/scale,bottom=top+layout.h/scale;
    const visible=(p,r)=>p.x>=left-r && p.x<=right+r && p.y>=top-r && p.y<=bottom+r;
    if(f.perspective!=null){
      // Draw one union of sensor disks. Terrain still occludes actual detections.
      c.save();c.fillStyle='#02091880';c.fillRect(left,top,right-left,bottom-top);
      c.globalCompositeOperation='destination-out';
      c.beginPath();
      for(const u of [...f.units,...f.forts,...f.bases])if(u.i===f.perspective){
        if(u.type==='SCOUT'){c.fill(sweep(u,u.spec.vision));continue;}
        const r=u.spec.vision;c.moveTo(u.x+r,u.y);c.arc(u.x,u.y,r,0,tau);
      }
      c.fill();
      const trail=f.players[f.perspective].trail;
      for(const batch of trail)for(const p of batch)if(p.until>f.tick)c.fill(sweep(p,Recon.radius));
      c.restore();
      c.save();c.fillStyle=colors[f.perspective];
      for(const batch of trail)for(const p of batch)if(p.until>f.tick){
        c.globalAlpha=.16+.55*(p.until-f.tick)/Recon.duration;
        c.fillRect(p.x-1.6,p.y-1.6,3.2,3.2);
      }
      c.restore();
    }
    f.posts.forEach((p,j)=>post(p,j,t,rule));
    const tail=Math.min(30,Math.floor(ending*RTS.hz/1000));
    const recoil=new Map(),labels=new Map();
    for(let j=n;j>=Math.max(0,n-8);j--) for(const e of frames[j].events) {
      if (e.kind!=='shot' || recoil.has(e.id)) continue;
      const period=e.type==='SUPPLY'||e.type==='ENGINEER'||e.type==='SCOUT'?4:2;
      recoil.set(e.id,clamp(1-(n-j+tail)/period)**2);
    }
    for(const p of f.bases) if(visible(p,100)) { if(p.hp!==0)Units.base(c,p);else ruins(p); }
    for(const site of f.sites||[])if(visible(site,36)){
      const {x,y,progress,i,workers}=site;
      c.save();c.setLineDash([5,4]);ring(x,y,20,colors[i]+'99',2);c.setLineDash([]);
      if(progress){
        ring(x,y,20,workers?'#ffcf72':'#bbc7d0',4,-Math.PI/2,tau*progress-Math.PI/2);
        c.textAlign='center';c.font='bold 13px Menlo, monospace';c.fillStyle='#fff';
        c.fillText(Math.floor(progress*100)+'%',x,y+4);
        if(zoom>=1.5)c.fillText('×'+workers,x,y+35);
      }
      c.restore();
    }
    for(const p of f.factories||[])if(visible(p,36))drawFactory(p,f.tick);
    for(const p of f.forts||[]) if(visible(p,36))Units.draw(c,p,zoom,recoil.get(p.id)||0);
    for(const p of f.units) if(visible(p,24)) Units.draw(c,p,zoom,recoil.get(p.id)||0);
    let budget=zoom>=1.7?620:360;
    for(let j=n;j>=Math.max(0,n-30);j--) for(const e of frames[j].events) {
      if(f.perspective!=null&&e.i!==f.perspective&&!e.spotted)continue;
      const dt=n-j+tail, spec=weaponSpec(e.type),p=e.point;
      if(e.kind==='build'&&(f.perspective==null||f.perspective===e.i)&&dt<6&&visible(p,70)){
        const q=point(p,e.end,dt/6);
        c.save();c.globalAlpha=.85-dt*.09;
        stroke(p.x,p.y,e.end.x,e.end.y,'#ffd77d',1/scale);
        c.fillStyle='#fff3a9';c.fillRect(q.x-2,q.y-2,4,4);c.restore();
      }else if(e.kind==='supply'&&dt<11&&visible(p,55)){
        const q=point(p,e.end,dt/10);
        c.save();c.globalAlpha=Math.min(1,(11-dt)/4);
        stroke(p.x,p.y,e.end.x,e.end.y,'#80ffb4',1.6/scale);
        c.fillStyle='#c0ffca';c.fillRect(q.x-2.8,q.y-2.8,5.6,5.6);c.restore();
      }else if(e.kind==='restock'&&dt<15&&visible(p,30)){
        c.save();c.globalAlpha=1-dt/15;ring(p.x,p.y,7+dt,'#85ffc4',2);c.restore();
      } else if(e.kind==='shot' && !tail && (dt<e.flight || (spec?.burst && dt<=e.flight+1))) {
        if(visible(p,280))projectile(e,dt,frames[j].tick);
      } else if((e.kind==='impact'||e.kind==='boom') && visible(p,78)) {
        const killed=e.kind==='boom',base=e.type==='BASE';
        const r=killed?(base?80:e.type==='FACTORY'?44:e.type==='FORT'?32:9):base?24:spec?.splash;
        const seed=j+p.x*3+p.y;
        if(!killed && spec?.burst) {
          if(dt<6)budget-=bulletHit(e,dt,seed,budget);
          continue;
        }
        if (r) {
          explosion(e,dt,seed,r);
          if (base && killed) {
            for (const [delay,x,y] of [[2,27,-25],[6,-36,14],[10,14,29]]) {
              if(dt>=delay)explosion({kind:'boom',point:{x:p.x+x,y:p.y+y}},dt-delay,seed+x,47);
            }
          }
          if (!killed) wounds(e,dt,labels);
        } else if (dt<5) {
          const hit=e.hits.length>0;
          puff(p.x,p.y,hit?7:5,hit?'#ffac39':'#bda27b',1-dt/5);
          if(dt===0 && hit)flash(p.x,p.y,'#ffb030',e.type==='TANK'?.17:.09);
        }
        if (!budget || dt>=(r?22:8))continue;
        const count=Math.min(budget,r?16:e.hits.length?4:2);
        if(r && !killed) { c.save();c.clip(footprint(e,r)); }
        sparks(p,'#ff8734',preview?t:dt/RTS.hz,seed,count,r?r/124:.115,preview);
        if(r && !killed) c.restore();
        budget-=count;
      }
    }
    if(labels.size) {
      const fontSize=Math.max(4.5,13/scale), drawn=[];
      c.save();c.textAlign='center';c.lineWidth=1.6;c.strokeStyle='#110e10';
      c.font='bold '+fontSize+'px system-ui, sans-serif';
      for(const h of labels.values()) {
        const y=h.y-17-h.dt*.57, label=(h.splash?'溅':'')+'−'+h.damage;
        if (drawn.some(p=>Math.abs(p.x-h.x)<fontSize*3.2 && Math.abs(p.y-y)<fontSize*1.25))continue;
        drawn.push({x:h.x,y});
        c.globalAlpha=clamp((15-h.dt)/6);
        c.fillStyle=h.splash?'#ffbc57':'#fffbea';
        c.strokeText(label,h.x,y);c.fillText(label,h.x,y);
      }
      c.restore();
    }
  }
  // Labels are computed from the displayed frame only, including when seeking.
  let tags=[],squads=new Map();
  function origin(order){
    if(!order)return '自主部署';
    const label=(Locale.en?EventCatalog.byName[order.kind]?.label:manualEventsZh[order.kind]?.[0])||order.kind;
    return label+(order.subject?' · '+order.subject:'')+'　'+order.at.toFixed(1)+'s · L'+order.line+' · #'+order.chain;
  }
  function reason(u){
    if(u.decision?.reason)return u.decision.reason;
    switch(u.action){
      case 'DELIVER':return '附近队友缺弹';
      case 'REFILL':return '靠近补给兵取弹';
      case 'RETURN':case 'LOAD':return u.type==='SUPPLY'&&!u.cargo?'携行弹药耗尽':!u.ammo?'个人弹药耗尽':'执行补给任务';
      case 'FLANK':return '目标受掩体阻挡';
      case 'COVER':return '避开敌军火力';
      case 'HIDDEN':return '掩体已挡住来火方向';
      case 'PEEK':return '移到掩体边缘寻找射界';
      case 'BREACH':return '攻击机枪塔';
      case 'GUARD':return '守住已占据点';
      case 'ENGAGE':case 'PISTOL':return '目标进入射界';
      default:return '';
    }
  }
  function taskSummary(s){
    return Array.from(s.tasks).sort((a,b)=>b[1]-a[1]).slice(0,3)
      .map(([task,n])=>UnitAI.tasks[task]+' '+n).join(' · ');
  }
  function assemble(frame){
    squads=new Map();
    for(const u of frame.units){
      if(!u.group||frame.perspective!=null&&u.i!==frame.perspective)continue;
      const key=u.i+':'+u.group;
      if(!squads.has(key))squads.set(key,{key,name:u.group,i:u.i,list:[],tasks:new Map(),x:0,y:0,low:0,supply:0,engineers:0,scouts:0});
      const s=squads.get(key);
      s.x+=u.x;s.y+=u.y;s.list.push(u);
      if(u.type==='SUPPLY')s.supply++;else if(u.type==='ENGINEER')s.engineers++;else if(u.type==='SCOUT')s.scouts++;else if(u.ammo<=24)s.low++;
      const n=(s.tasks.get(u.task)||0)+1;s.tasks.set(u.task,n);
      if(n>(s.max||0)){s.max=n;s.lead=u;}
    }
    for(const s of squads.values()){
      s.x/=s.list.length;s.y/=s.list.length;
      let d=Infinity;
      for(const u of s.list){
        const dd=(u.x-s.x)**2+(u.y-s.y)**2;
        if(dd<d){s.anchor=u;d=dd;}
      }
    }
  }
  function behaviors(frame,show){
    tags=[];assemble(frame);
    if(!show)return;
    const priority=['HIDDEN','PEEK','COVER','DELIVER','RETURN','LOAD','REFILL','FLANK','BREACH','SIEGE','PISTOL','ENGAGE','ESCORT','GUARD','CAPTURE','MARCH','AMBUSH','DIRECT'];
    const seen=new Set(),wide=layout.w>900,limit=wide?10:layout.w>550?6:3;
    c.save();c.setTransform(ratio,0,0,ratio,0,0);
    c.font='600 '+(wide?12:11)+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign='left';
    function place(u,text,squad){
      const x=ox+u.x*scale,y=oy+u.y*scale;
      if(x<0||x>layout.w||y<0||y>layout.h)return false;
      const w=Math.ceil(c.measureText(text).width)+(squad?23:16),h=squad?25:21;
      const dx=u.i?1:-1,col=colors[u.i],gap=Math.max(18,scale*8);
      for(const [offset,dy] of [[w/2+gap,-33],[w/2+gap,33],[w/2+gap+24,-65],[0,-50],[w/2+gap+24,65]]){
        const tx=x+dx*offset,ty=y+dy;
        if(tx<w/2+5||tx>layout.w-w/2-5||ty<Math.max(layout.h*.13,layout.h>600?130:0)||ty>layout.h*.87)continue;
        if(tags.some(p=>Math.abs(p.x-tx)<(w+p.w)/2+6&&Math.abs(p.y-ty)<(h+p.h)/2+6))continue;
        if(frame.units.some(v=>Math.abs(ox+v.x*scale-tx)<w/2+3*scale&&Math.abs(oy+v.y*scale-ty)<h/2+3*scale))continue;
        c.strokeStyle=col+'aa';c.lineWidth=1;c.beginPath();c.moveTo(x,y);
        c.lineTo(tx-dx*(offset?w/2-4:0),ty);c.stroke();
        c.fillStyle='#051623f2';c.beginPath();c.roundRect(tx-w/2,ty-h/2,w,h,5);c.fill();c.stroke();
        if(squad){c.fillStyle=col;c.fillRect(tx-w/2+6,ty-5,3,10);}
        c.fillStyle=squad?'#e4f7ff':col;c.fillText(text,tx-w/2+(squad?15:8),ty+.5);
        tags.push({x:tx,y:ty,w,h,key:squad?.key,id:u.id});return true;
      }
      return false;
    }
    // Prioritise larger groups and alternate factions before individual actions.
    const grouped=[0,1].map(i=>[...squads.values()].filter(s=>s.i===i).sort((a,b)=>b.list.length-a.list.length));
    for(let j=0;j<Math.max(...grouped.map(g=>g.length))&&tags.length<Math.ceil(limit*.65);j++){
      for(const g of grouped){
        const s=g[j];if(!s)continue;
        const short=s.name.length>5?s.name.slice(0,5)+'…':s.name;
        place(s.anchor,short+' '+s.list.length+' · '+(s.max*2>s.list.length?UnitAI.tasks[s.lead.task]:'分头行动'),s);
      }
    }
    for(const state of priority){
      if(tags.length>=limit)break;
      for(const u of frame.units){
        if(u.action!==state||frame.perspective!=null&&frame.perspective!==u.i||tags.length>=limit)continue;
        const key=state+u.i;
        if(!seen.has(key)&&place(u,UnitAI.states[state]))seen.add(key);
      }
    }
    c.restore();
  }
  function pick(frame,pointer){
    if(!pointer)return null;
    const tag=tags.find(t=>Math.abs(pointer.x-t.x)<=t.w/2&&Math.abs(pointer.y-t.y)<=t.h/2);
    if(tag)return tag.key?{key:tag.key}:{id:tag.id};
    const x=(pointer.x-ox)/scale,y=(pointer.y-oy)/scale;
    let best=Infinity,id;
    for(const u of [...frame.units,...(frame.forts||[]),...(frame.factories||[]),...frame.bases]){
      const d=Math.hypot(x-u.x,y-u.y);
      if(d<best&&d<(u.type==='BASE'?60:u.type==='FACTORY'?25:Math.max(14,8/scale))){id=u.id;best=d;}
    }
    return id==null?null:{id};
  }
  function inspectArmy(frame,pointer,pinned){
    const focus=pinned||pick(frame,pointer);if(!focus)return;
    const g=squads.get(focus.key);
    if(g){
      const tag=tags.find(t=>t.key===g.key);
      for(const u of g.list)ring(u.x,u.y,8+2/scale,colors[g.i]+'a8',1/scale);
      return {x:tag?.x??ox+g.anchor.x*scale,y:tag?.y??oy+g.anchor.y*scale,side:g.i,
        title:g.name+' · 兵团',hp:g.list.length+' 人',
        details:'任务　'+taskSummary(g)+'\n机枪兵 '+(g.list.length-g.supply-g.engineers-g.scouts)+' · 缺弹 '+g.low+' · 补给兵 '+g.supply+' · 工兵 '+g.engineers+' · 侦察兵 '+g.scouts+
          (g.max*2>g.list.length?'\n主任务来源　'+origin(g.lead.decision):'\n当前有多项任务'),
        range:g.lead.decision?.note||'点选单兵可查看独立指令'};
    }
    const unit=frame.units.find(v=>v.id===focus.id)||frame.forts.find(v=>v.id===focus.id)||frame.factories?.find(v=>v.id===focus.id)||frame.bases.find(v=>v.id===focus.id);
    if(!unit)return;
    const info=describe(frame,unit);
    ring(unit.x,unit.y,Math.max(9,9/scale),colors[unit.i],1.8/scale);
    return {...info,x:ox+unit.x*scale,y:oy+unit.y*scale};
  }
  return {resize,setView,rts,inspectArmy,behaviors,pick};
})();
