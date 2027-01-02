import {localDateKey, minimumQualifiedViews, quadrantActions} from './analytics.js';
import type {AnalyticsSummary, DishAnalytics, MenuRecord, Period} from './analytics.js';
import {guestFeedbackCategories, summarizeGuestFeedback} from './prototype.js';
import type {GuestFeedback} from './prototype.js';

export type AnalyticsViewOptions = {
  visibilityPanel?:string;
  club?:boolean; positionLabel?:(id:number)=>string; beachPanel?:string; servicePanel?:string; serviceLabel?:string;
  selectionPanel?:string; selectionLabel?:string;
  filterEnabled?:boolean; filterPanel?:string; pairPanel?:string; opportunityPanel?:string; showBrowserSource?:boolean; includesPreview?:boolean;
  connected?:boolean; shared?:boolean; presentation?:boolean; mizora?:boolean; engagement?:{views:number;qrEntries?:Record<string,number>}; insights?:string; summary: AnalyticsSummary; period: Period; source: 'local' | 'example' | 'empty'; categories: {id:string; name:string}[];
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
const sourceLabel = (options:AnalyticsViewOptions) => {
  if(options.connected&&options.club)return 'CALA LUMA Preview';
  if(options.connected&&options.mizora)return 'MIZORA Preview';
  return options.source==='example' ? 'Menu activity' : options.source==='empty'?'Empty preview':'Recorded activity';
};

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
    <div class="panel-top"><div><h2 id="gx-owner-feedback-title">Guest feedback</h2><p>Private guest responses · selected period</p></div><span class="ai-source">Guest responses</span></div>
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
  // Use whole, distinct tick labels even for a single open or an odd peak.
  const max=2*Math.ceil(Math.max(1,...s.daily.map(day=>day.value))/2);
  const points=s.daily.map((day,index)=>({x:42+index*520/Math.max(1,s.daily.length-1),y:166-day.value/max*136,...day}));
  const path=points.map(({x,y},index)=>(index?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join(' ');
  const labels=[0,Math.floor((points.length-1)/2),points.length-1];
  return `<section class="panel ai-traffic"><div class="panel-top"><div><h2>Menu traffic</h2><p>Menu opens · ${period.days} calendar days</p></div><span class="ai-source">${sourceLabel(options)}</span></div>
    <div class="ai-traffic-total"><strong>${number(s.menuViews)}</strong><span>opens · ${number(s.sessions)} menu visits</span></div>
    <svg class="ai-traffic-chart" viewBox="0 0 580 204" role="img" aria-label="${e(sourceLabel(options))} menu opens from ${period.start} to ${period.end}">
      ${[0,.5,1].map(t=>`<path d="M42 ${166-t*136}H562" class="ai-gridline"/><text x="32" y="${170-t*136}" text-anchor="end">${number(max*t)}</text>`).join('')}
      <path d="${path}L562 166H42Z" class="ai-chart-area"/><path d="${path}" class="ai-chart-line"/>
      ${points.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="3" class="ai-chart-dot"><title>${p.date}: ${p.value} menu opens</title></circle>`).join('')}
      ${labels.map(index=>`<text x="${points[index].x}" y="194" text-anchor="${index===0?'start':index===points.length-1?'end':'middle'}">${new Date(points[index].date+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})}</text>`).join('')}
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
  const titles={views:'Dish views',interactions:'Detail interactions',uniqueAdds:options.shared?'Unique selection adds':'Unique wishlist additions',addRate:options.shared?'Selection add rate':'Wishlist add rate'};
  const rows=[...s.dishes].filter(d=>(d[sort]??0)>0).sort((a,b)=>(b[sort]??0)-(a[sort]??0)||a.id.localeCompare(b.id)).slice(0,3);
  return `<section class="panel ai-popular"><div class="panel-top"><div><h2>Popular dishes</h2><p>${sourceLabel(options)} · discovery & engagement</p></div></div>
    <label class="ai-sort"><span>Sort by</span><select data-analytics-control="sort">${Object.entries(titles).map(([key,label])=>`<option value="${key}" ${sort===key?'selected':''}>${label}</option>`).join('')}</select></label>
    ${rows.length?rows.map((d,index)=>`<button class="ai-ranked-dish" data-act="engineering-dish" data-id="${e(d.id)}"><span>${index+1}</span>${photo(d,'overview',{alt:'',lazy:true})}<span><b>${e(d.name)}</b><small>${sort==='addRate'?rate(d.addRate):number(d[sort])} ${titles[sort].toLowerCase()}</small></span></button>`).join(''):'<div class="ai-empty"><p>No recorded activity for this measure.</p><small>Qualified views require at least one continuous second of visibility.</small></div>'}</section>`;
}

