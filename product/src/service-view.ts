import type {ServiceReport} from './service-intelligence.ts';

const n=(x:number)=>x.toLocaleString('en-US');
const pct=(x:number,y:number)=>y?(100*x/y).toLocaleString('en-US',{maximumFractionDigits:1})+'%':'—';
const clock=(hour:number)=>String(hour).padStart(2,'0')+':00';
const interval=(hour:number)=>clock(hour)+'–'+clock(hour+2);
type View={area:string;escape:(s:string)=>string;icon:(name:string)=>string};
export function serviceHours(row:ServiceReport['total']){
  return Array.from({length:12},(_,i)=>({start:i*2,count:row.hours[i*2]+row.hours[i*2+1]}));
}

export function serviceView(report:ServiceReport,{area,escape:e,icon}:View){
  const {preview,total,areas,returnMinutes,orderMinutes}=report;
  const title='<h2>Do guests return to the drinks menu?</h2>';
  if(!total.opened)return `<section class="sr-service"><div class="panel">${title}
    <p role="status">${!report.hasDrinks?'No drinks are currently published.':!total.visits?'No menu visits in this period. Try a longer date range.':'No drinks were opened in detail during these visits. Scrolling past a drink does not count.'}</p>
    </div></section>`;
  const rows=[total,...areas],focus=areas.find(r=>r.id===area)??total;
  const label=e(focus.name);
  const slots=serviceHours(focus);
  const peak=Math.max(...slots.map(s=>s.count));
  const peaks=slots.filter(s=>s.count===peak);
  const count=(value:number,singular:string)=>n(value)+' '+singular+(value===1?'':'s');
  const bars=slots.map(({start,count})=>`<div aria-label="${interval(start)}, ${count} returns" role="img">
    <span aria-hidden="true">${count||''}</span><b aria-hidden="true" style="height:${peak?100*count/peak:0}%" class="${count===peak?'is-peak':''}"></b>
    <small aria-hidden="true">${clock(start).slice(0,2)}</small></div>`).join('');
  const chart=rows.map(r=>{
    const tables=r.tables.length?(['pool','beach','vip'].includes(r.id)?(r.id==='vip'?'Cabanas':'Loungers')+' 01–04':'Tables '+r.tables.join(', ')):r.id==='all'?count(r.visits,'menu visit'):'No mapped table';
    return `<button type="button" class="sr-line" data-act="service-area" data-value="${e(r.id)}" aria-pressed="${focus===r}" aria-controls="sr-detail">
      <span>${e(r.name)}<small>${e(tables)}</small></span>
      <i aria-hidden="true"><b style="width:${r.opened?100*r.returns/r.opened:0}%"></b></i>
      <span>${n(r.returns)} / ${n(r.opened)}</span><strong>${pct(r.returns,r.opened)}</strong></button>`;
  }).join('');
  const action=focus.returns<20?'Too few returns to suggest a change. Try a longer period or check again after more visits.':
    peaks.length>1?'Several time slots are equally busy. Compare individual areas before changing the service schedule.':
    `Try a brief check-in ${focus===total?'with guests':'in this area'} between ${clock(peaks[0].start)} and ${clock(peaks[0].start+2)}. Compare similar shifts with and without the check-in.`;
  const otherMatched=total.matched-focus.matched;
  const compare=focus.matched>=20&&otherMatched>=20?
    `<p>Other areas combined · ${pct(total.ordered-focus.ordered,otherMatched)} across ${count(otherMatched,'matched visit')}</p>`:'';
  const pos=preview?`<details class="sr-pos" open>
    <summary><span>Did guests order another round?</span><b>POS only</b></summary>
    <p>Simulated checks · ${label}</p>
    ${focus.matched?`<div class="sr-check"><strong>${pct(focus.ordered,focus.matched)}</strong><span>${n(focus.ordered)} of ${n(focus.matched)} matched checks included a new drink order within ${orderMinutes} minutes of the return.</span></div>
     ${compare}<p>${n(focus.returns-focus.matched)} returns without a qualifying check excluded.</p>`:'<p>No matching checks in this group.</p>'}
  </details>`:'';
  return `<section class="sr-service" aria-label="Second round and service">
    <div class="panel sr-intro">
      ${title}<p>Across all areas, we count a return when guests reopen drink details after a break of at least ${returnMinutes} minutes.</p>
      <div class="sr-totals">
        <div>Opened a drink<strong>${n(total.opened)}</strong><small>of ${count(total.visits,'menu visit')}</small></div>
        <div>Returned to drinks<strong>${n(total.returns)}</strong><small>${pct(total.returns,total.opened)} of visits that opened a drink</small></div>
        <div>Saved a drink after returning<strong>${n(total.saves)}</strong><small>${total.returns?pct(total.saves,total.returns)+' of returning visits':'No returning visits yet'}</small></div>
      </div>
    </div>
    <div class="sr-layout">
      <section class="panel sr-areas">
        <h3>Return rate by area</h3><p>Choose an area to see when guests came back.</p>
        <div class="sr-line sr-labels"><span>Area</span><span></span><span>Returned / opened</span><span>Rate</span></div>
        ${chart}
        <p class="sr-note">A return signals interest. It does not confirm an order or a missed sale.</p>
      </section>
      <section id="sr-detail" tabindex="-1" aria-live="polite" class="panel">
        <header><h3>${label}</h3><span>${count(focus.returns,'return')}</span></header>
        <p>First return by time of day · ${e(report.zone.split('/').pop()!.replaceAll('_',' '))}</p>
        ${peak?`<div class="sr-hours">${bars}</div><p>${peaks.length===1?count(peak,'return')+' between '+clock(peaks[0].start)+' and '+clock(peaks[0].start+2):'Multiple peaks · '+count(peak,'return')+' each'} · 2-hour intervals</p>`:'<p>No repeat drink opens in this area yet.</p>'}
        ${focus!==total&&focus.returns?`<p>${n(focus.saves)} of ${n(focus.returns)} returning visits saved a drink.</p>`:''}
        ${pos}
        <div class="sr-next"><strong>${icon('clock')}${focus.returns<20?'More visits needed':'What to try next'}</strong><p>${action}</p></div>
      </section>
    </div>
    <details class="panel sr-help"><summary>How to read this report</summary>
      <p>${preview?'Preview uses illustrative return times, saves and checks for existing preview visits. Only simulated checks with an earlier drink and a complete follow-up window count toward the POS rate. There is no live POS connection.':'Recorded visits only. We cannot confirm an earlier or later purchase without linked checks.'}</p>
      <p>Each device visit counts once. We use drink detail opens for currently published drinks, including swipes to another drink. We count the first return and any drink saved or increased after it. Sessions expire after 30 minutes of inactivity.</p>
      <p>Times show when guests returned, in venue time. Visits without a mapped table appear under Unassigned. Small groups and differences in party size or visit length can affect results.</p>
    </details>
  </section>`;
}
