import {guestSignals} from './engagement.js';
import {sourceOf} from './sample.js';
import {previewReport,previewReactions} from './showcase.js';
import type {MenuRecord} from '../src/analytics.ts';
import type {Insight} from './intelligence.ts';
type Profile={id:string;name:string;palette:string;dishes:unknown[]};
type Menu={profile:Profile;settings:Record<string,unknown>;revision:number};
type Activity={version?:string;events:unknown[];feedback:unknown[];insights?:Insight};
const cloud=document.documentElement.dataset.online==='true'?await import('./online.js'):null;
const mode=location.pathname==='/owner'?'owner':'guest';
const id=new URLSearchParams(location.search).get('restaurant')||'mizora';
const connected=document.documentElement.dataset.connected==='true';
// WebKit doesn't expose randomUUID on a local HTTP network origin.
if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=>{
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 return Array.from(bytes,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('');
}});
const source=connected?'local':sourceOf(new URLSearchParams(location.search).get('source')??'local');
const preview=mode==='guest'&&source!=='local';
const suffix='?restaurant='+encodeURIComponent(id);
async function request<T>(path:string,body?:object,params=''):Promise<T>{
 if(cloud&&path==='activity')params+=cloud.initial();
 const res=await fetch('/local/'+path+suffix+params,body?{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{});
 const data=await res.json();
 if(connected&&mode==='owner'&&(res.status===401||res.status===403))cloud?cloud.signIn():location.reload();
 if(!res.ok)throw Error(data.error);
 if(cloud&&path==='activity')return {...cloud.activity(id,data.report,Number(new URLSearchParams(params).get('days'))),reports:data.report.reports,feedback:data.feedback,version:data.report.version} as T;
 if(cloud&&(path==='menu'||path==='owner'))Object.assign(data,{connected:true,online:true,guestOrigin:id==='cala-luma'?'https://cala-luma-foodie.vercel.app':location.hostname==='cala-luma-foodie.vercel.app'?'https://foodiebyatticoo.vercel.app':location.origin});
 return data;
}
function notice(error:Error){
 if(document.getElementById('sync-error'))return;
 const note=document.createElement('aside');note.id='sync-error';note.setAttribute('role','alert');
 note.textContent=error.message+' ';
 const link=document.createElement('a');link.textContent='Reload';link.href=location.href;
 note.append(link);document.body.append(note);
}
async function start(){
 const row=await request<Menu>(mode==='owner'?'owner':'menu');
 const table=new URLSearchParams(location.search).get('table');
 const period=Number(new URLSearchParams(location.search).get('days'));
 let days=[7,14,30].includes(period)?period:7,generation=0;
 const activity:Activity=mode==='owner'?await request<Activity>('activity',undefined,'&days='+days):{events:[],feedback:[]};
 let revision=row.revision,queued:string|undefined,previous='',saving=false,failed=false;
 async function flush(){
  if(saving||failed)return;
  saving=true;
  try{
   while(queued){
    const body=JSON.parse(queued);queued=undefined;
    revision=(await request<{revision:number}>('owner',{...body,revision})).revision;
   }
  }catch(error){failed=true;notice(error as Error);}
  finally{saving=false;}
 }
 const pending:unknown[]=[];
 let timer=0;
 function track(event:unknown){
  if(preview)return;
  pending.push(event);
  if(!timer)timer=window.setTimeout(send,120);
 }
 function send(){
  clearTimeout(timer);timer=0;
  while(pending.length){
   const events=pending.splice(0,60);
   const body=JSON.stringify({events,revision});
   const submit=async(retry:boolean):Promise<void>=>{
    try{
     const response=await fetch('/local/track'+suffix,{method:'POST',keepalive:true,body});
     if(response.ok)return;
     if(response.status<500)retry=false;
    }catch{}
    if(retry)window.setTimeout(()=>void submit(false),800);
    else console.warn('Activity not recorded');
   };
   void submit(true);
  }
 }
 if(connected&&mode==='guest'&&table&&performance.getEntriesByType('navigation').every(n=>(n as PerformanceNavigationTiming).type==='navigate')){
  const tables=row.settings.tables as {number:number;active:boolean}[];
  if(!tables.some(t=>t.active&&t.number===Number(table)))throw Error('Table unavailable.');
  track({event_type:'qr_entry',guest_session_id:crypto.randomUUID(),event_id:'qr:'+crypto.randomUUID(),
   occurred_at:new Date().toISOString(),restaurant_id:id,table_id:String(Number(table))});
 }
 const engagement=mode!=='guest'?null:preview
  ?previewReactions(id,()=>row.profile.dishes as MenuRecord[],source==='empty')
  :guestSignals(id,track,request);
 if(engagement)await engagement.refresh();
 async function reload(period=days){
  days=period;
  const seq=++generation;
  try{
   const next=await request<Activity>('activity',undefined,'&days='+days);
   if(seq===generation){Object.assign(studio,next);studio.onchange();}
  }catch(e){notice(e as Error);}
 }
 const previewData=previewReport(id);
 const studio={
  ...row,...activity,mode,track,days,
  engagement,reload,previewData,preview,source,
  sourceChanged(value:string,range:number){
   const url=new URL(location.href);
   url.searchParams.set('tab','analytics');url.searchParams.set('source',value);url.searchParams.set('days',String(range));
   history.replaceState(history.state,'',url);
  },
  onchange:()=>{},
  submitFeedback:(data:object)=>preview?Promise.resolve():request('feedback',data),
  review:(data:object)=>request('review',data).catch(notice),
  save(db:Record<string,unknown>,moments:Record<string,unknown>){
   if(mode!=='owner'||failed)return;
   const {dishes,charges,tables,restaurantEvents,mediaRequests,mediaRequestLog,reviewUrl,reviewEnabled,instagramUrl,websiteUrl,facebookUrl,tiktokUrl}=db;
   const snapshot=JSON.stringify({items:dishes,settings:{charges,tables,restaurantEvents,mediaRequests,mediaRequestLog,reviewUrl,reviewEnabled,instagramUrl,websiteUrl,facebookUrl,tiktokUrl,moments:{...moments,quotes:[]}}});
   if(previous===snapshot)return;
   queued=previous=snapshot;void flush();
  }
 };
 Object.assign(window,{foodieStudio:studio});
 document.body.dataset.palette=row.profile.palette;
 const app='/app.js';
 await import(app);
 if(connected&&mode==='owner'){
  document.addEventListener('click',async event=>{
   if(!(event.target as Element).closest('#foodie-logout'))return;
   await request('logout',{});location.reload();
  });
 }
 let refresh=0;
 const stream=cloud?null:new EventSource('/local/stream'+suffix);
 async function changed(data:string){
  if(mode==='owner'){
   if(connected&&data==='connected')return;
   if(!refresh){
    refresh=window.setTimeout(()=>{refresh=0;void reload();},400);
   }
   if(data.startsWith('menu:')&&!saving&&Number(data.slice(5))>revision)notice(Error('Menu updated in another window.'));
  }else if(data==='likes'&&!preview){
   await engagement?.refresh().catch(notice);
  }else if(data!=='activity'&&data!=='likes'){
   try{
    const next=await request<Menu>('menu');
    if(next.revision<=revision)return;
    engagement?.focus();send();revision=next.revision;Object.assign(studio.profile,next.profile);
    studio.settings=next.settings;document.body.dataset.palette=next.profile.palette;
    if(preview)await engagement?.refresh();
    studio.onchange();
   }catch(e){notice(e as Error);}
  }
 };
 if(stream)stream.onmessage=({data})=>void changed(data);
 if(cloud){
  let pending=false,version=activity.version;
  const poll=async()=>{
   if(pending||document.hidden)return;
   pending=true;
   try{
    const next=await request<{revision:number;version:string}>('version');
    if(next.revision>revision&&!saving)await changed('menu:'+next.revision);
    if(next.version!==version){
     if(mode==='owner')await reload();
     else await changed('likes');
     version=next.version;
    }
   }catch{/* Retry on the next visible interval. */}finally{pending=false;}
  };
  window.setInterval(poll,mode==='owner'?7000:30000);
  document.addEventListener('visibilitychange',poll);
 }
 window.addEventListener('beforeunload',event=>{if(saving){event.preventDefault();event.returnValue=true;}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)send();});
 window.addEventListener('pagehide',()=>{engagement?.flush();send();stream?.close();});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
}
start().catch(e=>{console.error(e);notice(e);});
