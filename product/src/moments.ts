/** Provider-independent FM-01 rules. Currency amounts are integer USD cents. */
export type PriceSource='proposed_demo'|'restaurant_verified';
export type Scope='demo'|'restaurant';
export type ServingFormat='glass'|'bottle'|'can'|'pour';
export type DrinkMedia=import('./explore-media.js').MenuMedia&{id:string;restaurantId:string;explore:string;overview:string;backdrop:string;momentCutout?:string;subjectCrop:[number,number,number,number];exploreObjectPosition:string;overviewObjectPosition:string};
export type MomentKind='happy_hour'|'featured'|'brunch'|'lunch'|'dinner';
export type MenuItem={id:string;restaurantId?:string;kind?:string;live?:boolean;price:number;pricing?:{priceCents:number|null;source:PriceSource;currency:string};serving?:{format:string|null}};
export type DrinkRecord=MenuItem&{restaurantId:string;kind:'drink';name:string;category:string;media:DrinkMedia;proposedFormats:{format:ServingFormat;priceCents:number}[];importSource:{filename:string;sha256:string;nameStatus:'source_filename';descriptionStatus:'missing';issues:string[]}};
export type Schedule={timeZone:string|null;weekdays:number[];start:string;end:string;startDate:string|null;endDate:string|null};
export type Campaign={id:string;restaurantId:string;scope:Scope;kind:MomentKind;title:string;status:'draft'|'published'|'paused';visible:boolean;priority:number;schedule:Schedule;items:{itemId:string;promotionalCents:number|null}[]};
export type Pairing={id:string;restaurantId:string;scope:Scope;sourceId:string;targetId:string;published:boolean;verified:boolean};
export type Quote={visitId:string;itemId:string;campaignId:string;priceCents:number;scope:Scope};
export type MomentsState={version:1;visibilityRevision?:2;demoSeedRevision?:4;restaurantId:string;timeZone:string|null;previewDemo:boolean;campaigns:Campaign[];pairings:Pairing[];quotes:Quote[]};
export type MomentEventType='moment_impression'|'moment_opened'|'featured_dish_opened'|'pairing_opened'|'pairing_item_added'|'promotion_item_wishlisted';
export type MomentEvent={event_id:string;schema_version:1;event_type:MomentEventType;restaurant_id:string;guest_session_id:string;table_visit_id:string|null;table_id:string|null;dish_id:string|null;campaign_id:string|null;pairing_id:string|null;scope:Scope;occurred_at:string};
type Port=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const clockMinutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));
const validTime=(time:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(time);
const validDate=(date:string|null)=>date===null||(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T12:00:00Z'))&&new Date(date+'T12:00:00Z').toISOString().slice(0,10)===date);
export function validTimeZone(zone:string|null):zone is string{try{if(!zone)return false;new Intl.DateTimeFormat('en',{timeZone:zone}).format();return true;}catch{return false;}}
function localClock(now:number,zone:string){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const part=(type:string)=>parts.find(p=>p.type===type)!.value;
 return {date:[part('year'),part('month'),part('day')].join('-'),minute:Number(part('hour'))*60+Number(part('minute'))};
}
const previousDate=(date:string)=>new Date(Date.parse(date+'T12:00:00Z')-86400000).toISOString().slice(0,10);
export function scheduleActive(schedule:Schedule,now:number):boolean{
 if(!validTimeZone(schedule.timeZone)||!validTime(schedule.start)||!validTime(schedule.end)||schedule.start===schedule.end)return false;
 const clock=localClock(now,schedule.timeZone),start=clockMinutes(schedule.start),end=clockMinutes(schedule.end);
 const overnight=start>end;
 const date=overnight&&clock.minute<end?previousDate(clock.date):clock.date;
 const weekday=new Date(date+'T12:00:00Z').getUTCDay();
 return schedule.weekdays.includes(weekday)&&(!schedule.startDate||date>=schedule.startDate)&&(!schedule.endDate||date<=schedule.endDate)&&
  (overnight?(clock.minute>=start||clock.minute<end):(clock.minute>=start&&clock.minute<end));
}
export function campaignStatus(campaign:Campaign,now:number):'active'|'scheduled'|'expired'|'draft'|'paused'|'hidden'|'needs_timezone'{
 if(campaign.status!=='published')return campaign.status;
 if(!campaign.visible)return 'hidden';
 if(!validTimeZone(campaign.schedule.timeZone))return 'needs_timezone';
 if(scheduleActive(campaign.schedule,now))return 'active';
 const today=localClock(now,campaign.schedule.timeZone).date;
 // Overnight offers ending today may still be active above; otherwise their start-date range is over.
 return campaign.schedule.endDate&&today>campaign.schedule.endDate?'expired':'scheduled';
}
export const activeCampaigns=(state:MomentsState,now:number)=>state.campaigns.filter(c=>c.restaurantId===state.restaurantId&&c.scope===(state.previewDemo?'demo':'restaurant')&&campaignStatus(c,now)==='active');
const baseCents=(item:MenuItem)=>item.pricing?.priceCents??Math.round(item.price*100);
export function itemPrice(item:MenuItem,state:MomentsState,now:number,active=activeCampaigns(state,now)){
 const base=baseCents(item);
 const offers=active.filter(c=>c.items.some(i=>i.itemId===item.id&&i.promotionalCents!==null&&i.promotionalCents>=0&&i.promotionalCents<=base))
  .sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));
 const campaign=offers[0]??null;
 return {baseCents:base,priceCents:campaign?.items.find(i=>i.itemId===item.id)!.promotionalCents??base,campaign};
}
export function itemAvailable(item:MenuItem,state:MomentsState,now:number){
 if(!item.live||item.restaurantId&&item.restaurantId!==state.restaurantId)return false;
 if(item.kind==='drink'&&(!item.serving?.format||!Number.isSafeInteger(item.pricing?.priceCents)))return false;
 const service=state.campaigns.filter(c=>c.restaurantId===state.restaurantId&&c.scope===(state.previewDemo?'demo':'restaurant')&&c.status==='published'&&c.visible&&['brunch','lunch','dinner'].includes(c.kind)&&c.items.some(i=>i.itemId===item.id));
 return !service.length||service.some(c=>campaignStatus(c,now)==='active');
}
function weekIntervals(schedule:Schedule){
 return schedule.weekdays.flatMap(day=>{
  const start=day*1440+clockMinutes(schedule.start),end=day*1440+clockMinutes(schedule.end)+(schedule.start>schedule.end?1440:0);
  return end>10080?[[start,10080],[0,end-10080]]:[[start,end]];
 });
}
export function campaignConflicts(candidate:Campaign,campaigns:readonly Campaign[]):Campaign[]{
 if(candidate.status!=='published'||!candidate.visible)return [];
 return campaigns.filter(other=>{
  if(other.id===candidate.id||other.restaurantId!==candidate.restaurantId||other.scope!==candidate.scope||other.status!=='published'||!other.visible)return false;
  if(!candidate.items.some(a=>a.promotionalCents!==null&&other.items.some(b=>b.itemId===a.itemId&&b.promotionalCents!==null)))return false;
  const lastDay=(s:Schedule)=>s.endDate&&s.start>s.end?new Date(Date.parse(s.endDate+'T12:00:00Z')+86400000).toISOString().slice(0,10):s.endDate;
  const candidateEnd=lastDay(candidate.schedule),otherEnd=lastDay(other.schedule);
  if(candidateEnd&&other.schedule.startDate&&candidateEnd<other.schedule.startDate)return false;
  if(otherEnd&&candidate.schedule.startDate&&otherEnd<candidate.schedule.startDate)return false;
  if(candidate.schedule.timeZone!==other.schedule.timeZone)return true;
  return weekIntervals(candidate.schedule).some(([a,b])=>weekIntervals(other.schedule).some(([x,y])=>a<y&&x<b));
 });
}
export function validateCampaign(c:Campaign,menu:readonly MenuItem[],campaigns:readonly Campaign[],restaurantId:string):string|null{
 if(c.restaurantId!==restaurantId||!c.title.trim()||c.title.length>80||!['happy_hour','featured','brunch','lunch','dinner'].includes(c.kind)||!['draft','published','paused'].includes(c.status))return 'Check the campaign title and type.';
 const s=c.schedule;
 if(!validTime(s.start)||!validTime(s.end)||s.start===s.end||!validDate(s.startDate)||!validDate(s.endDate)||s.startDate&&s.endDate&&s.startDate>s.endDate||!s.weekdays.length||s.weekdays.some(d=>!Number.isInteger(d)||d<0||d>6))return 'Check dates, weekdays and the local time window.';
 if(c.status==='published'&&!validTimeZone(s.timeZone))return 'Configure and confirm a restaurant timezone before publishing.';
 if(!Number.isInteger(c.priority)||c.priority<0||c.priority>100)return 'Priority must be an integer from 0 to 100.';
 if(!c.items.length||new Set(c.items.map(i=>i.itemId)).size!==c.items.length)return 'Select existing menu items without duplicates.';
 if(c.kind==='featured'&&c.items.length!==1)return 'Choose exactly one featured dish.';
 for(const item of c.items){
  const dish=menu.find(d=>d.id===item.itemId&&(!d.restaurantId||d.restaurantId===restaurantId));
  if(!dish)return 'An item no longer exists in this restaurant.';
  if(item.promotionalCents!==null&&(!Number.isSafeInteger(item.promotionalCents)||item.promotionalCents<0||item.promotionalCents>baseCents(dish)))return 'A promotional price must be valid cents and no higher than the regular price.';
 }
 if(campaignConflicts(c,campaigns).some(other=>other.priority===c.priority))return 'Overlapping prices need distinct priorities. Set an explicit higher or lower priority; discounts never stack.';
 return null;
}
export function pairingFor(sourceId:string,state:MomentsState,menu:readonly MenuItem[],now:number):Pairing|null{
 return state.pairings.find(p=>p.restaurantId===state.restaurantId&&p.scope===(state.previewDemo?'demo':'restaurant')&&p.published&&p.sourceId===sourceId&&p.targetId!==sourceId&&menu.some(d=>d.id===p.sourceId&&itemAvailable(d,state,now))&&menu.some(d=>d.id===p.targetId&&d.kind==='drink'&&itemAvailable(d,state,now)))??null;
}
export function validatePairing(p:Pairing,menu:readonly MenuItem[],restaurantId:string):boolean{
 const own=menu.filter(d=>!d.restaurantId||d.restaurantId===restaurantId);
 return p.restaurantId===restaurantId&&p.sourceId!==p.targetId&&own.some(d=>d.id===p.sourceId&&d.kind!=='drink')&&own.some(d=>d.id===p.targetId&&d.kind==='drink'&&d.live);
}
export function initialMoments(restaurantId:string,previewDemo=false):MomentsState{
 // Explicitly illustrative New York schedule; never a confirmed MIZORA timezone or promotion.
 const schedule:Schedule={timeZone:'America/New_York',weekdays:[0,1,2,3,4,5,6],start:'17:00',end:'19:00',startDate:null,endDate:null};
 return {version:1,visibilityRevision:2,demoSeedRevision:4,restaurantId,timeZone:null,previewDemo,campaigns:restaurantId!=='mizora'?[]:[
  {id:'mizora-demo-happy-hour',restaurantId,scope:'demo',kind:'happy_hour',title:'Sip & Saver',status:'published',visible:true,priority:10,schedule,items:[{itemId:'mizora-drink-01',promotionalCents:1800},{itemId:'mizora-drink-12',promotionalCents:1600},{itemId:'mizora-drink-19',promotionalCents:1700},{itemId:'mizora-drink-16',promotionalCents:1800},{itemId:'mizora-drink-22',promotionalCents:1600},{itemId:'mizora-drink-04',promotionalCents:2400}]},
  {id:'mizora-demo-chefs-pick',restaurantId,scope:'demo',kind:'featured',title:"Chef’s Pick",status:'published',visible:true,priority:5,schedule:{...schedule,start:'00:00',end:'23:59'},items:[{itemId:'mizora-03',promotionalCents:null}]},
 ],pairings:restaurantId!=='mizora'?[]:[
  {id:'mizora-demo-pairing-crudo',restaurantId,scope:'demo',sourceId:'mizora-03',targetId:'mizora-drink-26',published:true,verified:false},
  {id:'mizora-demo-pairing-tartare',restaurantId,scope:'demo',sourceId:'mizora-02',targetId:'mizora-drink-24',published:true,verified:false},
 ],quotes:[]};
}
export interface MomentsRepository {load(previewDemo?:boolean):MomentsState;save(state:MomentsState):void;append(event:MomentEvent):boolean;}
export class LocalMomentsRepository implements MomentsRepository {
 readonly key:string;
 private storage:Port;
 readonly restaurantId:string;
 constructor(storage:Port,restaurantId:string){this.storage=storage;this.restaurantId=restaurantId;this.key=`foodie:moments:v1:${restaurantId}`;}
 load(previewDemo=false):MomentsState{
  const fallback=initialMoments(this.restaurantId,previewDemo);
  try{const value=JSON.parse(this.storage.getItem(this.key)??'null') as MomentsState|null;
   if(!value||value.version!==1||value.restaurantId!==this.restaurantId)return fallback;
   const state:MomentsState={...fallback,...value,campaigns:Array.isArray(value.campaigns)?value.campaigns.filter(c=>c.restaurantId===this.restaurantId):[],pairings:Array.isArray(value.pairings)?value.pairings.filter(p=>p.restaurantId===this.restaurantId):[],quotes:Array.isArray(value.quotes)?value.quotes:[]};
   const migrateDemoSeed=this.restaurantId==='mizora'&&value.demoSeedRevision===undefined;
   if(migrateDemoSeed){
    const seed=fallback.campaigns.find(c=>c.id==='mizora-demo-happy-hour')!,originals=seed.items.slice(0,3);
    state.campaigns=state.campaigns.map(c=>c.id===seed.id&&c.scope==='demo'&&c.items.length===3&&originals.every(item=>c.items.some(old=>old.itemId===item.itemId&&old.promotionalCents===item.promotionalCents))?{...c,items:[...c.items,...seed.items.slice(3)]}:c);
    state.demoSeedRevision=4;
   }
   state.campaigns=state.campaigns.map(c=>c.id==='mizora-demo-happy-hour'&&c.scope==='demo'&&c.title==='Sip & Savor'?{...c,title:'Sip & Saver'}:c);
   // Enable the now-approved local demo default once, without hiding configured restaurant offers
   // or overriding a subsequent explicit Owner choice of the restaurant workspace.
   if(this.restaurantId==='mizora'&&value.visibilityRevision!==2){
    const configured=state.campaigns.some(c=>c.scope==='restaurant'&&c.status==='published'&&c.visible);
    if(!value.previewDemo&&!configured)state.previewDemo=previewDemo;
    state.visibilityRevision=2;
   }
   if(migrateDemoSeed){try{this.storage.setItem(this.key,JSON.stringify(state));}catch{/* Keep the non-destructive migration usable for this visit. */}}
   return state;
  }catch{return fallback;}
 }
 save(state:MomentsState){if(state.restaurantId!==this.restaurantId)throw Error('Restaurant mismatch');this.storage.setItem(this.key,JSON.stringify(state));}
 append(event:MomentEvent):boolean{
  if(event.restaurant_id!==this.restaurantId||!event.guest_session_id)return false;
  const key=`${this.key}:events:${event.scope}:${event.event_id}`;
  if(this.storage.getItem(key))return false;
  this.storage.setItem(key,JSON.stringify(event));return true;
 }
}