function markerPositions(dishes: DishAnalytics[], viewThreshold: number, rateThreshold: number) {
 const maxView=Math.max(viewThreshold*1.5,...dishes.map(d=>d.views)),maxRate=Math.min(1,Math.max(.15,rateThreshold*1.5,...dishes.map(d=>d.addRate??0)));
 const result:{x:number;y:number;id:string}[]=[];
 for(const highViews of [false,true])for(const highRate of [true,false]){
  const group=dishes.filter(d=>(d.views>=viewThreshold)===highViews&&((d.addRate??0)>=rateThreshold)===highRate);
  const columns=Math.max(1,Math.ceil(Math.sqrt(group.length*1.8))),rows=Math.max(1,Math.ceil(group.length/columns));
  const left=highViews?55:7,right=highViews?93:45,top=highRate?20:58,bottom=highRate?43:81;
  const slots=Array.from({length:columns*rows},(_,i)=>({x:columns===1?(left+right)/2:left+(i%columns)/(columns-1)*(right-left),y:rows===1?(top+bottom)/2:top+Math.floor(i/columns)/(rows-1)*(bottom-top)}));
  for(const dish of group){
   const xRatio=dish.views<=viewThreshold?dish.views/Math.max(1,viewThreshold)*.5:.5+(dish.views-viewThreshold)/Math.max(1,maxView-viewThreshold)*.5;
   const yRatio=(dish.addRate??0)<=rateThreshold?(rateThreshold?(dish.addRate??0)/rateThreshold*.5:.5):.5+((dish.addRate??0)-rateThreshold)/Math.max(.001,maxRate-rateThreshold)*.5;
   const x=6+xRatio*88,y=18+(1-yRatio)*64;
   const nearest=slots.reduce((best,p,i)=>Math.hypot((p.x-x)*1.8,p.y-y)<Math.hypot((slots[best]!.x-x)*1.8,slots[best]!.y-y)?i:best,0);
   const position=slots.splice(nearest,1)[0]!;result.push({...position,id:dish.id});
  }
 }
 return result;
}

