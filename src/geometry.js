// Geometry shared by aiming, collision resolution and the path planner.
const Geo = (() => {
  const EPS = 1e-7, RADIUS = 26;
  const cache = new WeakMap();
  const bounds = [{x:65,y:82}, {x:1375,y:82}, {x:1375,y:728}, {x:65,y:728}];
  const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const dot = (a,b) => a.x*b.x + a.y*b.y;
  const at = (a,b,t) => ({x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t});
  const clamp = (v,a,b) => Math.max(a, Math.min(b,v));
  const inside = p => p.x >= 65 && p.x <= 1375 && p.y >= 82 && p.y <= 728;

  function generator(seed) {
    let state = seed >>> 0;
    return (lo, hi) => {
      state = (Math.imul(1664525,state) + 1013904223) >>> 0;
      return lo + (hi-lo)*state/4294967296;
    };
  }
  function rock(rand,x,y,w,h,angle) {
    let c = Math.cos(angle), s = Math.sin(angle);
    if (c*(405-y) < s*(720-x)) { c = -c; s = -s; }
    return [
      [rand(-.42,-.28),-.5], [rand(.28,.42),-.5], [.5,rand(-.35,-.1)],
      [.5,rand(.18,.31)], [.42,.5], [-.42,.5], [-.5,rand(.18,.31)], [-.5,rand(-.35,-.1)]
    ].map(([u,v]) => ({x:x+u*w*c-v*h*s, y:y+u*w*s+v*h*c}));
  }
  function generate(seed) {
    const rand = generator(seed);
    const walls = [], demo = seed === 729;
    const flip = !demo && rand(0,1) < .5;
    function add(points,mirror) {
      if (flip) {
        for (const p of points) p.y = 810-p.y;
        points.reverse();
        mirror = points.length-2-mirror;
      }
      walls.push({points,mirror}, {points:points.map(p => ({x:1440-p.x, y:810-p.y})),mirror});
    }
    function pair(x,y,w,h,angle) {
      add(rock(rand,x,y,w,h,angle),4);
    }
    const face = demo ? 211 : rand(168,222);
    pair(demo ? 720 : rand(693,747), (face+73)/2, demo ? 375 : rand(257,365), face-73, 0);
    // Fill the far corner rather than leaving an isolated pocket behind the mirror.
    const x = demo ? 258 : rand(225,274), y = demo ? 151 : rand(125,180);
    const left = demo ? 71 : rand(68,113), low = demo ? 251 : rand(190,245);
    add([{x:10,y:24}, {x:rand(109,166),y:24}, {x,y:y-52}, {x:x+17,y:y-20},
      {x,y}, {x:left,y:low}, {x:10,y:low-25}],4);
    if (demo || rand(0,1) > .22) {
      pair(rand(133,151), 426, rand(129,167), rand(65,85), demo ? -.54 : rand(-1.15,-.08));
    }
    pair(demo ? 355 : rand(293,356), rand(591,656), rand(155,211), rand(82,122), demo ? .48 : rand(-.55,.85));
    return {seed,walls};
  }

  // The published guide and example battle reports use this reference map.
  function referenceField() {
    const rand=generator(729),walls=[];
    for(const row of [293.5,516.5]){
      for(const x of [rand(355,377),rand(578,600)]){
        addPair(walls,rock(rand,x,row+rand(-11,11),rand(84,115),rand(54,72),rand(-1.1,1.1)));
      }
    }
    return {seed:729,walls,clearance:12};
  }
  function addPair(walls,points){
    const opposite=points.map(p=>({x:1440-p.x,y:p.y})).reverse();
    walls.push({points,mirror:-1},{points:opposite,mirror:-1});
  }
  // A separating axis certifies enough space between two convex obstacles
  // for both movement hulls and a clear path between them.
  function separated(a,b,gap){
    return a.ring.some(e=>b.points.every(p=>depth(e,p)>=gap)) ||
           b.ring.some(e=>a.points.every(p=>depth(e,p)>=gap));
  }
  const rows=[182,405,628];
  function battlefield(seed) {
    if(seed===729)return referenceField();
    // Scramble neighbouring seed numbers before choosing the layout.
    const rand=generator(Math.imul(seed^0x62a9,0x9e3779b1));
    const walls=[],placed=[];
    const count=Math.floor(rand(5,10));
    const through=Math.floor(rand(0,3)),open=rows[through];
    const lanes=rows.filter(y=>y!==open);
    if(rand(0,1)<.5)lanes.reverse();
    const bends=rand(0,1)<.63?2:1;
    const tilt=rand(-1.4,1.4);
    const gap=rand(44,56);
    function place(x,y,w,h,angle,spacing=gap){
      const points=rock(rand,x,y,w,h,angle);
      // Leave room for the largest roster, rear towers, the edge routes,
      // one direct crossing and at least 60 units along the centre line.
      if(points.some(p=>p.x<306||p.x>690||p.y<112||p.y>698))return false;
      if(!(points.every(p=>p.y<=open-36)||points.every(p=>p.y>=open+36)))return false;
      if(bends===1&&!(points.every(p=>p.y<=lanes[1]-19)||points.every(p=>p.y>=lanes[1]+19)))return false;
      const candidate={points,ring:edges(points)};
      if(rows.some(y=>!candidate.ring.some(e=>depth(e,{x:720,y})>=95)))return false;
      if(placed.some(wall=>!separated(candidate,wall,spacing)))return false;
      placed.push(candidate);addPair(walls,points);
      return true;
    }
    // Place the main ridges across different approaches before scattering
    // short blocks and smaller outcrops into the remaining space.
    for(const y of lanes.slice(0,bends)){
      for(let i=0;i<40;i++){
        const span=i<12?rand(105,184):rand(80,118);
        if(place(rand(376,571),y+rand(-12,12),span,rand(44,74),rand(-1.55,1.55)))break;
      }
    }
    for(let n=0;placed.length<count&&n<400;n++){
      const small=n>125||rand(0,1)<.42;
      const w=small?rand(48,83):rand(90,161);
      const h=small?rand(39,57):rand(41,73);
      const angle=rand(0,1)<.55?tilt+rand(-.32,.32):rand(-1.57,1.57);
      place(rand(329,668),rand(132,678),w,h,angle);
    }
    // In a crowded layout look for the last few compact positions explicitly.
    if(placed.length<5){
      for(let y=140;y<678&&placed.length<5;y+=12){
        for(let x=334;x<668&&placed.length<5;x+=12)place(x,y,46,40,0,42);
      }
    }
    return {seed,walls,clearance:12};
  }


  function edges(points,mirror=-1) {
    return points.map((a,i) => {
      const b = points[(i+1)%points.length], len = distance(a,b);
      const n = {x:(b.y-a.y)/len, y:(a.x-b.x)/len};
      return {a,b,n,offset:dot(n,a),mirror:i===mirror};
    });
  }
  const border = edges(bounds);
  const depth = (e,p) => dot(e.n,p)-e.offset;
  // Offset each wall edge by the drone radius. Intersections of adjacent
  // offsets are safe turning points even on the approach to a corner.
  function expand(ring,radius=RADIUS) {
    return ring.map((e,i) => {
      const a = ring[(i+ring.length-1)%ring.length].n, b = e.n;
      const k = radius/(1+dot(a,b));
      return {x:e.a.x+(a.x+b.x)*k, y:e.a.y+(a.y+b.y)*k};
    });
  }
  function prepare(map) {
    if (cache.has(map)) return cache.get(map);
    const solids = map.walls.map(w => edges(w.points,w.mirror));
    const obstacles = solids.map(r => edges(expand(r,map.clearance)));
    for(const r of [...solids,...obstacles]){
      const xs=r.map(e=>e.a.x),ys=r.map(e=>e.a.y);
      r.left=Math.min(...xs);r.right=Math.max(...xs);
      r.top=Math.min(...ys);r.bottom=Math.max(...ys);
    }
    const g = {solids, obstacles, mirrors:solids.flat().filter(e => e.mirror)};
    cache.set(map,g);
    return g;
  }

  // Sample the perimeter just outside the movement clearance once per map.
  // Short spacing gives several soldiers independent places on a long edge.
  function coverPoints(map){
    const g=prepare(map);
    if(g.cover)return g.cover;
    const points=[];
    for(const ring of g.solids){
      for(const edge of edges(expand(ring,(map.clearance??RADIUS)+4))){
        const n=Math.ceil(distance(edge.a,edge.b)/20);
        for(let k=0;k<n;k++){
          const p=at(edge.a,edge.b,k/n);
          if(inside(p)&&visible(g.obstacles,p,p))points.push(p);
        }
      }
    }
    g.cover=points;
    return points;
  }

  // Clip a segment to a convex polygon. For sight tests, touching a
  // supporting line without crossing into the interior is allowed.
  function clip(ring,a,b,margin) {
    let lo=0, hi=1;
    for (const e of ring) {
      const da = depth(e,a)+margin, db = depth(e,b)+margin;
      if (da>0 && db>0) return null;
      if (da>0) lo = Math.max(lo,da/(da-db));
      if (db>0) hi = Math.min(hi,da/(da-db));
      if (lo>hi) return null;
    }
    return [lo,hi];
  }
  // Most visibility checks are short shots. Cull distant rocks before
  // clipping the line against all eight faces.
  function visible(rings,a,b) {
    const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y);
    for(const r of rings){
      if(x0>r.right||x1<r.left||y0>r.bottom||y1<r.top)continue;
      if(clip(r,a,b,EPS))return false;
    }
    return true;
  }
  const clear = (map,a,b) => visible(prepare(map).solids,a,b);

  function resolve(map,p) {
    const q = {x:clamp(p.x,65,1375), y:clamp(p.y,82,728)};
    const {obstacles} = prepare(map);
    for (const ring of obstacles) {
      if (ring.some(e => depth(e,q) >= -EPS)) continue;
      let best = Infinity, nearest;
      for (const {a,b} of ring) {
        const interval = clip(border,a,b,0);
        if (!interval) continue;
        const dx = b.x-a.x, dy = b.y-a.y;
        const t = ((q.x-a.x)*dx+(q.y-a.y)*dy)/(dx*dx+dy*dy);
        const candidate = at(a,b,clamp(t,...interval));
        const d = distance(q,candidate);
        if (d < best) { best = d; nearest = candidate; }
      }
      return nearest || q;
    }
    return q;
  }

  // Static visibility graph and all-pairs walking distances, built only
  // if a movement request is actually blocked.
  function graph(obstacles) {
    const nodes = obstacles.flat().map(e => e.a).filter(inside);
    const costs = nodes.map(a => nodes.map(b => visible(obstacles,a,b) ? distance(a,b) : Infinity));
    for (let k=0;k<nodes.length;k++) {
      for (const row of costs) {
        for (let j=0;j<nodes.length;j++) row[j] = Math.min(row[j],row[k]+costs[k][j]);
      }
    }
    return {nodes,costs};
  }
  function next(map,from,to) {
    const g = prepare(map), target = resolve(map,to);
    if (visible(g.obstacles,from,target)) return target;
    if (!g.graph) g.graph = graph(g.obstacles);
    const {nodes,costs} = g.graph;
    // Check the two end segments lazily. Stop searching a row as soon
    // as even a straight line from its corner cannot improve the route.
    const end=nodes.map(p=>distance(p,target)),visibility=new Int8Array(nodes.length);
    let best=Infinity,waypoint=target;
    for(let i=0;i<nodes.length;i++){
      const d=distance(from,nodes[i]);
      if(d<EPS||d+end[i]>=best||!visible(g.obstacles,from,nodes[i]))continue;
      for(let j=0;j<nodes.length;j++){
        const cost=d+costs[i][j]+end[j];
        if(cost>=best)continue;
        if(!visibility[j])visibility[j]=visible(g.obstacles,nodes[j],target)?1:-1;
        if(visibility[j]>0){best=cost;waypoint=nodes[i];}
      }
    }
    return {x:waypoint.x,y:waypoint.y};
  }

  function bank(map,a,b) {
    const g = prepare(map);
    let best = Infinity, bounce = null;
    for (const e of g.mirrors) {
      const u = depth(e,a), v = depth(e,b);
      if (u<=EPS || v<=EPS) continue;
      // Intersect the segment from the reflected source to the target
      // with the mirror line, then reject misses and occluded paths.
      const p = at(a,b,u/(u+v));
      p.x -= e.n.x*2*u*v/(u+v);
      p.y -= e.n.y*2*u*v/(u+v);
      if (!inside(p)) continue;
      if ((p.x-e.a.x)*(p.x-e.b.x)+(p.y-e.a.y)*(p.y-e.b.y) >= 0) continue;
      const length = distance(a,p)+distance(p,b);
      // Equal paths use the shooter's local left, preserving rotational symmetry.
      const tie = Math.abs(length-best)<=EPS && (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)<0;
      if ((length<best-EPS || tie) && clear(map,a,p) && clear(map,p,b)) {
        best = length;
        bounce = p;
      }
    }
    return bounce;
  }

  function ray(map,origin,dir) {
    let closest = Infinity, hit;
    function test(ring,sign) {
      for (const e of ring) {
        const speed = dot(dir,e.n);
        if (sign*speed >= -EPS) continue;
        const t = -depth(e,origin)/speed;
        if (t < -EPS || t >= closest) continue;
        const x = origin.x + t*dir.x, y = origin.y + t*dir.y;
        if ((x-e.a.x)*(x-e.b.x)+(y-e.a.y)*(y-e.b.y)>EPS) continue;
        closest = t;
        hit = {x,y,mirror:e.mirror,normal:{x:e.n.x*sign,y:e.n.y*sign}};
      }
    }
    test(border,-1);
    for (const ring of prepare(map).solids) test(ring,1);
    // A zero-length shot or a reflection just past the arena edge stops immediately.
    return hit || {x:origin.x,y:origin.y,mirror:false,normal:{x:0,y:0}};
  }
  const passable=(map,a,b)=>inside(a)&&inside(b)&&visible(prepare(map).obstacles,a,b);
  // Require the footprint to clear every convex wall, including its edges.
  function fitsCircle(map,p,r){
    if(!inside({x:p.x-r,y:p.y-r})||!inside({x:p.x+r,y:p.y+r}))return false;
    for(const ring of prepare(map).solids){
      if(p.x+r<ring.left||p.x-r>ring.right||p.y+r<ring.top||p.y-r>ring.bottom)continue;
      if(!ring.some(e=>depth(e,p)>0))return false;
      for(const {a,b} of ring){
        const dx=b.x-a.x,dy=b.y-a.y;
        const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy),0,1);
        if((p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2<r*r)return false;
      }
    }
    return true;
  }
  return {fitsCircle,generate,battlefield,resolve,next,clear,passable,coverPoints,bank,ray};
})();
if (typeof module !== 'undefined') module.exports = Geo;
