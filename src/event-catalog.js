// Public strategy contract. Only names assembled here may cross into the interpreter.
// Each domain declares its default latency in decision rounds and its common payload.
const EventCatalog=(()=>{
  const version=4,hz=30,period=6;
  const common={kind:'string',domain:'string',time:'number',deliveredAt:'number',chainId:'number',depth:'number'};
  const id={id:'number'},xy={x:'number',y:'number'},damage={count:'number',damage:'number'};
  const unit={...id,type:'string',group:'string'},building={...id,ally:'boolean'};
  const group={group:'string',size:'number',gunners:'number',lowAmmo:'number',ratio:'number'};
  const area={name:'string',...xy,radius:'number',threshold:'number',count:'number',ids:'number[]'};
  const post={lane:'string',...xy,owner:'number',capturer:'number',progress:'number'};
  const domains=[],all=[],byName=Object.create(null),keys=Object.create(null);
  const checks={
    number:Number.isFinite,string:v=>typeof v==='string',boolean:v=>typeof v==='boolean',
    'number[]':v=>Array.isArray(v)&&v.every(Number.isInteger),
    'string|number':v=>typeof v==='string'||Number.isInteger(v),data:v=>v!==undefined
  };
  function define(domain,title,rounds,base,rows){
    const entries=[];
    for(const [action,label,description,extra={},delay=rounds] of rows){
      const key=domain+action,name='on'+key,fields=Object.freeze({...base,...extra});
      if(!/^[A-Z][a-zA-Z]+$/.test(domain)||!/^[A-Z][a-zA-Z]+$/.test(action)||
          byName[name]||!Number.isInteger(delay)||delay<0||!label||!description)
        throw Error('无效或重复的事件定义 '+name);
      for(const [field,type] of Object.entries(fields)){
        if(Object.hasOwn(common,field)||!Object.hasOwn(checks,type))throw Error('无效事件字段 '+name+'.'+field);
      }
      const entry=Object.freeze({domain,name,label,description,fields,delay,seconds:delay*period/hz});
      keys[key]=name;byName[name]=entry;all.push(entry);entries.push(entry);
    }
    domains.push(Object.freeze({domain,title,entries:Object.freeze(entries)}));
  }
  define('Match','对局',1,{},[
    ['Started','开局部署','第 0 秒执行一次。开局士兵已在 myUnits 中，不另发增援事件。',{},0],
    ['PhaseChanged','阶段变化','本方 phase 实际改变，name 为新阶段。',{name:'string'}],
    ['IncomeChanged','收入变化','本方每秒总收入改变时触发一次。previous 和 income 为变化前后的收入，posts 为现有据点数，canSustain 表示可持续满产。',{previous:'number',income:'number',posts:'number',canSustain:'boolean'}],
    ['FundsReached','资金达标','watchFunds 生效后首次达标或从线下回升。funds 为检测时余额。',{funds:'number'}],
    ['Ended','对局结束','基地被摧毁后执行一次。result 为 1 胜、0 平、−1 负。手动停止不触发。',{result:'number'},0]
  ]);
  const order={orderId:'number',type:'string',lane:'string',cost:'number',buildTime:'number'};
  define('Factory','兵工厂',1,{},[
    ['Queued','订单受理','已扣款并预留名额。position 为接单时的位置，从 1 开始。',{...order,position:'number'}],
    ['Started','开始训练','订单成为队首。buildTime 为本图实际训练秒数。',order],
    ['Completed','训练完成','新兵已入场。id 为单位编号，可立即调动。开局配兵不触发。',{...order,...id},0],
    ['Cancelled','取消订单','成功取消本方订单。refund 为实际退款，active 表示取消前正在训练。',{...order,refund:'number',active:'boolean'}],
    ['Ready','可开工','空闲且有名额和最低兵价时首次触发，条件恢复后再次触发。',{funds:'number',capacity:'number'},0]
  ]);
  const front={lane:'string',allies:'number',enemies:'number'},ratio={ratio:'number'};
  const siege={dealt:'number',net:'number',window:'number'};
  define('Command','司令部',3,{},[
    ['Review','战略复核','按 interval 周期触发，首轮在一个周期后。window 为已有样本覆盖的秒数。',{interval:'number',window:'number'},0],
    ['Stalemate','战局僵持','据点未易手、无塔被毁且双方建筑合计耐久未出现足够的新低。',{seconds:'number'}],
    ['FrontStalled','战线受阻','窗口内己方前沿推进不超过 advance 的四分之一，当前双方人数均达 minForce。',{...front,progress:'number'}],
    ['Breakthrough','战线突破','窗口内己方前沿推进达到 advance，当前人数达 minForce。',{...front,progress:'number'}],
    ['AdvantageGained','取得优势','可见敌军至少 minForce，战力比首次达到 advantage。',ratio],
    ['AdvantageLost','优势消失','曾取得优势，仍有足够可见敌军且战力比回落至 1 或以下。失联不算。',ratio],
    ['ArmyDepleted','全军覆灭','己方士兵数降为零，queued 为在训人数。派发前已有新兵则取消。',{funds:'number',queued:'number'}],
    ['FundsIdle','资金闲置','余额达 idleFunds 且可出兵，连续 idleSeconds 秒没有新下单。',{funds:'number',seconds:'number'}],
    ['AttritionHigh','高战损','窗口阵亡人数占期初兵力与期间增援之和的比例达到 attrition。',{...ratio,casualties:'number',window:'number'}],
    ['SupplyCrisis','全军缺弹','机枪兵缺弹比例达到 supply。',ratio],
    ['SiegeIneffective','攻城无效','窗口内对敌建筑伤害达到 damage 或至少一半时间在围攻，但净耐久下降低于 damage。',siege],
    ['RebuildPressure','敌方重建抵消','窗口内对敌建筑伤害达到 damage，敌方重建恢复的塔耐久占伤害比例达到 rebuildRatio。',{...siege,enemyRebuiltHP:'number'}],
    ['DefenseWeak','防线薄弱','同路至少 minForce 名可见敌兵距己方基地横向不超过 360，敌方战力超过己方的 advantage 倍。',front],
    ['Opportunity','局部优势','本路己方人数达 minForce 且对可见敌军的战力比达到 advantage。无有效敌军火力时不推断安全。',{...front,...ratio}],
    ['StrategyFailed','战略目标未达成','指定期限内从未达标。actual 是到期值。取消或替换目标会撤回未送达的通知。',{name:'string',metric:'string',lane:'string',target:'number',actual:'number'}]
  ]);
  define('Unit','己方单兵',1,unit,[
    ['Deployed','增援抵达','训练完成并入场，lane 为出生路线。',{lane:'string'}],
    ['Damaged','遭到攻击','按士兵和决策轮合并命中。count 为命中次数，damage 为伤害总量。',damage],
    ['HealthLow','耐久告急','耐久首次降至上限的 30% 或以下。'],
    ['Died','单兵阵亡','阵亡前最后已知的组名，byId(id) 可能已为空。'],
    ['AmmoLow','余弹偏低','射击后余弹降至一半，机枪 24 发、手枪 6 发。'],
    ['AmmoDepleted','弹药耗尽','自身武器打空。补给兵的手枪与携行弹药分开统计。'],
    ['SupplyReceived','收到补给','机枪兵获得弹药，from 为补给兵 ID，amount 为发数。',{from:'number',amount:'number'}],
    ['SupplyDelivered','送弹完成','补给兵完成一次交付，to 为机枪兵 ID，amount 为发数。',{to:'number',amount:'number'}],
    ['CargoDepleted','携行弹耗尽','补给兵可送出的机枪弹耗尽。'],
    ['CoverReached','进入掩体','到达能遮挡来火的位置，x、y 为检测位置。',xy],
    ['PeekStarted','探身射击','开始探身，x、y 为目标位置。实际开火还需射界和弹药。',xy],
    ['ReturnStarted','返程取弹','开始返回基地装填。'],
    ['Restocked','装填完成','在己方基地完成装填。'],
    ['Arrived','抵达目标','进入 moveTo 目标 18 或 advance 目标 65 范围，x、y 为命令坐标。',xy],
    ['MovementBlocked','移动受阻','距移动目标尚远且连续 2 秒位移不超过 6，排除返程与隐蔽等待。',xy]
  ]);
  define('Group','己方兵团',2,group,[
    ['Created','兵团成立','第一次观察到该组。'],
    ['MemberJoined','成员加入','含组建时的初始成员，每人一条。',id],
    ['MemberLeft','成员离队','dead 表示该成员是否阵亡。解散整组不产生逐人通知。',{...id,dead:'boolean'}],
    ['Rallied','集结就绪','集结比例从未达标变为达标，x、y 为兵团中心。',xy],
    ['LossThresholdReached','兵团战损','达到战损线后重新累计，lost 为本次累计阵亡人数。',{lost:'number'}],
    ['AmmoLow','兵团缺弹','缺弹比例严格超过警戒线，恢复前不重复触发。'],
    ['AmmoRecovered','补给恢复','缺弹比例回落到恢复线或以下且仍有成员。'],
    ['WipedOut','兵团覆灭','最后一批成员全部阵亡。调离或主动解散不算。']
  ]);
  define('Base','基地',3,building,[
    ['ThreatDetected','基地告急','敌军进入己方基地 300 范围，首次从无到有。'],
    ['ThreatCleared','警戒解除','己方基地 300 范围内不再有可见敌兵。'],
    ['Exposed','基地失去防护','任一方最后一座塔被毁，可以攻击该基地。'],
    ['Damaged','基地受击','己方基地同一轮的命中次数与伤害总量。',damage],
    ['HealthLow','基地危急','己方基地耐久降至 30% 或以下。']
  ]);
  define('Tower','机枪塔',3,building,[
    ['Damaged','机枪塔受击','仅己方塔，按塔和轮次汇总命中次数与伤害总量。',damage],
    ['ReloadStarted','机枪塔装弹','弹匣耗尽，开始装弹。'],
    ['Reloaded','机枪塔就绪','装弹完成。'],
    ['Destroyed','机枪塔被毁','该塔从存活列表消失。可用 e.id 在己方原址重建。'],
    ['RebuildStarted','开始重建','己方塔址已一次性扣款，workers 为现场施工人数。',{workers:'number'}],
    ['RebuildPaused','重建暂停','己方最后一名施工者离开或失去工作能力。保留 progress（0–1）。',{progress:'number'}],
    ['RebuildResumed','继续重建','己方工兵回到已付款的塔址继续施工。',{workers:'number',progress:'number'}],
    ['Rebuilt','机枪塔重建完成','任一方机枪塔以原编号重新服役，满耐久、满弹药。']
  ]);
  define('Enemy','敌情',4,{...id,...xy,type:'string'},[
    ['Spotted','发现敌军','首次看见或情报过期后再次看见。'],
    ['Lost','敌军失联','退出可见名单，位置为最后一次观测值，不能据此断定阵亡。'],
    ['Rediscovered','重新发现','情报有效期内恢复视野。'],
    ['IntelExpired','敌情过期','距最后观测超过 12 秒且仍不可见。']
  ]);
  define('Area','监视区域',4,area,[
    ['Entered','敌军进入','ids 为新进入或首次看见的敌兵。'],
    ['Exited','区域敌情变化','ids 为确认离开的敌兵，lost 为失联或消失的敌兵。',{lost:'number[]'}],
    ['ClusterFormed','敌军集结','可见人数升至阈值或以上。ids 为当时区域内所有可见敌兵。'],
    ['ClusterDispersed','敌军分散','可见人数从达标降至阈值以下。ids 为仍可见的区域内敌兵。']
  ]);
  define('Post','据点',4,post,[
    ['CaptureStarted','开始占领','capturer 为开始占领的一方。'],
    ['CaptureInterrupted','占领中断','capturer 为被打断的一方。'],
    ['OwnerChanged','据点易手','previous 为原归属，owner 为新归属。',{previous:'number'}]
  ]);
  define('Timer','定时任务',0,{name:'string'},[
    ['Fired','定时调度','任务到期立即派发，name 区分任务。']
  ]);
  define('Signal','自定义信号',1,{target:'string|number',name:'string',data:'data'},[
    ['Received','指挥信号','由 emit 发出。target 为收件对象，name 为自定义信号名，data 为载荷，省略时为 null。可指定更长延时。']
  ]);
  // The wire format is a whitelist. Detector metadata (such as zone versions)
  // must never leak through the event object.
  function project(kind,fields){
    const entry=byName[kind],out={};
    if(!entry)throw Error('事件未注册 '+kind);
    for(const key of Object.keys(entry.fields)){
      const value=fields[key];
      if(!checks[entry.fields[key]](value))throw Error('事件字段不符合定义 '+kind+'.'+key);
      out[key]=value;
    }
    return out;
  }
  return Object.freeze({version,hz,period,common:Object.freeze(common),domains:Object.freeze(domains),
    all:Object.freeze(all),byName:Object.freeze(byName),keys:Object.freeze(keys),project,
    systemCount:all.filter(e=>e.domain!=='Signal').length});
})();
if(typeof module!=='undefined')module.exports=EventCatalog;
