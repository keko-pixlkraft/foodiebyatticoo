import type {AnalyticsEvent,MenuRecord,Period} from '../src/analytics.ts';
import type {Observation,Change} from './measure.ts';

export type Source='local'|'example'|'empty';
export function sourceOf(value:string|null):Source{
 return value==='example'||value==='empty'?value:'local';
}
function seed(text:string){
 let n=2166136261;
 for(const ch of text)n=Math.imul(n^ch.charCodeAt(0),16777619);
 return n>>>0;
}
function random(key:string){
 let n=seed(key);
 return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
}
export function sampleLikes(venue:string,item:string){
 const key=seed(venue+'/'+item);
 return key%10===0?0:6+key%159;
}
// Generate the same local calendar dates in every dashboard, including across daylight saving.
export function simulate(venue:string,menu:MenuRecord[],period:Period){
 const events:AnalyticsEvent[]=[],rows:Observation[]=[],changes:Change[]=[];
 const products=menu.filter(d=>d.live).sort((a,b)=>a.id.localeCompare(b.id,'en')).map(d=>({
  id:d.id,name:d.name,price:Number(d.price),photo:d.media?.overview||null,likes:sampleLikes(venue,d.id)
 }));
 if(!products.length)return {events,rows,changes,products};
 const clock=new Intl.DateTimeFormat('en-US',{timeZone:period.timeZone,timeZoneName:'longOffset'});
 const dayStart=Date.parse(period.start);
 const changeDay=new Date(Date.parse(period.end)-3*86400000).toISOString().slice(0,10);
 const changed=new Map<string,number>();
 // The visit generator favors early menu positions. Use these for the price comparison
 // so both prices can reach the same 30-view threshold even in a short demo.
 const candidates=products.filter(p=>p.price>4);
 for(const [i,p] of candidates.slice(0,3).entries()){
  const old=p.price+(i===1?2:-2);
  changes.push({item:p.id,day:changeDay,revision:2,start:1,price:p.price,old});
  changed.set(p.id,old);
 }
 const languages=['en','en','en','es','en','fr','de','en','pt-BR','ru','es','en'] as const;
 const hours=venue==='cala-luma'?[10,11,12,12,13,13,14,14,15,15,16,16,16,17,17,18,18,19,20]:[9,11,12,12,13,13,14,15,16,17,18,18,18,19,19,19,20,20,20,21,22,23];
 for(let i=0;i<period.days;i++){
  const date=new Date(dayStart+i*86400000),day=date.toISOString().slice(0,10);
  const offset=clock.formatToParts(date.getTime()+14*3600000).find(p=>p.type==='timeZoneName')!.value.slice(3)||'Z';
  const rand=random(venue+'-'+day);
  const revision=day>=changeDay?2:1;
  const traffic=32+Math.floor(rand()*26)+([5,6].includes(date.getUTCDay())?28:0);
  for(let n=0;n<traffic;n++){
   const sid=(venue==='cala-luma'?'luma-':'example-')+day+'-'+n,hour=hours[Math.floor(rand()*hours.length)];
   const start=Date.parse(day+'T'+String(hour).padStart(2,'0')+':00:00'+offset)+Math.floor(rand()*3000000);
   let elapsed=0;
   function add(kind:AnalyticsEvent['event_type']|'explore_time',item:string|null,metadata:AnalyticsEvent['metadata']|null,ms=0){
    const id=sid+'-'+elapsed++;
    rows.push({id,day,hour,kind,sid,item,revision,ms});
    if(kind!=='explore_time')events.push({event_id:id,schema_version:1,restaurant_id:venue,table_id:String(n%12+1),
     table_visit_id:sid,guest_session_id:sid,dish_id:item,occurred_at:new Date(start+elapsed).toISOString(),
     event_type:kind,metadata} as AnalyticsEvent);
   }
   add('menu_open',null,{language:languages[Math.floor(rand()*languages.length)]});
   const size=Math.min(products.length,7+Math.floor(rand()*10)),canSelect=rand()<.52;
   const picks=new Set<number>();
   // Stable mix of popular items and quieter dishes. Bound the work on short menus.
   for(let j=0;j<size;j++){
    let idx=Math.floor(Math.pow(rand(),1.35)*products.length);
    while(picks.has(idx))idx=(idx+1)%products.length;
    picks.add(idx);
    const p=products[idx],old=changed.get(p.id);
    add('dish_impression',p.id,{mode:'overview',visible_ratio:.85,visible_ms:1200});
    const open=rand()<.32+p.likes/600;
    if(open){
     add('dish_interaction',p.id,{kind:'open'});
     const time=Math.floor(1800+rand()*10500+(seed(p.id)%11000));
     add('explore_time',p.id,null,time);elapsed+=time;
    }
    const ratio=.05+(seed('save'+p.id)%29)/100+(open ? .12 : 0)+(old && revision===2 ? (old>p.price ? .18 : -.03) : 0);
    if(canSelect&&rand()<ratio)add('wishlist_add',p.id,{quantity_before:0,quantity_after:1,unit_price:revision===1&&old?old:p.price,currency:venue==='cala-luma'?'EUR':'USD'});
   }
  }
 }
 return {events,rows,changes,products};
}
