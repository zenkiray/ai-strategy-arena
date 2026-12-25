// All intelligence is computed from one player's observation. No world-unit
// lookup is available here. Static geometry is shared, dynamic fields are not.
const FieldIntel=(()=>{
  const api={scanArea:3,getForceRatio:3,getThreatMap:0,getControlMap:0,getSupplyMap:0,
    getFrontLine:[0,1],getBattleHistory:[0,1],predictPosition:2,findSafePath:[2,3]};
  const fail=(line,msg)=>{throw Object.assign(Error(msg),{line});};
  const laneIndex=y=>y<293.5?0:y<516.5?1:2;
  function fronts(env){
    const lanes=env.objectives.map(o=>({lane:o.lane,y:o.y,allyX:null,enemyX:null,allies:0,enemies:0}));
    const dir=env.side?-1:1;
    for(const friendly of [true,false]){
      for(const u of friendly?env.myUnits:env.enemies){
        const row=lanes[laneIndex(u.y)];
        row[friendly?'allies':'enemies']++;
        const k=friendly?'allyX':'enemyX';
        if(row[k]===null||(u.x-row[k])*dir*(friendly?1:-1)>0)row[k]=u.x;
      }
    }
    for(const o of lanes){
      o.gap=o.allyX===null||o.enemyX===null?null:dir*(o.enemyX-o.allyX);
      o.x=o.gap===null?null:(o.enemyX+o.allyX)/2;
    }
    return lanes;
  }
  const cols=26,rows=13,step=50,x0=95,y0=105;
  const layouts=new WeakMap();
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function layout(map){
    if(layouts.has(map))return layouts.get(map);
    const nodes=[];
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const p={x:x0+step*i,y:y0+step*j,k:nodes.length};
      p.blocked=distance(Geo.resolve(map,p),p)>.001;
      nodes.push(p);
    }
    const edges=nodes.map(p=>{
      const list=[];
      if(!p.blocked)for(const q of nodes){
        if(q===p||q.blocked||Math.abs(p.x-q.x)>step||Math.abs(p.y-q.y)>step)continue;
        if(Geo.passable(map,p,q))list.push(q.k);
      }
      return list;
    });
    const grid={nodes,edges};layouts.set(map,grid);return grid;
  }
  function power(u){
    if(!u.ammo||u.reloading||u.fireMode==='HOLD'||u.returning)return 0;
    const burst=u.type==='SUPPLY'||u.type==='ENGINEER'||u.type==='SCOUT'?1:Math.min(u.ammo,6);
    return u.damage*burst/u.reloadTime;
  }
  // Integrate exposure along edges instead of choosing a safe endpoint only.
  function route(map,grid,threat,from,to,bias,side){
    const points=grid.nodes.concat(from,to),start=points.length-2,end=start+1;
    const cost=points.map(()=>Infinity),parent=points.map(()=>-1);
    const closed=new Set(),open=new Set([start]);cost[start]=0;
    function relax(k,j){
      if(closed.has(j))return;
      const p=points[k],q=points[j],len=distance(p,q),n=Math.max(1,Math.ceil(len/25));
      let risk=0;
      for(let r=0;r<n;r++){
        const t=(r+.5)/n;
        const x=Math.max(0,Math.min(cols-1,Math.round((p.x+(q.x-p.x)*t-x0)/step)));
        const y=Math.max(0,Math.min(rows-1,Math.round((p.y+(q.y-p.y)*t-y0)/step)));
        risk+=threat[y][x]||0;
      }
      const alt=cost[k]+len*(1+bias*risk/(40*n));
      if(alt+1e-7<cost[j]){cost[j]=alt;parent[j]=k;open.add(j);}
    }
    while(open.size){
      let best=-1,d=Infinity;
      for(const k of open){
        const est=cost[k]+distance(points[k],to);
        if(est<d-1e-7||Math.abs(est-d)<1e-7&&(points[k].y<points[best].y||
          points[k].y===points[best].y&&(side?k>best:k<best))){best=k;d=est;}
      }
      if(best===end)break;
      open.delete(best);closed.add(best);
      if(best===start){
        for(const q of grid.nodes)if(!q.blocked&&distance(from,q)<=125&&Geo.passable(map,from,q))relax(start,q.k);
      }else for(const j of grid.edges[best])relax(best,j);
      if(Geo.passable(map,points[best],to))relax(best,end);
    }
    const path=[];
    for(let k=end;k!==start&&k>=0&&parent[k]>=0;k=parent[k]){
      const {x,y}=points[k];
      if(distance(from,points[k])>.001||k===end)path.push({x,y});
    }
    return path.reverse();
  }
  function reader(map,env,history){
    const cache=new Map();
    function heat(kind,c,l){
      if(cache.has(kind))return cache.get(kind);
      c.charge(3000,l);
      const grid=layout(map);
      const values=Array.from({length:rows},()=>Array(cols).fill(0));
      const sources=kind==='supply'?env.myUnits.filter(u=>u.type==='SUPPLY'&&u.cargo&&u.ammo&&!u.returning):
        kind==='ally'?[...env.myUnits,...env.myTowers]:[...env.enemies,...env.enemyTowers];
      if(kind==='supply')sources.push(env.home);
      c.charge(45*sources.length,l);
      for(const u of sources){
        const base=u.type==='BASE',range=kind==='supply'?base?96:48:u.range;
        const weight=kind==='supply'?1:power(u);
        if(!weight)continue;
        const left=Math.max(0,Math.ceil((u.x-range-x0)/step)),right=Math.min(cols-1,Math.floor((u.x+range-x0)/step));
        const top=Math.max(0,Math.ceil((u.y-range-y0)/step)),bottom=Math.min(rows-1,Math.floor((u.y+range-y0)/step));
        for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
          const p=grid.nodes[y*cols+x];
          if(!p.blocked&&(p.x-u.x)**2+(p.y-u.y)**2<=range**2&&(base||Geo.clear(map,u,p)))values[y][x]+=weight;
        }
      }
      for(const p of grid.nodes){
        const y=Math.floor(p.k/cols),x=p.k%cols;
        values[y][x]=p.blocked?null:Math.round(values[y][x]*10)/10;
      }
      const result={cols,rows,step,x0,y0,values};cache.set(kind,result);return result;
    }
    return function(name,args,l,c){
      const [a,b,r]=args;
      if(name==='scanArea'||name==='getForceRatio'){
        if(![a,b,r].every(Number.isFinite)||a<0||a>1440||b<0||b>810||r<=0||r>1800)fail(l,'请指定战场坐标和有效半径');
        c.charge((env.myUnits.length+env.enemies.length)*3+10,l);
        const inside=u=>(u.x-a)**2+(u.y-b)**2<=r*r;
        const allies=env.myUnits.filter(inside),enemies=env.enemies.filter(inside);
        c.allocate(allies.length+enemies.length+6,l);
        if(name==='scanArea')return {allies,enemies,myTowers:env.myTowers.filter(inside),enemyTowers:env.enemyTowers.filter(inside),
          myFactories:(env.myFactories||[]).filter(inside),enemyFactories:(env.enemyFactories||[]).filter(inside)};
        const sum=units=>units.reduce((v,u)=>v+power(u)*u.hp/u.maxHp,0);
        const allyPower=sum(allies),enemyPower=sum(enemies);
        return {allies:allies.length,enemies:enemies.length,allyPower,enemyPower,ratio:enemyPower?allyPower/enemyPower:null};
      }
      if(name==='getFrontLine'){
        if(!cache.has(name)){c.charge(env.myUnits.length+env.enemies.length,l);cache.set(name,fronts(env));}
        const all=cache.get(name);
        if(!args.length)return all;
        const lane=all.find(o=>o.lane===a);
        if(!lane)fail(l,'路线应为 TOP、MID 或 BOTTOM');return lane;
      }
      if(name==='getBattleHistory'){
        const sec=args.length?a:30;
        if(!Number.isFinite(sec)||sec<0||sec>30)fail(l,'历史窗口须在 0–30 秒之间');
        c.charge(32,l);c.allocate(history.length,l);
        return history.filter(h=>env.time-h.time<=sec);
      }
      if(name==='predictPosition'){
        if(!Number.isFinite(b)||b<0||b>5)fail(l,'预测时间应在 0–5 秒之间');
        const id=typeof a==='object'&&a?a.id:a;
        if(!Number.isInteger(id))fail(l,'预测目标需要单位或单位 ID');
        c.charge(env.myUnits.length+env.enemies.length+env.contacts.length+30,l);
        const u=env.myUnits.find(x=>x.id===id)||env.enemies.find(x=>x.id===id)||env.contacts.find(x=>x.id===id);
        if(!u)return null;
        const age=env.time-(u.time??env.time),dt=age+b;
        let t=dt;
        const target=v=>({x:u.x+u.vx*v,y:u.y+u.vy*v});
        if(!Geo.passable(map,u,target(dt))){
          let lo=0,hi=dt;
          for(let j=0;j<12;j++){const mid=(lo+hi)/2;if(Geo.passable(map,u,target(mid)))lo=mid;else hi=mid;}
          t=lo;
        }
        return {...Geo.resolve(map,target(t)),age,visible:u.time===undefined};
      }
      if(name==='getSupplyMap')return heat('supply',c,l);
      const threat=heat('threat',c,l);
      if(name==='getThreatMap')return threat;
      if(name==='getControlMap'){
        if(!cache.has(name)){
          const ally=heat('ally',c,l);
          const values=ally.values.map((row,y)=>row.map((v,x)=>{
            const t=threat.values[y][x];
            return v===null?null:v+t?(v-t)/(v+t):0;
          }));
          cache.set(name,{cols,rows,step,x0,y0,values});
        }
        return cache.get(name);
      }
      if(name==='findSafePath'){
        const bias=r??1;
        if(![a,b].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y))||!Number.isFinite(bias)||bias<0||bias>10)
          fail(l,'路径需要两个含 x,y 的点，风险权重 0–10');
        c.charge(22000,l);
        const path=route(map,layout(map),threat.values,Geo.resolve(map,a),Geo.resolve(map,b),bias,env.side);
        c.allocate(3*path.length+1,l);return path;
      }
    };
  }
  return {api,reader,fronts,laneIndex,power};
})();
if(typeof module!=='undefined')module.exports=FieldIntel;
