const test = require('node:test');
const assert = require('node:assert/strict');
const Geo = require('../src/geometry.js');

const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const close = (a,b) => assert.ok(dist(a,b)<1e-5, JSON.stringify({a,b}));
const A = {x:300,y:405}, B = {x:1140,y:405};
const dir = (a,b) => ({x:(b.x-a.x)/dist(a,b),y:(b.y-a.y)/dist(a,b)});
function random(seed) {
  return () => (seed = (Math.imul(seed,1103515245)+12345)>>>0)/4294967296;
}

test('spawn points can see the demo reflection and reflected rays return to the line of fire', () => {
  const map = Geo.generate(729);
  const p = Geo.bank(map,A,B);
  close(p,{x:720,y:211});
  const d = dir(A,p);
  const hit = Geo.ray(map,A,d);
  close(hit,p);
  assert.equal(hit.mirror,true);
  close(hit.normal,{x:0,y:1});
  assert.equal(Geo.clear(map,A,p),true);
  assert.equal(Geo.clear(map,A,{x:p.x,y:p.y-1}),false);
  const dest = Geo.ray(map,p,dir(p,B));
  assert.ok(dist(dest,p)>dist(B,p));
  close(dir(p,dest),dir(p,B));
  const border = Geo.ray(map,{x:65,y:300},{x:-1,y:0});
  close(border,{x:65,y:300});
  assert.equal(border.mirror,false);
});

test('repeatable, rotationally fair, convex maps with open center and unobstructed spawns', () => {
  const rand = random(912);
  for (let i=0;i<300;i++) {
    const seed = (rand()*2**32)>>>0;
    const map = Geo.generate(seed);
    assert.deepEqual(Geo.generate(seed),map);
    close(Geo.resolve(map,A),A);
    close(Geo.resolve(map,B),B);
    assert.ok(Geo.clear(map,A,B));
    const p = Geo.bank(map,A,B);
    assert.ok(p);
    close(Geo.ray(map,A,dir(A,p)),p);
    for (let j=0;j<map.walls.length;j++) {
      const {points} = map.walls[j];
      points.forEach((a,k) => {
        const b = points[(k+1)%points.length], c = points[(k+2)%points.length];
        assert.ok((b.x-a.x)*(c.y-b.y)>(b.y-a.y)*(c.x-b.x));
        close(map.walls[j^1].points[k],{x:1440-a.x,y:810-a.y});
      });
    }
    for (let a=0;a<6.28;a+=.13) {
      assert.ok(Geo.clear(map,{x:720,y:405},{x:720+180*Math.cos(a),y:405+180*Math.sin(a)}));
    }
  }
});

test('legal points have connected routes and all segments clear the drone radius', () => {
  const rand = random(78912);
  const randomPoint = () => ({x:1440*rand(),y:810*rand()});
  for (let n=0;n<(Number(process.env.MAPS)||50);n++) {
    const map = Geo.generate((rand()*2**32)>>>0);
    for (let j=0;j<25;j++) {
      let p = Geo.resolve(map,randomPoint());
      const goal = Geo.resolve(map,randomPoint());
      close(Geo.resolve(map,goal),goal);
      for (let step=0;step<20 && dist(p,goal)>1e-5;step++) {
        const q = Geo.next(map,p,goal);
        assert.ok(dist(p,q)>1e-7);
        for (let k=0;k<=20;k++) {
          const pt = {x:p.x+(q.x-p.x)*k/20,y:p.y+(q.y-p.y)*k/20};
          const r = Geo.resolve(map,pt);
          assert.ok(dist(r,pt)<1e-5,JSON.stringify({seed:map.seed,p,q,r,pt}));
        }
        p=q;
      }
      close(p,goal);
    }
  }
});

test('both sides can navigate around cover to every control point with equal walking distances', () => {
  const rand = random(68945);
  function walk(map,p,goal) {
    let length = 0;
    for (let i=0;i<20 && dist(p,goal)>1e-6;i++) {
      const q = Geo.next(map,p,goal);
      assert.ok(Geo.clear(map,p,q));
      for (let k=0;k<20;k++) {
        const step = {x:p.x+(q.x-p.x)*k/20,y:p.y+(q.y-p.y)*k/20};
        close(Geo.resolve(map,step),step);
      }
      length += dist(p,q);
      p=q;
    }
    close(p,goal);
    return length;
  }
  for (let i=0;i<(Number(process.env.MAPS)||50);i++) {
    const seed = Math.floor(rand()*10000);
    const map = Geo.battlefield(seed);
    assert.deepEqual(Geo.battlefield(seed),map);
    assert(map.walls.length>=8);
    assert.ok(map.walls.every(w => w.mirror===-1));
    for (const y of [182,405,628]) {
      const goal = {x:720,y};
      for (const x of [230,1210]) {
        walk(map,{x,y},goal);
        assert.equal(Geo.bank(map,{x,y},goal),null);
      }
      const a = walk(map,{x:165,y:405},goal);
      const b = walk(map,{x:1275,y:405},goal);
      assert.ok(Math.abs(a-b)<1e-6);
      for (const x of [165,720,1275]) {
        for (let t=0;t<6.28;t+=.12) {
          assert.ok(Geo.clear(map,{x,y},{x:x+80*Math.cos(t),y:y+80*Math.sin(t)}));
        }
      }
    }
    for (const x of [155,475,720,965,1285]) {
      walk(map,{x,y:82},{x,y:728});
    }
  }
});
test('all 10000 fields have mirrored cover, open approaches and distinct layouts',()=>{
  const layouts=new Set(),combinations=new Set(),counts=new Set();
  for(let seed=0;seed<10000;seed++){
    const map=Geo.battlefield(seed),centers=[];
    const n=map.walls.length;
    if(seed===729)assert.equal(n,8);
    else{assert(n>=10&&n<=18&&n%2===0);counts.add(n);}
    for(let j=0;j<n;j+=2){
      const left=map.walls[j].points,right=map.walls[j+1].points;
      for(const [k,p] of left.entries()){
        assert(p.x>=306&&p.x<=690&&p.y>=112&&p.y<=698);
        assert(p.x+right[left.length-1-k].x===1440&&p.y===right[left.length-1-k].y);
      }
      centers.push(['x','y'].map(key=>Math.round(left.reduce((s,p)=>s+p[key]/left.length,0))).join(','));
    }
    layouts.add(centers.sort().join('/'));
    const direct=[182,405,628].filter(y=>Geo.passable(map,{x:230,y},{x:1210,y}));
    if(seed!==729){
      assert(direct.length>=1&&direct.length<=2);
      combinations.add(direct.join('/'));
    }
    for(const x of [165,270,720,1170,1275])assert(Geo.passable(map,{x,y:82},{x,y:728}));
  }
  assert.equal(layouts.size,10000);
  assert.equal(combinations.size,6);
  assert.equal(counts.size,5);
});
test('random draws exhaust the pool before repeating, including across reloads',()=>{
  const MapPool=require('../src/map-pool.js');
  let saved;
  const storage={getItem:()=>saved,setItem:(k,v)=>saved=v};
  let pool=MapPool.create(storage);
  const used=new Set();
  for(let n=0;n<9999;n++){
    if(n===50)pool=MapPool.create(storage);
    const seed=pool.draw();
    assert(!used.has(seed)&&seed!==729);
    used.add(seed);
  }
  const last=saved.slice(10001);
  assert.notEqual(pool.draw(),Number(last));
  const offline=MapPool.create({getItem(){throw Error()},setItem(){throw Error()}});
  const sample=Array.from({length:100},()=>offline.draw());
  assert.equal(new Set(sample).size,100);
});
