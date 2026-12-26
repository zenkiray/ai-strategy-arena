// Public strategy contract. Only names assembled here may cross into the interpreter.
// Each domain declares its default latency in decision rounds and its common payload.
const EventCatalog=(()=>{
  const version=7,hz=30,period=6;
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
        throw Error('Invalid or duplicate event '+name);
      for(const [field,type] of Object.entries(fields)){
        if(Object.hasOwn(common,field)||!Object.hasOwn(checks,type))throw Error('Invalid event field '+name+'.'+field);
      }
      const lower=s=>s[0].toLowerCase()+s.slice(1);
      const kind=lower(domain)+'.'+lower(action);
      const urgent=['base.damaged','base.healthLow','base.exposed'].includes(kind);
      const entry=Object.freeze({domain,name,kind,urgent,label,description,fields,delay,seconds:urgent?0:delay*period/hz});
      keys[key]=name;byName[name]=entry;all.push(entry);entries.push(entry);
    }
    domains.push(Object.freeze({domain,title,entries:Object.freeze(entries)}));
  }
  define('Match','Match',1,{},[
    ['Started','Opening','Runs once at time zero. Opening troops are in context.units and do not produce deployment events.',{},0],
    ['PhaseChanged','Phase change','Your phase label changed. name is the new phase.',{name:'string'}],
    ['IncomeChanged','Income changed','Fires once when your income rate changes. previous and income are the old and new rates, posts is the new count and canSustain indicates sustainable full production.',{previous:'number',income:'number',posts:'number',canSustain:'boolean'}],
    ['FundsReached','Funds available','First sample at or above the watchFunds threshold, then on upward crossings.',{funds:'number'}],
    ['Ended','Match over','Base destroyed. result is 1 for a win, 0 for a draw or −1 for a loss. Manual stops do not count.',{result:'number'},0]
  ]);
  const order={orderId:'number',type:'string',lane:'string',cost:'number',buildTime:'number'};
  define('Factory','Factory',1,{},[
    ['Queued','Order accepted','Paid and reserved a slot. position is one-based at acceptance.',{...order,position:'number'}],
    ['Started','Training started','This order reached the front. buildTime includes the map modifier in seconds.',order],
    ['Completed','Training complete','The recruit is on the field. Use id to issue orders immediately. Opening troops are excluded.',{...order,...id},0],
    ['Cancelled','Order cancelled','refund is the amount returned. active indicates whether training had begun.',{...order,refund:'number',active:'boolean'}],
    ['Ready','Ready to train','First idle sample with a free unit slot and funds for the cheapest soldier. Rearms when the condition clears.',{funds:'number',capacity:'number'},0]
  ]);
  const front={lane:'string',allies:'number',enemies:'number'},ratio={ratio:'number'};
  const siege={dealt:'number',net:'number',window:'number'};
  define('Command','Command',3,{},[
    ['Review','Command review','Periodic budget snapshot. window is the sampled duration. funds excludes prepaid orders, income is per second, freeSlots excludes queued troops and idleSeconds tracks unused funds above the configured threshold. Read context.economy for current values.',{interval:'number',window:'number',funds:'number',income:'number',freeSlots:'number',queued:'number',idleSeconds:'number'},0],
    ['Stalemate','Stalemate','No post changed hands, tower fell or combined building HP reached a meaningful new low.',{seconds:'number'}],
    ['FrontStalled','Stalled front','Advance at most one quarter of the threshold, with minForce on both sides in this lane.',{...front,progress:'number'}],
    ['Breakthrough','Breakthrough','The friendly front advanced by at least advance, with minForce allies now present.',{...front,progress:'number'}],
    ['AdvantageGained','Advantage gained','Power ratio reaches advantage against at least minForce visible enemies.',ratio],
    ['AdvantageLost','Advantage lost','After a lead, power ratio falls to 1 or below with enough enemies visible. Lost contact alone does not count.',ratio],
    ['ArmyDepleted','Army depleted','No living friendly soldiers. queued counts trainees. Canceled if troops arrive before delivery.',{funds:'number',queued:'number'}],
    ['FundsIdle','Idle funds','Enough credits and capacity but no new order for idleSeconds.',{funds:'number',seconds:'number'}],
    ['AttritionHigh','High attrition','Losses divided by initial strength plus arrivals in this window reach attrition.',{...ratio,casualties:'number',window:'number'}],
    ['SupplyCrisis','Supply crisis','The fraction of low-ammo gunners reaches supply.',ratio],
    ['SiegeIneffective','Ineffective siege','Damage reaches the threshold or a siege lasts at least half the window, yet net HP loss falls short.',siege],
    ['RebuildPressure','Rebuild pressure','Building damage reaches damage and enemy rebuilt HP covers at least rebuildRatio of that damage.',{...siege,enemyRebuiltHP:'number'}],
    ['DefenseWeak','Weak defense','At least minForce visible enemies in the lane within 360 horizontal units of home. Enemy lane power exceeds allied power times advantage.',front],
    ['Opportunity','Local opportunity','At least minForce allies with a lane ratio at or above advantage. No inferred safety without visible enemy firepower.',{...front,...ratio}],
    ['StrategyFailed','Missed objective','The goal never reached target by its deadline. actual is the value at expiry. Replacing or canceling a goal invalidates pending notices.',{name:'string',metric:'string',lane:'string',target:'number',actual:'number'}]
  ]);
  define('Unit','Soldiers',1,unit,[
    ['Deployed','Reinforcement','A newly trained unit has entered its spawn lane.',{lane:'string'}],
    ['Damaged','Under fire','Hits on one soldier in a decision round are combined into count and total damage.',damage],
    ['HealthLow','Low HP','HP fell to 30% or less.'],
    ['Died','Unit lost','Last known group before death. byId can already return null.'],
    ['AmmoLow','Low ammo','Weapon ammo fell to half, 24 MG or 6 pistol rounds.'],
    ['AmmoDepleted','Empty weapon','The weapon ran dry. A supplier carries separate MG cargo.'],
    ['SupplyReceived','Ammo received','This gunner received amount rounds from supplier ID from.',{from:'number',amount:'number'}],
    ['SupplyDelivered','Delivery complete','This supplier delivered amount rounds to gunner ID to.',{to:'number',amount:'number'}],
    ['CargoDepleted','Cargo empty','The supplier has no MG ammunition left.'],
    ['CoverReached','In cover','Reached a position blocking an incoming line of fire. x and y are observed coordinates.',xy],
    ['PeekStarted','Peeking','Moving to x and y for a firing angle. A shot is not guaranteed.',xy],
    ['ReturnStarted','Returning','Heading back to base for ammo.'],
    ['Restocked','Reloaded','Finished reloading at home.'],
    ['Arrived','Arrived','Entered a radius of 18 for moveTo or 65 for advance. x and y are order coordinates.',xy],
    ['MovementBlocked','Stuck','Moved at most 6 over 2 seconds while still far from goal. Returns and deliberate hiding are excluded.',xy]
  ]);
  define('Group','Groups',2,group,[
    ['Created','Group formed','The group was first observed.'],
    ['MemberJoined','Member joined','One notice per new member, including initial members.',id],
    ['MemberLeft','Member left','dead marks a death. Disbanding does not generate individual departures.',{...id,dead:'boolean'}],
    ['Rallied','Rallied','The required share reached the rally radius around the group center x and y.',xy],
    ['LossThresholdReached','Heavy losses','Accumulated deaths reached the configured ratio. lost resets after the alert.',{lost:'number'}],
    ['AmmoLow','Group short on ammo','The ratio exceeded the low threshold. Recovery rearms this notification.'],
    ['AmmoRecovered','Supply restored','The ratio fell to or below the recovery line with survivors present.'],
    ['WipedOut','Group wiped out','All remaining members died. Transfers or disbanding do not count.']
  ]);
  define('Base','Bases',3,building,[
    ['ThreatDetected','Base alert','First visible enemy within 300 of home.'],
    ['ThreatCleared','All clear','No visible enemies remain within 300 of home.'],
    ['Exposed','Last tower lost','Your side lost its last tower. Bases are always vulnerable.'],
    ['Damaged','Base hit','Total hits on your base this round.',damage],
    ['HealthLow','Critical base HP','Your base reached 30% HP or less.']
  ]);
  define('Tower','Towers',3,building,[
    ['Damaged','Tower hit','Hits and damage to one friendly tower in a round.',damage],
    ['ReloadStarted','Tower reloading','Magazine empty. The tower cannot fire while reloading.'],
    ['Reloaded','Tower ready','Reload complete.'],
    ['Destroyed','Tower destroyed','Use e.data.id for a friendly rebuild. x,y mark the destroyed tower.',xy],
    ['RebuildStarted','Construction started','Your side paid once. workers counts the engineers on site.',{...xy,workers:'number'}],
    ['RebuildPaused','Construction paused','No friendly workers remain active. progress is retained (0–1).',{...xy,progress:'number'}],
    ['RebuildResumed','Construction resumed','Friendly workers returned to a paid site.',{...xy,workers:'number',progress:'number'}],
    ['Rebuilt','Tower rebuilt','A friendly or observed enemy tower has returned with its original ID, full HP and a full magazine. x,y mark its new position.',xy]
  ]);
  const recon={lane:'string',count:'number',ids:'number[]',structureIds:'number[]',ammo:'number',
    maxAmmo:'number',lowAmmo:'number',scouts:'number',trailUntil:'number',observedAt:'number'};
  define('Recon','Reconnaissance',3,{},[
    ['Updated','Sector report','Scout presence, tracked IDs, low-ammo count or trail coverage changed. At most one report per lane per round.',recon],
    ['StructureFound','Structure sighted','A scout or trail gained sight of a building.',{...id,...xy,type:'string',hp:'number'}],
    ['ClusterFormed','Troops concentrated','At least five troops tracked in one lane, on upward crossing.',recon],
    ['AmmoLow','Low ammunition','A tracked soldier or tower first seen at or below 25% ammunition or crossing that threshold.',{...id,...xy,type:'string',ammo:'number',maxAmmo:'number'}],
    ['TrailExpired','Trail expired','Last trail sample originating in this lane expired. Other sensors can remain.',recon],
    ['ScoutLost','Scout down','A friendly scout was killed.',{...id,...xy}]
  ]);
  define('Enemy','Contacts',4,{...id,...xy,type:'string'},[
    ['Spotted','Enemy sighted','First sighting or first sighting after intel expired.'],
    ['Lost','Contact lost','Last observed position. Loss of vision does not confirm a kill.'],
    ['Rediscovered','Contact restored','Regained sight before intel expired.'],
    ['IntelExpired','Intel expired','Still unseen more than 12 seconds since last sighting.']
  ]);
  define('Area','Watch zones',4,area,[
    ['Entered','Zone entry','ids lists newly visible enemies inside the area.'],
    ['Exited','Zone exit','ids lists known departures. lost lists contacts no longer visible.',{lost:'number[]'}],
    ['ClusterFormed','Concentration detected','Count reached the threshold. ids lists all visible enemies in the area.'],
    ['ClusterDispersed','Concentration dispersed','Count fell below the threshold. ids contains remaining visible enemies.']
  ]);
  define('Post','Posts',4,post,[
    ['CaptureStarted','Capture started','capturer identifies the side making progress.'],
    ['CaptureInterrupted','Capture interrupted','capturer identifies the interrupted side.'],
    ['OwnerChanged','Post captured','previous and owner identify the old and new owners.',{previous:'number'}]
  ]);
  define('Timer','Timers',0,{name:'string'},[
    ['Fired','Timer','Runs when a scheduled task is due. Branch on name.']
  ]);
  define('Signal','Signals',1,{target:'string|number',name:'string',data:'data'},[
    ['Received','Command signal','Sent by emit. target identifies the recipient. data defaults to null. A longer delay can be specified.']
  ]);
  // The wire format is a whitelist. Detector metadata (such as zone versions)
  // must never leak through the event object.
  function project(kind,fields){
    const entry=byName[kind],out={};
    if(!entry)throw Error('Unknown event '+kind);
    for(const key of Object.keys(entry.fields)){
      const value=fields[key];
      if(!checks[entry.fields[key]](value))throw Error('Invalid event payload '+kind+'.'+key);
      out[key]=value;
    }
    return out;
  }
  return Object.freeze({version,hz,period,common:Object.freeze(common),domains:Object.freeze(domains),
    all:Object.freeze(all),byName:Object.freeze(byName),keys:Object.freeze(keys),project,
    systemCount:all.filter(e=>e.domain!=='Signal').length});
})();
if(typeof module!=='undefined')module.exports=EventCatalog;
