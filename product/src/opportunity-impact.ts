import type {AnalyticsEvent, Period, StoragePort, eventsInPeriod, aggregateAnalytics} from './analytics.ts';
import type {FilterReport, summarizeFilters} from './filter-intelligence.ts';
import type {summarizePairings} from './pairing-analytics.ts';

type Gap = FilterReport['combinations'][number];
type Issue = 'empty'|'limited'|'beverages';
type Edit =
  | {kind:'feature'; id:string}
  | {kind:'pair'; id:string; from:string; to:string}
  | {kind:'coverage'; id:string; label:string; issue:Issue};
export type Change = Edit & {day:string; campaign?:string; stopped?:boolean};
type Scope = 'demo'|'restaurant';
type Reports = {eventsInPeriod:typeof eventsInPeriod; aggregateAnalytics:typeof aggregateAnalytics;
  summarizeFilters:typeof summarizeFilters; summarizePairings:typeof summarizePairings};
export type Counts = {total:number; opened:number; saved:number; seenPairs?:number; openedPairs?:number};
export type Result = {change:Change; before:Counts; after:Counts; elapsed:number; interrupted:boolean};

const shift=(day:string,n:number)=>new Date(Date.parse(day+'T12:00Z')+n*86400000).toISOString().slice(0,10);
export function comparisonDays(day:string,today:string){
  const elapsed=Math.max(0,Math.min(7,(Date.parse(today)-Date.parse(day))/86400000-1));
  return {elapsed,start:shift(day,-7),end:shift(day,-1),next:shift(day,1),finish:shift(day,7)};
}

const same=(a:Edit,b:Edit)=>a.kind===b.kind&&a.id===b.id;
function valid(c:Change){
  return c && typeof c.id==='string' && typeof c.day==='string' && /^\d{4}-\d\d-\d\d$/.test(c.day)
    && Number.isFinite(Date.parse(c.day)) && shift(c.day,0)===c.day
    && (c.kind==='feature'||(c.kind==='pair'&&typeof c.from==='string'&&typeof c.to==='string')
      ||(c.kind==='coverage'&&typeof c.label==='string'&&['empty','limited','beverages'].includes(c.issue)));
}
// Store change markers only. Guest observations stay in the local analytics repository.
export function changeLog(storage:Pick<StoragePort,'getItem'|'setItem'>,venue:string,scope:Scope){
  const key='foodie:opportunities:v1:'+venue+':'+scope;
  function read():Change[]{
    const entries=JSON.parse(storage.getItem(key)??'[]');
    return Array.isArray(entries)?entries.filter(valid).slice(0,40):[];
  }
  function write(changes:Change[]){
    storage.setItem(key,JSON.stringify(changes.slice(0,40)));
  }
  return {read,stopFeature(campaign:string,today:string){
    const changes=read();
    if(!changes.some(c=>c.campaign===campaign))return;
    write(changes.filter(c=>c.campaign!==campaign||c.day<today).map(c=>
      c.campaign===campaign&&shift(c.day,7)>=today?{...c,stopped:true}:c));
  },record(edit:Edit,day:string,campaign?:string){
    const changes=read();
    const previous=changes.find(c=>same(c,edit)&&c.day===day);
    if(edit.kind==='pair'&&previous?.kind==='pair')edit={...edit,from:previous.from};
    const rest=changes.filter(c=>c!==previous);
    if(edit.kind!=='pair'||edit.to!==edit.from)rest.unshift({...edit,day,campaign});
    write(rest);
  }};
}

// Compare one changed recommendation at the same rank. Reordering two existing
// recommendations is ambiguous because recorded events have no position field.
export function replacement(id:string,oldIds:string[],newIds:string[]):Edit|null{
  const rank=oldIds.findIndex((v,i)=>v!==newIds[i]);
  if(rank<0||oldIds.length!==newIds.length||oldIds.includes(newIds[rank])||newIds.includes(oldIds[rank])
    ||oldIds.slice(rank+1).some((v,i)=>v!==newIds[rank+i+1]))return null;
  return {kind:'pair',id,from:oldIds[rank],to:newIds[rank]};
}

export function coverageEdit(row:Gap,label:string,prior:{food:number;drinks:number},next:{food:number;drinks:number}):Edit|null{
  if(row.criteria.special)return null;
  const before=prior.food+prior.drinks,after=next.food+next.drinks;
  const issue=before===0&&after>0?'empty':before>0&&!prior.food&&next.food?'beverages':
    before>0&&before<=2&&after>2?'limited':null;
  if(!issue||row[issue]<5||row[issue]*2<row.visits)return null;
  return {kind:'coverage',id:JSON.stringify(row.criteria),label,issue};
}

export function measureChange(change:Change,history:Change[],events:AnalyticsEvent[],venue:string,scope:Scope,
  period:Period,reports:Reports):Result{
  const {start,end,next,finish,elapsed}=comparisonDays(change.day,period.end);
  const interrupted=!!change.stopped||history.some(c=>same(c,change)&&c.day!==change.day&&c.day>=start&&c.day<=finish);
  function count(first:string,last:string,days:number,after:boolean):Counts{
    if(!days)return {total:0,opened:0,saved:0};
    const interval={start:first,end:last,days,timeZone:period.timeZone};
    const sample=reports.eventsInPeriod(events,venue,interval);
    if(change.kind==='coverage'){
      const row=reports.summarizeFilters(sample).combinations.find(g=>JSON.stringify(g.criteria)===change.id);
      return {total:row?.visits??0,opened:row?.[change.issue]??0,saved:0};
    }
    const pairs=reports.summarizePairings(sample).filter(p=>p.source===change.id&&p.scope===scope);
    if(change.kind==='pair'){
      const pair=pairs.find(p=>p.target===(after?change.to:change.from));
      return {total:pair?.seen??0,opened:pair?.opened??0,saved:pair?.added??0};
    }
    // A view can be recorded for a visit begun before midnight. Use only
    // sessions with a menu open inside this window for the reach denominator.
    const visits=new Set(sample.filter(e=>e.event_type==='menu_open').map(e=>e.guest_session_id));
    const dish={id:change.id,name:'',category:'',price:0};
    const stats=reports.aggregateAnalytics(sample.filter(e=>visits.has(e.guest_session_id)),[dish],venue,interval).dishes[0];
    return {total:visits.size,opened:stats.views,saved:stats.addSessions,
      seenPairs:pairs.reduce((n,p)=>n+p.seen,0),openedPairs:pairs.reduce((n,p)=>n+p.opened,0)};
  }
  return {change,elapsed,interrupted,before:count(start,end,7,false),after:count(next,shift(change.day,elapsed),elapsed,true)};
}

// Standalone worked examples, never inserted into analytics, menu state or the change log.
export function illustrativeResults(today:string):Result[]{
  return [
    {change:{kind:'feature',id:'mizora-03',day:shift(today,-8)},elapsed:7,interrupted:false,
      before:{total:300,opened:60,saved:12,seenPairs:48,openedPairs:12},
      after:{total:360,opened:108,saved:27,seenPairs:80,openedPairs:28}},
    {change:{kind:'pair',id:'mizora-23',from:'mizora-08',to:'mizora-24',day:shift(today,-10)},elapsed:7,interrupted:false,
      before:{total:80,opened:20,saved:8},after:{total:100,opened:40,saved:12}},
    {change:{kind:'coverage',id:'example',label:'Lunch · Vegetarian',issue:'empty',day:shift(today,-12)},elapsed:7,interrupted:false,
      before:{total:32,opened:16,saved:0},after:{total:40,opened:4,saved:0}}
  ];
}
