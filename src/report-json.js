// The AI export is a projection of the finished match. HTML and replay keep the full logs.
const BattleReportJSON=(()=>{
  const sides=['blue','orange'];
  function clock(tick,hz){
    const cs=Math.round(tick*100/hz);
    const pad=n=>String(n).padStart(2,'0');
    return [Math.floor(cs/360000),Math.floor(cs/6000)%60,Math.floor(cs/100)%60].map(pad).join(':')+
      (cs%100?'.'+pad(cs%100):'');
  }

  function command(r){
    const {eventId,value,unitIds,...fields}=r.command||{};
    const order={action:r.action,...fields,status:r.status};
    if(r.reason)order.reason=r.reason;
    if(r.line>0)order.line=r.line;
    if(r.orderId!=null)order.orderId=r.orderId;
    if(r.members||r.targets)order.affected=(r.members||r.targets).length;
    if(unitIds){
      if(unitIds.length<=8)order.unitIds=unitIds;
      else order.selectedUnits=unitIds.length;
    }
    return order;
  }

  function decisions(history,side,hz,add){
    let last,key,batch;
    function flush(){
      if(!batch)return;
      const next=JSON.stringify(batch.data);
      if(last && key===next && batch.tick-last.tick<10*hz){
        last.row.repeats=(last.row.repeats||1)+1;
        last.row.until=clock(batch.tick,hz);
      }else{
        key=next;
        last={tick:batch.tick,row:add(batch.tick,batch.data)};
      }
    }
    for(const r of history){
      if(r.status==='accepted' && ['setMemory','deleteMemory'].includes(r.action))continue;
      if(!batch || batch.id!==r.requestId || batch.data.trigger!==r.trigger){
        flush();
        const data={side,trigger:r.trigger,orders:[]};
        if(r.urgent)data.urgent=true;
        if(r.tick>r.observedTick)data.delaySeconds=Math.round((r.tick-r.observedTick)*100/hz)/100;
        batch={tick:r.tick,id:r.requestId,data};
      }
      batch.data.orders.push(command(r));
    }
    flush();
  }

  function baseDamage(curve,hz,add){
    for(const [i,side] of sides.entries()){
      let hp=curve[0].hp[i],start,previous,row;
      for(const point of curve){
        const next=point.hp[i],tick=point.tick;
        if(next===hp)continue; // Includes the closing sample and hits on the other base.
        if(!row || tick-previous>3*hz || tick-start>=10*hz){
          start=tick;
          row=add(tick,{side,event:'baseDamage',fromHP:hp});
        }
        if(tick!==start)row.until=clock(tick,hz);
        row.damage=row.fromHP-next;
        row.toHP=next;
        if(next===0)add(tick,{side,event:'baseDestroyed'});
        previous=tick;
        hp=next;
      }
    }
  }

  function project(report){
    const {curve,baseCurve,budgets=[],timeline,teams,notes,...summary}=report;
    const {hz,ticks}=summary,rows=[];
    function add(tick,data){
      const row={time:clock(tick,hz),...data};
      rows.push({tick,row});
      return row;
    }
    const summaries=teams.map((team,i)=>{
      const {designs,activeLines,events,decisions:results,...stats}=team;
      const side=sides[i],out={side,...stats};
      if(events)out.events={...events,decisions:events.decisions.filter(r=>r.stopped)};
      if(results){
        const {history,...totals}=results;
        out.decisions=totals;
        decisions(history,side,hz,add);
      }
      return out;
    });
    // One checkpoint per ten seconds combines reinforcements, casualties and cash on hand.
    const windows=new Map();
    function windowAt(tick){
      const end=Math.min(ticks,Math.ceil(tick/(10*hz))*10*hz);
      if(!windows.has(end)){
        const start=Math.floor((end-1)/(10*hz))*10*hz;
        windows.set(end,add(end,{event:'summary',since:clock(start,hz)}));
      }
      return windows.get(end);
    }
    for(const b of budgets){
      const row=windowAt(b.tick);
      for(const [i,side] of sides.entries())row[side]={...b.teams[i]};
    }
    for(const {tick,fact} of timeline){
      if(!fact)continue;
      const {side:i,previousOwner,...info}=fact,side=sides[i];
      if(info.event==='deployed'||info.event==='lost'){
        const team=windowAt(tick)[side]??={};
        const counts=team[info.event]??={};
        counts[info.type]=(counts[info.type]||0)+1;
      }else{
        if(previousOwner!=null)info.previousOwner=sides[previousOwner]||'neutral';
        add(tick,{side,...info});
      }
    }
    baseDamage(baseCurve,hz,add);
    rows.sort((a,b)=>a.tick-b.tick);
    return {format:'arena.timeline.v1',...summary,teams:summaries,
      notes:['Elapsed HH:MM:SS[.cc]. Orders show engine receipts, not mission success. repeats includes the first batch. Accepted memory writes are excluded.',
        'summary counts troop changes since the previous interval boundary. Funds exclude prepaid orders. Income is per second. Only base destruction decides victory.'],
      timeline:rows.map(r=>r.row)};
  }
  function stringify(report){
    const {timeline,...summary}=project(report);
    // Keep one timeline entry per line without pretty-printing every property.
    return JSON.stringify(summary).slice(0,-1)+',\n"timeline":[\n'+timeline.map(row=>JSON.stringify(row)).join(',\n')+'\n]}\n';
  }
  return {project,stringify};
})();
if(typeof module!=='undefined')module.exports=BattleReportJSON;
