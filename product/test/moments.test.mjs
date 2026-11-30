import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initialMoments,scheduleActive,campaignStatus,campaignConflicts,validateCampaign,itemPrice,itemAvailable,pairingFor,validatePairing,LocalMomentsRepository} from '../src/moments.ts';
const stamp=value=>Date.parse(value);
const baseSchedule={timeZone:'America/New_York',weekdays:[1],start:'17:00',end:'19:00',startDate:null,endDate:null};
const item={id:'drink',restaurantId:'mizora',kind:'drink',live:true,price:22,pricing:{currency:'USD',priceCents:2200,source:'proposed_demo'},serving:{format:'glass'}};
const food={id:'food',restaurantId:'mizora',live:true,price:32};
const campaign=(overrides={})=>({id:'offer',restaurantId:'mizora',scope:'restaurant',kind:'happy_hour',title:'Test offer',status:'published',visible:true,priority:10,schedule:baseSchedule,items:[{itemId:'drink',promotionalCents:1800}],...overrides});
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};

test('schedule boundaries, weekdays and explicit timezone',()=>{
 assert.equal(scheduleActive(baseSchedule,stamp('2026-11-30T21:59:59Z')),false);
 assert.equal(scheduleActive(baseSchedule,stamp('2026-11-30T22:00:00Z')),true);
 assert.equal(scheduleActive(baseSchedule,stamp('2026-12-01T00:00:00Z')),false);
 assert.equal(scheduleActive({...baseSchedule,timeZone:null},stamp('2026-11-30T23:00:00Z')),false);
 assert.equal(scheduleActive(baseSchedule,stamp('2026-12-01T23:00:00Z')),false);
});
test('overnight window belongs to its start weekday and date',()=>{
 const schedule={...baseSchedule,start:'22:00',end:'02:00',startDate:'2026-11-30',endDate:'2026-11-30'};
 assert.equal(scheduleActive(schedule,stamp('2026-12-01T06:59:00Z')),true);
 assert.equal(scheduleActive(schedule,stamp('2026-12-01T07:00:00Z')),false);
 assert.equal(campaignStatus(campaign({schedule}),stamp('2026-12-01T06:59:00Z')),'active');
});
test('DST follows restaurant wall time, including repeated autumn hour',()=>{
 const spring={...baseSchedule,weekdays:[0],start:'02:00',end:'04:00'};
 assert.equal(scheduleActive(spring,stamp('2026-03-08T06:59:00Z')),false);
 assert.equal(scheduleActive(spring,stamp('2026-03-08T07:30:00Z')),true);
 const autumn={...spring,start:'01:15',end:'01:45'};
 assert.equal(scheduleActive(autumn,stamp('2026-11-01T05:30:00Z')),true);
 assert.equal(scheduleActive(autumn,stamp('2026-11-01T06:30:00Z')),true);
});
test('demo pricing cannot affect restaurant mode; base price is restored and never mutated',()=>{
 const state={...initialMoments('mizora'),campaigns:[campaign({scope:'demo'})]};
 const now=stamp('2026-11-30T23:00:00Z');
 assert.equal(itemPrice(item,state,now).priceCents,2200);
 state.previewDemo=true;assert.equal(itemPrice(item,state,now).priceCents,1800);
 assert.equal(itemPrice(item,state,stamp('2026-12-01T00:00:00Z')).priceCents,2200);
 assert.equal(item.price,22);assert.equal(item.pricing.source,'proposed_demo');
 state.campaigns[0].status='paused';assert.equal(itemPrice(item,state,now).priceCents,2200);
});
test('conflicting prices require explicit distinct priority; discounts do not stack',()=>{
 const first=campaign(),second=campaign({id:'other',items:[{itemId:'drink',promotionalCents:1500}]});
 assert.match(validateCampaign(second,[item],[first],'mizora'),/priorit/);
 second.priority=20;assert.equal(validateCampaign(second,[item],[first],'mizora'),null);
 const state={...initialMoments('mizora'),campaigns:[first,second]};
 assert.equal(itemPrice(item,state,stamp('2026-11-30T23:00:00Z')).priceCents,1500);
 assert.equal(validateCampaign(campaign({schedule:{...baseSchedule,startDate:'2026-99-99'}}),[item],[],'mizora')?.startsWith('Check'),true);
 assert.match(validateCampaign(campaign({items:[{itemId:'drink',promotionalCents:2300}]}),[item],[],'mizora'),/promotional/);
});
test('overlap detection crosses midnight, dates and week boundary',()=>{
 const late=campaign({schedule:{...baseSchedule,start:'22:00',end:'02:00',startDate:'2026-11-30',endDate:'2026-11-30'}});
 const early=campaign({id:'next',schedule:{...baseSchedule,weekdays:[2],start:'01:00',end:'03:00',startDate:'2026-12-01',endDate:'2026-12-01'}});
 assert.equal(campaignConflicts(late,[early]).length,1);
 const sunday=campaign({schedule:{...baseSchedule,weekdays:[6],start:'22:00',end:'02:00'}});
 const monday=campaign({id:'sun',schedule:{...baseSchedule,weekdays:[0],start:'01:00',end:'03:00'}});
 assert.equal(campaignConflicts(sunday,[monday]).length,1);
});
test('service menus gate only configured items and respect pause',()=>{
 const service=campaign({kind:'lunch',items:[{itemId:'food',promotionalCents:null}]});
 const state={...initialMoments('mizora'),campaigns:[service]};
 assert.equal(itemAvailable(food,state,stamp('2026-11-30T23:00:00Z')),true);
 assert.equal(itemAvailable(food,state,stamp('2026-11-30T20:00:00Z')),false);
 assert.equal(itemAvailable(item,state,stamp('2026-11-30T20:00:00Z')),true);
 service.status='paused';assert.equal(itemAvailable(food,state,stamp('2026-11-30T20:00:00Z')),true);
});
test('pairings reject self/foreign/missing/unavailable drinks and preserve source IDs',()=>{
 const state=initialMoments('mizora');
 const pair={id:'p',restaurantId:'mizora',scope:'restaurant',sourceId:'food',targetId:'drink',published:true,verified:false};
 state.pairings=[pair];
 assert.equal(validatePairing(pair,[food,item],'mizora'),true);
 assert.equal(pairingFor('food',state,[food,item],Date.now()).targetId,'drink');
 assert.equal(validatePairing({...pair,targetId:'food'},[food,item],'mizora'),false);
 assert.equal(validatePairing(pair,[food,{...item,restaurantId:'other'}],'mizora'),false);
 assert.equal(pairingFor('food',state,[food,{...item,live:false}],Date.now()),null);
 assert.equal(pairingFor('food',state,[food],Date.now()),null);
});
test('local adapter scopes state and deduplicates impressions without changing analytics storage',()=>{
 const port=memory(),repo=new LocalMomentsRepository(port,'mizora'),other=new LocalMomentsRepository(port,'aurel-house');
 const state=initialMoments('mizora',true);repo.save(state);
 assert.equal(repo.load().previewDemo,true);assert.equal(other.load().previewDemo,false);
 assert.throws(()=>other.save(state),/mismatch/);
 const event={event_id:'impression:s:c',schema_version:1,event_type:'moment_impression',restaurant_id:'mizora',guest_session_id:'s',table_visit_id:null,table_id:null,dish_id:null,campaign_id:'c',pairing_id:null,scope:'demo',occurred_at:new Date().toISOString()};
 assert.equal(repo.append(event),true);assert.equal(repo.append(event),false);assert.equal(other.append(event),false);
 assert.equal(port.getItem('foodie:analytics:v1:mizora'),null);
});
test('Moments visibility enables the local demo default for fresh and legacy unconfigured MIZORA',()=>{
 const port=memory(),repo=new LocalMomentsRepository(port,'mizora');
 assert.equal(repo.load(true).previewDemo,true);
 const old=initialMoments('mizora',false);delete old.visibilityRevision;
 repo.save(old);const updated=repo.load(true);
 assert.equal(updated.previewDemo,true);assert.equal(updated.visibilityRevision,2);
 assert.deepEqual(updated.campaigns,old.campaigns);assert.deepEqual(updated.pairings,old.pairings);
});
test('Moments visibility preserves published restaurant offers during the legacy transition',()=>{
 const port=memory(),repo=new LocalMomentsRepository(port,'mizora');
 const old=initialMoments('mizora',false);delete old.visibilityRevision;
 old.campaigns.push(campaign());repo.save(old);
 const updated=repo.load(true);assert.equal(updated.previewDemo,false);assert.deepEqual(updated.campaigns,old.campaigns);
});
test('Moments visibility honors a subsequent explicit Owner restaurant-workspace choice',()=>{
 const port=memory(),repo=new LocalMomentsRepository(port,'mizora');
 const state=initialMoments('mizora',true);state.previewDemo=false;repo.save(state);
 assert.equal(repo.load(true).previewDemo,false);
 assert.equal(new LocalMomentsRepository(port,'aurel-house').load(false).previewDemo,false);
});
test('all actual sources are inventoried once, no fabricated drink declarations, and crops preserve full subject',async()=>{
 const catalog=JSON.parse(await readFile(new URL('../public/mizora-drinks.json',import.meta.url),'utf8'));
 assert.equal(catalog.actualAssetCount,26);assert.equal(catalog.dishes.length,26);
 assert.equal(new Set(catalog.dishes.map(d=>d.id)).size,26);assert.equal(new Set(catalog.dishes.map(d=>d.importSource.sha256)).size,26);
 for(const d of catalog.dishes){assert.equal(d.name,d.importSource.filename.slice(0,-4).trim());assert.equal(d.pricing.source,'proposed_demo');assert.equal(d.nutrition,null);assert.equal(d.allergensVerified,false);assert.deepEqual(d.dietary,{});if(d.live)assert.equal(Number.isSafeInteger(d.pricing.priceCents),true);const [x,y,w,h]=d.media.subjectCrop;assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=1.001&&y+h<=1.001);await readFile(new URL('../public/'+d.media.explore,import.meta.url));await readFile(new URL('../public/'+d.media.backdrop,import.meta.url));}
 assert.equal(catalog.dishes.filter(d=>!d.live).length,2);
});
