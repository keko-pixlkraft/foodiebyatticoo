import {localDateKey, minimumQualifiedViews, quadrantActions} from './analytics.js';
import type {AnalyticsSummary, DishAnalytics, MenuRecord, Period} from './analytics.js';
import {guestFeedbackCategories, summarizeGuestFeedback} from './prototype.js';
import type {GuestFeedback} from './prototype.js';

export type AnalyticsViewOptions = {
  summary: AnalyticsSummary; period: Period; source: 'local' | 'example'; categories: {id:string; name:string}[];
  category: string; sort: 'views' | 'interactions' | 'uniqueAdds' | 'addRate'; selected: string | null;
  feedback: GuestFeedback[]; value: {value:number; units:number} | null; tables: {number:number; active:boolean}[];
  unavailable: boolean; legacy: boolean;
  escape: (value: unknown) => string; icon: (name: string) => string; money: (value:number) => string;
  photo: (dish: MenuRecord, ratio:string, options?: Record<string,unknown>) => string;
};
const number = (value: number) => new Intl.NumberFormat('en',{maximumFractionDigits:0}).format(value);
const rate = (value: number | null) => value === null ? '—' : new Intl.NumberFormat('en',{style:'percent',maximumFractionDigits:1}).format(value);
const topics = ['Service','Food','Waiting time','Bill','Other'];
const categoryName = (id:string, options:AnalyticsViewOptions) => options.categories.find(c=>c.id===id)?.name ?? id;
const sourceLabel = (options:AnalyticsViewOptions) => options.source==='example' ? 'Illustrative example' : 'This browser';

function feedbackPanel(options: AnalyticsViewOptions) {
  const {escape:e, icon, period} = options;
  // Private responses are always local and never synthesized for the Example data source.
  const records = options.feedback.filter(item => {
    if (!Number.isFinite(Date.parse(item.createdAt))) return false;
    const date = localDateKey(item.createdAt,period.timeZone);
    return date >= period.start && date <= period.end;
  }).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const summary = summarizeGuestFeedback(records);
  const recent = records.slice(0,3);
  return `<section class="panel ai-feedback gx-owner-feedback" aria-labelledby="gx-owner-feedback-title">
    <div class="panel-top"><div><h2 id="gx-owner-feedback-title">Guest feedback</h2><p>Private responses in this browser · selected period</p></div><span class="ai-source">Local responses</span></div>
    ${records.length ? `<div class="ai-feedback-grid">
      <div class="ai-feedback-totals"><div>${icon('user')}<span>Total responses<strong>${summary.total}</strong></span></div><div>${icon('star')}<span>Average rating<strong>${summary.average?.toFixed(1)} <small>/ 5</small></strong></span></div>
        <details class="ai-rating-distribution"><summary>Rating distribution</summary>${summary.distribution.map((count,index)=>`<div><span>${index+1} ★</span><meter min="0" max="${summary.total}" value="${count}" aria-label="${index+1} star responses"></meter><b>${count}</b></div>`).join('')}</details>
      </div>
      <section class="ai-feedback-topics"><h3>Feedback topics</h3><div>${guestFeedbackCategories.map((key,index)=>{
        const count=summary.categories.find(([category])=>category===key)?.[1] ?? 0;
        return `<div>${icon(['dish','dish','clock','layers','more'][index])}<span>${topics[index]}</span><b>${count}</b></div>`;
      }).join('')}</div><small>Responses selecting each topic</small></section>
      <section class="ai-feedback-recent"><h3>Recent private feedback</h3>${recent.map(record=>`<article><div><strong>${record.rating} ★</strong><time datetime="${e(record.createdAt)}">${e(new Date(record.createdAt).toLocaleString('en-GB',{timeZone:period.timeZone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}${record.table?' · Table '+String(record.table).padStart(2,'0'):''}</time></div><p>${e(record.message || 'Rating shared without a message.')}</p><label><span class="visually-hidden">Review status</span><select data-feedback-status="${e(record.id)}" aria-label="Review status for ${e(record.id)}">${[['new','New'],['review','In review'],['resolved','Resolved']].map(([key,label])=>`<option value="${key}" ${record.status===key?'selected':''}>${label}</option>`).join('')}</select></label></article>`).join('')}</section>
    </div><details class="ai-all-feedback"><summary>All ${records.length} responses</summary>${records.map(record=>`<article><strong>${record.rating} / 5</strong><label><span class="visually-hidden">Review status</span><select data-feedback-status="${e(record.id)}" aria-label="Review status for ${e(record.id)}">${[['new','New'],['review','In review'],['resolved','Resolved']].map(([key,label])=>`<option value="${key}" ${record.status===key?'selected':''}>${label}</option>`).join('')}</select></label><p>${e(record.message || 'No message supplied')}</p><time>${e(record.createdAt)}</time></article>`).join('')}</details>` : `<div class="ai-feedback-empty">${icon('star')}<div><h3>No private feedback yet</h3><p>Responses saved through Your experience appear here for the selected period.</p></div></div>`}
    <p class="gx-feedback-status-error" role="alert" hidden>Could not save the review status.</p>
  </section>`;
}

