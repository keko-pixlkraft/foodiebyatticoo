import type {FilterReport,FilterMetric} from './filter-intelligence.ts';
type Context={
  escape:(value:unknown)=>string; icon:(name:string)=>string; foodIcon:(name:string)=>string;
  category:(key:string)=>string; collection:(key:string)=>string;
  metric:FilterMetric; dimension:string; page:number;
};
const labels:Record<string,string>={glutenFree:'Gluten-free',lactoseFree:'Lactose-free',vegetarian:'Vegetarian',vegan:'Vegan',kosher:'Kosher',halal:'Halal'};
const number=(n:number)=>n.toLocaleString('en-US');
function budget(code:string,value:number){
  return '≤ '+new Intl.NumberFormat('en-US',{style:'currency',currency:code,maximumFractionDigits:0,minimumFractionDigits:0}).format(value);
}
function choice(dimension:string,key:string){
  if(dimension==='Budget')return budget(key.slice(0,3),Number(key.slice(4)));
  if(dimension==='Calories')return '< '+key+' kcal';
  if(dimension==='Spice')return ['Mild','Medium','Hot'][Number(key)];
  if(dimension==='Allergens')return 'Avoid '+key;
  return labels[key];
}
type Row=FilterReport['combinations'][number];
export function describeFilters({criteria:s}:Row,ctx:Pick<Context,'category'|'collection'>){
    const scope=[s.collection?ctx.collection(s.collection):'',s.category?ctx.category(s.category):'',s.special?'Special offer':''].filter(Boolean).join(' · ')||'Full menu';
    const name=[...s.preferences.map(k=>labels[k]),...s.exclude.map(k=>'Avoid '+k),
      s.price===null?'':budget(s.currency,s.price),s.calorie===null?'':'< '+s.calorie+' kcal',
      s.spice===null?'':choice('Spice',String(s.spice))].filter(Boolean).join(' + ');
    return {name,scope};
}
export function filterView(report:FilterReport,ctx:Context){
  const {escape:e,metric,dimension}=ctx;
  if(!report.visits)return `<section class="panel fi-empty">${ctx.icon('search')}<h2>No filters applied yet</h2><p>When a guest confirms a filter, the choices and number of matches will appear here. Try a longer period to see earlier activity.</p></section>`;
  const modes:[FilterMetric,string,string][]=[
    ['visits','Filtered visits','Used at least one filter'],
    ['empty','No results','Found nothing at least once'],
    ['limited','Limited choice','Found only 1 or 2 items'],
    ['beverages','Drinks only','No food matched in a menu with food']
  ];
  const byMetric=(a:Row,b:Row)=>b[metric]-a[metric]||b.empty-a.empty||b.visits-a.visits;
  const rows=report.combinations.filter(r=>r[metric]>0).sort(byMetric);
  const attention=[...report.combinations].sort((a,b)=>b.empty-a.empty||b.beverages-a.beverages||b.limited-a.limited)[0];
  const {name,scope}=describeFilters(attention,ctx);
  const problem=attention.empty?'empty':attention.beverages?'beverages':attention.limited?'limited':'visits';
  const finding={empty:'no items matched',beverages:'only drinks matched',limited:'just one or two items matched',visits:'guests used these filters'}[problem];
  const advice=problem==='visits'?'Check that your most requested options are easy to find.':
    attention.criteria.exclude.length||attention.criteria.preferences.length?'Check ingredient and dietary details before changing the menu.':
    problem==='beverages'?'Review food options within this range. Guests may also have been looking for drinks.':
    attention.criteria.price!==null?'Check prices and availability for this selection.':'Check availability and menu details for this combination.';
  const group=report.choices.filter(c=>dimension==='All'||c.dimension===dimension);
  const top=group[0]?.visits||1;
  const bars=group.map(g=>`<div>${ctx.foodIcon(g.dimension==='Budget'?'budget':g.dimension==='Spice'?'spice':g.dimension==='Calories'?'energy':g.value)}
    <div><span>${e(choice(g.dimension,g.value))}</span><i style="--w:${100*g.visits/top}%"></i></div><b>${number(g.visits)}</b></div>`);
  const size=6, pages=Math.max(1,Math.ceil(rows.length/size)), page=Math.max(0,Math.min(pages-1,ctx.page));
  const pct=report.empty/report.visits*100;
  const visits=(n:number)=>number(n)+(n===1?' visit':' visits');
  return `<section class="fi" aria-label="Filter intelligence">
    <article class="panel fi-intro">
      <div class="fi-lead"><div class="fi-dial" style="--gap:${pct}%"><strong>${Number(pct.toFixed(1))}%</strong></div>
        <div><small>Filter intelligence</small><h2>Visits with no results</h2>
        <p>In ${number(report.empty)} of ${visits(report.visits)} with filters, at least one search returned no results.</p></div></div>
      <div class="fi-focus"><small>${problem==='visits'?'Most requested':'Worth checking'} &nbsp; / &nbsp; ${e(scope)}</small>
        <h3>${e(name)}</h3><p>In ${visits(attention[problem])}, ${finding}. ${advice}</p>
        <button data-act="fi-review" data-value="${e(attention.criteria.category||'all')}">Review ${attention.criteria.category?e(ctx.category(attention.criteria.category)):'menu'}</button></div>
    </article>
    <div class="fi-metrics" role="group" aria-label="Show filter combinations by result">
      ${modes.map(([key,title,help])=>`<button data-act="fi-metric" data-value="${key}" aria-pressed="${metric===key}" aria-controls="fi-results">
        <span>${title}</span><strong>${number(report[key])}</strong><span>${help}</span></button>`).join('')}
    </div>
    <div class="fi-grid">
      <article class="panel fi-rank">
        <header><h3>Popular filters</h3><select aria-label="Filter group" data-analytics-control="fi-group">${['All','Preferences','Allergens','Budget','Calories','Spice'].map(d=>`<option value="${d}" ${d===dimension?'selected':''}>${d==='All'?'All groups':d}</option>`).join('')}</select></header>
        <p>Visits using each filter, alone or in combination.</p>
        <div class="fi-bars">${bars.slice(0,7).join('')||'<p>No visits used this filter group.</p>'}</div>
        ${bars.length>7?`<details><summary>${bars.length-7} more ${bars.length===8?'filter':'filters'}</summary><div class="fi-bars">${bars.slice(7).join('')}</div></details>`:''}
      </article>
      <article class="panel fi-results" id="fi-results" aria-live="polite">
        <header><h3>Filter combinations</h3><small>${modes.find(([k])=>k===metric)?.[1]}</small></header>
        <p>Each visit counts once per combination. Choose a result above to narrow the list.</p>
        <div class="fi-line fi-labels"><span>Filters & menu</span><span>Visits</span><span>${metric==='visits'?'No results':'All visits'}</span></div>
        ${rows.slice(page*size,(page+1)*size).map(r=>{
          const desc=describeFilters(r,ctx);
          return `<div class="fi-line"><div>${e(desc.name)}<span>${e(desc.scope)}</span></div><b>${number(r[metric])}</b><span>${number(metric==='visits'?r.empty:r.visits)}</span></div>`;
        }).join('')||'<p class="fi-none">No searches in this group for this period.</p>'}
        ${pages>1?`<footer><button data-act="fi-page" data-value="${page-1}" ${page?'':'disabled'}>Previous</button><span>${page+1} / ${pages}</span><button data-act="fi-page" data-value="${page+1}" ${page+1===pages?'disabled':''}>Next</button></footer>`:''}
      </article>
    </div>
    <p class="fi-method">Only confirmed searches count. The first result for each combination in a visit is kept. A visit can appear in more than one group. Results reflect the menu and prices at that time. A filter choice does not confirm a dietary need or a lost sale.</p>
  </section>`;
}
