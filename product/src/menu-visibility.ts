import type {AnalyticsEvent, MenuRecord} from './analytics.ts';

type Counts = {viewed:number; saved:number};
type ItemReach = Counts & {id:string};
type Section = Counts & {id:string; items:ItemReach[]; otherViews:number};
type Visit = {items:Map<string,number>; saved:Set<string>; categories:Set<string>};

/**
 * Input is the validated eventsInPeriod window for one venue.
 * Restrict reach to device visits with a menu open in the window, including
 * visits with zero impressions. Menu membership is a snapshot, not historical.
 */
export function menuVisibility(events:readonly AnalyticsEvent[],menu:readonly MenuRecord[],audience='all'){
  const sections=new Map<string,Section>();
  const catalog=new Map<string,{category:string;stats:ItemReach}>();
  for(const item of menu){
    if(!item.live||catalog.has(item.id))continue;
    const section:Section=sections.get(item.category)??{id:item.category,items:[],viewed:0,saved:0,otherViews:0};
    const stats={id:item.id,viewed:0,saved:0};
    section.items.push(stats);
    sections.set(section.id,section);
    catalog.set(item.id,{category:section.id,stats});
  }
  if(!sections.has(audience))audience='all';
  const visits=new Map<string,Visit>();
  for(const e of events){
    if(e.event_type==='menu_open'&&!visits.has(e.guest_session_id)){
      visits.set(e.guest_session_id,{items:new Map(),saved:new Set(),categories:new Set()});
    }
  }
  for(const e of events){
    if(e.event_type!=='dish_impression'||!e.dish_id)continue;
    const visit=visits.get(e.guest_session_id),item=catalog.get(e.dish_id);
    if(!visit||!item)continue;
    const time=Date.parse(e.occurred_at);
    if(time<(visit.items.get(e.dish_id)??Infinity))visit.items.set(e.dish_id,time);
    visit.categories.add(item.category);
  }
  // Match a save to a prior view of the same item, even if a different
  // item in that category was visible. Match the existing equal-time rule.
  for(const e of events){
    if((e.event_type!=='wishlist_add'&&e.event_type!=='wishlist_increase')||!e.dish_id)continue;
    const visit=visits.get(e.guest_session_id);
    if(visit&&(visit.items.get(e.dish_id)??Infinity)<=Date.parse(e.occurred_at))visit.saved.add(e.dish_id);
  }
  let count=0,views=0,categoryViews=0,noViews=0;
  for(const visit of visits.values()){
    if(audience!=='all'&&!visit.categories.has(audience)){
      for(const category of visit.categories)sections.get(category)!.otherViews++;
      continue;
    }
    count++;
    if(!visit.items.size)noViews++;
    views+=visit.items.size;
    categoryViews+=visit.categories.size;
    for(const category of visit.categories)sections.get(category)!.viewed++;
    const savedCategories=new Set<string>();
    for(const id of visit.items.keys()){
      const item=catalog.get(id)!;
      item.stats.viewed++;
      if(visit.saved.has(id)){
        item.stats.saved++;
        savedCategories.add(item.category);
      }
    }
    for(const category of savedCategories)sections.get(category)!.saved++;
  }
  const categories=[...sections.values()];
  for(const category of categories)category.items.sort((a,b)=>b.viewed-a.viewed||b.saved-a.saved);
  return {audience,categories,visits:count,totalVisits:visits.size,views,categoryViews,noViews,itemCount:catalog.size};
}
export type VisibilityReport=ReturnType<typeof menuVisibility>;
