import type {withMenu} from './pairing-analytics.ts';
type Rows=ReturnType<typeof withMenu>;
type Context={source:string; sort:'seen'|'opened'|'added'; scope:string; preview:boolean;
  name:(id:string)=>string; photo:(id:string)=>string; escape:(value:unknown)=>string; exists:(id:string)=>boolean};
const n=(value:number)=>value.toLocaleString('en-US');
const rate=(value:number,base:number)=>base?Number((value/base*100).toFixed(1))+'%':'—';

export function pairingView(all:Rows,ctx:Context){
  const {escape:e}=ctx, name=(id:string)=>e(ctx.name(id));
  const sources=[...new Set(all.map(p=>p.source))];
  const source=sources.includes(ctx.source)?ctx.source:'';
  const rows=all.filter(p=>!source||p.source===source).sort((a,b)=>b[ctx.sort]-a[ctx.sort]||b.added-a.added||b.seen-a.seen);
  const total=(key:'seen'|'opened'|'added')=>rows.reduce((sum,row)=>sum+row[key],0);
  const seen=total('seen'),opened=total('opened'),added=total('added');
  const lead=rows.filter(r=>r.added).sort((a,b)=>b.added-a.added||b.opened-a.opened)[0];
  const tie=lead&&rows.filter(r=>r.added===lead.added).length>1;
  const steps=[['Shown',seen,'Visible recommendations'],['Opened',opened,seen?rate(opened,seen)+' of those shown':'No views yet'],['Added to Selection',added,seen?rate(added,seen)+' of those shown':'No views yet']] as const;
  const edit=(id='')=>`<button data-act="pair-report-edit" data-id="${e(id)}">${id?'Edit pairings':'Manage pairings'}</button>`;
  return `<section class="pr" aria-label="Pairing analytics">
    <article class="panel pr-hero">
      <div class="pr-journey">
        <header><div><small>${ctx.preview?'Illustrative activity':'Recommendation activity'}</small><h2>From suggestion to Selection</h2></div>
        <select data-analytics-control="pr-source" aria-label="Starting dish or drink"><option value="">All starting items</option>${sources.map(id=>`<option value="${e(id)}" ${id===source?'selected':''}>${name(id)}</option>`).join('')}</select></header>
        <div class="pr-steps">${steps.map(([label,count,help])=>`<div><span>${label}</span><strong>${n(count)}</strong><i style="--pct:${seen?100*count/seen:0}%"></i><span>${help}</span></div>`).join('')}</div>
      </div>
      <aside>${lead?`<small>${tie?'Joint most added':'Most added pairing'}</small>
        <div class="pr-feature">${ctx.photo(lead.target)}<h3>${name(lead.target)}</h3></div>
        <p>Suggested with ${name(lead.source)}. Added in ${n(lead.added)} of ${n(lead.seen)} ${lead.seen===1?'visit':'visits'} where this pairing appeared.</p>
        ${edit(lead.current?lead.source:'')}`:`<small>Pairing guide</small><h3>${!seen?'No views yet':opened?'No new selections yet':'No opens yet'}</h3>
        <p>${!seen?'Recommendations appear on the starting item in Explore.':opened?'Guests opened a recommendation but have yet to add it. Check the choices and prices.':'Try moving a different suggestion into the first position.'}</p>${edit()}`}</aside>
    </article>
    <article class="panel pr-list">
      <header><div><h3>Pairing performance</h3><p>Each pairing counts once per visit at each step. Add rate is additions divided by views.</p></div>
        <select data-analytics-control="pr-sort" aria-label="Sort pairings">${[['added','Most added'],['opened','Most opened'],['seen','Most shown']].map(([key,title])=>`<option value="${key}" ${key===ctx.sort?'selected':''}>${title}</option>`).join('')}</select></header>
      ${rows.length?`<div class="pr-line pr-head"><span>Starting item</span><span>Recommended</span><span>Shown</span><span>Opened</span><span>Added</span><span>Add rate</span><span></span></div>
      ${rows.map(r=>`<div class="pr-line">
        <div>${ctx.photo(r.source)}<span>${name(r.source)}</span></div>
        <div>${ctx.photo(r.target)}<span>${name(r.target)}${r.current?'':'<em>Past pairing</em>'}</span></div>
        <span data-label="Shown">${n(r.seen)}</span><span data-label="Opened">${n(r.opened)}</span><span data-label="Added">${n(r.added)}</span>
        <span data-label="Add rate">${rate(r.added,r.seen)}<i style="--pct:${r.seen?100*r.added/r.seen:0}%"></i></span>
        <div>${ctx.exists(r.source)&&r.scope===ctx.scope?edit(r.source):''}</div></div>`).join('')}`:'<p>No pairings configured. Choose a starting item in Offers &amp; Specials.</p>'}
    </article>
    <p>A view counts after one second with at least half the suggestion visible, or on a direct tap. Only new additions from the opened recommendation in the same visit and period count. Quantity increases and orders are excluded. Later removals do not undo an addition.</p>
  </section>`;
}
