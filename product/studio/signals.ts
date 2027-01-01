import type {Insight,Summary} from './measure.ts';
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=(n:number)=>n.toLocaleString('en-US');
export const rate=(n:number,d:number)=>d?(n*100/d).toFixed(1).replace(/\.0$/,'')+'%':'—';
const seconds=(ms:number,n:number)=>n?(ms/n/1000).toFixed(1)+'s':'—';

const count=(n:number,unit:string)=>num(n)+' '+unit+(n===1?'':'s');
const barValue=(n:number)=>n<10000?num(n):new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(n);
const dayLabel=(date:string)=>new Date(date+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const icons={
 session:'M3 5h18v14H3z M3 9h18 M6 7h.5 M9 7h.5',
 view:'M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 heart:'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5Z',
 time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2',
 like:'M3 10h4v11H3zM7 11l5-6 1-3c3 0 3 3 2 7h5c1.6 0 2 1.2 1.6 3l-2 7q-.5 2-3 2H7'
};
function stat(icon:keyof typeof icons,label:string,value:string,note:string,glyph?:string){
 return `<div class="sig-stat"><span>${glyph||`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[icon]}"/></svg>`}${label}</span><strong>${value}</strong><small>${note}</small></div>`;
}
function service(periods:Summary['periods']){
 const labels=['00','04','08','12','16','20'];
 const high=Math.max(...periods.map(p=>p.views)),top=periods.filter(p=>p.views===high);
 const times=labels.map((v,i)=>v+':00 – '+(labels[i+1]||'24')+':00');
 const peak=periods.indexOf(top[0]);
 return `<div class="sig-service"><div class="sig-eyebrow">4-hour windows · Local time</div><h3>Dish views by time of day</h3>
 <div class="sig-bars">${periods.map(({views,leader},i)=>{
   const detail=times[i]+' · '+count(views,'view')+(leader?' · Most viewed dish · '+esc(leader):'');
   return `<div class="sig-col" role="img" tabindex="0" aria-label="${detail}">
     <span style="height:${high?views/high*100:0}%" class="${high&&views===high?'peak':''}"><em>${barValue(views)}</em></span>
     <small>${labels[i]}:00</small><b aria-hidden="true">${detail}</b></div>`;
 }).join('')}</div>
 <p>${!high?'Dish views will appear here by time of day.':top.length>1?'Peak periods · '+count(high,'view')+' in each of '+top.length+' time windows':'Peak · '+times[peak]+' · '+count(high,'view')+(top[0].leader?'<br>Most viewed then · '+esc(top[0].leader):'')}</p></div>`;
}
function highlights(s:Insight){
 type Dish=Insight['ranked'][number];
 const cards=[];
 for(const [label,score,caption] of [
  ['Most viewed',(d:Dish)=>d.views,(d:Dish)=>count(d.views,'view')],
  ['Most saved',(d:Dish)=>d.adds,(d:Dish)=>count(d.adds,'save')+' after viewing'],
  ['Most liked',(d:Dish)=>d.likes,(d:Dish)=>count(d.likes,'like')+' in total']
 ] as const){
  const dish=s.ranked.filter(d=>score(d)>0).sort((a,b)=>score(b)-score(a))[0];
  if(dish)cards.push(`<div class="sig-feature">${dish.photo?'<img src="'+esc(dish.photo)+'" alt="">':''}<div><small>${label}</small><strong>${esc(dish.name)}</strong><span>${caption(dish)}</span></div></div>`);
 }
 return cards.length?'<div class="sig-highlights">'+cards.join('')+'</div>':'';
}
export function ownerSignals(s:Insight,source:string,illustration?:(name:string)=>string,currency='USD'){
 const money=(n:number)=>(currency==='EUR'?'€':'$')+n.toFixed(2).replace(/\.00$/,'');
 const title=source==='empty'?'Empty preview':'Guest activity';
 const rows=s.ranked.map(d=>`<tr><th scope="row"><div>${d.photo?'<img loading="lazy" src="'+esc(d.photo)+'" alt="">':''}${esc(d.name)}</div></th><td>${num(d.views)}</td><td>${num(d.adds)}</td><td>${d.views?`<span class="sig-meter" style="--level:${100*d.adds/d.views}%">${rate(d.adds,d.views)}</span>`:'—'}</td><td>${seconds(d.ms,d.explores)}</td><td>${num(d.likes)}</td></tr>`).join('');
 const changes=s.changes.map(c=>{
  const cohort=(a:typeof c.before)=>a.views?rate(a.adds,a.views)+' <small>('+a.adds+' of '+a.views+')</small>':'—';
  const diff=c.before.views>=30&&c.after.views>=30?Number(((c.after.adds/c.after.views-c.before.adds/c.before.views)*100).toFixed(1)):null;
  const delta=diff===null?'Waiting for more views':diff===0?'About the same':
    '<b class="sig-change '+(diff>0?'up':'down')+'">'+(diff>0?'+':'')+diff.toFixed(1)+(Math.abs(diff)===1?' point':' points')+'</b>';
  return `<tr><th scope="row">${esc(c.name)} <small>· ${dayLabel(c.day)}</small></th><td>${money(c.old)} → ${money(c.price)}</td><td>${cohort(c.before)}</td><td>${cohort(c.after)}</td><td>${delta}</td></tr>`;
 }).join('');
 return `<section class="sig-owner panel" aria-label="Guest engagement"><div class="sig-eyebrow">${title} · All dishes</div><h2>What catches your guests’ attention?</h2>
 ${highlights(s)}
 <div class="sig-charts"><div class="sig-stats">
 ${stat('time','Viewing time',seconds(s.ms,s.explores),'Average per dish in Explore',illustration?.('clock'))}
 ${stat('heart','Save rate',rate(s.adds,s.views),num(s.adds)+' saves from '+count(s.views,'view'),illustration?.('heart'))}
 ${stat('like','Likes',num(s.likes),'Current total',illustration?.('like'))}
 </div>${service(s.periods)}</div>
 <h3>Dish performance</h3><p>A view counts once per visit when at least half the dish is visible for a second. Save rate shows the share of those views followed by a save in the same visit, even if the dish was later removed.</p>
 ${rows?`<div class="sig-table" role="region" aria-label="Dish performance" tabindex="0"><table><thead><tr><th>Dish</th><th>Views</th><th>Saves</th><th>Save rate</th><th>Avg. Explore time</th><th>Likes now</th></tr></thead><tbody>${rows}</tbody></table></div><p>Explore time pauses when guests leave the screen or stop interacting for 30 seconds. Likes show the current total across all dates.</p>`:'<div class="sig-empty">Dish results appear here once guests start exploring the menu.</div>'}
 <h3>Did guests save the dish more often after a price change?</h3>
 ${changes?`<p>Compare saves per 100 dish views. A rise from 10% to 15% is a gain of 5 percentage points. Each price needs at least 30 views. Offers and menu placement may also affect the result.</p>
 <div class="sig-table" role="region" aria-label="Save rates before and after price changes" tabindex="0"><table><thead><tr><th>Dish</th><th>Old → new price</th><th>Saved before</th><th>Saved after</th><th>Change in rate</th></tr></thead><tbody>${changes}</tbody></table></div>`:'<p>No price changes recorded for this period.</p>'}
 </section>`;
}
