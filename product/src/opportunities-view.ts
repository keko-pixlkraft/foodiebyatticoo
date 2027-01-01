import type {MenuOpportunities} from './analytics.ts';
import type {FilterReport} from './filter-intelligence.ts';

type Context = {
  selection?:{source:string;target:string;lift:number;count:number;total:number};
  escape:(value:unknown)=>string; icon:(key:string)=>string; photo:(id:string)=>string;
  name:(id:string)=>string; category:(id:string)=>string;
  describe:(row:FilterReport['combinations'][number])=>{name:string;scope:string};
  days:number; preview:boolean; minimumViews:number; showChanges?:boolean;
};
const number=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:1});
const rate=(n:number)=>number(n*100)+'%';

export function opportunitiesView({feature,pairing,gap}:MenuOpportunities, ctx:Context){
  const {escape:e,icon,photo,name}=ctx;
  const rows:string[]=[];
  function bar(label:string,ratio:number,other=false){
    return `<div class="op-bar${other?' op-ref':''}"><span>${e(label)}</span><b>${rate(ratio)}</b>
      <i aria-hidden="true"><i style="width:${Math.min(100,ratio*100)}%"></i></i></div>`;
  }
  function entry(topic:string,title:string,visual:string,why:string,next:string,evidence:string,button:string){
    rows.push(`<article class="op-line">
      <div class="op-visual" aria-hidden="true">${visual}</div>
      <div class="op-copy"><small>${topic}</small><h3>${e(title)}</h3><p>${e(why)}</p></div>
      <div class="op-evidence">${evidence}</div>
      <div class="op-action"><p>${e(next)}</p>${button}</div>
    </article>`);
  }
  if(feature){
    const {dish:d,views,rate:median}=feature;
    const category=ctx.category(d.category);
    entry('Menu placement',name(d.id),photo(d.id),
      `${number(d.addSessions)} of ${number(d.views)} visits saved it after seeing it. It gets fewer views than the median for other dishes in this category (${number(views)}), but a higher share of saves.`,
      'Try a more visible spot for one service. Compare views and saves afterward.',
      bar('Saved after viewing',d.addRate!)+bar(category+' peers',median,true),
      `<button class="secondary-btn" data-act="op-feature" data-id="${e(d.id)}">${icon('star')}Draft Chef’s Pick</button>`);
  }
  if(pairing){
    const {item,peer}=pairing;
    entry('Pairing review',name(item.source),photo(item.source)+photo(item.target),
      `Of ${number(item.seen)} visits shown ${name(item.target)}, ${number(item.opened)} opened it and ${number(item.added)} saved it. For ${name(peer.target)}, ${number(peer.added)} of ${number(peer.opened)} opens led to a save.`,
      'Try a different alternative in the same position. Compare saves per open next week.',
      '<small>Saves per open</small>'+bar(name(item.target),item.added/item.opened)+bar(name(peer.target),peer.added/peer.opened,true),
      `<button class="secondary-btn" data-act="pair-report-edit" data-id="${e(item.source)}">${icon('dish')}Edit pairings</button>`);
  }
  if(gap){
    const {row,metric}=gap, desc=ctx.describe(row);
    const label={empty:'No results',beverages:'Only drinks',limited:'One or two matches'}[metric];
    const finding={empty:'nothing matched',beverages:'only drinks matched',limited:'just one or two items matched'}[metric];
    entry('Menu coverage',desc.name,icon('search'),
      `${desc.scope} · In ${number(row[metric])} of ${number(row.visits)} visits using these filters, ${finding}.`,
      'Check availability and menu details before adding a new option.',
      bar(label,row[metric]/row.visits)+`<button class="op-link" data-act="op-filters" data-value="${metric}">View filter results</button>`,
      `<button class="secondary-btn" data-act="fi-review" data-value="${e(row.criteria.category??'all')}">${icon('menuBook')}Review menu</button>`);
  }
  if(ctx.selection){
    const {source,target,lift,count,total}=ctx.selection;
    entry('Chosen together',name(source)+' + '+name(target),photo(source)+photo(target),
      `${number(count)} of ${number(total)} selections keeping ${name(source)} also kept ${name(target)}. That is ${number(lift)}× the rate without it.`,
      'Review the combination and try it as a pairing.',bar('Kept together',count/total),
      `<button class="secondary-btn" data-act="analytics-page" data-value="selection">${icon('heart')}Selection insights</button>`);
  }
  return `<section class="panel op-review" aria-label="Menu opportunities">
    <header><div><small>${ctx.days===7?'Weekly menu brief':'Menu brief · '+ctx.days+' days'}${ctx.preview?' · Illustrative preview':''}</small>
      <h2>${rows.length?'What to try next':'No clear opportunities yet'}</h2>
      <p>${rows.length?'These suggestions reflect menu activity across all categories. A save shows interest, not a sale.':'Try a longer period or check back after more guests have explored the menu.'}</p></div>
      <div class="im-actions">${ctx.showChanges?'<button class="secondary-btn" data-act="op-results">'+icon('chart')+'View results</button>':''}
      ${rows.length?'<button class="secondary-btn" data-act="op-copy">'+icon('copy')+'Copy brief</button>':''}</div>
    </header><div class="op-message" role="status"></div>
    ${rows.join('')}
    <details><summary>How we choose suggestions</summary>
      <p>We show up to one test per topic. Results are directional. Placement, availability and timing can change the outcome.</p>
      <p>Placement compares published dishes within a category, excluding drinks. At least three need ${ctx.minimumViews} views each. We look for at least 10% fewer views and a save rate at least 5 percentage points above the median for the other dishes in the category, excluding existing published Chef’s Picks.</p>
      <p>Pairings for the same item need 30 appearances and 10 opens each. We show the largest difference of at least 10 percentage points in saves per open.</p>
      <p>Menu coverage prioritizes no matches, then drinks only, then limited choice. Within each group, the most affected visits come first. The same issue must affect at least five visits and half the visits using those filters. Each combination counts once per visit. Filters are analyzed separately from selections.</p>
    </details>
  </section>`;
}
