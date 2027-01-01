import type {MenuRecord} from '../src/analytics.ts';
const analyticsPath='/analytics.js';
const {analyticsPeriod}:typeof import('../src/analytics.ts')=await import(analyticsPath);
import {previewReport,mizoraZone} from './showcase.js';
import {venueSummary} from './measure.js';
import {venueView} from './venue-view.js';

const view=venueView(false);
const report=previewReport('mizora');
async function menuItems(file:string):Promise<MenuRecord[]>{
 const res=await fetch(file);
 if(!res.ok)throw Error('Menu unavailable');
 return (await res.json()).dishes;
}
try{
 const initialMenu=(await Promise.all([menuItems('/mizora.json'),menuItems('/mizora-drinks.json')])).flat();
 const initialClub=await menuItems('/cala-luma.json');
 let club=initialClub;
 let selectedDays=view.initialDays;
 function savedMenu(id:string,fallback:MenuRecord[]){
   try{
     const db=JSON.parse(localStorage.getItem('foodie:attico:'+id+':demo:v1')||'null');
     return Array.isArray(db?.dishes)?db.dishes as MenuRecord[]:fallback;
   }catch{return fallback}
 }
 const port=document.querySelector<HTMLMetaElement>('meta[name="club-port"]')?.content;
 if(port&&/^\d+$/.test(port)&&location.hostname==='127.0.0.1'){
   const frame=document.createElement('iframe'),origin='http://127.0.0.1:'+port;
   frame.hidden=true;frame.src=origin+'/club-published';
   window.addEventListener('message',event=>{
     if(event.origin!==origin||event.source!==frame.contentWindow)return;
     const items=event.data?.clubItems;
     if(!Array.isArray(items)&&items!==null)return;
     club=items??initialClub;
     draw(selectedDays);
   });
   document.body.append(frame);
 }
 window.addEventListener('storage',event=>{
   if(!event.key||event.key.endsWith(':demo:v1'))draw(selectedDays);
 });
 const clubReport=previewReport('cala-luma');
 function draw(days:number){
  selectedDays=days;
  const menu=savedMenu('mizora',initialMenu);
  if(!port)club=savedMenu('cala-luma',initialClub);
  const {insights}=report(menu,analyticsPeriod(days,Date.now(),mizoraZone));
  view.draw([{
   id:'mizora',name:'MIZORA',zone:mizoraZone,type:'Restaurant',palette:'Champagne',
   logo:'/assets/mizora/logo-transparent.png',tagline:'',revision:0,unread:0,
   live:menu.filter(d=>d.live).length,total:menu.length,...venueSummary(insights)
  },{
   id:'cala-luma',name:'CALA LUMA',zone:'Europe/Madrid',type:'Beach club',palette:'Lagoon',
   logo:'/assets/cala-luma/logo.svg',tagline:'Marbella',revision:0,unread:0,
   live:club.filter(d=>d.live).length,total:club.length,
   ...venueSummary(clubReport(club,analyticsPeriod(days,Date.now(),'Europe/Madrid')).insights)
  }],days,'example');
 }
 for(const button of document.querySelectorAll<HTMLButtonElement>('[data-days]')){
  button.onclick=()=>draw(Number(button.dataset.days));
 }
 draw(view.initialDays);
}catch{
 document.getElementById('portfolio')!.textContent='Menu activity could not load. Please refresh the page.';
}
