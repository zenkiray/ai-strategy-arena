// Presentation only. Read the selected frame, never the live simulation.
const OrderPanels=(()=>{
  function timestamp(tick,hz){
    const s=Math.floor(tick/hz);
    return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,'0')).join(':');
  }
  function vocabulary(){
    return {
      lanes:{TOP:'上路',MID:'中路',BOTTOM:'下路'},
      targets:{TOP:'A',MID:'B',BOTTOM:'C',BASE:'基地',ENEMY:'敌军'},
      units:{ALL:'全军',GUNNER:'机枪兵',SUPPLY:'补给兵',ENGINEER:'工兵',SCOUT:'侦察兵'},
      actions:{autoScout:'自主侦察',attack:'进攻',defend:'防守',advance:'推进',moveTo:'移动',attackUnit:'集火',holdPosition:'驻守',
        follow:'跟随',retreat:'撤退',retreatUnit:'撤退',resupply:'补弹',returnToBase:'回基地',
        setFormation:'队形',setStance:'姿态',setFireMode:'射击',setCover:'掩体',rebuild:'重建机枪塔',
        buildTower:'增建机枪塔',buildFactory:'建造兵工厂',demolishFactory:'拆除兵工厂'},
      modes:{BALANCED:'均衡',ASSAULT:'强攻',CAUTIOUS:'谨慎',MANUAL:'手动',HOLD:'停火',AUTO:'自动',
        RETURN_FIRE:'还击',PREFER:'优先',OFF:'禁用',SPREAD:'散开',WEDGE:'楔形',COLUMN:'纵队',LINE:'横队'}
    };
  }
  function describe({name,args},v){
    const [a,b,c]=args;
    const unit=typeof a==='number'?'#'+a:Object.hasOwn(v.units,a)?v.units[a]:a;
    const verb=v.actions[name]?.trim();
    switch(name){
      case 'note':return a;
      case 'phase':return '阶段'+' · '+(a||'—');
      case 'setCommandGoal':return '目标'+' · '+a;
      case 'cancelCommandGoal':return '取消目标';
      case 'createGroup':case 'setGroup':return '编组'+' · '+a;
      case 'joinGroup':return '#'+b+' → '+a;
      case 'leaveGroup':return '离队'+' #'+a;
      case 'disbandGroup':return '解散'+' · '+a;
      case 'assistGroup':return a+' '+'协防'+' '+b;
      case 'cancelAssist':return '撤回援军'+' · '+a;
      case 'setTowerLayout':return '部署机枪塔'+' ×'+a;
      case 'deploy':case 'produce':return '训练'+(Locale.en?' ':'')+unit+' →'+v.targets[b];
      case 'setProductionPlan':return '生产计划 · '+a;
      case 'cancelProductionPlan':return '取消计划 · '+a;
      case 'cancelProduction':return '取消训练'+' #'+a;
      case 'attack':case 'defend':return verb+' '+v.targets[b]+' · '+(a==='ALL'&&c?v.lanes[c]:unit);
      case 'follow':case 'attackUnit':case 'demolishFactory':return verb+' #'+b+' · '+unit;
      case 'moveTo':case 'advance':case 'buildTower':case 'buildFactory':
        return verb+' '+Math.round(b)+','+Math.round(c)+' · '+unit;
      case 'setFormation':return verb+' '+v.modes[b];
      case 'setCover':case 'setFireMode':case 'setStance':
        return verb+' '+v.modes[b]+' · '+unit;
      default:return (verb||name)+' · '+unit;
    }
  }
  function attach(root){
    root.style.setProperty('--order-limit',OrderFeed.limit);
    const compact=matchMedia('(orientation:portrait), (max-height:379px)');
    const panels=[0,1].map(i=>{
      const panel=document.createElement('details');
      panel.open=!compact.matches;
      panel.className='order-panel p'+i;
      panel.innerHTML='<summary class="order-heading"><i></i><b></b><small></small></summary><div class="order-scroll" tabindex="0"><ol></ol></div>';
      root.append(panel);
      return {panel,heading:panel.querySelector('b'),count:panel.querySelector('small'),
        scroll:panel.querySelector('.order-scroll'),list:panel.querySelector('ol')};
    });
    compact.addEventListener('change',()=>{
      for(const {panel} of panels)panel.open=!compact.matches;
    });
    function show(i,rows,visible,hz){
      const p=panels[i];
      if(!visible||!rows?.length){
        p.panel.hidden=true;
        if(p.rows){p.list.replaceChildren();p.rows=null;}
        return;
      }
      if(p.rows===rows&&p.en===Locale.en)return;
      const previous=p.rows;
      const advance=previous&&p.en===Locale.en&&rows[0].tick>previous[0].tick;
      const added=advance?rows.indexOf(previous[0]):0;
      p.rows=rows;p.en=Locale.en;p.panel.hidden=false;
      p.heading.textContent='司令部指令';
      p.count.textContent=rows.length+'/'+OrderFeed.limit;
      p.scroll.setAttribute('aria-label',(i?'橙方':'蓝方')+' · '+p.heading.textContent);
      const v=vocabulary();
      const items=rows.map(row=>{
        const item=document.createElement('li'),stamp=document.createElement('span'),text=document.createElement('b');
        stamp.textContent=timestamp(row.tick,hz);
        text.textContent=describe(row,v);
        item.title=stamp.textContent+'  '+text.textContent+(row.count>1?' ×'+row.count:'');
        item.append(stamp,text);
        return item;
      });
      p.list.replaceChildren(...items);
      if(advance&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        const shift=100*Math.min(added<0?items.length:added,3)/items.length;
        p.list.animate([{transform:'translateY(-'+shift+'%)'},{transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
      }
    }
    return {show};
  }
  return {attach,timestamp};
})();
if(typeof module!=='undefined')module.exports=OrderPanels;
