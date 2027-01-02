import type {SelectionReport} from './selection-intelligence.ts';

export type SelectionContext={
  escape:(value:string)=>string; name:(id:string)=>string; photo:(id:string)=>string;
  money:(amount:number)=>string; canDraft:(id:string)=>boolean;
  selected:string; sort:string; expanded:boolean; showPOS:boolean; connectedDemo:boolean; simulated?:boolean;
};
const n=(value:number)=>value.toLocaleString('en-US');
const pct=(top:number,total:number)=>total?(100*top/total).toLocaleString('en-US',{maximumFractionDigits:1})+'%':'—';

export function selectionView(report:SelectionReport,ctx:SelectionContext){
  const {escape:e,photo,money}=ctx;
  const name=(id:string)=>e(ctx.name(id));
  const {dishes,organic,alternatives,preview}=report;
  const toggle=ctx.connectedDemo?`<button class="secondary-btn" data-act="si-source">${preview?'Recorded selections':'MIZORA preview'}</button>`:'';
  const header=`<header><div><small>${preview?'MIZORA · Illustrative selections':ctx.simulated?'CALA LUMA Preview · Selections':'Recorded selections'}</small>
    <h2>What stays on the shortlist?</h2>
    <p>Each dish counts once per selection. Choose a dish to follow it from first save to final choice.</p></div>${toggle}</header>`;
  if(!dishes.length)return `<section class="si"><div class="panel">${header}
    <p class="si-empty">No completed selections with current menu items in this period. Allow 30 minutes after the last activity or try a longer period.</p></div></section>`;
  const rows=dishes.slice();
  if(ctx.sort==='removed')rows.sort((a,b)=>(b.saved-b.kept)-(a.saved-a.kept));
  const active=rows.find(d=>d.id===ctx.selected)??rows[0];
  const visible=ctx.expanded?rows:rows.slice(0,5);
  if(!visible.includes(active))visible[visible.length-1]=active;
  const list=visible.map(d=>`<button class="si-row" data-act="si-item" data-id="${e(d.id)}" aria-pressed="${active===d}" aria-controls="si-detail">
    <span>${photo(d.id)}${name(d.id)}</span><span>${n(d.saved)}</span><span>${n(d.saved-d.kept)}</span>
    <span>${pct(d.kept,d.saved)}<i><b style="width:${100*d.kept/d.saved}%"></b></i></span></button>`).join('');
  const {id,saved,kept,returned,matched,paid,amount}=active;
  const metric=(label:string,value:string,note:string)=>`<div><span>${label}</span><strong>${value}</strong><p>${note}</p></div>`;
  const switchTo=alternatives.find(a=>a.source===id);
  const takeaway=switchTo?`After ${n(switchTo.count)} of ${n(switchTo.removed)} removals, the next save was ${name(switchTo.target)}. Compare their descriptions and portion sizes.`
    :saved<30?'Wait for 30 selections before comparing patterns.':`${n(saved-kept)} of ${n(saved)} selections ended without this item. ${returned?n(returned)+' removed it and then kept it after adding it back.':''}`;
  const pos=preview?`<section class="si-pos" aria-label="Point of sale preview">
    <div><small>Simulated checks · MIZORA</small><button data-act="si-pos" aria-expanded="${ctx.showPOS}" aria-controls="si-receipts">POS only <span aria-hidden="true">${ctx.showPOS?'−':'+'}</span></button></div>
    <div id="si-receipts" ${ctx.showPOS?'':'hidden'}>
      <h3>Did it make the check?</h3>
      <div class="si-metrics">${metric('Paid with item',pct(paid,matched),n(paid)+' of '+n(matched)+' matched checks')}
        ${metric('Item sales',matched?e(money(amount/100)):'—','On these checks')}</div>
      <p>${n(matched)} of ${n(kept)} kept selections matched a paid check. ${n(kept-matched)} unmatched left out. This example assumes one portion at menu price per check, before tax and tips.</p>
      <p>Requires a compatible POS and reliable check matching. No live payments are connected.</p>
    </div></section>`:'';
  const checkNote=(text:string)=>preview&&ctx.showPOS?`<p class="si-receipt"><strong>POS only</strong>Simulated · ${text}</p>`:'';
  const changes=alternatives.slice(0,3).map(a=>`<article>
    <div class="si-pics">${photo(a.source)}${photo(a.target)}</div>
    <h3>${name(a.source)} → ${name(a.target)}</h3>
    <p>In ${n(a.count)} of ${n(a.removed)} removals, the next save was this alternative. Compare how you describe each dish before changing prices.</p>
    ${a.matched?checkNote(`${n(a.paid)} of ${n(a.matched)} matched checks included the replacement.`):''}
    <button class="secondary-btn" data-act="si-review" data-id="${e(a.source)}">Review dish</button></article>`);
  const combinations=organic.slice(0,3).map(c=>`<article>
    <div class="si-pics">${photo(c.source)}${photo(c.target)}</div>
    <h3>${name(c.source)} + ${name(c.target)}</h3>
    <p>${name(c.target)} was kept ${c.lift.toFixed(1)}× as often alongside ${name(c.source)}.</p>
    ${comparison('With',c.together,c.withSource)}${comparison('Without',c.other,c.withoutSource)}
    ${c.sourceChecks?checkNote(`${n(c.pairedChecks)} of ${n(c.sourceChecks)} checks with ${name(c.source)} also included ${name(c.target)}.`):''}
    <button class="secondary-btn" data-act="si-draft" data-id="${e(c.source)}" data-value="${e(c.target)}">${ctx.canDraft(c.source)?'Draft pairing':'Review pairings'}</button></article>`);
  const patterns=(cards:string[])=>cards.length?cards[0]+(cards.length>1?`<details><summary>More patterns (${cards.length-1})</summary>${cards.slice(1).join('')}</details>`:''):'';
  return `<section class="si" aria-label="Selection insights">
    <div class="si-layout">
     <section class="panel si-list">${header}
      <div class="si-tools"><span>${n(dishes.length)} menu item${dishes.length===1?'':'s'}</span>
      <select aria-label="Sort selections" data-analytics-control="si-sort"><option value="removed" ${ctx.sort==='removed'?'selected':''}>Most removed</option><option value="saved" ${ctx.sort==='saved'?'selected':''}>Most saved</option></select></div>
      <div class="si-row si-labels"><span>Dish or drink</span><span>Saved</span><span>Removed</span><span>Kept</span></div>
      ${list}
      ${rows.length>5?`<button class="si-more" data-act="si-more" aria-expanded="${ctx.expanded}">${ctx.expanded?'Show top five':'View all '+rows.length+' items'}</button>`:''}
      <p>Kept means it was still in the selection after 30 minutes of inactivity. Quantities count once.</p>
     </section>
     <aside class="panel si-detail" id="si-detail" tabindex="-1" aria-live="polite">
       <div class="si-hero">${photo(id)}<h3>${name(id)}</h3></div>
       <div class="si-copy"><div class="si-metrics">${metric('Kept',n(kept),'of '+n(saved)+' saved')}${metric('Removed',n(saved-kept),pct(saved-kept,saved)+' of saves')}</div><p>${takeaway}</p></div>
       ${pos}
     </aside>
    </div>
    <div class="si-patterns">
      <section class="panel"><small>Possible alternatives</small><h2>What replaced it?</h2>${patterns(changes)||'<p>No repeated switches in the same category yet.</p>'}</section>
      <section class="panel"><small>Pairing opportunities</small><h2>Chosen together</h2>${patterns(combinations)||'<p>No new combinations meet the comparison thresholds yet.</p>'}</section>
    </div>
    <details class="panel"><summary>How to read these patterns</summary>
     <p>We use complete save histories in this period for current items. A shared selection can include several diners. A dish added back and kept counts as kept. These choices do not establish an order or explain why someone changed their mind.</p>
     <p>Alternatives require 30 saves of the first item and at least five switches. The same device must remove it and next add a different item in the same category within five minutes. Only the replacement can remain.</p>
     <p>We compare selections with and without a dish. Both groups need 30 nonempty selections and five with the extra. Drinks, sides and desserts must appear at least 1.5× as often and 10 percentage points more often. Known recommendations are excluded. Review each idea before saving it.</p>
    </details>
  </section>`;
}

function comparison(label:string,count:number,total:number){
  return `<div class="si-compare"><span>${label}</span><i><b style="width:${100*count/total}%"></b></i>${n(count)} / ${n(total)} · ${pct(count,total)}</div>`;
}