function engineeringPanel(options: AnalyticsViewOptions) {
 const {summary:s,escape:e,photo,selected,icon}=options;
 const eligible=s.dishes.filter(d=>d.quadrant!=='Insufficient data');
 const positions=markerPositions(eligible,s.thresholds.views??1,s.thresholds.rate??0);
 const current=s.dishes.find(d=>d.id===selected);
 const quadrants=[
  {name:'Hidden Gems',style:'ai-gems',glyph:'spark',measure:'Fewer views · higher add rate',meaning:'Fewer visits reached these dishes. Those that did were more likely to save them.',action:'Feature one dish in Chef’s Pick, then compare views and saves.'},
  {name:'Stars',style:'ai-stars',glyph:'star',measure:'More views · higher add rate',meaning:'Guests see these dishes often and are more likely to select them.',action:'Keep them easy to discover and check that their imagery and details stay current.'},
  {name:'Quiet',style:'ai-quiet',glyph:'search',measure:'Fewer views · lower add rate',meaning:'Fewer visits reached these dishes and a smaller share saved them.',action:'Start by checking whether the dish is in the category guests would expect.'},
  {name:'Viewed, Not Added',style:'ai-viewed',glyph:'eye',measure:'More views · lower add rate',meaning:'Guests view these dishes more often, but a smaller share save them.',action:'Try a clearer photo or portion description. Change one thing at a time.'},
 ] as const;
 return `<section class="panel ai-engineering" id="menu-engineering" aria-labelledby="engineering-title">
 <header class="panel-top ai-engineering-heading"><div><span class="ai-engineering-eyebrow">Views and selections</span><h2 id="engineering-title">Menu Engineering</h2><p>Understand how dishes are discovered and saved.</p></div><div class="ai-engineering-controls"><span class="ai-source">${sourceLabel(options)}</span><label class="ai-category"><span>Compare within</span><select data-analytics-control="category">${options.categories.map(c=>`<option value="${e(c.id)}" ${options.category===c.id?'selected':''}>${e(c.name)}</option>`).join('')}</select></label></div></header>
 <div class="ai-engineering-layout"><div class="ai-chart-column">
 <div class="ai-axis-heading"><strong>${options.shared?'Selection':'Wishlist'} add rate</strong><span>How often guests select a dish after seeing it</span></div>
 <div class="ai-scatter-wrap"><div class="ai-y-scale" aria-hidden="true"><span>High</span><span>Median<br><b>${rate(s.thresholds.rate)}</b></span><span>Low</span></div>
 <div class="ai-scatter" role="group" aria-label="Qualified views and item-level ${options.shared?'selection':'wishlist'} add rate" aria-describedby="engineering-scale-note">
 ${quadrants.map(q=>`<div class="ai-quadrant ${q.style}"><b>${icon(q.glyph)}${q.name}</b><span>${q.measure}</span></div>`).join('')}
 ${eligible.map(d=>{const p=positions.find(p=>p.id===d.id)!;const label=d.name+' · '+d.views+' qualified views · '+rate(d.addRate)+(options.shared?' selection add rate':' wishlist add rate');return `<button class="ai-dish-marker ${d.id===selected?'is-selected':''}" style="left:${p.x}%;top:${p.y}%" data-act="engineering-dish" data-id="${e(d.id)}" data-tooltip-side="${p.x>70?'left':p.x<30?'right':'center'}" aria-label="${e(label)}" aria-pressed="${d.id===selected}"><span class="ai-marker-photo" aria-hidden="true">${photo(d,'overview',{alt:'',lazy:true})}</span><span class="ai-marker-tooltip" aria-hidden="true"><b>${e(d.name)}</b><span>${d.views} qualified views · ${rate(d.addRate)} add rate</span></span></button>`;}).join('')}
 ${!eligible.length?'<p class="ai-scatter-empty">Not enough qualified activity to compare dishes yet.<br>Every dish is available in the data list below.</p>':''}</div>
 <div class="ai-x-scale" aria-hidden="true"><span>Fewer views</span><span>Median ${s.thresholds.views===null?'—':number(s.thresholds.views)}</span><span>More views</span></div><p class="ai-x-axis">Qualified dish views ${icon('arrow')}</p></div>
 <dl class="ai-median-values"><div><dt>Median qualified views</dt><dd>${s.thresholds.views===null?'—':number(s.thresholds.views)}</dd></div><div><dt>Median item add rate</dt><dd>${rate(s.thresholds.rate)}</dd></div><div><dt>Eligible dishes</dt><dd>${number(s.thresholds.cohort)}</dd></div></dl>
 <details class="ai-scale-help" id="engineering-scale-note"><summary>How to read this chart</summary><p>Right means more visits saw the dish. Higher means a greater share of those visits saved it. For example, 8 saves after 40 views gives a 20% add rate.</p><p>The middle lines split the dishes by their median views and add rate. Ties count on the higher side. Photos are spaced for readability. Select one to see exact figures.</p><p>At least two dishes need ${minimumQualifiedViews} views each. A view counts once per visit when half the dish stays on screen for at least one second.</p></details></div>
 <aside class="ai-engineering-guide" aria-labelledby="engineering-guide-title"><div class="ai-guide-heading"><span>Read the signals</span><h3 id="engineering-guide-title">From insight to action</h3></div><div>${quadrants.map(q=>{const count=eligible.filter(d=>d.quadrant===q.name).length;return `<section class="ai-guide-item ${q.style}"><div><h4>${icon(q.glyph)}${q.name}</h4><span>${count} ${count===1?'dish':'dishes'}</span></div><p>${q.meaning}</p><small>${q.action}</small></section>`;}).join('')}</div></aside></div>
 <div class="ai-signal-note">${icon('heart')}<p><strong>A ${options.shared?'selection':'wishlist'} is one engagement signal.</strong> Guests may view or remember a dish without saving it. A lower add rate is not evidence of poor quality or low sales. These data do not measure revenue, margin or profit.</p></div>
 <p class="ai-footnote">${options.period.start} – ${options.period.end} · ${e(categoryName(options.category,options))} · ${sourceLabel(options)}</p>
    ${current?`<article class="ai-dish-insight" tabindex="-1" role="region" aria-label="${e(current.name)} analytics">${photo(current,'overview',{alt:''})}<div><h3>${e(current.name)}</h3><p>${e(categoryName(current.category,options))} · <b>${e(current.quadrant)}</b></p><dl><div><dt>Qualified views</dt><dd>${current.views}</dd></div><div><dt>Add sessions</dt><dd>${current.addSessions}</dd></div><div><dt>Add rate</dt><dd>${rate(current.addRate)}</dd></div></dl><p>${current.quadrant==='Insufficient data'?`Needs ${minimumQualifiedViews} qualified views and a cohort of at least two eligible dishes.`:`Views are ${current.views>=(s.thresholds.views??0)?'at or above':'below'} the cohort median. Add rate is ${(current.addRate??0)>=(s.thresholds.rate??0)?'at or above':'below'} the cohort median.`}</p><strong>${e(quadrantActions[current.quadrant])}</strong></div><button class="icon-close" data-act="engineering-close" aria-label="Close dish insight">${options.icon('close')}</button></article>`:''}
    <details class="ai-engineering-list" ${!eligible.length?'open':''}><summary>Dish data · ${s.dishes.length} dishes · ${s.dishes.length-eligible.length} with insufficient data</summary><div><table><thead><tr><th>Dish</th><th>Qualified views</th><th>Add sessions</th><th>Add rate</th><th>Placement</th></tr></thead><tbody>${s.dishes.map(d=>`<tr><td><button data-act="engineering-dish" data-id="${e(d.id)}">${e(d.name)}</button></td><td>${d.views}</td><td>${d.addSessions}</td><td>${rate(d.addRate)}</td><td>${e(d.quadrant)}</td></tr>`).join('')}</tbody></table></div></details>
  </section>`;
}

