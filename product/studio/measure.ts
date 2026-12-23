export type Observation={id:string;day:string;hour:number;kind:string;sid:string;item:string|null;revision:number;ms:number;table?:string|null};
export type Change={item:string;day:string;revision:number;start:number;price:number;old:number};
export type Product={id:string;name:string;likes:number;photo:string|null};
const empty=()=>({views:0,adds:0});
export function summarize(rows:Observation[],products:Product[],changes:Change[],period:{start:string;end:string;days:number}){
 const {start,end,days}=period;
 const daily=Array.from({length:days},(_,i)=>({date:new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10),opens:0}));
 const dates=new Map(daily.map(d=>[d.date,d]));
 const slots=Array.from({length:6},()=>({views:0,items:new Map<string,number>()}));
 const qrEntries:Record<string,number>={};
 const opens=new Set<string>(),selected=new Set<string>(),seen=new Set<string>();
 const dishes=new Map(products.map(p=>[p.id,{...p,...empty(),ms:0,explores:0}]));
 const prices=new Map(changes.filter(c=>dates.has(c.day)&&dishes.has(c.item)).map(c=>[c.item,{...c,name:dishes.get(c.item)!.name,before:empty(),after:empty()}]));
 const pairs=new Map<string,{rev:number;added:boolean}>();
 const duration=new Map<string,number>();
 let ms=0,views=0,adds=0;
 // Input is chronological. Match the first qualified view with a later addition in the same session.
 for(const row of rows){
  const day=dates.get(row.day);
  if(!day||seen.has(row.id))continue;
  seen.add(row.id);
  if(row.kind==='qr_entry'&&row.table&&/^\d{1,3}$/.test(row.table)){
   qrEntries[row.table]=(qrEntries[row.table]??0)+1;continue;
  }
  if(row.kind==='menu_open'){opens.add(row.sid);day.opens++;continue;}
  if(!row.item)continue;
  const saving=row.kind==='wishlist_add'||row.kind==='wishlist_increase';
  if(saving)selected.add(row.sid);
  const p=dishes.get(row.item);
  if(!p)continue;
  const key=row.sid+'|'+row.item;
  const change=prices.get(row.item);
  const segment=(rev:number)=>!change||rev<change.start?null:rev<change.revision?change.before:change.after;
  if(row.kind==='explore_time'){
   if(!duration.has(key))p.explores++;
   duration.set(key,(duration.get(key)||0)+row.ms);
   ms+=row.ms;p.ms+=row.ms;
  }else if(row.kind==='dish_impression'&&!pairs.has(key)){
   pairs.set(key,{rev:row.revision,added:false});p.views++;views++;
   const band=slots[Math.floor(row.hour/4)];
   band.views++;band.items.set(p.id,(band.items.get(p.id)||0)+1);
   const cohort=segment(row.revision);if(cohort)cohort.views++;
  }else if(saving){
   const view=pairs.get(key);
   if(view&&!view.added){
    view.added=true;adds++;p.adds++;
    const cohort=segment(view.rev);
    if(cohort&&cohort===segment(row.revision))cohort.adds++;
   }
  }
 }
 const periods=slots.map(({views,items})=>{
  const first=[...items].sort((a,b)=>b[1]-a[1])[0];
  return {views,leader:first?dishes.get(first[0])?.name:null};
 });
 const ranked=[...dishes.values()].filter(d=>d.views||d.explores||d.likes).sort((a,b)=>b.views-a.views||b.adds-a.adds||b.ms-a.ms||b.likes-a.likes);
 return {start,end,daily,qrEntries,sessions:opens.size,selected:[...opens].filter(id=>selected.has(id)).length,views,adds,ms,explores:duration.size,
  likes:products.reduce((n,p)=>n+p.likes,0),periods,ranked,changes:[...prices.values()]};
}
export type Insight=ReturnType<typeof summarize>;
export type Summary=Omit<Insight,'ranked'|'changes'>;
// Send just two dish names and their counts to the portfolio. No photos or guest records.
export function venueSummary({ranked,changes:_,...summary}:Insight){
 const top=(key:'views'|'adds')=>{
  const best=ranked.reduce<typeof ranked[number]|undefined>((a,b)=>b[key]>(a?.[key]??0)?b:a,undefined);
  return best?{name:best.name,count:best[key],ties:ranked.filter(d=>d[key]===best[key]).length-1}:null;
 };
 return {summary,mostViewed:top('views'),mostSaved:top('adds')};
}