function trafficPanel(options: AnalyticsViewOptions) {
  const {summary:s,escape:e,period} = options;
  const max=Math.max(1,...s.daily.map(day=>day.value));
  const points=s.daily.map((day,index)=>({x:42+index*520/Math.max(1,s.daily.length-1),y:166-day.value/max*136,...day}));
  const path=points.map(({x,y},index)=>(index?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join(' ');
  const labels=[0,Math.floor((points.length-1)/2),points.length-1];
  return `<section class="panel ai-traffic"><div class="panel-top"><div><h2>Menu traffic</h2><p>Menu opens · ${period.days} calendar days</p></div><span class="ai-source">${sourceLabel(options)}</span></div>
    <div class="ai-traffic-total"><strong>${number(s.menuViews)}</strong><span>opens · ${number(s.sessions)} unique sessions</span></div>
    <svg class="ai-traffic-chart" viewBox="0 0 580 204" role="img" aria-label="${e(sourceLabel(options))} menu opens from ${period.start} to ${period.end}">
      ${[0,.5,1].map(t=>`<path d="M42 ${166-t*136}H562" class="ai-gridline"/><text x="32" y="${170-t*136}" text-anchor="end">${number(max*t)}</text>`).join('')}
      <path d="${path}L562 166H42Z" class="ai-chart-area"/><path d="${path}" class="ai-chart-line"/>
      ${points.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="3" class="ai-chart-dot"><title>${p.date}: ${p.value} menu opens</title></circle>`).join('')}
      ${labels.map(index=>`<text x="${points[index].x}" y="194" text-anchor="${index===0?'start':index===points.length-1?'end':'middle'}">${e(points[index].date.slice(5))}</text>`).join('')}
    </svg><details class="ai-traffic-values"><summary>Daily values · ${e(period.timeZone)}</summary><table><thead><tr><th>Date</th><th>Menu opens</th></tr></thead><tbody>${s.daily.map(day=>`<tr><td>${day.date}</td><td>${day.value}</td></tr>`).join('')}</tbody></table></details>
  </section>`;
}

function languagesPanel(options: AnalyticsViewOptions) {
  const {summary:s} = options;
  const localeInfo = {en:['us','English'],de:['de','Deutsch'],es:['es','Español'],ru:['ru','Русский'],fr:['fr','Français'],'pt-BR':['br','Português (Brasil)']};
  return `<section class="panel ai-languages"><div class="panel-top"><div><h2>Languages</h2><p>Language at each menu open</p></div></div>${s.languages.map(({language,count})=>`<div class="ai-language"><div><img src="assets/flags/${localeInfo[language][0]}.svg" alt="" width="24" height="18"><span>${localeInfo[language][1]}</span><b>${s.menuViews?rate(count/s.menuViews):'—'}</b></div><div class="ai-track"><i style="width:${s.menuViews?count/s.menuViews*100:0}%"></i></div><small>${count} menu opens</small></div>`).join('')}<p class="ai-footnote">${sourceLabel(options)} · ${s.menuViews} opens</p></section>`;
}

function popularPanel(options: AnalyticsViewOptions) {
  const {summary:s,sort,escape:e,photo} = options;
  const titles={views:'Qualified views',interactions:'Detail interactions',uniqueAdds:'Unique wishlist additions',addRate:'Wishlist add rate'};
  const rows=[...s.dishes].filter(d=>(d[sort]??0)>0).sort((a,b)=>(b[sort]??0)-(a[sort]??0)||a.id.localeCompare(b.id)).slice(0,3);
  return `<section class="panel ai-popular"><div class="panel-top"><div><h2>Popular dishes</h2><p>${sourceLabel(options)} · discovery & engagement</p></div></div>
    <label class="ai-sort"><span>Sort by</span><select data-analytics-control="sort">${Object.entries(titles).map(([key,label])=>`<option value="${key}" ${sort===key?'selected':''}>${label}</option>`).join('')}</select></label>
    ${rows.length?rows.map((d,index)=>`<button class="ai-ranked-dish" data-act="engineering-dish" data-id="${e(d.id)}"><span>${index+1}</span>${photo(d,'overview',{alt:'',lazy:true})}<span><b>${e(d.name)}</b><small>${sort==='addRate'?rate(d.addRate):number(d[sort])} ${titles[sort].toLowerCase()}</small></span></button>`).join(''):'<div class="ai-empty"><p>No recorded activity for this measure.</p><small>Qualified views require at least one continuous second of visibility.</small></div>'}</section>`;
}

function markerPositions(dishes: DishAnalytics[], viewThreshold: number, rateThreshold: number) {
  const maxView=Math.max(viewThreshold*1.5,...dishes.map(d=>d.views)), maxRate=Math.min(1,Math.max(.15,rateThreshold*1.5,...dishes.map(d=>d.addRate??0)));
  const slots:{x:number;y:number;id:string}[]=[];
  for (const dish of dishes) {
    // Piecewise scales keep the category medians at the visual center of the plot.
    const xRatio=dish.views<=viewThreshold ? dish.views/viewThreshold*.5 : .5+(dish.views-viewThreshold)/Math.max(1,maxView-viewThreshold)*.5;
    const yRatio=(dish.addRate??0)<=rateThreshold ? (rateThreshold?(dish.addRate??0)/rateThreshold*.5:.5) : .5+((dish.addRate??0)-rateThreshold)/Math.max(.001,maxRate-rateThreshold)*.5;
    const x=7+xRatio*86, y=24+(1-yRatio)*48;
    let placed={x,y,id:dish.id};
    // Separate overlapping thumbs within their analytical quadrant, with true values in the detail panel.
    const bounds={left:dish.views>=viewThreshold?53:5,right:dish.views>=viewThreshold?95:47,
      top:(dish.addRate??0)>=rateThreshold?24:56,bottom:(dish.addRate??0)>=rateThreshold?43:72};
    placed.x=Math.max(bounds.left,Math.min(bounds.right,placed.x));
    placed.y=Math.max(bounds.top,Math.min(bounds.bottom,placed.y));
    for(let attempt=0;attempt<24;attempt++){
      if(slots.every(p=>Math.hypot((p.x-placed.x)*1.8,p.y-placed.y)>15))break;
      const angle=attempt*2.4, radius=3+attempt*.65;
      placed={id:dish.id,x:Math.max(bounds.left,Math.min(bounds.right,x+Math.cos(angle)*radius)),y:Math.max(bounds.top,Math.min(bounds.bottom,y+Math.sin(angle)*radius))};
    }
    slots.push(placed);
  }
  return slots;
}

function engineeringPanel(options: AnalyticsViewOptions) {
  const {summary:s,escape:e,photo,selected} = options;
  const eligible=s.dishes.filter(d=>d.quadrant!=='Insufficient data');
  const positions=markerPositions(eligible,s.thresholds.views??1,s.thresholds.rate??0);
  const current=s.dishes.find(d=>d.id===selected);
  const description=s.thresholds.cohort>=2?'The center lines are category medians. Dishes at or above a median belong to its high side.':`At least ${minimumQualifiedViews} unique qualified views per dish and 2 eligible dishes are needed before comparison.`;
  const quadrants=[['Hidden Gems','Improve visibility','ai-gems'],['Stars','Maintain visibility','ai-stars'],['Quiet','Investigate performance','ai-quiet'],['Viewed, Not Added','Review presentation','ai-viewed']] as const;
  return `<section class="panel ai-engineering" id="menu-engineering"><div class="panel-top"><div><h2>Menu engineering</h2><p>Menu discovery and wishlist engagement</p></div><label class="ai-category"><span>Category</span><select data-analytics-control="category">${options.categories.map(c=>`<option value="${e(c.id)}" ${options.category===c.id?'selected':''}>${e(c.name)}</option>`).join('')}</select></label><span class="ai-source">${sourceLabel(options)}</span></div>
    <div class="ai-engineering-layout"><div class="ai-chart-column"><p class="ai-axis-heading">Wishlist add rate</p>
    <div class="ai-scatter-wrap"><div class="ai-y-scale" aria-hidden="true"><span>High</span><span>Low</span></div>
      <div class="ai-scatter" role="group" aria-label="Menu engineering quadrants" aria-describedby="engineering-scale-note">
        <div class="ai-quadrant ai-gems"><b>Hidden Gems</b><span>Improve visibility</span></div><div class="ai-quadrant ai-stars"><b>Stars</b><span>Maintain visibility</span></div>
        <div class="ai-quadrant ai-quiet"><b>Quiet</b><span>Investigate performance</span></div><div class="ai-quadrant ai-viewed"><b>Viewed, Not Added</b><span>Review presentation</span></div>
        ${eligible.map(d=>{const pos=positions.find(p=>p.id===d.id)!;return `<button class="ai-dish-marker ${d.id===selected?'is-selected':''}" style="left:${pos.x}%;top:${pos.y}%" data-act="engineering-dish" data-id="${e(d.id)}" aria-label="${e(d.name)} · ${e(d.quadrant)} · ${d.views} views · ${rate(d.addRate)} add rate" aria-pressed="${d.id===selected}">${photo(d,'overview',{alt:'',lazy:true})}</button>`;}).join('')}
        ${!eligible.length?'<p class="ai-scatter-empty">No eligible dishes in this period.<br>Every dish remains available in the list below.</p>':''}
      </div><div class="ai-x-axis"><small>Low</small><span>Qualified dish views</span><small>High</small></div>
    </div>
    <dl class="ai-median-values"><div><dt>Median qualified views</dt><dd>${s.thresholds.views===null?'—':number(s.thresholds.views)}</dd></div><div><dt>Median add rate</dt><dd>${rate(s.thresholds.rate)}</dd></div><div><dt>Eligible dishes</dt><dd>${number(s.thresholds.cohort)}</dd></div></dl>
    <p class="ai-thresholds" id="engineering-scale-note">${e(description)}</p></div>
    <aside class="ai-engineering-guide" aria-label="Menu engineering actions"><h3>From insight to action</h3><p>Compare discovery with the decision to save a dish.</p><div>${quadrants.map(([name,action])=>{const count=eligible.filter(d=>d.quadrant===name).length;return `<section class="ai-guide-item"><div><h4>${name}</h4><span>${count} ${count===1?'dish':'dishes'}</span></div><p>${action}</p></section>`;}).join('')}</div><small>Click a dish marker for its actual values and recommended next step.</small></aside></div>
    <p class="ai-footnote">${options.period.start} – ${options.period.end} · ${e(categoryName(options.category,options))}${eligible.length?' · Markers may shift slightly to reduce overlap.':''}</p>
    ${current?`<article class="ai-dish-insight" tabindex="-1" role="region" aria-label="${e(current.name)} analytics">${photo(current,'overview',{alt:''})}<div><h3>${e(current.name)}</h3><p>${e(categoryName(current.category,options))} · <b>${e(current.quadrant)}</b></p><dl><div><dt>Qualified views</dt><dd>${current.views}</dd></div><div><dt>Add sessions</dt><dd>${current.addSessions}</dd></div><div><dt>Add rate</dt><dd>${rate(current.addRate)}</dd></div></dl><p>${current.quadrant==='Insufficient data'?`Needs ${minimumQualifiedViews} qualified views and a cohort of at least two eligible dishes.`:`Views are ${current.views>=(s.thresholds.views??0)?'at or above':'below'} the cohort median. Add rate is ${(current.addRate??0)>=(s.thresholds.rate??0)?'at or above':'below'} the cohort median.`}</p><strong>${e(quadrantActions[current.quadrant])}</strong></div><button class="icon-close" data-act="engineering-close" aria-label="Close dish insight">${options.icon('close')}</button></article>`:''}
    <details class="ai-engineering-list" ${!eligible.length?'open':''}><summary>Dish data · ${s.dishes.length} dishes · ${s.dishes.length-eligible.length} with insufficient data</summary><div><table><thead><tr><th>Dish</th><th>Qualified views</th><th>Add sessions</th><th>Add rate</th><th>Placement</th></tr></thead><tbody>${s.dishes.map(d=>`<tr><td><button data-act="engineering-dish" data-id="${e(d.id)}">${e(d.name)}</button></td><td>${d.views}</td><td>${d.addSessions}</td><td>${rate(d.addRate)}</td><td>${e(d.quadrant)}</td></tr>`).join('')}</tbody></table></div></details>
  </section>`;
}

function tablesPanel(options: AnalyticsViewOptions) {
  const recorded = new Map(options.summary.tables.map(table=>[table.id,table]));
  const ids=[...new Set([...options.tables.map(t=>String(t.number)),...recorded.keys()])].sort((a,b)=>Number(a)-Number(b));
  return `<section class="panel ai-tables"><div class="panel-top"><div><h2>Table activity</h2><p>${sourceLabel(options)} · selected period</p></div></div><div class="ai-table-grid">${ids.map(id=>{
    const table=recorded.get(id);
    return `<div class="${table?.opens?'has-activity':''}"><span>Table ${id.padStart(2,'0')}</span><strong>${table?.opens??0}</strong><small>${table?.visits??0} visits · ${table?.sessions??0} sessions</small></div>`;
  }).join('')}</div><p class="ai-footnote">Menu opens per table. Visit IDs distinguish consecutive parties in this browser.</p></section>`;
}

export function renderAnalyticsView(options: AnalyticsViewOptions) {
  if(options.unavailable) return `<section class="panel ai-dashboard"><h2>Analytics unavailable</h2><p>Browser storage could not be read reliably. No activity totals can be shown.</p><button class="secondary-btn" data-act="analytics-retry">Try again</button><button class="secondary-btn" data-act="analytics-source" data-value="example">View illustrative example</button></section>`;
  const {summary:s,escape:e,icon,period} = options;
  const metrics=[
    ['Menu views',number(s.menuViews),'eye',`${s.sessions} unique guest sessions`],
    ['Dish interactions',number(s.interactions),'spark','Explicit dish opens and details'],
    ['Wishlist additions',number(s.additions),'heart',`${s.increases} quantity increases · ${s.removals} removals`],
    ['Add-to-wishlist session rate',rate(s.sessionRate),'percent',`${s.addSessions} / ${s.sessions} menu-open sessions`],
    ['Estimated wishlist value',options.value?options.money(options.value.value):'—','layers',options.value?`${options.value.units} units in current active selections`:'Current selections unavailable for examples'],
  ];
  return `<div class="ai-dashboard" data-analytics-source="${options.source}">
    <div class="ai-toolbar"><p>${options.source==='example'?'Illustrative examples · deterministic sample events':'Local data · activity recorded in this browser'}<span>${period.start} – ${period.end} · ${e(period.timeZone)}</span></p><div>
      <div class="ai-source-switch" role="group" aria-label="Analytics data source">${[['local','Local data'],['example','Example']].map(([key,title])=>`<button data-act="analytics-source" data-value="${key}" aria-pressed="${options.source===key}">${title}</button>`).join('')}</div>
      <label><span class="visually-hidden">Analytics period</span><select data-analytics-control="days">${[7,14,30].map(days=>`<option value="${days}" ${days===period.days?'selected':''}>Last ${days} days</option>`).join('')}</select></label>
    </div></div>
    ${options.unavailable?'<p class="ai-storage-error" role="status">Browser analytics storage is unavailable. Values cannot be read reliably.</p>':''}
    <section class="ai-kpis panel" aria-label="${sourceLabel(options)} activity"><h2>${options.source==='example'?'Example activity':'Local activity'}</h2><div>${metrics.map(([label,value,glyph,note])=>`<article>${icon(glyph)}<div><span>${label}</span><strong class="${label=== 'Estimated wishlist value'?'money':''}">${options.unavailable?'—':value}</strong><small>${note}</small></div></article>`).join('')}</div></section>
    ${feedbackPanel(options)}
    <div class="ai-top-grid">${trafficPanel(options)}${languagesPanel(options)}${popularPanel(options)}</div>
    ${engineeringPanel(options)}${tablesPanel(options)}
    <details class="ai-definitions"><summary>How these metrics are calculated</summary><p>Qualified views require 50% visibility for one continuous second and count once per guest session and dish. Dish add rate counts unique sessions adding a dish after a qualified impression in the same selected period, divided by its qualified-view sessions.</p><p>The overall session rate counts sessions with a menu open and an addition or quantity increase during this period, divided by all sessions with a menu open. Removals do not erase historical engagement. Current wishlist value uses active table selections at current menu prices across all tables, independently of the selected historical period.</p><p>Classification uses medians of eligible dishes in the selected category. At least 30 qualified-view sessions per dish and two eligible dishes are required. Values equal to a median are placed on its high side. There is no fallback to another category.</p>${options.legacy?'<p>Earlier browser counters are retained in the original workspace. They lack the session and time attribution required for these metrics and are excluded here.</p>':''}</details>
  </div>`;
}