function tablesPanel(options: AnalyticsViewOptions) {
  const recorded = new Map(options.summary.tables.map(table=>[table.id,table]));
  const ids=[...new Set([...options.tables.map(t=>String(t.number)),...recorded.keys()])].sort((a,b)=>Number(a)-Number(b));
  return `<section class="panel ai-tables"><div class="panel-top"><div><h2>${options.club?'Sunbed & cabana activity':'Table activity'}</h2><p>${sourceLabel(options)} · selected period</p></div></div><div class="ai-table-grid">${ids.map(id=>{
    const table=recorded.get(id);
    return `<div class="${table?.opens?'has-activity':''}"><span>${options.positionLabel?options.escape(options.positionLabel(Number(id))):'Table '+id.padStart(2,'0')}</span><strong>${table?.opens??0}</strong><small>${table?.visits??0} visits · ${table?.sessions??0} sessions</small>${options.connected?`<small>${options.engagement?.qrEntries?.[id]??0} ${options.club?'QR':'table'} link opens</small>`:''}</div>`;
  }).join('')}</div><p class="ai-footnote">Menu opens and separate visits per ${options.club?'sunbed or cabana':'table'} during the selected period.</p></section>`;
}

export function renderAnalyticsView(options: AnalyticsViewOptions) {
  if(options.unavailable) return `<section class="panel ai-dashboard"><h2>Analytics unavailable</h2><p>Browser storage could not be read reliably. No activity totals can be shown.</p><button class="secondary-btn" data-act="analytics-retry">Try again</button><button class="secondary-btn" data-act="analytics-source" data-value="example">View illustrative example</button></section>`;
  const {summary:s,escape:e,icon,period} = options;
  const reports=[
    ['overview','chart','Overview',''],
    ['visibility','eye','Menu visibility',options.visibilityPanel],
    ['filters','search','Filters',options.filterPanel],
    ['pairings','dish','Pairings',options.pairPanel],
    ['selection','heart','Selections',options.selectionPanel],
    ...(options.club?[['beach','beach','Beach club',options.beachPanel] as const]:[]),
    ['service','clock','Service',options.servicePanel],
    ['opportunities','spark','Opportunities',options.opportunityPanel]
  ] as const;
  const active=reports.find(r=>r[3])??reports[0];
  const detailLabel=options.beachPanel&&(options.connected||options.source==='example')
    ?'CALA LUMA Preview · Simulated bookings and sales'
    :options.serviceLabel||options.selectionLabel||(options.club&&options.connected?'CALA LUMA Preview · Initial activity + new visits':options.club&&options.source==='example'?'CALA LUMA Preview · Illustrative activity':'');
  const metrics=[
    ['Menu opens',number(s.menuViews),'book',`${s.sessions} visits`],
    ['Dish details',number(s.interactions),'search','Opens and detail taps'],
    [options.shared?'Selection adds':'Wishlist additions',number(s.additions),'heart',`${s.increases} quantity increases · ${s.removals} removals`],
    [options.shared?'Selection rate':'Add-to-wishlist session rate',rate(s.sessionRate),'percent',`${s.addSessions} / ${s.sessions} visits with a selection`],
    options.shared?['Dish views',number(options.engagement?.views??s.dishes.reduce((n,d)=>n+d.views,0)),'eye','Once per dish per visit']:['Estimated wishlist value',options.value?options.money(options.value.value):'—','layers',options.value?`${options.value.units} units in current active selections`:'Only available for recorded visits'],
  ];
  return `<div class="ai-dashboard" data-analytics-source="${options.source}">
    <div class="ai-toolbar"><p>${detailLabel?e(detailLabel):options.includesPreview?'MIZORA Preview · Starting figures + new visits':options.connected&&options.mizora?'MIZORA Preview · Initial activity + new visits':options.source==='example'?(options.mizora?'MIZORA Preview':'Preview'):options.source==='empty'?'Empty preview · No activity shown':options.shared?'Recorded guest activity':'Recorded guest activity · on this device'}<span>${period.start} – ${period.end} · ${e(period.timeZone)}</span></p><div>
      ${(options.presentation&&!options.showBrowserSource)||options.connected?'':`<div class="ai-source-switch" role="group" aria-label="Analytics data source">${[['local','Recorded activity'],['example','Preview'],...(options.shared&&!options.mizora?[['empty','Empty preview']]:[])].map(([key,title])=>`<button data-act="analytics-source" data-value="${key}" aria-pressed="${options.source===key}">${title}</button>`).join('')}</div>`}
      <label><span class="visually-hidden">Analytics period</span><select data-analytics-control="days">${[7,14,30].map(days=>`<option value="${days}" ${days===period.days?'selected':''}>Last ${days} days</option>`).join('')}</select></label>
    </div></div>
    ${options.unavailable?'<p class="ai-storage-error" role="status">Browser analytics storage is unavailable. Values cannot be read reliably.</p>':''}
    ${options.filterEnabled?`<nav class="fi-nav" aria-label="Analytics reports">
      ${reports.map(([id,glyph,label])=>`<button data-act="analytics-page" data-value="${id}" aria-pressed="${id===active[0]}">${icon(glyph)}${label}</button>`).join('')}
      <label>Report<select data-analytics-control="report">${reports.map(([id,,label])=>`<option value="${id}" ${id===active[0]?'selected':''}>${label}</option>`).join('')}</select></label>
    </nav>`:''}
    ${active[3]||`<section class="ai-kpis panel" aria-label="${sourceLabel(options)} activity"><h2>${sourceLabel(options)}</h2><div>${metrics.map(([label,value,glyph,note])=>`<article>${icon(glyph)}<div><span>${label}</span><strong class="${label=== 'Estimated wishlist value'||label==='Selection on this device'?'money':''}">${options.unavailable?'—':value}</strong><small>${note}</small></div></article>`).join('')}</div></section>
    ${options.insights??''}
    ${options.presentation?(options.feedback.length?feedbackPanel(options):''):options.shared&&options.source!=='local'?'':feedbackPanel(options)}
    <div class="ai-top-grid">${trafficPanel(options)}${languagesPanel(options)}${popularPanel(options)}</div>
    ${engineeringPanel(options)}${tablesPanel(options)}
    <details class="ai-definitions"><summary>How these metrics are calculated</summary>
      <p>A dish counts as viewed when at least half of it is visible for one continuous second. Each visit counts once per dish. The dish add rate shows how often a visit with a view led to that dish being saved.</p>
      <p>The selection rate counts the share of menu visits where someone added a dish or increased its quantity. Removing a dish later does not undo that action.</p>
      <p>Menu Engineering compares dishes with at least 30 views. It needs at least two such dishes in the chosen category. The middle values for views and add rate divide the chart. Ties go on the higher side.</p>
      ${options.shared?'':'<p>Current wishlist value uses active table selections at current prices, regardless of the period.</p>'}
      ${options.legacy&&options.source==='local'?'<p>Activity recorded before detailed tracking is not included in these measures.</p>':''}</details>`}
  </div>`;
}
