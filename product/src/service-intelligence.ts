import type {AnalyticsEvent, MenuRecord} from './analytics.ts';

export type ServiceArea={id:string;name:string;tables:readonly string[]};
export const mizoraServiceAreas:ServiceArea[]=[
  {id:'dining',name:'Dining room',tables:['1','2','3','4']},
  {id:'terrace',name:'Terrace',tables:['5','6','7','8']},
  {id:'bar',name:'Bar',tables:['9','10','11','12']}
];
const minute=60000;
export const returnMinutes=10, orderMinutes=15;
type Visit={illustrative:boolean;area:ServiceArea;lastOpen?:number;returned?:number;saved:boolean};
const empty=(area:ServiceArea)=>({...area,visits:0,opened:0,returns:0,saves:0,
  hours:Array<number>(24).fill(0),matched:0,ordered:0});

// Deterministic venue illustration, scoped to existing device visits. Nothing
// is appended to guest events, selection history or the POS.
function sample(key:string){
  let state=2166136261;
  for(const char of key)state=Math.imul(state^char.charCodeAt(0),16777619);
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}
function simulateReturn(v:Visit,key:string){
  if(v.lastOpen===undefined)return;
  const rand=sample(key);
  const terrace=['terrace','beach'].includes(v.area.id),bar=['bar','vip'].includes(v.area.id);
  if(rand()<(terrace ? .51 : bar ? .36 : .29)){
    v.returned=v.lastOpen+(returnMinutes+Math.floor(rand()*18))*minute;
    v.saved=rand()<.38;
    // Simulate only linked tickets with an earlier beverage and a complete
    // follow-up window. Unmatched returns never enter the order denominator.
    if(rand()<.82){
      return {ordered:rand()<(terrace ? .32 : bar ? .72 : .58)};
    }
  }
}

// Caller provides validated, deduplicated chronological eventsInPeriod.
export function serviceIntelligence(events:readonly AnalyticsEvent[],menu:readonly (MenuRecord&{kind?:string})[],
  venue:string,zone:string,illustrative=false,areas:readonly ServiceArea[]=venue==='mizora'?mizoraServiceAreas:[]){
  const preview=(venue==='mizora'||venue==='cala-luma')&&illustrative;
  const drinks=new Set(menu.filter(d=>d.live&&d.kind==='drink').map(d=>d.id));
  const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'2-digit',hourCycle:'h23'});
  const other:ServiceArea={id:'other',name:'Unassigned',tables:[]};
  const byTable=new Map(areas.flatMap(a=>a.tables.map(t=>[t,a] as const)));
  const visits=new Map<string,Visit>();
  for(const e of events){
    if(e.restaurant_id!==venue)continue;
    const key=JSON.stringify([e.guest_session_id,e.table_id,e.table_visit_id]);
    if(e.event_type==='menu_open'&&!visits.has(key))
      visits.set(key,{illustrative:preview&&(venue!=='cala-luma'||e.guest_session_id.startsWith('luma-')),area:byTable.get(e.table_id??'')??other,saved:false});
    const v=visits.get(key);
    if(!v||!e.dish_id||!drinks.has(e.dish_id))continue;
    const at=Date.parse(e.occurred_at);
    if(e.event_type==='dish_interaction'&&e.metadata.kind==='open'){
      if(!v.illustrative&&v.lastOpen!==undefined&&v.returned===undefined&&at-v.lastOpen>=returnMinutes*minute)v.returned=at;
      v.lastOpen=at;
    }
    if(v.returned!==undefined&&at>=v.returned&&(e.event_type==='wishlist_add'||e.event_type==='wishlist_increase'))v.saved=true;
  }
  const total=empty({id:'all',name:'All areas',tables:[]});
  const rows=new Map([...areas,other].map(a=>[a.id,empty(a)]));
  for(const [key,v] of visits){
    const check=v.illustrative?simulateReturn(v,key):undefined;
    const hour=v.returned===undefined?null:Number(clock.format(v.returned));
    for(const row of [total,rows.get(v.area.id)!]){
      row.visits++;
      if(v.lastOpen!==undefined)row.opened++;
      if(hour===null)continue;
      row.returns++;
      row.hours[hour]++;
      if(v.saved)row.saves++;
      if(check)row.matched++;
      if(check?.ordered)row.ordered++;
    }
  }
  return {total,areas:[...rows.values()].filter(r=>r.visits),preview,zone,hasDrinks:drinks.size>0,returnMinutes,orderMinutes};
}
export type ServiceReport=ReturnType<typeof serviceIntelligence>;
