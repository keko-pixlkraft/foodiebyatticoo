import type {FilterReport} from './filter-intelligence.ts';
import type {PairResult} from './pairing-analytics.ts';

export const analyticsVersion = 1;
export const minimumQualifiedViews = 30;
export type Language = 'en' | 'de' | 'es' | 'ru' | 'fr' | 'pt-BR';
export type Presentation = 'overview' | 'explore';
type Identity = {
  event_id: string; schema_version: 1; restaurant_id: string; table_id: string | null;
  table_visit_id: string | null; guest_session_id: string; dish_id: string | null; occurred_at: string;
};
export type FilterSearch = {
  preferences: string[]; exclude: string[]; price: number|null; calorie: number|null; spice: number|null;
  category: string|null; collection: string|null; special: boolean; currency: string;
  available: number; food: number; drinks: number; foodAvailable: number;
};
export type PairingRef={source:string; scope:'demo'|'restaurant'};
type Metadata = {
  pairing_seen: PairingRef;
  pairing_opened: PairingRef;
  filters_applied: FilterSearch;
  menu_open: {language: Language};
  language_selected: {language: Language};
  dish_impression: {mode: Presentation; visible_ratio: number; visible_ms: number};
  dish_interaction: {kind: 'open' | 'nutrition' | 'allergens'};
  wishlist_add: WishlistChange & {pairing?:PairingRef};
  wishlist_increase: WishlistChange;
  wishlist_decrease: WishlistChange;
  wishlist_remove: WishlistChange;
  visit_started: {reason: 'initial' | 'reset' | 'inactivity'};
};
export type EventType = keyof Metadata;
export type WishlistChange = {quantity_before: number; quantity_after: number; unit_price: number; currency: string};
export type AnalyticsEvent = {[K in EventType]: Identity & {event_type: K; metadata: Metadata[K]}}[EventType];
export type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
export interface AnalyticsRepository {
  append(event: AnalyticsEvent): boolean;
  list(): AnalyticsEvent[];
}
export type MenuRecord = {id: string; name: string; category: string; price: number; live?: boolean; media?: {overview?: string}; customPhoto?: string};
export type VisitSelection = {id: string; restaurantId: string; table: number; currency: string; updatedAt: number; lastActivityAt?: number; items: Record<string, number>};
export type Period = {start: string; end: string; days: number; timeZone: string};
const token = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9:_-]{1,180}$/.test(value);
const languages = ['en', 'de', 'es', 'ru', 'fr', 'pt-BR'];
const eventNames: EventType[] = ['menu_open','language_selected','dish_impression','dish_interaction','wishlist_add','wishlist_increase','wishlist_decrease','wishlist_remove','visit_started','filters_applied','pairing_seen','pairing_opened'];
function validPair(value:unknown,target:unknown){
  if(!value||typeof value!=='object'||Array.isArray(value)||!token(target))return false;
  const ref=value as Record<string,unknown>;
  return exactKeys(ref,['source','scope'])&&token(ref.source)&&ref.source!==target&&(ref.scope==='demo'||ref.scope==='restaurant');
}
const exactKeys = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

const preferences = ['vegetarian','vegan','glutenFree','lactoseFree','halal','kosher'];
const exclusions = ['Gluten','Crustaceans','Eggs','Fish','Peanuts','Soy','Milk','Tree nuts','Celery','Mustard','Sesame','Sulphites','Lupin','Molluscs'];
function validSearch(m: Record<string,unknown>) {
  const choice = (v:unknown, allowed:string[]):v is string[] => Array.isArray(v) && v.length<=allowed.length &&
    new Set(v).size===v.length && v.every(k=>allowed.includes(k));
  const count = (v:unknown): v is number => typeof v==='number' && Number.isInteger(v) && v>=0 && v<=100000;
  return exactKeys(m,['preferences','exclude','price','calorie','spice','category','collection','special','currency','available','foodAvailable','food','drinks']) &&
    choice(m.preferences,preferences) && choice(m.exclude,exclusions) &&
    (m.category===null || token(m.category)) && (m.collection===null || token(m.collection)) &&
    typeof m.special==='boolean' && typeof m.currency==='string' && /^[A-Z]{3}$/.test(m.currency) &&
    (m.price===null || count(m.price) && [20,40,60,80,100,150,200].includes(m.price)) &&
    (m.spice===null || count(m.spice) && m.spice<=2) &&
    (m.calorie===null || count(m.calorie) && [300,500,700].includes(m.calorie)) &&
    (m.preferences.length+m.exclude.length>0 || m.price!==null || m.calorie!==null || m.spice!==null) &&
    count(m.available) && count(m.foodAvailable) && count(m.food) && count(m.drinks) &&
    m.food<=m.foodAvailable && m.foodAvailable+m.drinks<=m.available;
}

