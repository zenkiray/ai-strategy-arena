// Only the fixed bases need a sprite cache. Soldiers use team dots.
const Units = (() => {
  const teams = [
    {lit:'#bcffff', color:'#19eeff', mid:'#009ab8', dark:'#054b68'},
    {lit:'#ffefbd', color:'#ff8b35', mid:'#da4d13', dark:'#802812'}
  ];
  const carriers = [
    {color:'#74ff89',lit:'#e4ffeb'},
    {color:'#ffe354',lit:'#fffbe0'}
  ];
  const cache = new Map(), dimensions = {BASE:180};
  const ink = '#06111f';

  function build(layer, team, compact) {
    const canvas = document.createElement('canvas');
    const size = dimensions[layer];
    const resolution = compact ? 1 : layer === 'BASE' ? 3 : 4;
    canvas.width = canvas.height = size * resolution;
    const c = canvas.getContext('2d');
    c.scale(resolution,resolution);
    c.translate(size/2,size/2);
    c.lineJoin = 'round';
    const {lit,color,mid,dark} = teams[team];
    function gradient(y1,y2,...colors) {
      const g = c.createLinearGradient(0,y1,0,y2);
      colors.forEach((s,i) => g.addColorStop(i/(colors.length-1),s));
      return g;
    }
    const metal = gradient(-15,15,'#bad3e9','#576d88','#25344c');
    const armor = gradient(-12,13,lit,color,mid,dark);
    const chrome = gradient(-3,3,'#f0fdff','#839bb4','#20314a');
    function fill(paint, edge, w) {
      c.fillStyle = paint;
      c.fill();
      if (edge) {
        c.lineWidth = w;
        c.strokeStyle = edge;
        c.stroke();
      }
    }
    function rect(x,y,w,h,paint) {
      c.fillStyle = paint;
      c.fillRect(x,y,w,h);
    }
    function polygon(xy,paint,edge,w=1) {
      c.beginPath();
      for (let i=0; i<xy.length; i+=2) c.lineTo(xy[i],xy[i+1]);
      c.closePath();
      fill(paint,edge,w);
    }
    function plate(x,y,w,h,d,paint,edge,stroke=1) {
      polygon([x+d,y,x+w-d,y,x+w,y+d,x+w,y+h-d,x+w-d,y+h,x+d,y+h,x,y+h-d,x,y+d],
        paint,edge,stroke);
    }
    function circle(x,y,r,paint,edge,w=1) {
      c.beginPath();
      c.arc(x,y,r,0,Math.PI*2);
      fill(paint,edge,w);
    }
    function ellipse(x,y,rx,ry,paint,edge,w=1) {
      c.beginPath();
      c.ellipse(x,y,rx,ry,0,0,Math.PI*2);
      fill(paint,edge,w);
    }
    function glow(radius,draw) {
      c.save();
      c.shadowColor = color;
      c.shadowBlur = radius*resolution;
      draw();
      c.restore();
    }
    function mirror(draw) {
      c.save();
      draw();
      c.scale(1,-1);
      draw();
      c.restore();
    }
    {
      // Four reinforced bastions and a central reactor carrying the faction mark.
      glow(12,()=>plate(-56,-56,112,112,30,dark,color,2.5));
      plate(-57,-55,114,114,30,'#121e30',ink,3);
      plate(-54,-54,108,108,28,gradient(-55,55,'#a1b9cc','#526681','#32475e'),ink,2);
      plate(-48,-48,96,96,22,'#172939',color,1.5);
      for(let i=0; i<4; i++) {
        c.rotate(Math.PI*.5);
        plate(-24,-61,48,22,4,'#122131',ink,2);
        plate(-22,-61,44,17,4,gradient(-61,-44,'#8da8be','#29374c'),ink,1);
        rect(-18,-58,36,10,'#0b1928');
        for(let k=-15; k<=15; k+=5) rect(k-1,-56,2,6,'#455e76');
        glow(4,()=>rect(-16,-47,32,2.7,color));
        c.save();
        c.rotate(Math.PI*.25);
        plate(-16,-63,32,29,5,'#192b3f',ink,2);
        plate(-15,-65,30,25,4,gradient(-65,-40,lit,mid,dark),ink,1.5);
        plate(-12,-61,24,16,3,'#172537',ink);
        rect(-10,-59,20,4,color);
        for (const x of [-7,0,7]) rect(x-2,-52,4,4,'#718ba2');
        c.restore();
      }
      circle(0,0,42,'#121d28',ink,2);
      circle(0,0,39,gradient(-39,39,'#cedfee','#61758d','#29374e'),ink,1.5);
      for(let i=0; i<24; i++) {
        c.rotate(Math.PI/12);
        rect(-.9,-39,1.8,6,ink);
      }
      circle(0,0,33,'#112033',ink,1.5);
      glow(6,()=>circle(0,0,29,dark,color,2.5));
      circle(0,0,26,gradient(-26,26,'#142033',ink,dark));
      glow(10,()=>{
        if (!team) {
          polygon([-19,-12,19,-12,0,19],color);
          polygon([-9,-6,9,-6,0,9],ink);
          polygon([-18,-12,18,-12,13,-9,-13,-9],lit);
        } else {
          polygon([0,-18,18,0,0,18,-18,0],color);
          polygon([0,-10,10,0,0,10,-10,0],ink);
          polygon([-18,0,0,-18,18,0,0,-13],lit);
        }
      });
    }
    return canvas;
  }

  function sprite(layer,team,compact) {
    const key = (compact ? 'small' : 'full') + layer + team;
    if (!cache.has(key)) cache.set(key,build(layer,team,compact));
    return cache.get(key);
  }
  function stamp(ctx,layer,team,angle=0,detail=1,kick=0) {
    const size = dimensions[layer];
    ctx.save();
    ctx.rotate(angle);
    if (kick) ctx.translate(-kick,0);
    if (detail === 0 || detail === 1) {
      ctx.drawImage(sprite(layer,team,!detail),-size/2,-size/2,size,size);
    } else {
      // Fade out the bolder contour after the fine layer becomes opaque.
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha = alpha * Math.min(1,2-2*detail);
      ctx.drawImage(sprite(layer,team,true),-size/2,-size/2,size,size);
      ctx.globalAlpha = alpha * Math.min(1,2*detail);
      ctx.drawImage(sprite(layer,team,false),-size/2,-size/2,size,size);
    }
    ctx.restore();
  }
  function health(ctx,p,isBase,detail=1) {
    if (!isBase && p.hp >= p.maxHp) {
      if (!detail) return;
      ctx.globalAlpha *= detail;
    }
    const width = isBase ? 90 : 28+8*detail, height = isBase ? 5 : 3.5;
    const x = -width/2, y = isBase ? -78 : -31;
    ctx.fillStyle = '#020912ed';
    ctx.fillRect(x-1.5,y-1.5,width+3,height+3);
    ctx.fillStyle = '#435060';
    ctx.fillRect(x,y,width,height);
    ctx.fillStyle = teams[p.i].color;
    ctx.fillRect(x,y,width*Math.max(0,Math.min(1,p.hp/p.maxHp)),height);
    if (!detail) return;
    ctx.globalAlpha *= detail;
    ctx.fillStyle = '#06111f98';
    for(let j=9;j<width;j+=9) ctx.fillRect(x+j,y,.9,height);
  }
  function base(ctx,p) {
    ctx.save();
    ctx.translate(p.x,p.y);
    stamp(ctx,'BASE',p.i);
    if(p.hp!=null)health(ctx,p,true);
    ctx.restore();
  }
  function tower(ctx,p,recoil){
    const team=teams[p.i],busy=p.reloadLeft>0;
    ctx.save();ctx.translate(p.x,p.y);
    ctx.lineJoin='round';ctx.beginPath();
    for(let i=0;i<8;i++){
      const a=(i+.5)*Math.PI/4;
      ctx.lineTo(16*Math.cos(a),16*Math.sin(a));
    }
    ctx.closePath();ctx.fillStyle='#243b4a';ctx.fill();
    ctx.strokeStyle=ink;ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle=team.color;ctx.lineWidth=1.6;ctx.stroke();
    ctx.save();ctx.rotate(p.aim);ctx.translate(-2*recoil,0);
    ctx.fillStyle=ink;ctx.fillRect(0,-4,22,8);
    ctx.fillStyle=busy?'#728091':team.lit;
    ctx.fillRect(5,-2,15,1.6);ctx.fillRect(5,1,15,1.6);
    ctx.fillStyle=ink;ctx.beginPath();ctx.arc(0,0,10,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=busy?'#ffc05c':team.mid;ctx.fillRect(-6,-6,12,12);
    ctx.fillStyle=team.lit;ctx.fillRect(-4,-4,3,8);ctx.restore();
    ctx.fillStyle=ink;ctx.fillRect(-17,-25,34,8);
    ctx.fillStyle=team.color;ctx.fillRect(-16,-24,32*p.hp/p.maxHp,2.6);
    ctx.fillStyle=busy?'#ffba51':'#adf5c9';
    ctx.fillRect(-16,-20,32*(busy?1-p.reloadLeft/p.spec.reloadTicks:p.ammo/p.spec.ammo),2);
    if(busy){
      ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillStyle='#ffcc78';
      ctx.fillText('装弹',0,29);
    }
    ctx.restore();
  }
  function draw(ctx,p,zoom=1,recoil=0) {
    if(p.type==='FORT')return tower(ctx,p,recoil);
    const pack=p.type==='SUPPLY',team=teams[p.i],marker=pack?carriers[p.i]:team;
    const ratio=Math.min(1,Math.max(0,pack?p.cargo/p.spec.cargo:p.ammo/p.spec.ammo));
    const x=p.x,y=p.y,r=5;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    ctx.strokeStyle='#03101e';ctx.lineWidth=2.4;ctx.stroke();
    ctx.fillStyle=recoil?marker.lit:marker.color;ctx.fill();
    // Cut the empty segment out of the top. Keep a fixed rim at zero
    // and the same level during firing flashes. No per-soldier clip state.
    if(ratio<1){
      const half=Math.acos(2*ratio-1);
      ctx.beginPath();ctx.arc(x,y,r-1.15,-Math.PI/2-half,-Math.PI/2+half);
      ctx.fillStyle='#081929';ctx.fill();
    }
    if(p.type==='SCOUT'){
      // A forward chevron leaves the pistol magazine visible even when empty.
      ctx.beginPath();ctx.moveTo(x-4,y-6);ctx.lineTo(x,y-9);ctx.lineTo(x+4,y-6);
      ctx.lineWidth=3.5;ctx.strokeStyle='#041422';ctx.stroke();
      ctx.lineWidth=1.8;ctx.strokeStyle=p.i?'#ffdf9c':'#9cfff4';ctx.stroke();
    }
    if(p.type==='ENGINEER'){
      // Team rim and a contrasting cross remain visible when the pistol is empty.
      ctx.fillStyle=ratio>.5?'#06111f':'#fff';
      ctx.fillRect(x-3,y-1,6,2);ctx.fillRect(x-1,y-3,2,6);
    }
    if(zoom>=2){
      ctx.fillStyle='#09101d';ctx.fillRect(x-6,y-11,12,3);
      ctx.fillStyle=team.color;ctx.fillRect(x-6,y-11,12*p.hp/p.maxHp,1.25);
      ctx.fillStyle=ratio<.3?'#ffb75e':'#97fbd9';ctx.fillRect(x-6,y-9,12*ratio,1);
    }
  }
  return {draw,base};
})();
