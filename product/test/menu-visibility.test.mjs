import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyticsPeriod,eventsInPeriod,aggregateAnalytics} from '../src/analytics.ts';
import {menuVisibility} from '../src/menu-visibility.ts';
import {menuVisibilityView} from '../src/menu-visibility-view.ts';
import {simulate} from '../studio/sample.ts';

const menu=['a','b','c','draft'].map((id,i)=>({id,category:i<2?'mains':'sides',live:id!=='draft',price:10}));
const period={start:'2026-03-01',end:'2026-03-07',days:7,timeZone:'UTC'};
let next=1;
function event(sid,dish=null,second=0,kind=dish?'dish_impression':'menu_open'){
  const metadata=kind==='menu_open'?{language:'en'}:kind==='dish_impression'?{mode:'overview',visible_ratio:.5,visible_ms:1000}:
    {quantity_before:0,quantity_after:1,unit_price:5,currency:'USD'};
  return {event_id:'event'+next++,restaurant_id:'venue',schema_version:1,guest_session_id:sid,
    table_id:'7',table_visit_id:'shared',dish_id:dish,event_type:kind,
    occurred_at:new Date(Date.parse('2026-03-02T18:00Z')+second*1000).toISOString(),metadata};
}
const windowOf=events=>eventsInPeriod(events,'venue',period);
const rows=[event('one'),event('one'),event('one','a',2),event('one','a',4),event('one','b',3),
  event('one','a',1,'wishlist_add'),event('one','b',3,'wishlist_add'),event('one','b',5,'wishlist_add'),
  event('two'),event('two','draft'),event('three'),event('three','a'),event('three','c'),
  event('four'),event('four','c'),event('no-open','a'),event('one','removed')];

test('Reach counts distinct menu sessions, including zero-view visits, and uses the current menu',()=>{
 const r=menuVisibility(windowOf([...rows,{...event('other'),restaurant_id:'other'},event('late',null,10*86400),
  {...event('two','c'),metadata:{mode:'overview',visible_ratio:.4,visible_ms:1000}}]),menu);
 assert.deepEqual([r.visits,r.noViews,r.itemCount,r.views,r.categoryViews],[4,1,3,5,4]);
 assert.deepEqual(r.categories.map(c=>[c.id,c.viewed,c.saved]),[['mains',2,1],['sides',2,0]]);
 assert.deepEqual(r.categories[0].items.map(i=>[i.id,i.viewed,i.saved]),[['a',2,0],['b',1,1]]);
});
test('Category comparison has disjoint audiences and same-item saves only',()=>{
 const r=menuVisibility(windowOf([...rows,event('three','b',3,'wishlist_add'),event('three','c',2,'wishlist_add')]),menu,'mains');
 assert.deepEqual([r.visits,r.totalVisits,r.views,r.categories[0].saved],[2,4,4,1]);
 assert.deepEqual([r.categories[1].viewed,r.categories[1].otherViews,r.categories[1].saved],[1,1,1]);
 assert.equal(menuVisibility(windowOf(rows),menu,'old').audience,'all');
});
const ctx={categoryId:'sides',sort:'most',minimumViews:30,category:String,name:String,glyph:()=>'',photo:()=>'',escape:String,canFeature:()=>true};
test('No manufactured percentages, advice or division by zero for small or empty samples',()=>{
 for(const r of [menuVisibility([],menu),menuVisibility(windowOf(rows),[]),menuVisibility(windowOf([event('a')]),menu),
   menuVisibility(windowOf([event('a')]),menu,'sides'),menuVisibility(windowOf(rows),menu,'mains')]){
  assert.doesNotMatch(menuVisibilityView(r,ctx),/NaN|Infinity|0 \/ 0|op-feature/);
 }
});
test('MIZORA preview metrics match the existing reports across 7, 14 and 30 days',()=>{
 const dishes=['mizora','mizora-drinks'].flatMap(f=>JSON.parse(readFileSync(new URL('../public/'+f+'.json',import.meta.url))).dishes);
 for(const days of [7,14,30]){
  const range=analyticsPeriod(days,Date.parse('2026-03-10T12:00Z'),'America/New_York');
  const {events}=simulate('mizora',dishes,range);
  const window=eventsInPeriod(events,'mizora',range);
  const r=menuVisibility(window,dishes);
  const summary=aggregateAnalytics(events,dishes.filter(d=>d.live),'mizora',range);
  assert.ok(r.visits>0&&r.categories.length>2);
  assert.equal(r.visits,summary.sessions);
  assert.equal(r.views,summary.dishes.reduce((s,d)=>s+d.views,0));
  for(const category of r.categories){
   assert.ok(category.saved<=category.viewed&&category.viewed<=r.visits);
   for(const d of category.items){
    const row=summary.dishes.find(item=>item.id===d.id);
    assert.deepEqual([d.viewed,d.saved],[row.views,row.addSessions]);
   }
  }
  const html=menuVisibilityView(r,{...ctx,categoryId:'desserts',canFeature:()=>false});
  assert.doesNotMatch(html,/op-feature|NaN|Infinity/);
 }
});