export function isAnalyticsEvent(value: unknown): value is AnalyticsEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const event = value as Record<string, unknown>;
  if (!exactKeys(event,['event_id','event_type','schema_version','restaurant_id','table_id','table_visit_id','guest_session_id','dish_id','occurred_at','metadata'])) return false;
  if (event.schema_version !== 1 || !eventNames.includes(event.event_type as EventType)) return false;
  if (![event.event_id,event.restaurant_id,event.guest_session_id].every(token)) return false;
  if (![event.table_id,event.table_visit_id,event.dish_id].every(id => id === null || token(id))) return false;
  if ((event.table_id === null) !== (event.table_visit_id === null)) return false;
  if (typeof event.occurred_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(event.occurred_at)) return false;
  const stamp = Date.parse(event.occurred_at);
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString() !== event.occurred_at) return false;
  const data = event.metadata;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const meta = data as Record<string, unknown>;
  switch (event.event_type) {
    case 'pairing_seen':
    case 'pairing_opened': return validPair(meta,event.dish_id);
    case 'filters_applied': return event.dish_id===null && event.table_id===null && validSearch(meta);
    case 'menu_open':
    case 'language_selected': return event.dish_id === null && exactKeys(meta,['language']) && languages.includes(String(meta.language));
    case 'dish_impression': return token(event.dish_id) && exactKeys(meta,['mode','visible_ratio','visible_ms']) && ['explore','overview'].includes(String(meta.mode)) && typeof meta.visible_ratio === 'number' && meta.visible_ratio >= .5 && meta.visible_ratio <= 1 && typeof meta.visible_ms === 'number' && meta.visible_ms >= 1000 && Number.isFinite(meta.visible_ms);
    case 'dish_interaction': return token(event.dish_id) && exactKeys(meta,['kind']) && ['open','nutrition','allergens'].includes(String(meta.kind));
    case 'visit_started': return event.dish_id === null && token(event.table_visit_id) && exactKeys(meta,['reason']) && ['initial','reset','inactivity'].includes(String(meta.reason));
    default: {
      const keys=['quantity_before','quantity_after','unit_price','currency'];
      if(event.event_type==='wishlist_add'&&validPair(meta.pairing,event.dish_id))keys.push('pairing');
      if (!token(event.dish_id) || !exactKeys(meta,keys)) return false;
      const before = meta.quantity_before, after = meta.quantity_after;
      if (!Number.isSafeInteger(before) || !Number.isSafeInteger(after) || Number(before) < 0 || Number(after) < 0) return false;
      if (typeof meta.unit_price !== 'number' || !Number.isFinite(meta.unit_price) || meta.unit_price < 0 || !/^[A-Z]{3}$/.test(String(meta.currency))) return false;
      if (event.event_type === 'wishlist_add') return before === 0 && Number(after) === 1;
      if (event.event_type === 'wishlist_increase') return Number(before) > 0 && Number(after) === Number(before) + 1;
      if (event.event_type === 'wishlist_decrease') return Number(after) > 0 && Number(after) === Number(before) - 1;
      return Number(before) > 0 && after === 0;
    }
  }
}

