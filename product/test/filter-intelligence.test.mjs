import test from 'node:test';
import assert from 'node:assert/strict';
import {AnalyticsRecorder,analyticsPeriod,eventsInPeriod,isAnalyticsEvent} from '../src/analytics.ts';
import {searchSnapshot,summarizeFilters,previewFilters} from '../src/filter-intelligence.ts';

const now=Date.parse('2026-12-01T04:30:00Z');
const criteria={preferences:['vegan'],exclude:['Milk','Eggs'],price:20,calorie:null,spice:null};
const scope={category:null,collection:null,special:false,currency:'USD'};
const data=searchSnapshot([{price:27},{kind:'drink',price:20}],criteria,scope,(d,f)=>d.price<=f.price);
let next=0;
const make=(meta=data,sid='guest')=>({event_id:String(++next),event_type:'filters_applied',schema_version:1,restaurant_id:'mizora',
  table_id:null,table_visit_id:null,guest_session_id:sid,dish_id:null,occurred_at:new Date(now).toISOString(),metadata:meta});

test('accepts only known criteria, coherent counts, no table or guest notes',()=>{
 assert.ok(isAnalyticsEvent(make()));
 for(const extra of [{price:17},{exclude:['Fish','Fish']},{preferences:['custom']},{note:'sensitive'},{food:2},{drinks:-1},{spice:3},{calorie:301},
 {preferences:[],exclude:[],price:null}])assert.equal(isAnalyticsEvent(make({...data,...extra})),false);
 assert.equal(isAnalyticsEvent({...make(),table_id:'3',table_visit_id:'v3'}),false);
});
test('snapshots distinguish drinks-only matches from drink menus, and aggregate unique visits per search',()=>{
 assert.deepEqual([data.food,data.foodAvailable,data.drinks],[0,1,1]);
 const report=summarizeFilters([make(),make({...data,exclude:['Milk','Eggs'],drinks:0}),make({...data,collection:'drinks',foodAvailable:0},'other'),
 make({...data,price:40,drinks:0}),make({...data,price:40,drinks:0})]);
 assert.deepEqual([report.visits,report.combinations.length,report.beverages,report.empty,report.limited],[2,3,1,1,2]);
 assert.equal(report.choices.find(c=>c.value==='vegan').visits,2);
 assert.equal(report.choices.find(c=>c.value==='USD 40').empty,1);
});
test('separate filter key survives reload, rotates with visit and stays scoped to venue and local day',()=>{
 const session=new Map(),storage={getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)};
 const rows=[],repo={append:e=>{rows.push(e);return true;}};
 for(const t of ['7','7','8']){
  const recorder=new AnalyticsRecorder(repo,storage,'mizora',()=>now);
  recorder.context(t,'visit-'+t);recorder.search(data);
  assert.notEqual(rows.at(-1).guest_session_id,recorder.session.id);
  assert.equal(rows.at(-1).table_id,null);
 }
 assert.equal(rows[0].guest_session_id,rows[1].guest_session_id);
 assert.notEqual(rows[1].guest_session_id,rows[2].guest_session_id);
 const period=analyticsPeriod(7,now,'America/New_York');
 const scoped=eventsInPeriod([...rows,rows[0],{...make(),restaurant_id:'other'},{...make(),occurred_at:'2026-12-01T05:10:00.000Z'}],'mizora',period);
 assert.equal(scoped.length,3);
 assert.equal(summarizeFilters(scoped).visits,2);
 assert.ok(!JSON.stringify(summarizeFilters(scoped)).includes(rows[0].guest_session_id));
});
test('illustrations are deterministic, read only and empty without visits',()=>{
 const inputs=Array.from({length:50},(_,i)=>({...make({language:'en'},'example-'+i),event_type:'menu_open'}));
 const resolve=()=>data;
 const sample=previewFilters(inputs,resolve);
 assert.ok(sample.length&&sample.every(isAnalyticsEvent));
 assert.deepEqual(previewFilters(inputs,resolve),sample);
 assert.deepEqual(previewFilters([],resolve),[]);
 assert.ok(inputs.every(e=>e.event_type==='menu_open'));
});
