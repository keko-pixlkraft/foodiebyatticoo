import type {AnalyticsEvent,PairingRef} from './analytics.ts';
import type {Pairing} from './moments.ts';

export type PairResult = PairingRef & {target:string;seen:number;opened:number;added:number};
export function attribution(event:AnalyticsEvent){
  if(event.event_type==='pairing_seen'||event.event_type==='pairing_opened')return event.metadata;
  if(event.event_type==='wishlist_add')return event.metadata.pairing;
}
export function pairKey(ref:PairingRef,target:string){
  return JSON.stringify([ref.scope,ref.source,target]);
}
export function combinePairings(initial:PairResult[],recorded:PairResult[]){
  const rows=new Map<string,PairResult>();
  for(const row of [...initial,...recorded]){
    const key=pairKey(row,row.target),previous=rows.get(key);
    rows.set(key,previous?{...row,seen:row.seen+previous.seen,opened:row.opened+previous.opened,added:row.added+previous.added}:row);
  }
  return [...rows.values()];
}
// Events are venue- and period-scoped by eventsInPeriod. An open is evidence of
// visibility even on a quick tap. A save alone never implies a recommendation.
export function summarizePairings(events:readonly AnalyticsEvent[]):PairResult[]{
  const groups=new Map<string,{row:PairResult;visits:Map<string,number>}>();
  for(const event of events){
    const ref=attribution(event), target=event.dish_id;
    if(!ref||!target)continue;
    const key=pairKey(ref,target);
    const group=groups.get(key)??{row:{...ref,target,seen:0,opened:0,added:0},visits:new Map<string,number>()};
    const sid=event.guest_session_id, previous=group.visits.get(sid)??0;
    const stage=event.event_type==='pairing_seen'?1:event.event_type==='pairing_opened'?2:3;
    if(stage<=previous || (stage===3 && previous!==2))continue;
    if(previous<1)group.row.seen++;
    if(previous<2&&stage>=2)group.row.opened++;
    if(stage===3)group.row.added++;
    group.visits.set(sid,stage);
    groups.set(key,group);
  }
  return [...groups.values()].map(g=>g.row);
}
export function withMenu(rows:PairResult[],pairs:Pairing[]){
  const historical=new Map(rows.map(row=>[pairKey(row,row.target),row]));
  const current=pairs.map(p=>{
    const ref={source:p.sourceId,target:p.targetId,scope:p.scope};
    const key=pairKey(ref,p.targetId),row=historical.get(key);
    historical.delete(key);
    return {...ref,seen:0,opened:0,added:0,...row,current:true};
  });
  return [...current,...[...historical.values()].map(row=>({...row,current:false}))];
}

// The presentation stores only totals, never synthetic guest observations.
export function previewPairings(events:readonly AnalyticsEvent[],pairs:Pairing[]):PairResult[]{
  const rows=pairs.map(p=>({source:p.sourceId,target:p.targetId,scope:p.scope,seen:0,opened:0,added:0}));
  const sources=new Map<string,PairResult[]>();
  for(const row of rows){
    if(!sources.has(row.source))sources.set(row.source,[]);
    sources.get(row.source)!.push(row);
  }
  function hash(key:string){
    let h=2166136261;
    for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619);
    return h>>>0;
  }
  for(const ev of events){
    if(ev.event_type!=='dish_impression'||!ev.dish_id)continue;
    const group=sources.get(ev.dish_id);
    if(!group)continue;
    const seed=ev.guest_session_id+'|'+ev.dish_id;
    if(hash(seed)%100>=64)continue;
    const expanded=hash(seed+'list')%100<48;
    for(const [index,row] of group.entries()){
      if(index&&!expanded)break;
      row.seen++;
      if(hash(seed+row.target)%100<20+hash(row.target)%32){
        row.opened++;
        if(hash(row.target+seed)%100<25+hash(row.source)%35)row.added++;
      }
    }
  }
  return rows;
}
