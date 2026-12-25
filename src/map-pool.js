// Draw without replacement. The published training field is manual-only.
const MapPool=(()=>{
  const key='code-arena.rts.cover.v2';
  function create(storage){
    const used=new Uint8Array(10000);
    let previous;
    try{
      const saved=storage?.getItem(key);
      if(saved&&/^[01]{10000}:\d{1,4}$/.test(saved)){
        for(let i=0;i<used.length;i++)used[i]=Number(saved[i]);
        previous=Number(saved.slice(10001));
      }
    }catch{}
    function remember(seed){
      used[seed]=1;previous=seed;
      try{storage?.setItem(key,used.join('')+':'+seed);}catch{}
      return seed;
    }
    function draw(current=previous){
      const remaining=[];
      for(let i=0;i<used.length;i++)if(i!==729&&!used[i])remaining.push(i);
      if(!remaining.length){
        used.fill(0);
        for(let i=0;i<used.length;i++)if(i!==729)remaining.push(i);
      }
      // At the cycle boundary, or after entering a number manually, avoid
      // immediately redrawing the number already shown in the seed box.
      const index=remaining.indexOf(current);
      if(index!==-1&&remaining.length>1)remaining.splice(index,1);
      return remember(remaining[Math.floor(Math.random()*remaining.length)]);
    }
    return {draw,remember};
  }
  return {create};
})();
if(typeof module!=='undefined')module.exports=MapPool;
