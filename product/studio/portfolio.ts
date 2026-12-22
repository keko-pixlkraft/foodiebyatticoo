import type {MenuRecord} from '../src/analytics.ts';
const analyticsPath='/analytics.js';
const {analyticsPeriod}:typeof import('../src/analytics.ts')=await import(analyticsPath);
import {previewReport,mizoraZone} from './showcase.js';
import {portfolioSignals,ownerSignals,rate} from './signals.js';

const el=(s:string)=>document.querySelector<HTMLElement>(s)!;
const periodButtons=document.querySelectorAll<HTMLButtonElement>('[data-days]');
const pages=document.querySelectorAll<HTMLButtonElement>('[data-page]');
const url=new URL(location.href);
let days=Number(url.searchParams.get('days'));
if(![7,14,30].includes(days))days=7;
let activity=url.searchParams.get('tab')==='activity';
const report=previewReport('mizora');
async function menuItems(file:string):Promise<MenuRecord[]>{
 const res=await fetch(file);
 if(!res.ok)throw Error('Menu unavailable');
 return (await res.json()).dishes;
}
try{
 const menu=(await Promise.all([menuItems('/mizora.json'),menuItems('/mizora-drinks.json')])).flat();
 function draw(){
  const {insights}=report(menu,analyticsPeriod(days,Date.now(),mizoraZone));
  for(const button of periodButtons)button.setAttribute('aria-pressed',String(Number(button.dataset.days)===days));
  for(const button of pages){
   const selected=(button.dataset.page==='Activity')===activity;
   button.setAttribute('aria-pressed',String(selected));
   button.classList.toggle('active',selected);
  }
  el('h1').textContent=activity?'Guest activity':'Venue portfolio';
  el('#portfolio').innerHTML=portfolioSignals([insights]);
  el('#details').hidden=!activity;
  el('#details').innerHTML=activity?ownerSignals(insights,'example'):'';
  el('#venue-stats').innerHTML=activity?rate(insights.selected,insights.sessions)+'<small>Selection rate</small>':
   menu.filter(d=>d.live).length+' published<small>'+insights.sessions+' visits</small>';
  el('#analytics').setAttribute('href','/owner?restaurant=mizora&tab=analytics&days='+days);
  url.searchParams.set('days',String(days));
  if(activity)url.searchParams.set('tab','activity');else url.searchParams.delete('tab');
  history.replaceState(null,'',url);
 }
 for(const button of periodButtons)button.onclick=()=>{days=Number(button.dataset.days);draw();};
 for(const button of pages)button.onclick=()=>{activity=button.dataset.page==='Activity';draw();};
 draw();
}catch{
 el('#portfolio').textContent='Menu activity could not load. Please refresh the page.';
}
