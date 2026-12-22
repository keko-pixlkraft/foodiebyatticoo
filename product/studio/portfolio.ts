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
 const menu=(await Promise.all([menuItems('/mizora.json'),menuItems('/mizora-drinks.json')])).flat();
 function draw(days:number){
  const {insights}=report(menu,analyticsPeriod(days,Date.now(),mizoraZone));
  view.draw([{
   id:'mizora',name:'MIZORA',zone:mizoraZone,type:'Restaurant',palette:'Champagne',
   logo:'/assets/mizora/logo-transparent.png',tagline:'',revision:0,unread:0,
   live:menu.filter(d=>d.live).length,total:menu.length,...venueSummary(insights)
  }],days,'example');
 }
 for(const button of document.querySelectorAll<HTMLButtonElement>('[data-days]')){
  button.onclick=()=>draw(Number(button.dataset.days));
 }
 draw(view.initialDays);
}catch{
 document.getElementById('portfolio')!.textContent='Menu activity could not load. Please refresh the page.';
}
