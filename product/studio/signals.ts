import type {Insight,Summary} from './measure.ts';
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=(n:number)=>n.toLocaleString('en-US');
export const rate=(n:number,d:number)=>d?(n*100/d).toFixed(1).replace(/\.0$/,'')+'%':'—';
const seconds=(ms:number,n:number)=>n?(ms/n/1000).toFixed(1)+'s':'—';
const money=(n:number)=>'$'+n.toFixed(2).replace(/\.00$/,'');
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
function bars(values:number[],labels:string[],unit:string,short:string[],leaders:(string|null|undefined)[]=[]){
 const max=Math.max(...values,1);
 return `<div class="sig-bars">${values.map((v,i)=>`<div class="sig-col" tabindex="0" aria-label="${labels[i]}, ${num(v)} ${unit}">
 <span style="height:${v/max*100}%" class="${v===max?'peak':''}"></span><small>${short[i]||''}</small>
 <b>${labels[i]} · ${num(v)} ${v===1?unit.slice(0,-1):unit}${leaders[i]?'<br>'+esc(leaders[i]!):''}</b></div>`).join('')}</div>`;
}
function service(periods:Summary['periods']){
 const labels=['00','04','08','12','16','20'];
 const high=Math.max(...periods.map(p=>p.views)),top=periods.filter(p=>p.views===high);
 const times=labels.map((v,i)=>v+':00 – '+(labels[i+1]||'24')+':00');
 const peak=periods.indexOf(top[0]);
 return `<div class="sig-service"><div class="sig-eyebrow">Venue local time</div><h3>Views by time of day</h3>
 ${bars(periods.map(p=>p.views),times,'views',labels.map(v=>v+':00'),periods.map(p=>p.leader))}
 <p>${!high?'Dish views will appear here by time of day.':top.length>1?'Shared peak · '+num(high)+' views in '+top.length+' time windows':times[peak]+' · '+num(high)+' view'+(high===1?'':'s')+(top[0].leader?' · '+esc(top[0].leader):'')}</p></div>`;
}
export function portfolioSignals(summaries:Summary[]){
 if(!summaries.length)return '';
 const sum=(k:'sessions'|'views'|'selected'|'likes'|'ms'|'explores')=>summaries.reduce((n,s)=>n+s[k],0);
 const days=summaries[0].daily.map((d,i)=>({...d,opens:summaries.reduce((n,s)=>n+s.daily[i].opens,0)}));
 const periods=summaries[0].periods.map((p,i)=>({...p,leader:null,views:summaries.reduce((n,s)=>n+s.periods[i].views,0)}));
 const labels=days.map(d=>dayLabel(d.date));
 const count=days.reduce((n,d)=>n+d.opens,0);
 return `<div class="sig-stats">
 ${stat('session','Menu visits',num(sum('sessions')),num(count)+(count===1?' menu open':' menu opens'))}
 ${stat('view','Dish views',num(sum('views')),'Once per dish per visit')}
 ${stat('heart','Selection rate',rate(sum('selected'),sum('sessions')),num(sum('selected'))+(sum('selected')===1?' visit with a selection':' visits with a selection'))}
 ${stat('time','Viewing time',seconds(sum('ms'),sum('explores')),'Average per dish in Explore')}
 ${stat('like','Likes',num(sum('likes')),'Current total')}
 </div><div class="sig-charts"><div class="sig-trend"><div class="sig-eyebrow">Across venues</div>
 <h3>Menu opens <em>${num(count)}</em></h3>
 ${bars(days.map(d=>d.opens),labels,'opens',labels.map((s,i)=>i===days.length-1||i%Math.ceil(days.length/5)===0&&i<days.length-2?s:''))}
 <p>${count?'Daily opens in each venue’s local time.':'Waiting for the first guest to open a menu.'}</p></div>${service(periods)}</div>`;
}
function highlights(s:Insight){
 type Dish=Insight['ranked'][number];
 const cards=[];
 for(const [label,score,caption] of [
  ['Most viewed',(d:Dish)=>d.views,(d:Dish)=>num(d.views)+' views'],
  ['Most selected',(d:Dish)=>d.adds,(d:Dish)=>num(d.adds)+' selections'],
  ['Most liked',(d:Dish)=>d.likes,(d:Dish)=>num(d.likes)+' likes in total']
 ] as const){
  const dish=s.ranked.filter(d=>score(d)>0).sort((a,b)=>score(b)-score(a))[0];
  if(dish)cards.push(`<div class="sig-feature">${dish.photo?'<img src="'+esc(dish.photo)+'" alt="">':''}<div><small>${label}</small><strong>${esc(dish.name)}</strong><span>${caption(dish)}</span></div></div>`);
 }
 return cards.length?'<div class="sig-highlights">'+cards.join('')+'</div>':'';
}
export function ownerSignals(s:Insight,source:string,illustration?:(name:string)=>string){
 const title=source==='empty'?'Empty preview':'Guest activity';
 const rows=s.ranked.map(d=>`<tr><th scope="row"><div>${d.photo?'<img loading="lazy" src="'+esc(d.photo)+'" alt="">':''}${esc(d.name)}</div></th><td>${d.views}</td><td>${d.adds}</td><td><span class="sig-meter" style="--level:${d.views?100*d.adds/d.views:0}%">${rate(d.adds,d.views)}</span></td><td>${seconds(d.ms,d.explores)}</td><td>${d.likes}</td></tr>`).join('');
 const changes=s.changes.map(c=>{
  const cohort=(a:typeof c.before)=>a.views?rate(a.adds,a.views)+' <small>('+a.adds+' of '+a.views+')</small>':'—';
  const diff=c.before.views>=30&&c.after.views>=30?(c.after.adds/c.after.views-c.before.adds/c.before.views)*100:null;
  return `<tr><th scope="row">${esc(c.name)} <small>· ${dayLabel(c.day)}</small></th><td>${money(c.old)} → ${money(c.price)}</td><td>${cohort(c.before)}</td><td>${cohort(c.after)}</td><td>${diff===null?'Waiting for more views':'<b class="sig-change '+(diff>=0?'up':'down')+'">'+(diff>0?'+':'')+diff.toFixed(1)+(Math.abs(diff)===1?' point':' points')+'</b>'}</td></tr>`;
 }).join('');
 return `<section class="sig-owner panel" aria-label="Guest engagement"><div class="sig-eyebrow">${title} · All dishes</div><h2>What catches your guests’ attention?</h2>
 ${highlights(s)}
 <div class="sig-charts"><div class="sig-stats">
 ${stat('time','Viewing time',seconds(s.ms,s.explores),'Average per dish in Explore',illustration?.('clock'))}
 ${stat('heart','Selected after viewing',rate(s.adds,s.views),num(s.adds)+' of '+num(s.views)+' dish views',illustration?.('heart'))}
 ${stat('like','Likes',num(s.likes),'Current total',illustration?.('like'))}
 </div>${service(s.periods)}</div>
 <h3>Dish performance</h3><p>A view counts once per visit when at least half the dish is visible for a second. Viewing time pauses when guests leave the screen or stop interacting for 30 seconds.</p>
 ${rows?`<div class="sig-table" tabindex="0"><table><thead><tr><th>Dish</th><th>Views</th><th>Selected</th><th>Selected after view</th><th>Avg. time</th><th>Likes now</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="sig-empty">Dish results appear here once guests start exploring the menu.</div>'}
 <h3>Did guests save the dish more often after a price change?</h3>
 ${changes?`<p>Of the guests who viewed each dish, what share saved it? A rise from 10% to 15% means 5 more saves per 100 views. We show the difference after 30 views at each price. Offers and menu changes may also affect it.</p>
 <div class="sig-table" tabindex="0"><table><thead><tr><th>Dish</th><th>Old → new price</th><th>Saved before</th><th>Saved after</th><th>Change in rate</th></tr></thead><tbody>${changes}</tbody></table></div>`:'<p>Menu prices stayed the same during this period.</p>'}
 </section>`;
}
