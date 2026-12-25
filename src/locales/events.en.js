// Keys match the public contract. Timing, field types and subscription names
// always come from the engine. Only the explanatory text is translated.
const eventEnglish={
  MatchStarted:['Opening','Runs once at time zero. Opening troops are in myUnits and do not produce deployment callbacks.'],
  MatchPhaseChanged:['Phase change','Your phase label changed. name is the new phase.'],
  MatchFundsReached:['Funds available','First sample at or above the watchFunds threshold, then on upward crossings.'],
  MatchEnded:['Match over','Base destroyed. result is 1 for a win, 0 for a draw or −1 for a loss. Manual stops do not count.'],
  CommandReview:['Command review','Runs after each interval. window is the actual sampled duration available.'],
  CommandStalemate:['Stalemate','No post changed hands, tower fell or combined building HP reached a meaningful new low.'],
  CommandFrontStalled:['Stalled front','Advance at most one quarter of the threshold, with minForce on both sides in this lane.'],
  CommandBreakthrough:['Breakthrough','The friendly front advanced by at least advance, with minForce allies now present.'],
  CommandAdvantageGained:['Advantage gained','Power ratio reaches advantage against at least minForce visible enemies.'],
  CommandAdvantageLost:['Advantage lost','After a lead, power ratio falls to 1 or below with enough enemies visible. Lost contact alone does not count.'],
  CommandArmyDepleted:['Army depleted','No living friendly soldiers. queued counts trainees. Canceled if troops arrive before delivery.'],
  CommandFundsIdle:['Idle funds','Enough credits and capacity but no new order for idleSeconds.'],
  CommandAttritionHigh:['High attrition','Losses divided by initial strength plus arrivals in this window reach attrition.'],
  CommandSupplyCrisis:['Supply crisis','The fraction of low-ammo gunners reaches supply.'],
  CommandSiegeIneffective:['Ineffective siege','Damage reaches the threshold or a siege lasts at least half the window, yet net HP loss falls short.'],
  CommandRepairPressure:['Repair pressure','Building damage reaches damage and estimated recovery covers at least repairRatio of that damage.'],
  CommandDefenseWeak:['Weak defense','At least minForce visible enemies in the lane within 360 horizontal units of home. Enemy lane power exceeds allied power times advantage.'],
  CommandOpportunity:['Local opportunity','At least minForce allies with a lane ratio at or above advantage. No inferred safety without visible enemy firepower.'],
  CommandStrategyFailed:['Missed objective','The goal never reached target by its deadline. actual is the value at expiry. Replacing or canceling a goal invalidates pending notices.'],
  UnitDeployed:['Reinforcement','A newly trained unit has entered its spawn lane.'],
  UnitDamaged:['Under fire','Hits on one soldier in a decision round are combined into count and total damage.'],
  UnitHealthLow:['Low HP','HP fell to 30% or less.'],
  UnitDied:['Unit lost','Last known group before death. byId can already return null.'],
  UnitAmmoLow:['Low ammo','Weapon ammo fell to half, 24 MG or 6 pistol rounds.'],
  UnitAmmoDepleted:['Empty weapon','The weapon ran dry. A supplier carries separate MG cargo.'],
  UnitSupplyReceived:['Ammo received','This gunner received amount rounds from supplier ID from.'],
  UnitSupplyDelivered:['Delivery complete','This supplier delivered amount rounds to gunner ID to.'],
  UnitCargoDepleted:['Cargo empty','The supplier has no MG ammunition left.'],
  UnitCoverReached:['In cover','Reached a position blocking an incoming line of fire. x and y are observed coordinates.'],
  UnitPeekStarted:['Peeking','Moving to x and y for a firing angle. A shot is not guaranteed.'],
  UnitReturnStarted:['Returning','Heading back to base for ammo.'],
  UnitRestocked:['Reloaded','Finished reloading at home.'],
  UnitArrived:['Arrived','Entered a radius of 18 for moveTo or 65 for advance. x and y are order coordinates.'],
  UnitMovementBlocked:['Stuck','Moved at most 6 over 2 seconds while still far from goal. Returns and deliberate hiding are excluded.'],
  GroupCreated:['Group formed','The group was first observed.'],
  GroupMemberJoined:['Member joined','One notice per new member, including initial members.'],
  GroupMemberLeft:['Member left','dead marks a death. Disbanding does not generate individual departures.'],
  GroupRallied:['Rallied','The required share reached the rally radius around the group center x and y.'],
  GroupLossThresholdReached:['Heavy losses','Accumulated deaths reached the configured ratio. lost resets after the alert.'],
  GroupAmmoLow:['Group short on ammo','The ratio exceeded the low threshold. Recovery rearms this notification.'],
  GroupAmmoRecovered:['Supply restored','The ratio fell to or below the recovery line with survivors present.'],
  GroupWipedOut:['Group wiped out','All remaining members died. Transfers or disbanding do not count.'],
  BaseThreatDetected:['Base alert','First visible enemy within 300 of home.'],
  BaseThreatCleared:['All clear','No visible enemies remain within 300 of home.'],
  BaseExposed:['Base exposed','Either side lost its last tower. That base can now take damage.'],
  BaseDamaged:['Base hit','Total hits on your base this round.'],
  BaseHealthLow:['Critical base HP','Your base reached 30% HP or less.'],
  TowerDamaged:['Tower hit','Hits and damage to one friendly tower in a round.'],
  TowerReloadStarted:['Tower reloading','Magazine empty. The tower cannot fire while reloading.'],
  TowerReloaded:['Tower ready','Reload complete.'],
  TowerDestroyed:['Tower destroyed','The tower disappeared from the active roster.'],
  EnemySpotted:['Enemy sighted','First sighting or first sighting after intel expired.'],
  EnemyLost:['Contact lost','Last observed position. Loss of vision does not confirm a kill.'],
  EnemyRediscovered:['Contact restored','Regained sight before intel expired.'],
  EnemyIntelExpired:['Intel expired','Still unseen more than 12 seconds since last sighting.'],
  AreaEntered:['Zone entry','ids lists newly visible enemies inside the area.'],
  AreaExited:['Zone exit','ids lists known departures. lost lists contacts no longer visible.'],
  AreaClusterFormed:['Concentration detected','Count reached the threshold. ids lists all visible enemies in the area.'],
  AreaClusterDispersed:['Concentration dispersed','Count fell below the threshold. ids contains remaining visible enemies.'],
  PostCaptureStarted:['Capture started','capturer identifies the side making progress.'],
  PostCaptureInterrupted:['Capture interrupted','capturer identifies the interrupted side.'],
  PostOwnerChanged:['Post captured','previous and owner identify the old and new owners.'],
  TimerFired:['Timer','Runs when a scheduled task is due. Branch on name.'],
  SignalReceived:['Command signal','Sent by emit. target identifies the recipient. data defaults to null. A longer delay can be specified.']
};

function englishCatalog(source){
  const titles={Match:'Match',Command:'Command',Unit:'Soldiers',Group:'Groups',Base:'Bases',Tower:'Towers',Enemy:'Contacts',Area:'Watch zones',Post:'Posts',Timer:'Timers',Signal:'Signals'};
  const byName=Object.create(null);
  const domains=source.domains.map(d=>({...d,title:titles[d.domain],entries:d.entries.map(e=>{
    const [label,description]=eventEnglish[e.name.slice(2)];
    return byName[e.name]={...e,label,description};
  })}));
  return {...source,domains,byName,all:Object.values(byName)};
}