// One immutable storage entry per event avoids array read/modify/write loss between tabs.
export class LocalAnalyticsRepository implements AnalyticsRepository {
  readonly prefix: string;
  readonly storage: StoragePort;
  readonly restaurantId: string;
  constructor(storage: StoragePort, restaurantId: string) {
    this.storage = storage; this.restaurantId = restaurantId;
    if (!token(restaurantId)) throw new RangeError('Invalid restaurant');
    this.prefix = `foodie:analytics:v1:${restaurantId}:event:`;
  }
  append(event: AnalyticsEvent): boolean {
    if (!isAnalyticsEvent(event) || event.restaurant_id !== this.restaurantId) throw new RangeError('Invalid analytics event');
    const key = this.prefix + event.event_id;
    if (this.storage.getItem(key) !== null) return false;
    this.storage.setItem(key,JSON.stringify(event));
    return true;
  }
  list(): AnalyticsEvent[] {
    const records: AnalyticsEvent[] = [];
    for (let index = 0; index < this.storage.length; index++) {
      const key = this.storage.key(index);
      if (!key?.startsWith(this.prefix)) continue;
      const raw = this.storage.getItem(key);
      try {
        const event: unknown = JSON.parse(raw ?? 'null');
        if (isAnalyticsEvent(event) && event.restaurant_id === this.restaurantId && key === this.prefix + event.event_id) records.push(event);
      } catch { /* Preserve an unreadable entry without including it in calculations. */ }
    }
    return records.sort((a,b) => a.occurred_at.localeCompare(b.occurred_at) || a.event_id.localeCompare(b.event_id));
  }
}

type Session = {id: string; visit: string | null; table: string | null; activity: number; filterVisit?:string};
export class AnalyticsRecorder {
  session: Session | null = null;
  available = true;
  readonly sessionKey: string;
  readonly repository: AnalyticsRepository;
  readonly storage: StoragePort;
  readonly restaurantId: string;
  readonly clock: () => number;
  readonly id: () => string;
  constructor(repository: AnalyticsRepository, storage: StoragePort, restaurantId: string,
    clock: () => number = Date.now, id: () => string = () => crypto.randomUUID()) {
    this.repository = repository; this.storage = storage; this.restaurantId = restaurantId;
    this.clock = clock; this.id = id;
    this.sessionKey = `foodie:analytics:v1:${restaurantId}:session`;
  }
  context(table: string | null, visit: string | null): boolean {
    const now = this.clock();
    if (!this.session) {
      try { const saved = JSON.parse(this.storage.getItem(this.sessionKey) ?? 'null'); if (saved && token(saved.id) && Number.isFinite(saved.activity)) this.session = saved; }
      catch { this.available = false; }
    }
    const changed = !this.session || this.session.visit !== visit || this.session.table !== table || now - this.session.activity >= 30 * 60_000 || now < this.session.activity;
    if (changed) this.session = {id:this.id(),visit,table,activity:now};
    this.saveSession();
    return changed;
  }
  saveSession() {
    try { this.storage.setItem(this.sessionKey,JSON.stringify(this.session)); }
    catch { this.available = false; }
  }
  record<K extends EventType>(type: K, dish: string | null, metadata: Metadata[K], stableId?: string): boolean {
    if (!this.session) return false;
    const now = this.clock();
    const event = {event_id:stableId ?? this.id(),event_type:type,schema_version:1,restaurant_id:this.restaurantId,
      table_id:this.session.table,table_visit_id:this.session.visit,guest_session_id:this.session.id,dish_id:dish,
      occurred_at:new Date(now).toISOString(),metadata} as AnalyticsEvent;
    try {
      const added = this.repository.append(event);
      if (added) { this.session.activity = now; this.saveSession(); }
      return added;
    } catch { this.available = false; return false; }
  }
  impression(dish: string, mode: Presentation): boolean {
    return this.record('dish_impression',dish,{mode,visible_ratio:.5,visible_ms:1000},`impression:${this.session?.id}:${dish}`);
  }
  // Keep filter searches separate from table visits, likes and selections.
  search(metadata:FilterSearch):boolean {
    if(!this.session)return false;
    try {
      const now=this.clock();
      this.session.filterVisit??=this.id();
      this.session.activity=now;
      this.saveSession();
      return this.repository.append({event_id:this.id(),event_type:'filters_applied',schema_version:1,
        restaurant_id:this.restaurantId,table_id:null,table_visit_id:null,guest_session_id:this.session.filterVisit,
        dish_id:null,occurred_at:new Date(now).toISOString(),metadata});
    }catch{this.available=false;return false;}
  }
}

