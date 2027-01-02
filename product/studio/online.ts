import {summarize,venueSummary,type Observation,type Product,type Change} from './measure.js';
import {analyticsPeriod,localDateKey,type AnalyticsEvent} from '../src/analytics.js';

export const online=document.documentElement.dataset.online==='true';
const baseline=new Map<string,Entry[]>();
type History={sid:string;tbl:string;rows:[number,string,string|null,string|number|null][]};
type Entry={revision:number;payload:AnalyticsEvent|{event_id:string;event_type:'explore_time'|'qr_entry';guest_session_id:string;occurred_at:string;dish_id:string|null;table_id?:string;ms?:number}};
type Report={zone:string;products:Product[];activity:Entry[];history?:History[];prices:Change[]|null;changes:Change[];version:string;
 sunbedPreview?:import('../src/club-view.ts').SunbedPreview;
 selectionPreview?:ReturnType<typeof import('../src/selection-intelligence.ts').mizoraSelectionPreview>};
export const initial=()=>baseline.size?'':'&initial=1';
function expand(id:string,history:History[]){
 const result:Entry[]=[];
 for(const {sid,tbl,rows} of history){
  rows.forEach(([ms,kind,item,value],index)=>{
   const common={event_id:sid+':'+index,guest_session_id:sid,dish_id:item,restaurant_id:id,occurred_at:new Date(ms).toISOString()};
   if(kind==='explore_time'){
    result.push({revision:1,payload:{...common,event_type:kind,ms:Number(value)}});return;
   }
   const metadata=kind==='menu_open'?{language:value}:kind==='dish_impression'?{mode:'overview',visible_ratio:.85,visible_ms:1200}
    :kind==='dish_interaction'?{kind:'open'}:{quantity_before:0,quantity_after:1,unit_price:value,currency:id==='cala-luma'?'EUR':'USD'};
   result.push({revision:1,payload:{...common,event_type:kind,schema_version:1,table_id:tbl,table_visit_id:sid,metadata} as AnalyticsEvent});
  });
 }
 return result;
}
export function activity(id:string,data:Report,days:number){
 if(data.history)baseline.set(id,expand(id,data.history));
 const period=analyticsPeriod(days,Date.now(),data.zone);
 // Only rebase the immutable club preview. Recorded visits keep their original timestamps.
 const base=baseline.get(id)??[];
 const last=id==='cala-luma'?base.reduce((t,e)=>Math.max(t,Date.parse(e.payload.occurred_at)),0):0;
 const offset=last?Math.max(0,Date.parse(period.end)-Date.parse(localDateKey(last,data.zone))):0;
 const initialRows=offset?base.map(r=>({...r,payload:{...r.payload,occurred_at:new Date(Date.parse(r.payload.occurred_at)+offset).toISOString()}})):base;
 const rows:Observation[]=[],events:AnalyticsEvent[]=[];
 const previous=(data.prices??[]).map(p=>offset?{...p,day:new Date(Date.parse(p.day)+offset).toISOString().slice(0,10)}:p).filter(p=>!data.changes.some(c=>c.item===p.item));
 const byItem=new Map(previous.map(c=>[c.item,c]));
 const clock=new Intl.DateTimeFormat('en-US',{timeZone:data.zone,hourCycle:'h23',hour:'2-digit'});
 const start=Date.parse(period.start)-86400000;
 for(const {payload:e,revision} of [...initialRows,...data.activity]){
  const time=Date.parse(e.occurred_at);
  if(time<start)continue;
  const day=localDateKey(time,data.zone);
  if(day<period.start||day>period.end)continue;
  const price=e.dish_id&&byItem.get(e.dish_id);
  rows.push({id:e.event_id,kind:e.event_type,sid:e.guest_session_id,item:e.dish_id,table:e.table_id,
   day,hour:Number(clock.format(time)),ms:'ms' in e?e.ms??0:0,revision:price?(day<price.day?1:2):revision});
  if(e.event_type!=='explore_time'&&e.event_type!=='qr_entry')events.push(e as AnalyticsEvent);
 }
 // Selection sequences require the original quantities. Baseline rows are lossy.
 const recordedEvents=data.activity.flatMap(({payload})=>
   payload.event_type==='explore_time'||payload.event_type==='qr_entry'?[]:[payload as AnalyticsEvent]);
 // Initial owner response only. Subsequent refreshes retain the same fixture.
 const preview=id==='mizora'&&data.selectionPreview?{selectionPreview:data.selectionPreview}:{};
 const club=id==='cala-luma'&&data.sunbedPreview?{sunbedPreview:data.sunbedPreview}:{};
 return {events,recordedEvents,...preview,...club,insights:summarize(rows,data.products,[...data.changes,...previous],period)};
}
export function venues(list:({id:string;report:Report})[],days:number){
 return list.map(({report,...v})=>({...v,...venueSummary(activity(v.id,report,days).insights)}));
}
export function signIn(){
 location.replace('/sign-in.html?return='+encodeURIComponent(location.pathname+location.search));
}
