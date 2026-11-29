import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AnalyticsRecorder,LocalAnalyticsRepository,aggregateAnalytics,analyticsPeriod,currentWishlistValue,exampleAnalytics,isAnalyticsEvent,localDateKey} from '../src/analytics.ts';

const now=Date.parse('2026-11-29T18:00:00Z'), period=analyticsPeriod(14,now,'Europe/Paris');
const menu=[{id:'a',name:'Dish A',category:'raw',price:.1},{id:'b',name:'Dish B',category:'raw',price:.2},{id:'c',name:'Dish C',category:'desserts',price:5}];
function store(){
 const map=new Map();
 return {get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
}
let sequence=0;
const ev=(type,session='s',dish=null,metadata={},at='2026-11-29T12:00:00.000Z')=>({event_id:'event-'+(++sequence),event_type:type,schema_version:1,restaurant_id:'mizora',table_id:'7',table_visit_id:'visit-7',guest_session_id:session,dish_id:dish,occurred_at:at,metadata});
const change={quantity_before:0,quantity_after:1,unit_price:.1,currency:'USD'};

test('events validate schema, UTC, metadata, claims and quantities and deduplicate immutable IDs',()=>{
 const storage=store(),repo=new LocalAnalyticsRepository(storage,'mizora');
 const event=ev('wishlist_add','s','a',change);
 assert.equal(repo.append(event),true);assert.equal(repo.append(event),false);assert.equal(repo.list().length,1);
 for(const invalid of [{...event,schema_version:2},{...event,occurred_at:'2026-11-29T12:00:00+01:00'},{...event,metadata:{...change,email:'guest@example.org'}},{...event,metadata:{...change,quantity_after:0}},{...event,table_visit_id:null}])assert.equal(isAnalyticsEvent(invalid),false);
 assert.throws(()=>repo.append({...event,restaurant_id:'other'}),RangeError);
 assert.equal(new LocalAnalyticsRepository(storage,'other').list().length,0);
});

test('session IDs persist across reload and rotate at inactivity or a new table visit',()=>{
 let time=now,uid=0;const storage=store(),sessions=store(),repo=new LocalAnalyticsRepository(storage,'mizora');
 const recorder=new AnalyticsRecorder(repo,sessions,'mizora',()=>time,()=>`id-${++uid}`);
 recorder.context('7','v7');recorder.record('menu_open',null,{language:'en'});const id=recorder.session.id;
 const reload=new AnalyticsRecorder(repo,sessions,'mizora',()=>time,()=>`id-${++uid}`);
 reload.context('7','v7');assert.equal(reload.session.id,id);
 assert.equal(reload.impression('a','overview'),true);assert.equal(reload.impression('a','explore'),false);
 time+=30*60_000;reload.context('7','v7');assert.notEqual(reload.session.id,id);
 const next=reload.session.id;reload.context('8','v8');assert.notEqual(reload.session.id,next);
 assert.equal(repo.list().length,2,'session expiry preserves historical events');
});

test('known values distinguish opens, unique sessions, quantities, removals and ordered impression attribution',()=>{
 const events=[ev('menu_open','s1',null,{language:'en'}),ev('menu_open','s1',null,{language:'en'}),ev('menu_open','s2',null,{language:'de'}),
  ev('dish_impression','s1','a',{mode:'overview',visible_ratio:.5,visible_ms:1000}),ev('dish_impression','s2','a',{mode:'explore',visible_ratio:1,visible_ms:1400}),
  ev('wishlist_add','s1','a',change),ev('wishlist_increase','s1','a',{...change,quantity_before:1,quantity_after:2}),
  ev('wishlist_remove','s1','a',{...change,quantity_before:2,quantity_after:0}),ev('dish_interaction','s2','a',{kind:'nutrition'}),
  ev('wishlist_add','unopened','b',change),ev('dish_impression','unopened','b',{mode:'overview',visible_ratio:1,visible_ms:1000},'2026-11-29T12:01:00.000Z')];
 const result=aggregateAnalytics([...events,events[0]],menu,'mizora',period);
 assert.equal(result.menuViews,3);assert.equal(result.sessions,2);assert.equal(result.additions,2);assert.equal(result.increases,1);assert.equal(result.removals,1);assert.equal(result.interactions,1);
 assert.equal(result.sessionRate,.5);assert.equal(result.dishes[0].views,2);assert.equal(result.dishes[0].addRate,.5);
 assert.equal(result.dishes[1].addSessions,0,'add before impression is unattributed');
 assert.equal(result.dishes[1].uniqueAdds,1,'popularity retains actual add sessions even without a preceding impression');
 assert.deepEqual(aggregateAnalytics([...events].reverse(),menu,'mizora',period).dishes,result.dishes,'equal timestamps are independent of enumeration order');
 assert.equal(result.tables[0].visits,1);assert.equal(result.languages[0].count,2);
 const empty=aggregateAnalytics([],menu,'mizora',period);assert.equal(empty.sessionRate,null);assert.equal(empty.dishes[0].addRate,null);
});

test('period uses local calendar dates across UTC boundaries and DST and rejects other restaurants',()=>{
 assert.equal(localDateKey('2026-11-28T23:30:00.000Z','Europe/Paris'),'2026-11-29');
 assert.equal(analyticsPeriod(7,Date.parse('2026-10-26T10:00:00Z'),'Europe/Paris').start,'2026-10-20');
 const events=[ev('menu_open','s',null,{language:'en'},'2026-11-15T23:30:00.000Z'),ev('menu_open','s',null,{language:'en'},'2026-11-15T21:30:00.000Z')];
 events.push({...events[0],event_id:'other',restaurant_id:'other'});
 const result=aggregateAnalytics(events,menu,'mizora',period);assert.equal(result.menuViews,1);assert.equal(result.daily[0].value,1);
});

test('minimum sample and median cohort classify all four quadrants with correct axes',()=>{
 const dishes=Array.from({length:5},(_,i)=>({id:`d${i}`,name:`Dish ${i}`,category:i<4?'main':'other',price:1}));
 const events=[];
 for(const [index,views,adds] of [[0,30,24],[1,90,72],[2,40,4],[3,100,10],[4,29,29]]){
  for(let i=0;i<views;i++){
   events.push(ev('dish_impression',`s${i}`,`d${index}`,{mode:'overview',visible_ratio:1,visible_ms:1000}));
   if(i<adds)events.push(ev('wishlist_add',`s${i}`,`d${index}`,change));
  }
 }
 const result=aggregateAnalytics(events,dishes,'mizora',period);
 assert.deepEqual(result.dishes.map(d=>d.quadrant),['Hidden Gems','Stars','Quiet','Viewed, Not Added','Insufficient data']);
 assert.equal(result.thresholds.views,65);assert.equal(result.thresholds.rate,.45);assert.equal(result.thresholds.cohort,4);
 assert.equal(aggregateAnalytics(events,dishes,'mizora',period,'other').thresholds.cohort,0);
});

test('current wishlist value uses active restaurant visits, real prices and minor units',()=>{
 const visits=[{id:'v',restaurantId:'mizora',table:7,currency:'USD',updatedAt:now,items:{a:3,b:1}}];
 assert.deepEqual(currentWishlistValue(visits,menu,'mizora','USD',now),{value:.5,units:4});
 assert.equal(currentWishlistValue(visits,menu,'mizora','USD',now+30*60_000).value,0);
 assert.equal(currentWishlistValue(visits,menu,'other','USD',now).value,0);
});

test('illustrative fixtures are deterministic, valid and remain outside local storage',()=>{
 const storage=store(),repo=new LocalAnalyticsRepository(storage,'mizora');
 const data=exampleAnalytics(menu,'mizora',now,'Europe/Paris');assert.deepEqual(data,exampleAnalytics(menu,'mizora',now,'Europe/Paris'));
 assert.ok(data.every(isAnalyticsEvent));assert.equal(repo.list().length,0);
});

test('a single eligible dish stays unclassified and period-scoped attribution excludes older impressions',()=>{
 const events=[];
 for(let i=0;i<30;i++)events.push(ev('dish_impression',`s${i}`,'c',{mode:'overview',visible_ratio:1,visible_ms:1000}));
 const single=aggregateAnalytics(events,menu,'mizora',period,'desserts');
 assert.equal(single.thresholds.cohort,1);assert.equal(single.dishes[0].quadrant,'Insufficient data');
 const old=ev('dish_impression','old','a',{mode:'overview',visible_ratio:1,visible_ms:1000},'2026-10-01T12:00:00.000Z');
 const result=aggregateAnalytics([old,ev('wishlist_add','old','a',change)],menu,'mizora',period);
 assert.equal(result.dishes[0].views,0);assert.equal(result.dishes[0].addSessions,0);assert.equal(result.dishes[0].addRate,null);
});

test('unreadable JSON is retained while storage access failures surface instead of fabricated empty analytics',()=>{
 const storage=store(),repo=new LocalAnalyticsRepository(storage,'mizora');
 storage.setItem(repo.prefix+'broken','not-json');
 assert.deepEqual(repo.list(),[]);assert.equal(storage.length,1);
 storage.getItem=()=>{throw Error('storage blocked');};assert.throws(()=>repo.list());
 const recorder=new AnalyticsRecorder(repo,store(),'mizora',()=>now,()=>`id-${++sequence}`);
 recorder.context('7','v');assert.equal(recorder.record('menu_open',null,{language:'en'}),false);assert.equal(recorder.available,false);
});
