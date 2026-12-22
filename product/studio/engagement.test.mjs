import {test} from 'node:test';
import assert from 'node:assert/strict';
import {guestSignals} from './engagement.ts';
import {simulate,sampleLikes} from './sample.ts';
import {summarize} from './measure.ts';
import {analyticsPeriod,aggregateAnalytics,isAnalyticsEvent} from '../src/analytics.ts';

test('Explore counts only active time and keeps it with the correct dish', t=>{
 let clock=1000, tick, focused=true;
 t.mock.method(performance,'now',()=>clock);
 globalThis.window=Object.assign(new EventTarget(),{setInterval(fn,ms){assert.equal(ms,10000);tick=fn;}});
 globalThis.document=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>focused});
 t.after(()=>{delete globalThis.window;delete globalThis.document;});
 const events=[];
 const meter=guestSignals('mizora',event=>events.push(event),async()=>[]);
 meter.focus('a','visit');
 clock+=1200;
 meter.focus('a','visit');
 clock+=300;
 focused=false;
 window.dispatchEvent(new Event('blur'));
 clock+=8000;
 focused=true;
 window.dispatchEvent(new Event('focus'));
 clock+=2000;
 document.hidden=true;
 document.dispatchEvent(new Event('visibilitychange'));
 clock+=8000;
 document.hidden=false;
 document.dispatchEvent(new Event('visibilitychange'));
 clock+=500;
 meter.focus(); // dialog opened
 window.dispatchEvent(new Event('pointerdown'));
 clock+=4000;
 meter.focus('a','visit');
 clock+=1200;
 meter.focus('b','visit');
 for(let i=0;i<5;i++){clock+=10000;tick();}
 window.dispatchEvent(new Event('pointerdown'));
 clock+=600;
 meter.focus();
 assert.deepEqual(events.map(e=>[e.dish_id,e.ms]),[
  ['a',1500],['a',2000],['a',500],['a',1200],
  ['b',10000],['b',10000],['b',10000],['b',600]
 ]);
});

test('sample visits agree across both dashboards across a daylight saving change',()=>{
 const period=analyticsPeriod(7,Date.parse('2026-03-09T01:00Z'),'America/New_York');
 const menu=['a','b','draft'].map(id=>({id,name:id,category:'test',live:id!=='draft',price:12}));
 const {events,rows,changes,products}=simulate('mizora',menu,period);
 assert.ok(events.length>0&&events.every(isAnalyticsEvent));
 assert.deepEqual(products.map(p=>p.id),['a','b']);
 assert.equal(products[0].likes,sampleLikes('mizora','a'));
 const platform=summarize(rows,products,changes,period);
 const owner=aggregateAnalytics(events,menu,'mizora',period);
 assert.deepEqual([platform.sessions,platform.selected,platform.views],[owner.sessions,owner.addSessions,owner.dishes.reduce((n,d)=>n+d.views,0)]);
 assert.deepEqual(platform.daily.map(d=>d.opens),owner.daily.map(d=>d.value));
 assert.ok(platform.ms>0);
});
