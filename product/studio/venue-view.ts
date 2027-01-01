import type {Source} from './sample.ts';
import type {venueSummary,Summary} from './measure.ts';
import {rate} from './signals.js';

const iconModule='/owner-icons.js';
const {ownerGlyph:icon,ownerIconDefs}:typeof import('../src/owner-icons.ts')=await import(iconModule);

export type Venue=ReturnType<typeof venueSummary>&{
 id:string; name:string; type:string; zone:string; logo:string; palette:string;
 total:number; live:number; unread:number; revision:number; tagline:string;
};
const esc=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=(n:number)=>n.toLocaleString('en-US');
const count=(n:number,unit:string)=>num(n)+' '+unit+(n===1?'':'s');
const avg=(ms:number,n:number)=>n?(ms/n/1000).toFixed(1)+'s':'—';
const date=(day:string)=>new Date(day+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const periods=['12–4 am','4–8 am','8 am–12 pm','12–4 pm','4–8 pm','8 pm–12 am'];
const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;

function trend(summaries:Summary[]){
 const daily=summaries[0].daily.map((_,i)=>summaries.reduce((n,s)=>n+s.daily[i].opens,0));
 const sameDay=summaries.every(s=>s.end===summaries[0].end);
 const labels=summaries[0].daily.map((d,i)=>sameDay?date(d.date):i===daily.length-1?'Today':(daily.length-1-i)+'d ago');
 const peak=Math.max(...daily),index=daily.indexOf(peak);
 const step=Math.max(1,Math.ceil(peak/4)),max=step*4;
 const x=(i:number)=>i*100/(daily.length-1),y=(n:number)=>100-100*n/max;
 const path=daily.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ');
 // Spread the date labels evenly and always keep both ends of the range.
 const ticks=(steps:number)=>Array.from({length:steps+1},(_,i)=>Math.round(i*(daily.length-1)/steps));
 const wide=ticks(6),narrow=ticks(3);
 const total=daily.reduce((a,b)=>a+b,0);
 return `<section class="vp-paper vp-trend">
  <header>${icon('calendar')}<h2>Daily menu opens</h2><strong>${num(total)} <small>total</small></strong></header>
  <div class="vp-plot">
   ${[0,1,2,3,4].map(t=>`<div class="vp-rule" style="bottom:${t*25}%"><span>${num(t*step)}</span></div>`).join('')}
   <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
    <defs><linearGradient id="opens" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#d07a3f" stop-opacity=".42"/><stop offset="1" stop-color="#d07a3f" stop-opacity=".03"/></linearGradient></defs>
    <path d="${path} L100 100 H0 Z" fill="url(#opens)"/>
    <path d="${path}" fill="none" vector-effect="non-scaling-stroke" stroke="#984a29" stroke-width="2.5" stroke-linejoin="round"/>
   </svg>
   ${daily.map((v,i)=>`<button class="vp-point${v===peak&&v?' is-peak':''}" style="left:${x(i)}%;--top:${y(v)}%;width:${100/(daily.length-1)}%" aria-label="${labels[i]}, ${count(v,'open')}">
     <i></i><b style="--shift:${x(i)<20?'0%':x(i)>80?'-100%':'-50%'}">${labels[i]} · ${num(v)}</b>
     ${wide.includes(i)?`<small class="${narrow.includes(i)?'':'wide-only'}">${labels[i]}</small>`:''}
    </button>`).join('')}
  </div>
  <footer>${peak?'Peak day <strong>'+labels[index]+'</strong> · '+count(peak,'open'):'Menu opens will appear here after the first visit.'}</footer>
 </section>`;
}
function times(summaries:Summary[]){
 const views=periods.map((_,i)=>summaries.reduce((n,s)=>n+s.periods[i].views,0));
 const peak=Math.max(...views);
 return `<section class="vp-night">
  <header>${icon('dusk')}<h2>Dish views by time</h2></header>
  <div class="vp-times">${views.map((v,i)=>`<div class="${peak&&v===peak?'is-peak':''}"><span>${periods[i]}</span><i><b style="width:${100*v/(peak||1)}%"></b></i><strong>${num(v)}</strong></div>`).join('')}</div>
  <footer>Times are local to each venue.</footer>
 </section>`;
}
function totals(venues:Venue[]){
 if(!venues.length)return '<p>No venues yet. Add a venue to start tracking activity.</p>';
 const s=venues.map(v=>v.summary);
 const sum=(key:'sessions'|'selected'|'views'|'ms'|'explores'|'likes')=>s.reduce((n,row)=>n+row[key],0);
 const stats=[
  ['book','Menu visits',num(sum('sessions')),(sum('sessions')/s[0].daily.length).toLocaleString('en-US',{maximumFractionDigits:1})+' per day on average'],
  ['eye','Dish views',num(sum('views')),'Once per dish per visit'],
  ['heart','Selection rate',rate(sum('selected'),sum('sessions')),count(sum('selected'),'visit')+' with a save'],
  ['clock','Viewing time',avg(sum('ms'),sum('explores')),'Average per dish in Explore'],
  ['like','Likes',num(sum('likes')),'Current total · all time'],
 ];
 return `<div class="vp-paper vp-stats">${stats.map(([glyph,label,value,note])=>`<div class="vp-stat">${icon(glyph)}<span>${label}</span><strong>${value}</strong><small>${note}</small></div>`).join('')}</div>
  <div class="vp-charts">${trend(s)}${times(s)}</div>`;
}

function detail(v:Venue){
 const s=v.summary;
 const best=(item:Venue['mostViewed'],unit:string)=>item?
  `<b>${esc(item.name)}</b><small>${count(item.count,unit)}${item.ties?' · tied with '+item.ties+' more':''}</small>`:'<b>—</b>';
 const peak=Math.max(...s.periods.map(p=>p.views));
 const entries=Object.values(s.qrEntries).reduce((a,b)=>a+b,0);
 const slots=periods.filter((_,i)=>peak&&s.periods[i].views===peak);
 return `<div class="vp-detail-body"><header><h3>Guest activity · ${esc(v.name)}</h3><span>${date(s.start)} – ${date(s.end)} · ${esc(v.zone.split('/').pop()!.replaceAll('_',' '))} time</span></header>
  <dl>${[['Menu visits',num(s.sessions)],['Dish views',num(s.views)],['Visits with a save',num(s.selected)],['Selection rate',rate(s.selected,s.sessions)],['Avg. viewing time',avg(s.ms,s.explores)],['Likes · all time',num(s.likes)]].map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
  ${entries?`<p>${count(entries,'table link open')}</p>`:''}
  ${s.views?`<div class="vp-picks">
    <div>${icon('dish')}<div>Most viewed${best(v.mostViewed,'view')}</div></div>
    <div>${icon('heart')}<div>Most saved after viewing${best(v.mostSaved,'save')}</div></div>
    <div>${icon('clock')}<div>Peak viewing time<b>${slots.join(', ')||'—'}</b><small>${count(peak,'view')}${slots.length>1?' per time slot':''}</small></div></div>
   </div>`:'<p>No dish views for this period. Choose a longer date range to check earlier visits.</p>'}
 </div>`;
}

function venueRow(v:Venue,open:boolean,source:Source,days:number,local:boolean){
 const name=esc(v.name),id=esc(v.id),url='?restaurant='+encodeURIComponent(v.id)+(local?'&amp;source='+source:'');
 return `<article class="vp-paper vp-venue" data-palette="${esc(v.palette)}">
  <div class="vp-row">
   <button class="vp-toggle" data-venue="${id}" aria-expanded="${open}" aria-controls="activity-${id}">
    <span class="vp-mark">${v.logo?'<img alt="" src="'+esc(v.logo)+'">':esc(v.name.slice(0,2).toUpperCase())}</span>
    <span class="vp-identity"><b>${name}</b><small>${esc(v.type)} · ${esc(v.zone.split('/').pop()!.replaceAll('_',' '))} time</small></span>
    <span class="vp-volume">${num(v.live)} published<small>${count(v.summary.sessions,'visit')}${v.unread?' · '+count(v.unread,'new message'):''}</small></span>
    <span class="vp-disclosure"><span>${open?'Hide':'View'} activity</span><i></i></span>
   </button>
   <div class="vp-actions">
    ${local?`<button data-edit="${id}">${icon('palette')}Branding</button>`:''}
    <a href="${document.documentElement.dataset.online==='true'?(id==='cala-luma'?'https://cala-luma-foodie.vercel.app':location.hostname==='cala-luma-foodie.vercel.app'?'https://foodiebyatticoo.vercel.app':''):''}/guest${url}" target="_blank" rel="noopener">${icon('book')}Guest view</a>
    <a href="/owner${url}&amp;days=${days}">${icon('menuBook')}Owner Control</a>
    <a class="vp-primary" href="/owner${url}&amp;days=${days}&amp;tab=analytics${id==='cala-luma'?'&amp;report=beach':''}">${icon('chart')}Analytics</a>
   </div>
  </div>
  <section class="vp-detail" id="activity-${id}" aria-label="${name} guest activity" ${open?'':'hidden'}>${detail(v)}</section>
 </article>`;
}

// The same controls drive the read-only presentation and the local multi-venue workspace.
export function venueView(local:boolean){
 const connected=document.documentElement.dataset.connected==='true';
 const url=new URL(location.href);
 let active=url.searchParams.get('venue')||'';
 let initial=true;
 let legacy=url.searchParams.get('tab')==='activity';
 const range=Number(url.searchParams.get('days'));
 const initialDays=[7,14,30].includes(range)?range:7;
 let current:Venue[]=[],days=initialDays,source:Source='example';
 el('#app').innerHTML=`${ownerIconDefs}
  <header class="vp-top"><div class="vp-wrap">
   <div class="vp-brand"><img src="/assets/brand/foodie-logo-final-transparent.png" alt="Foodie by Atticoo"><span>Platform Control</span></div>
   ${connected?'<button id="foodie-logout">Sign out</button>':''}
   <button id="vp-jump">${icon('venue')}Venues</button>
   ${local?`<button id="create" class="vp-primary">${icon('plus')}Add venue</button>`:''}
  </div></header>
  <main class="vp-wrap">
   <div class="vp-heading"><div><h1>Venue portfolio</h1><p id="subtitle">Guest activity across all venues</p></div>
    <div class="vp-controls">
     ${local&&!connected?`<div class="vp-group" role="group" aria-label="Analytics data source">
       <button data-source="local">Recorded activity</button><button data-source="example">Preview</button><button data-source="empty">Empty preview</button>
      </div>`:''}
     <div class="vp-group" role="group" aria-label="Reporting period">
      ${[7,14,30].map(n=>`<button data-days="${n}">${n} days</button>`).join('')}
     </div>
    </div>
   </div>
   <section id="portfolio" aria-label="Portfolio totals">Loading menu activity…</section>
   <div class="vp-directory" id="venues">
    <h2>Your venues <span id="vp-count"></span></h2>
    <label class="vp-search" hidden>${icon('search')}<input type="search" aria-label="Search venues" placeholder="Search venues"></label>
   </div>
   <div id="rows"></div><p role="status" id="vp-status"></p>
   <footer class="vp-data-note">${connected?'Demo venues include initial activity and new visits. · ':local?'':'Preview · Simulated guest activity · '}<span>Version __FOODIE_VERSION__</span></footer>
  </main>`;
 const search=el<HTMLInputElement>('.vp-search input'),rows=el('#rows');
 function syncUrl(){
  const url=new URL(location.href);
  url.searchParams.delete('tab');
  url.searchParams.set('days',String(days));
  if(local)url.searchParams.set('source',source);
  if(active)url.searchParams.set('venue',active);else url.searchParams.delete('venue');
  if(url.href!==location.href)history.replaceState(null,'',url);
 }
 function drawRows(){
  const filter=search.value.trim().toLowerCase();
  const shown=current.filter(v=>[v.name,v.type,v.id].join(' ').toLowerCase().includes(filter));
  el('#vp-count').textContent=filter?shown.length+' of '+current.length:String(current.length);
  const old=rows.contains(document.activeElement)?document.activeElement as HTMLElement:null;
  const row=old?.closest('article')?.querySelector<HTMLButtonElement>('[data-venue]')?.dataset.venue;
  const pos=old?Array.from(old.closest('article')!.querySelectorAll('button,a')).indexOf(old):-1;
  rows.innerHTML=shown.map(v=>venueRow(v,active===v.id,source,days,local)).join('')||
   (filter?'<p>No venues match your search.</p>':'');
  if(row&&pos>=0)rows.querySelector('[data-venue="'+CSS.escape(row)+'"]')?.closest('article')?.querySelectorAll<HTMLElement>('button,a')[pos]?.focus({preventScroll:true});
 }
 function reveal(button:HTMLElement){
  button.closest('article')?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 rows.addEventListener('click',event=>{
  const button=(event.target as Element).closest<HTMLButtonElement>('[data-venue]');
  if(!button)return;
  const next=button.dataset.venue!;
  active=active===next?'':next;
  for(const toggle of rows.querySelectorAll<HTMLButtonElement>('[data-venue]')){
   const open=toggle.dataset.venue===active;
   toggle.setAttribute('aria-expanded',String(open));
   toggle.querySelector('.vp-disclosure span')!.textContent=open?'Hide activity':'View activity';
   document.getElementById(toggle.getAttribute('aria-controls')!)!.hidden=!open;
  }
  syncUrl();
  if(active)reveal(button);
 });
 el('#portfolio').addEventListener('click',event=>{
  (event.target as Element).closest<HTMLButtonElement>('.vp-point')?.focus({preventScroll:true});
 });
 el('#vp-jump').onclick=()=>{
  el('#venues').scrollIntoView({block:'start'});
  (rows.querySelector<HTMLButtonElement>('[data-venue]')??search).focus({preventScroll:true});
 };
 search.oninput=drawRows;
 function draw(venues:Venue[],range:number,mode:Source){
  current=venues;days=range;source=mode;
  if(legacy&&!active&&current.length===1)active=current[0].id;
  legacy=false;
  if(!current.some(v=>v.id===active))active='';
  if(current.length<2)search.value='';
  el('.vp-search').hidden=current.length<2;
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-days]'))b.setAttribute('aria-pressed',String(Number(b.dataset.days)===days));
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-source]'))b.setAttribute('aria-pressed',String(b.dataset.source===source));
  const first=current[0]?.summary;
  const span=first&&current.every(v=>v.summary.end===first.end)?date(first.start)+' – '+date(first.end):'Last '+days+' days';
  el('#subtitle').textContent=(current.length===1?current[0].name:count(current.length,'venue'))+' · '+span+' · '+count(current.reduce((n,v)=>n+v.live,0),'published item');
  el('#portfolio').innerHTML=totals(current);
  el('#vp-status').textContent='';
  drawRows();syncUrl();
  if(initial&&active)rows.querySelector('[aria-expanded=true]')?.closest('article')?.scrollIntoView({block:'nearest'});
  initial=false;
 }
 return {draw,initialDays};
}