let calendar:Intl.DateTimeFormat|undefined,calendarZone:string|undefined;
export function localDateKey(value: string | number, timeZone: string): string {
  if(!calendar||calendarZone!==timeZone){
    calendar=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
    calendarZone=timeZone;
  }
  const parts = calendar.formatToParts(new Date(value));
  return ['year','month','day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}
export function analyticsPeriod(days: number, now: number, timeZone: string): Period {
  if (![7,14,30].includes(days)) throw new RangeError('Unsupported analytics period');
  const today = localDateKey(now,timeZone);
  // Shift date-only values in UTC to retain exactly N calendar dates across DST boundaries.
  const start = new Date(Date.parse(today+'T12:00:00Z')-(days-1)*86400_000).toISOString().slice(0,10);
  return {start,end:today,days,timeZone};
}
export const median = (values: number[]): number | null => {
  const sorted = [...values].sort((a,b) => a-b), middle = Math.floor(sorted.length/2);
  return sorted.length ? (sorted.length%2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2) : null;
};
export type Quadrant = 'Hidden Gems' | 'Stars' | 'Quiet' | 'Viewed, Not Added' | 'Insufficient data';
export const quadrantActions: Record<Quadrant,string> = {
  'Hidden Gems':'Improve visibility','Stars':'Maintain visibility','Quiet':'Investigate performance',
  'Viewed, Not Added':'Review imagery, description, price or positioning','Insufficient data':'Collect at least 30 qualified views for this dish',
};

export function eventsInPeriod(events: readonly AnalyticsEvent[], restaurantId: string, period: Period) {
  const ids = new Set<string>();
  return events.filter(event => {
    if (!isAnalyticsEvent(event) || event.restaurant_id !== restaurantId || ids.has(event.event_id)) return false;
    ids.add(event.event_id);
    const date = localDateKey(event.occurred_at,period.timeZone);
    return date >= period.start && date <= period.end;
  }).sort((a,b) => a.occurred_at.localeCompare(b.occurred_at) ||
    Number(b.event_type==='pairing_opened')-Number(a.event_type==='pairing_opened'));
}

export function aggregateAnalytics(events: readonly AnalyticsEvent[], menu: readonly MenuRecord[], restaurantId: string,
  period: Period, category = 'all') {
  const window = eventsInPeriod(events, restaurantId, period);
  const opened = new Set(window.filter(event => event.event_type === 'menu_open').map(event => event.guest_session_id));
  const added = new Set<string>();
  const daily = Array.from({length:period.days},(_,index) => ({date:new Date(Date.parse(period.start+'T12:00:00Z')+index*86400_000).toISOString().slice(0,10),value:0}));
  const languages = new Map<Language,number>([['en',0],['de',0],['es',0],['ru',0],['fr',0],['pt-BR',0]]);
  const tables = new Map<string,{opens:number; interactions:number; visits:Set<string>; sessions:Set<string>}>();
  const dishes = menu.filter(d => category === 'all' || d.category === category).map(d => ({
    ...d,views:0,interactions:0,uniqueAdds:0,addSessions:0,addRate:null as number | null,quadrant:'Insufficient data' as Quadrant,
    impressions:new Map<string,string>(),adders:new Set<string>(),uniqueAdders:new Set<string>(),
  }));
  const dishMap = new Map(dishes.map(d => [d.id,d]));
  // Attribute equal UTC timestamps consistently, independently of storage enumeration order.
  for (const event of window) {
    if (event.event_type !== 'dish_impression' || !event.dish_id) continue;
    const dish = dishMap.get(event.dish_id);
    if (dish && !dish.impressions.has(event.guest_session_id)) dish.impressions.set(event.guest_session_id,event.occurred_at);
  }
  let additions = 0, increases = 0, removals = 0, decreases = 0, interactions = 0;
  for (const event of window) {
    const table = event.table_id ? tables.get(event.table_id) ?? {opens:0,interactions:0,visits:new Set<string>(),sessions:new Set<string>()} : null;
    if (table && event.table_id) {
      tables.set(event.table_id,table);
      if (event.table_visit_id) table.visits.add(event.table_visit_id);
      table.sessions.add(event.guest_session_id);
    }
    const d = event.dish_id ? dishMap.get(event.dish_id) : undefined;
    if (event.event_type === 'menu_open') {
      const day = daily.find(day => day.date === localDateKey(event.occurred_at,period.timeZone));
      if (day) day.value++;
      languages.set(event.metadata.language,(languages.get(event.metadata.language) ?? 0)+1);
      if (table) table.opens++;
    }
    if (event.event_type === 'dish_interaction') { interactions++; if (d) d.interactions++; if (table) table.interactions++; }
    if (event.event_type === 'wishlist_add' || event.event_type === 'wishlist_increase') {
      if (event.event_type === 'wishlist_add') additions++; else increases++;
      if (opened.has(event.guest_session_id)) added.add(event.guest_session_id);
      d?.uniqueAdders.add(event.guest_session_id);
      const impression = d?.impressions.get(event.guest_session_id);
      if (impression && impression <= event.occurred_at) d?.adders.add(event.guest_session_id);
    }
    if (event.event_type === 'wishlist_remove') removals++;
    if (event.event_type === 'wishlist_decrease') decreases++;
  }
  for (const d of dishes) {
    d.views = d.impressions.size; d.uniqueAdds = d.uniqueAdders.size; d.addSessions = d.adders.size; d.addRate = d.views ? d.addSessions/d.views : null;
  }
  const eligible = dishes.filter(d => d.views >= minimumQualifiedViews);
  const thresholds = {views:median(eligible.map(d => d.views)),rate:median(eligible.map(d => d.addRate ?? 0)),cohort:eligible.length};
  if (eligible.length >= 2 && thresholds.views !== null && thresholds.rate !== null) {
    for (const d of eligible) {
      const highViews = d.views >= thresholds.views, highRate = (d.addRate ?? 0) >= thresholds.rate;
      d.quadrant = highRate ? highViews ? 'Stars' : 'Hidden Gems' : highViews ? 'Viewed, Not Added' : 'Quiet';
    }
  }
  return {
    menuViews:daily.reduce((sum,day) => sum+day.value,0),sessions:opened.size,interactions,additions,increases,decreases,removals,
    addSessions:added.size,sessionRate:opened.size ? added.size/opened.size : null,daily,
    languages:[...languages].map(([language,count]) => ({language,count})),
    dishes:dishes.map(({impressions,adders,uniqueAdders,...d}) => d),thresholds,
    tables:[...tables].map(([id,value]) => ({id,opens:value.opens,interactions:value.interactions,visits:value.visits.size,sessions:value.sessions.size})),
  };
}
export type AnalyticsSummary = ReturnType<typeof aggregateAnalytics>;
export type DishAnalytics = AnalyticsSummary['dishes'][number];

// Shortlist tests, never infer sales. Inputs are already scoped to a venue and
// reporting window. Filter data stays aggregated, with no link to dish visits.
type Candidate = Pick<DishAnalytics,'id'|'category'|'live'|'views'|'addRate'|'addSessions'> & {kind?:string};
type CurrentPair = PairResult & {current:boolean};
export function menuOpportunities(dishes:readonly Candidate[], featured:ReadonlySet<string>,
  pairings:readonly CurrentPair[], filters:FilterReport) {
  const live = new Set(dishes.filter(d=>d.live).map(d=>d.id));
  const groups = new Map<string,Candidate[]>();
  for(const d of dishes){
    if(!d.live || d.kind==='drink' || d.views < minimumQualifiedViews || d.addRate === null) continue;
    const group = groups.get(d.category) ?? [];
    group.push(d);
    groups.set(d.category,group);
  }
  const features = [];
  for(const group of groups.values()){
    if(group.length < 3) continue;
    for(const d of group){
      // A dish should not move its own benchmark, especially in small categories.
      const peers = group.filter(other=>other.id!==d.id);
      const views = median(peers.map(other=>other.views))!;
      const rate = median(peers.map(other=>other.addRate!))!;
      if(featured.has(d.id) || d.views > views*.9 || d.addRate! - rate < .05-Number.EPSILON) continue;
      features.push({dish:d,views,rate});
    }
  }
  features.sort((a,b)=>(b.dish.addRate!-b.rate)-(a.dish.addRate!-a.rate) || b.dish.views-a.dish.views);

  // Compare recommendations for the same starting item only. Different
  // placements can affect discovery, so compare saves per open, not raw adds.
  const pairs = pairings.filter(p=>p.current && live.has(p.source) && live.has(p.target)
    && p.seen>=30 && p.opened>=10 && p.opened<=p.seen && p.added<=p.opened);
  const comparisons = [];
  for(const item of pairs){
    for(const peer of pairs){
      if(item.source!==peer.source || item.scope!==peer.scope || item.target===peer.target) continue;
      const gap = peer.added/peer.opened - item.added/item.opened;
      if(gap >= .1-Number.EPSILON) comparisons.push({item,peer,gap});
    }
  }
  comparisons.sort((a,b)=>b.gap-a.gap || b.item.opened-a.item.opened);

  const gaps = [];
  for(const row of filters.combinations){
    // A drinks-only search may also be limited. Never add these counts.
    for(const metric of ['empty','beverages','limited'] as const){
      if(row[metric]>=5 && row[metric]*2>=row.visits) {
        gaps.push({row,metric});
        break;
      }
    }
  }
  const severity={empty:0,beverages:1,limited:2};
  gaps.sort((a,b)=>severity[a.metric]-severity[b.metric] || b.row[b.metric]-a.row[a.metric] || b.row.visits-a.row.visits);
  return {feature:features.at(0), pairing:comparisons.at(0), gap:gaps.at(0)};
}
export type MenuOpportunities = ReturnType<typeof menuOpportunities>;

export function currentWishlistValue(visits: readonly VisitSelection[], menu: readonly MenuRecord[], restaurantId: string, currency: string, now: number) {
  const prices = new Map(menu.map(d => [d.id,d.price]));
  const digits = new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10**digits;
  let units = 0, minor = 0;
  for (const visit of visits) {
    const idle = now-(visit.lastActivityAt ?? visit.updatedAt);
    if (visit.restaurantId !== restaurantId || visit.currency !== currency || idle < 0 || idle >= 30*60_000) continue;
    for (const [id,quantity] of Object.entries(visit.items)) {
      const price = prices.get(id);
      if (price === undefined || !Number.isFinite(price) || price < 0 || !Number.isSafeInteger(quantity) || quantity <= 0) continue;
      units += quantity; minor += Math.round(price*scale)*quantity;
    }
  }
  return {value:minor/scale,units};
}

// Fixtures are generated in memory only and never written through the local repository.
export function exampleAnalytics(menu: readonly MenuRecord[], restaurantId: string, now: number, timeZone: string): AnalyticsEvent[] {
  const events: AnalyticsEvent[] = [];
  const period = analyticsPeriod(30,now,timeZone);
  const add = (event_type: EventType, guest: number, dish_id: string | null, metadata: Metadata[EventType], offset = 0) => {
    const day = new Date(Date.parse(period.start+'T12:00:00Z')+(guest%29)*86400_000+offset).toISOString();
    events.push({event_id:`example:${events.length}`,schema_version:1,restaurant_id:restaurantId,table_id:String(guest%12+1),
      table_visit_id:`example-visit-${guest}`,guest_session_id:`example-guest-${guest}`,dish_id,occurred_at:day,event_type,metadata} as AnalyticsEvent);
  };
  for (let guest=0; guest<160; guest++) add('menu_open',guest,null,{language:(['en','de','es'] as const)[guest%7===0?2:guest%5===0?1:0]});
  menu.forEach((dish,index) => {
    const views = index%7===0 ? 12 : 36+(index*17)%100;
    const rate = [.66,.12,.4,.05,.82][index%5];
    for (let guest=0; guest<views; guest++) {
      add('dish_impression',guest,dish.id,{mode:guest%2?'overview':'explore',visible_ratio:.8,visible_ms:1200},1000);
      if (guest%3===0) add('dish_interaction',guest,dish.id,{kind:'open'},2000);
      if (guest < Math.round(views*rate)) add('wishlist_add',guest,dish.id,{quantity_before:0,quantity_after:1,unit_price:dish.price,currency:'USD'},3000);
    }
  });
  return events;
}
