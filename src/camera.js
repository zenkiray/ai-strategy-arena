// Coordinates (x,y) below are always world coordinates. The same camera applies
// to terrain, sprites, range inspection and the viewport box on the overview.
const Camera=(()=>{
  const field=document.getElementById('battle');
  const bar=document.getElementById('camera');
  const mini=document.getElementById('overview');
  const minus=document.getElementById('zoomOut'),plus=document.getElementById('zoomIn');
  const reset=document.getElementById('zoomReset');
  const map=mini.getContext('2d');
  const pointers=new Map(), max=4;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  let enabled=false, view, layout, onChange, dragging=false;

  function sync(){
    const {w,h,scale,ox,oy}=layout;
    const z=view.zoom;
    // Zoom about the map center. Retain only the original viewport's edge margins.
    const xBound=Math.min(720,w/2/scale)*(1-1/z);
    const yBound=Math.min(405,h/2/scale)*(1-1/z);
    view.x=clamp(view.x,720-xBound,720+xBound);
    view.y=clamp(view.y,405-yBound,405+yBound);
    const tx=ox+720*scale-view.x*scale*z,ty=oy+405*scale-view.y*scale*z;
    view.originX=tx;view.originY=ty;view.scale=scale*z;
    Paint.setView(z,tx,ty);
    field.classList.toggle('magnified',z>1);
    mini.hidden=z<=1 || !enabled;
    reset.textContent=Math.round(z*100)+'%';
    minus.disabled=z<=1;plus.disabled=z>=max;
    onChange();
  }
  function bind(next,dimensions,redraw) {
    layout=dimensions;
    onChange=redraw;
    enabled=!!next;
    view=next || {zoom:1,x:720,y:405};
    pointers.clear();dragging=false;
    bar.hidden=!enabled;
    sync();
  }
  function zoom(value,anchor,to) {
    if(!enabled)return;
    const center=anchor || {x:layout.ox+720*layout.scale,y:layout.oy+405*layout.scale};
    const end=to||center;
    const old=view.zoom;
    view.zoom=clamp(value,1,max);
    const cx=layout.ox+720*layout.scale,cy=layout.oy+405*layout.scale;
    view.x+=((center.x-cx)/old-(end.x-cx)/view.zoom)/layout.scale;
    view.y+=((center.y-cy)/old-(end.y-cy)/view.zoom)/layout.scale;
    sync();
  }
  minus.onclick=()=>zoom(view.zoom/1.35);
  plus.onclick=()=>zoom(view.zoom*1.35);
  reset.onclick=()=>zoom(1);
  const relative=e=>{
    const b=field.getBoundingClientRect();
    return {x:e.clientX-b.left,y:e.clientY-b.top};
  };
  field.addEventListener('wheel',e=>{
    if(!enabled || !e.deltaY)return;
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1);
    zoom(view.zoom*Math.exp(-clamp(delta*(e.ctrlKey ? .01 : .002),-.65,.65)),relative(e));
  },{passive:false});
  field.addEventListener('dblclick',e=>{if(enabled)zoom(view.zoom>1?1:2.5,relative(e));});
  field.addEventListener('pointerdown',e=>{
    if(!enabled || e.button!==0 || pointers.size>=2)return;
    pointers.set(e.pointerId,relative(e));
    field.setPointerCapture(e.pointerId);
  });
  function gesture(){
    const [a,b]=pointers.values();
    if(!b)return {center:a,d:1};
    return {center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  field.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    const start=gesture();
    pointers.set(e.pointerId,relative(e));
    const end=gesture();
    if(view.zoom===1 && pointers.size===1)return;
    dragging=true;
    zoom(view.zoom*end.d/start.d,start.center,end.center);
  });
  function up(e) {
    if(!pointers.delete(e.pointerId))return;
    if(!pointers.size){dragging=false;onChange();}
  }
  for(const event of ['pointercancel','pointerup','lostpointercapture']) field.addEventListener(event,up);
  function jump(e){
    const r=mini.getBoundingClientRect();
    view.x=(e.clientX-r.left)*1440/r.width;view.y=(e.clientY-r.top)*810/r.height;
    sync();
  }
  mini.onpointerdown=e=>{mini.setPointerCapture(e.pointerId);jump(e);};
  mini.onpointermove=e=>{if(mini.hasPointerCapture(e.pointerId))jump(e);};
  function overview(frame){
    if(!enabled || mini.hidden)return;
    const colors=['#28f1fd','#ff9140'];
    map.setTransform(mini.width/1440,0,0,mini.height/810,0,0);
    map.fillStyle='#04121d'; map.fillRect(0,0,1440,810);
    map.fillStyle='#193244';map.fillRect(65,82,1310,646);
    for(const p of frame.posts){
      map.strokeStyle=colors[p.owner]||'#839bab';map.lineWidth=9;
      map.beginPath();map.arc(p.x,p.y,74,0,Math.PI*2);map.stroke();
    }
    for(const p of frame.bases){map.fillStyle=colors[p.i];map.fillRect(p.x-32,p.y-32,64,64);}
    for(const u of frame.forts||[]){map.strokeStyle=colors[u.i];map.lineWidth=6;map.strokeRect(u.x-13,u.y-13,26,26);}
    for(const f of frame.factories||[]){
      map.fillStyle=f.online?colors[f.i]:'#ffd376';
      map.fillRect(f.x-21,f.y-21,42,42);
    }
    for(const u of frame.units){map.fillStyle=colors[u.i];map.fillRect(u.x-9,u.y-9,18,18);}
    const x=clamp(-view.originX/view.scale,0,1440),y=clamp(-view.originY/view.scale,0,810);
    const right=clamp((layout.w-view.originX)/view.scale,0,1440);
    const bottom=clamp((layout.h-view.originY)/view.scale,0,810);
    map.fillStyle='#dffaff20';map.fillRect(x,y,right-x,bottom-y);
    map.strokeStyle='#f6fcff';map.lineWidth=12;
    map.strokeRect(x+6,y+6,right-x-12,bottom-y-12);
  }
  return {bind,overview,get dragging(){return dragging;}};
})();
