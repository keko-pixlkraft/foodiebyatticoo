import type {VisibilityReport} from './menu-visibility.ts';

type Options={
  escape:(value:string)=>string; name:(id:string)=>string; category:(id:string)=>string;
  glyph:(id:string)=>string; photo:(id:string)=>string; canFeature:(id:string)=>boolean;
  categoryId:string; sort:string; minimumViews:number;
};

const num=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:1});
const ratio=(a:number,b:number)=>b?a/b:0;
const pct=(a:number,b:number)=>b?num(100*a/b)+'%':'—';
const width=(a:number,b:number)=>100*ratio(a,b)+'%';

export function menuVisibilityView(data:VisibilityReport,ctx:Options){
  const {escape:e,photo,glyph}=ctx;
  const {categories,visits,totalVisits,views,categoryViews,itemCount,audience}=data;
  const category=(id:string)=>e(ctx.category(id)),name=(id:string)=>e(ctx.name(id));
  const options=categories.map(c=>`<option value="${e(c.id)}" ${audience===c.id?'selected':''}>Saw ${category(c.id)}</option>`).join('');
  const header=`<header class="mv-title"><div><h2>How much of the menu gets seen?</h2>
    <p>${audience==='all'?'See which categories appear on screen and how often guests save what they see.':
     `${num(visits)} of ${num(totalVisits)} visits saw ${category(audience)}. Compare what else appeared during those visits.`}</p></div>
    <label>Visits to include<select data-analytics-control="mv-audience"><option value="all">All menu visits</option>${options}</select></label></header>`;
  if(!visits||!itemCount){
    const reason=!itemCount?'Publish an item to start measuring visibility.':!totalVisits?
      'No menu visits in this period. Try a longer date range or check again after guests open the menu.':
      `No visits saw ${category(audience)} in this period. Choose all menu visits or another category.`;
    return `<section class="mv"><div class="panel">${header}<p class="mv-empty" role="status">${reason}</p></div></section>`;
  }

  const order=ctx.sort==='least'?1:-1;
  const ranked=categories.filter(c=>c.id!==audience).sort((a,b)=>order*(a.viewed-b.viewed)||ctx.category(a.id).localeCompare(ctx.category(b.id)));
  const focus=ranked.find(c=>c.id===ctx.categoryId)??ranked[0];
  const tiles=`<div class="mv-stats">
    <div><span>Menu visits</span><strong>${num(visits)}</strong><small>${audience==='all'?num(data.noViews)+' with no item view':'With a view of '+category(audience)}</small></div>
    <div><span>Items seen per visit</span><strong>${num(views/visits)} <em>of ${itemCount}</em></strong>
    <small>${pct(views,visits*itemCount)} of the published menu on average</small></div>
    <div><span>Categories per visit</span><strong>${num(categoryViews/visits)} <em>of ${categories.length}</em></strong>
    <small>At least one item visible in each</small></div></div>`;
  const summary=`<section class="panel mv-summary">${header}${tiles}</section>`;
  if(!focus)return `<section class="mv">${summary}<p>Choose all menu visits to see the only published category.</p></section>`;
  const rows=ranked.map(c=>`<button class="mv-row" data-act="mv-category" data-id="${e(c.id)}" aria-pressed="${focus===c}" aria-controls="mv-focus">
    <span>${glyph(c.id)}${category(c.id)}</span>
    <i aria-hidden="true"><b style="width:${width(c.viewed,visits)}"></b><b style="width:${width(c.saved,visits)}"></b></i>
    <span>${pct(c.viewed,visits)}</span><span>${pct(c.saved,visits)}</span></button>`).join('');
  const chart=`<section class="panel mv-rank"><header><h3>${audience==='all'?'Reach by category':'Also seen on the same visit'}</h3>
     <select data-analytics-control="mv-sort" aria-label="Order categories by visibility">
     <option value="most">Most seen first</option><option value="least" ${order===1?'selected':''}>Least seen first</option></select></header>
     <p>Bar length shows the share of ${num(visits)} ${visits===1?'visit':'visits'} that saw an item. The green part shows how many also saved it.</p>
     <div class="mv-row mv-head"><span>Category</span><span aria-hidden="true">0<span>50</span>100%</span>
       <span>Seen</span><span>Saved</span></div>${rows}</section>`;
  const title=category(focus.id);
  const otherVisits=totalVisits-visits;
  const compare=audience!=='all'&&otherVisits?`<div class="mv-compare">
    <strong>${title} visibility</strong>
    <div><span>Saw ${category(audience)}</span><i><b style="width:${width(focus.viewed,visits)}"></b></i>
      <span>${num(focus.viewed)}/${num(visits)} · ${pct(focus.viewed,visits)}</span></div>
    <div><span>Other visits</span><i><b style="width:${width(focus.otherViews,otherVisits)}"></b></i>
      <span>${num(focus.otherViews)}/${num(otherVisits)} · ${pct(focus.otherViews,otherVisits)}</span></div>
    ${Math.min(visits,otherVisits)<ctx.minimumViews?'<p>One group is small. Try a longer period before making a change.</p>':''}</div>`:'';
  const items=focus.items.map(d=>`<div class="mv-item"><div>${photo(d.id)}<span>${name(d.id)}</span></div>
    <span>${num(d.viewed)}</span><span>${num(d.saved)}</span><span>${pct(d.saved,d.viewed)}</span></div>`).join('');
  const candidate=focus.items.filter(d=>d.viewed>=ctx.minimumViews&&d.saved>=5&&ctx.canFeature(d.id))
    .sort((a,b)=>b.saved/b.viewed-a.saved/a.viewed)[0];
  const relevant=audience==='all'?'':` with ${category(audience)}`;
  const action=candidate&&focus.viewed<visits&&(audience==='all'||otherVisits>=ctx.minimumViews)?
    `<strong>Try a featured placement</strong><p>${num(candidate.saved)} of ${num(candidate.viewed)} visits that saw ${name(candidate.id)} saved it. Feature it for one service, then compare its reach and save rate.</p>
     <button class="secondary-btn" data-act="op-feature" data-id="${e(candidate.id)}">Draft Chef’s Pick</button>`:
    `<strong>${focus.viewed<ctx.minimumViews?'Check availability first':'Review the category'}</strong>
     <p>${focus.viewed<ctx.minimumViews?'There are too few views to recommend a placement. Check the service hours and which items are available.':'Check the item descriptions and availability before changing the menu. Compare the results over the same weekdays.'}</p>
     <button class="secondary-btn" data-act="fi-review" data-value="${e(focus.id)}">Review ${title}</button>`;
  const detail=`<aside class="panel mv-focus" id="mv-focus" tabindex="-1" aria-live="polite">
    <div class="mv-image">${photo(focus.items[0].id)}
     <div><small>${focus.items.length} published ${focus.items.length===1?'item':'items'}</small><h3>${title}</h3></div></div>
    <div class="mv-body"><div class="mv-numbers">
     <div><span>Saw an item</span><strong>${num(focus.viewed)} <em>/ ${num(visits)}</em></strong></div>
     <div><span>Saved after seeing</span><strong>${focus.viewed?`${num(focus.saved)} <em>/ ${num(focus.viewed)}</em>`:'—'}</strong></div></div>
     <p>${num(visits-focus.viewed)} of ${num(visits)} visits${relevant} had no recorded view of ${title}.${focus.viewed?` Of those that saw it, ${pct(focus.saved,focus.viewed)} saved an item they saw.`:''}</p>
     ${compare}
     <div class="mv-item mv-label"><span>Menu item</span><span>Seen</span><span>Saved</span><span>Save rate</span></div>
     ${items}<div class="mv-action">${action}</div>
     <button class="mv-back" data-act="mv-back">Back to categories</button></div>
   </aside>`;
  return `<section class="mv" aria-label="Menu visibility">${summary}
   <div class="mv-layout">${chart}${detail}</div>
   <details class="panel"><summary>How to read menu visibility</summary>
    <p>Each visit that opened the menu during this period counts once, including visits without an item view. A view requires at least half the item on screen for one continuous second. It cannot tell us where someone looked.</p>
    <p>Each item and category counts once per visit. A save is an addition or quantity increase after viewing the same item. The chart uses all included visits. Each item’s save rate uses only visits that saw it. A dash means no views.</p>
    <p>We use today’s published items and categories. Filters, menu changes and service hours may limit what was available. Seeing two categories on one visit tells us nothing about the order they appeared in. A save is a sign of interest, not a confirmed sale.</p>
   </details></section>`;
}
