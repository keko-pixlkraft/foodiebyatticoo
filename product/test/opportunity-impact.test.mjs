import test from 'node:test';
import assert from 'node:assert/strict';
import {changeLog,comparisonDays,illustrativeResults,measureChange,coverageEdit,replacement} from '../src/opportunity-impact.ts';
import {ready} from '../src/impact-view.ts';
import {firstFeatureDay} from '../src/moments.ts';
import {eventsInPeriod,aggregateAnalytics} from '../src/analytics.ts';
import {summarizeFilters} from '../src/filter-intelligence.ts';
import {summarizePairings} from '../src/pairing-analytics.ts';

const zone='America/New_York', day='2026-03-08', end='2026-03-16';
const run=(change,events=[],history=[change],today=end)=>measureChange(change,history,events,'mizora','demo',
 {end:today,timeZone:zone},{eventsInPeriod,aggregateAnalytics,summarizeFilters,summarizePairings});
const feature={kind:'feature',id:'dish',day};
let serial=0;
function event(type,metadata,dish='dish',stamp='2026-03-07T17:00:00.000Z',sid='v1'){
 return {event_type:type,event_id:'e'+(++serial),restaurant_id:'mizora',guest_session_id:sid,
  table_id:null,table_visit_id:null,schema_version:1,occurred_at:stamp,dish_id:dish,metadata};
}
const view={mode:'explore',visible_ratio:1,visible_ms:1200};
const save={quantity_before:0,quantity_after:1,unit_price:25,currency:'USD'};
const criteria={preferences:['vegan'],exclude:[],special:false,price:null,currency:'USD',category:'starters',
  spice:null,calorie:null,collection:null,food:0,drinks:0,foodAvailable:2,available:2};
test('matched calendar weeks across DST exclude the edit day, today and other venues',()=>{
 assert.deepEqual(comparisonDays(day,end),{start:'2026-03-01',end:'2026-03-07',next:'2026-03-09',finish:'2026-03-15',elapsed:7});
 const events=[event('menu_open',{language:'en'},null),event('dish_impression',view),event('dish_impression',view),
  event('wishlist_add',save),event('dish_impression',view,'dish','2026-03-07T19:00:00.000Z','no-menu-open'),
  ...['2026-03-08T05:10','2026-03-09T03:59','2026-03-09T04:00','2026-03-16T04:00'].map(t=>event('menu_open',{language:'en'},null,t+':00.000Z','s'+serial))];
 const result=run(feature,[...events,{...events[0],restaurant_id:'other',guest_session_id:'x',event_id:'other'}]);
 assert.deepEqual([result.before.total,result.before.opened,result.before.saved,result.after.total],[1,1,1,1]);
 assert.equal(ready(result),false);
 assert.equal(run(feature,events,[feature],'2026-03-09').after.total,0);
 assert.equal(run(feature,events,[feature,{...feature,day:'2026-03-10'}]).interrupted,true);
});
test('pairing reassignment uses only scoped opens and attributable saves for the correct target',()=>{
 const edit=replacement('dish',['a','b'],['a','c']);
 assert.equal(replacement('dish',['a','b'],['b','a']),null);
 assert.equal(replacement('dish',['a'],['a','b']),null);
 const ref={source:'dish',scope:'demo'};
 const actions=(id,stamp)=>[event('pairing_seen',ref,id,stamp),event('pairing_opened',ref,id,stamp),event('wishlist_add',{...save,pairing:ref},id,stamp)];
 const result=run({...edit,day},[...actions('b'),...actions('c'),...actions('c','2026-03-10T12:00:00.000Z'),
   event('pairing_opened',{...ref,scope:'restaurant'},'b',undefined,'v2')]);
 assert.deepEqual(result.before,{total:1,opened:1,saved:1});
 assert.deepEqual(result.after,result.before);
});
test('coverage keeps the same search and counts a repeat visit only once',()=>{
 const visits=Array.from({length:5},(_,i)=>event('filters_applied',criteria,null,undefined,'s'+i));
 const row=summarizeFilters(visits).combinations[0];
 assert.equal(coverageEdit(row,'Vegan',criteria,criteria),null);
 const edit=coverageEdit(row,'Vegan',criteria,{food:1,drinks:0});
 const result=run({...edit,day},[...visits,visits[0],event('filters_applied',{...criteria,price:20},null),
   event('filters_applied',{...criteria,food:1},null,'2026-03-10T12:00:00.000Z')]);
 assert.deepEqual([result.before.total,result.before.opened,result.after.total,result.after.opened],[5,5,1,0]);
});
test('scheduled picks start on the first eligible service and a paused draft is never counted',()=>{
 const schedule={timeZone:zone,weekdays:[1],start:'17:00',end:'19:00',startDate:null,endDate:null};
 const c={kind:'featured',visible:true,status:'published',schedule};
 const now=Date.parse('2026-03-08T22:00:00Z');
 assert.equal(firstFeatureDay(c,now,zone),'2026-03-09');
 assert.equal(firstFeatureDay({...c,status:'draft'},now,zone),null);
 assert.equal(firstFeatureDay({...c,status:'paused'},now,zone),null);
 assert.equal(firstFeatureDay(c,Date.parse('2026-03-09T23:10:00Z'),zone),'2026-03-16');
 assert.equal(firstFeatureDay(c,Date.parse('2026-03-09T21:10:00Z'),zone),'2026-03-09');
});
test('markers survive reload, cancel, deduplicate and stay isolated by venue and scope',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const log=changeLog(storage,'mizora','demo');
 log.record(feature,day,'pick');log.record(feature,day,'pick');
 assert.equal(changeLog(storage,'mizora','demo').read().length,1);
 assert.equal(changeLog(storage,'mizora','restaurant').read().length,0);
 assert.equal(changeLog(storage,'other','demo').read().length,0);
 log.stopFeature('pick','2026-03-07');assert.equal(log.read().length,0);
 log.record(feature,day,'pick');log.stopFeature('pick','2026-03-10');
 assert.equal(run(log.read()[0]).interrupted,true);
});
test('each preview is explainable and final conclusions wait for a full week',()=>{
 for(const r of illustrativeResults(end)){
  assert.equal(ready(r),true);
  assert.equal(ready({...r,elapsed:6}),false);
  assert.equal(ready({...r,interrupted:true}),false);
  assert.equal(ready({...r,before:{total:9,opened:5,saved:1}}),false);
 }
});
