import {simulate,sampleLikes} from './sample.js';
import {summarize} from './measure.js';
import {guestSignals} from './engagement.js';
import type {MenuRecord,Period} from '../src/analytics.ts';

export const mizoraZone='America/New_York';

export function previewReport(venue:string){
 function make(menu:MenuRecord[],period:Period){
  const data=simulate(venue,menu,period);
  return {events:data.events,insights:summarize(data.rows,data.products,data.changes,period)};
 }
 let lastKey='',cached:ReturnType<typeof make>|undefined;
 return (menu:MenuRecord[],period:Period,empty=false)=>{
  const key=JSON.stringify([empty,period,menu.map(d=>[d.id,d.name,d.live,d.price,d.media?.overview])]);
  if(!cached||lastKey!==key){
   cached=make(empty?[]:menu,period);
   lastKey=key;
  }
  return cached;
 };
}

// Preview votes belong to the open presentation and never enter recorded activity.
export function previewReactions(venue:string,menu:()=>MenuRecord[],empty=false){
 const votes=new Set<string>();
 return guestSignals(venue,()=>{},async (_path,body)=>{
  if(body&&'item' in body&&typeof body.item==='string'&&'liked' in body){
   if(body.liked)votes.add(body.item);else votes.delete(body.item);
  }
  return menu().map(d=>({item:d.id,liked:votes.has(d.id),
   count:(empty?0:sampleLikes(venue,d.id))+Number(votes.has(d.id))}));
 });
}
