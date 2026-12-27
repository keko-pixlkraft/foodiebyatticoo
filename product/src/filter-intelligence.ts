import type {AnalyticsEvent, FilterSearch, MenuRecord} from './analytics.ts';

export type Criteria = Pick<FilterSearch,'preferences'|'exclude'|'calorie'|'price'|'spice'>;
type Scope = Pick<FilterSearch,'category'|'collection'|'special'|'currency'>;
type Item = MenuRecord & {kind?:string};
export function searchSnapshot<T extends Item>(pool:T[], filters:Criteria, scope:Scope, matches:(item:T,criteria:Criteria)=>boolean):FilterSearch {
  let food=0, drinks=0, foodAvailable=0;
  for (const item of pool) {
    if(item.kind!=='drink')foodAvailable++;
    if(matches(item,filters))item.kind==='drink'?drinks++:food++;
  }
  return {...scope,...filters,preferences:[...filters.preferences].sort(),exclude:[...filters.exclude].sort(),
    available:pool.length,foodAvailable,food,drinks};
}

export const dimensions = ['Preferences','Allergens','Budget','Calories','Spice'] as const;
type Dimension = typeof dimensions[number];
function choices(s:FilterSearch):[Dimension,string][] {
  const values:[Dimension,string][]=[];
  for(const key of s.preferences)values.push(['Preferences',key]);
  for(const key of s.exclude)values.push(['Allergens',key]);
  if(s.price!==null)values.push(['Budget',s.currency+' '+s.price]);
  if(s.calorie!==null)values.push(['Calories',String(s.calorie)]);
  if(s.spice!==null)values.push(['Spice',String(s.spice)]);
  return values;
}
function counter(){return {visits:new Set<string>(),empty:new Set<string>(),limited:new Set<string>(),beverages:new Set<string>()}}
function count(c:ReturnType<typeof counter>, id:string, f:FilterSearch){
  c.visits.add(id);
  const hits=f.food+f.drinks;
  if(!hits)c.empty.add(id);
  else if(hits<=2)c.limited.add(id);
  if(!f.food && f.drinks && f.foodAvailable)c.beverages.add(id);
}
function totals(c:ReturnType<typeof counter>){
  return {visits:c.visits.size,empty:c.empty.size,limited:c.limited.size,beverages:c.beverages.size};
}
export type FilterReport = ReturnType<typeof summarizeFilters>;
export type FilterMetric = keyof ReturnType<typeof totals>;

// The initial MIZORA groups and recorded visits are disjoint. Sum the original
// visit counters rather than counting a visit again for every filter it used.
export function combineFilters(initial:FilterReport,recorded:FilterReport):FilterReport{
  type Counts=ReturnType<typeof totals>;
  function add(a:Counts,b:Counts){
    return {visits:a.visits+b.visits,empty:a.empty+b.empty,limited:a.limited+b.limited,beverages:a.beverages+b.beverages};
  }
  function group<T extends Counts>(rows:T[],key:(r:T)=>string){
    const map=new Map<string,T>();
    for(const row of rows){
      const id=key(row),prev=map.get(id);
      map.set(id,prev?{...prev,...add(prev,row)}:row);
    }
    return [...map.values()].sort((a,b)=>b.visits-a.visits||b.empty-a.empty);
  }
  return {...add(initial,recorded),
    choices:group([...initial.choices,...recorded.choices],c=>c.dimension+'/'+c.value),
    // JSONB can reorder object keys, so compare criteria in a fixed order.
    combinations:group([...initial.combinations,...recorded.combinations],({criteria:c})=>
      JSON.stringify([c.category,c.collection,c.special,c.currency,c.preferences,c.exclude,c.price,c.calorie,c.spice]))};
}

// Input is validated, venue-scoped and chronological. Keep the first result for
// each exact search per visit. Never reconstruct historical hits from today's menu.
export function summarizeFilters(events:readonly AnalyticsEvent[]){
  const all=counter();
  const options=new Map<string,{dimension:Dimension,value:string,counts:ReturnType<typeof counter>}>();
  const groups=new Map<string,{criteria:Criteria & Scope, counts:ReturnType<typeof counter>}>();
  for(const event of events){
    if(event.event_type!=='filters_applied')continue;
    const f=event.metadata, id=event.guest_session_id;
    const criteria={category:f.category,collection:f.collection,special:f.special,currency:f.currency,
      preferences:[...f.preferences].sort(),exclude:[...f.exclude].sort(),price:f.price,calorie:f.calorie,spice:f.spice};
    const key=JSON.stringify(criteria);
    const group=groups.get(key)??{criteria,counts:counter()};
    if(group.counts.visits.has(id))continue;
    groups.set(key,group);
    count(group.counts,id,f);
    count(all,id,f);
    for(const [dimension,value] of choices(f)){
      const optionKey=dimension+'/'+value;
      const option=options.get(optionKey)??{dimension,value,counts:counter()};
      options.set(optionKey,option);
      count(option.counts,id,f);
    }
  }
  return {...totals(all),
    choices:[...options.values()].map(({dimension,value,counts})=>({dimension,value,...totals(counts)})).sort((a,b)=>b.visits-a.visits||a.value.localeCompare(b.value)),
    combinations:[...groups.values()].map(({criteria,counts})=>({criteria,...totals(counts)})).sort((a,b)=>b.visits-a.visits||b.empty-a.empty)};
}

// Preview only. Use existing simulated visits and run the actual matching rules
// against the preview menu. These events never enter guest storage or ingestion.
export function previewFilters(events:readonly AnalyticsEvent[], resolve:(c:Criteria,category:string|null)=>FilterSearch){
  const cases:Partial<Criteria & Scope>[]=[
    {preferences:['vegan']},{price:40},{exclude:['Fish']},{price:20,category:'desserts'},
    {preferences:['vegetarian'],price:20},{spice:2},{preferences:['glutenFree'],category:'desserts'},
    {preferences:['lactoseFree']},{calorie:500},{price:20},{spice:1,price:40},{preferences:['kosher']},
    {preferences:['vegan'],price:40},{exclude:['Milk','Eggs']},{preferences:['halal']},
    {preferences:['vegetarian']},{price:40},{exclude:['Gluten']},{calorie:300,price:20},
    {price:60},{spice:0},{preferences:['glutenFree']},{price:20,category:'starters'},
    {preferences:['vegan'],price:20},{preferences:['vegan'],category:'desserts'},
    {price:40},{exclude:['Fish']},{preferences:['vegan']},{price:20,category:'starters'},
    {calorie:500},{preferences:['glutenFree']},{preferences:['vegetarian']},{price:60},
    {price:40,category:'starters'},{price:20,category:'desserts'},{price:40,category:'sushi'}
  ];
  const cache=new Map<number,FilterSearch>(), result:AnalyticsEvent[]=[];
  for(const ev of events){
    if(ev.event_type!=='menu_open')continue;
    let seed=2166136261;
    for(const ch of ev.guest_session_id)seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0;
    if(seed%5>1)continue;
    const index=(seed>>>5)%cases.length;
    const {category=null,...c}=cases[index];
    const search=cache.get(index)??resolve({preferences:[],exclude:[],price:null,calorie:null,spice:null,...c},category);
    cache.set(index,search);
    if(search.available)result.push({...ev,table_id:null,table_visit_id:null,event_id:ev.event_id+'-filters',event_type:'filters_applied',metadata:search});
  }
  return result;
}
