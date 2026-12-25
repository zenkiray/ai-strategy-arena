// Store only compact, accepted strategy decisions. Frames share the same
// newest-first array until another order is committed, including during seek.
class OrderFeed {
  static limit=20;
  constructor(){
    this.rows=[];
    this.messages=[];
  }
  // Notes and goals run immediately. Preserve their position relative to
  // orders, which compete for priority after the handlers have returned.
  message(index,name,args){
    if(!args[0]&&name==='note')return;
    this.messages.push({index,name,args});
    if(this.messages.length>OrderFeed.limit)this.messages.shift();
  }
  commit(tick,commands=[],counts,accepted){
    if(!commands.length&&!this.messages.length)return;
    const fresh=[];
    const append=({name,args},count=0)=>{
      // Never retain rosters, event chains or mutable strategy objects.
      fresh.push({tick,name,count,args:args.map(a=>Array.isArray(a)?a.length:a)});
    };
    let j=this.messages.length-1;
    for(let i=commands.length;i>=0&&fresh.length<OrderFeed.limit;i--){
      while(j>=0&&this.messages[j].index===i&&fresh.length<OrderFeed.limit)append(this.messages[j--]);
      if(!i||fresh.length===OrderFeed.limit)break;
      const order=commands[i-1];
      if(counts.has(order)||accepted.has(order))append(order,counts.get(order));
    }
    this.messages.length=0;
    if(fresh.length)this.rows=fresh.concat(this.rows.slice(0,OrderFeed.limit-fresh.length));
  }
}
if(typeof module!=='undefined')module.exports=OrderFeed;
