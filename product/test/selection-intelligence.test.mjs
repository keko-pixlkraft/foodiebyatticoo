import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {previewSelections, recordedSelections} from '../src/selection-intelligence.ts';
import {eventsInPeriod} from '../src/analytics.ts';
import {selectionView} from '../src/selection-view.ts';

const menu=['a','b','c'].map(id=>({id,category:id==='c'?'vegetables':'earth',price:15,live:true}));
const period={start:'2026-03-01',end:'2026-03-07',days:7,timeZone:'UTC'};
const start=Date.parse('2026-03-02T18:00Z');
const at=t=>new Date(start+t*60000).toISOString();
let index=0;
function event(id,t,from,to,visit='1',device='one'){
  return {event_id:'row'+index++,restaurant_id:'venue',schema_version:1,guest_session_id:device,table_id:'3',table_visit_id:'visit'+visit,
    occurred_at:at(t),dish_id:id,event_type:!from?'wishlist_add':!to?'wishlist_remove':to>from?'wishlist_increase':'wishlist_decrease',
    metadata:{quantity_before:from,quantity_after:to,unit_price:15,currency:'USD'}};
}
const report=(events,blocked=[])=>recordedSelections(eventsInPeriod(events,'venue',period),menu,blocked,start+60*60000);
test('One shared selection, count each item once, including removal and re-add',()=>{
 const first=event('a',1,0,1);
 const r=report([event('a',4,1,0),first,first,event('a',2,1,2),event('a',3,2,1),event('a',5,0,1,'1','two')]);
 assert.equal(r.visits,1);
 assert.deepEqual(r.dishes,[{id:'a',saved:1,kept:1,returned:1,matched:0,paid:0,amount:0}]);
});
test('Active, partial, duplicated, off-period and other venue records do not inflate totals',()=>{
 const first=event('b',0,0,1);
 const r=report([first,first,event('b',40,1,0),event('a',3,1,2,2),event('a',-3000,0,1,3),
   {...event('a',4,0,1,4),restaurant_id:'elsewhere'},event('a',2,0,1,5),event('a',6,1,0,5)]);
 assert.deepEqual(r.dishes.map(d=>[d.id,d.saved,d.kept]),[['a',1,0]]);
});
test('Only the immediate same-device switch, within five minutes and same category, counts',()=>{
 const events=[];
 for(let i=0;i<35;i++){
  events.push(event('a',0,0,1,i),event('a',1,1,0,i),event(i<26?'b':'c',i<16?4:8,0,1,i,i<6||i>=16?'one':'two'));
 }
 assert.equal(report(events).alternatives[0].count,6);
 assert.equal(report(events.slice(0,81)).alternatives.length,0);
});
test('Organic suggestions compare both groups, ignore existing and observed recommendations',()=>{
 const events=[];
 for(let i=0;i<80;i++){
  events.push(event(i<40?'a':'b',0,0,1,i));
  if(i<20||i>=75)events.push(event('c',1,0,1,i));
 }
 const r=report(events);
 assert.equal(r.organic.length,1);assert.equal(r.organic[0].lift,4);
 assert.equal(report(events,[{source:'c',target:'a'}]).organic.length,0);
 events[1].metadata.pairing={source:'a',scope:'restaurant'};
 assert.equal(report(events).organic.length,0);
 const view=selectionView(r,{escape:String,photo:String,name:String,money:String,canDraft:()=>true,showPOS:true});
 assert.doesNotMatch(view,/POS only|Item sales|Simulated checks/);
});
test('MIZORA fixtures reconcile at every reporting window and never enter recorded activity',()=>{
 const dishes=['mizora','mizora-drinks'].flatMap(f=>JSON.parse(readFileSync(new URL('../public/'+f+'.json',import.meta.url))).dishes);
 for(const days of [7,14,30]){
  const r=previewSelections(days,dishes,[{source:'mizora-23',target:'mizora-24'}]);
  assert.ok(r.organic.length&&r.alternatives.length);
  for(const d of r.dishes){
   assert.ok(d.saved>=d.kept&&d.kept>=d.matched&&d.matched>=d.paid);
   assert.equal(d.amount,d.paid*Math.round(dishes.find(p=>p.id===d.id).price*100));
  }
  for(const c of r.organic)assert.ok(c.pairedChecks<=c.sourceChecks&&c.pairedChecks<=c.together);
 }
 assert.equal(report([]).dishes.length,0);
});
