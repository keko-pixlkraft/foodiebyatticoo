import{test}from'node:test';import assert from'node:assert/strict';import fs from'node:fs';import{matchesDeclaredGuestFilters}from'../src/prototype.ts';
const dishNames=JSON.parse(fs.readFileSync(new URL('../data/fm05-dish-names.json',import.meta.url)));
const filters={preferences:['kosher'],exclude:[],spice:null,calorie:null,price:null};
test('Kosher requires its own restaurant confirmation; combines with other requirements',()=>{for(const d of [{},{dietary:{kosher:true}},{dietary:{kosher:true},dietaryVerified:true},{kosherVerified:true}])assert.equal(matchesDeclaredGuestFilters(d,filters,[]),false);const declared={dietary:{kosher:true,vegan:true},kosherVerified:true};assert.equal(matchesDeclaredGuestFilters(declared,filters,[]),true);assert.equal(matchesDeclaredGuestFilters(declared,{...filters,preferences:['kosher','vegan']},[]),false);assert.equal(matchesDeclaredGuestFilters({...declared,dietaryVerified:true},{...filters,preferences:['kosher','vegan']},[]),true);});
test('six-language menu and icon data retains identities and translated descriptions',()=>{for(const file of ['mizora.json','mizora-drinks.json']){const menu=JSON.parse(fs.readFileSync(new URL('../public/'+file,import.meta.url)));for(const d of menu.dishes){assert.notEqual(d.kosherVerified,true);for(const l of ['ru','fr','pt-BR']){assert.equal(d.translations[l].name,dishNames[d.id][l]);assert.equal(typeof d.translations[l].summary,'string');}}for(const c of menu.categories)for(const l of ['ru','fr','pt-BR'])assert.ok(c[l]);}const m=JSON.parse(fs.readFileSync(new URL('../public/assets/icons-v2/ICON_MANIFEST.json',import.meta.url)));assert.ok(m.preferences.some(i=>i.key==='kosher'));for(const i of [...m.preferences,...m.allergens])for(const l of ['en','de','es','ru','fr','pt-BR'])assert.ok(i.full[l]);});

import {isAnalyticsEvent,aggregateAnalytics} from '../src/analytics.ts';
import {restaurantChargeDefaults,selectionEstimate} from '../src/prototype.ts';
import {initialMoments,itemPrice} from '../src/moments.ts';
test('all six language events remain valid and attributable without invented counts',()=>{
 const events=['en','de','es','ru','fr','pt-BR'].map((language,i)=>({event_id:'fm05-'+i,event_type:'menu_open',schema_version:1,restaurant_id:'mizora',table_id:null,table_visit_id:null,guest_session_id:'session-'+i,dish_id:null,occurred_at:'2026-12-08T12:00:00.000Z',metadata:{language}}));
 assert.ok(events.every(isAnalyticsEvent));
 const summary=aggregateAnalytics(events,[],'mizora',{start:'2026-12-08',end:'2026-12-08',days:1,timeZone:'UTC'});
 assert.equal(summary.menuViews,6);assert.deepEqual(summary.languages.map(x=>[x.language,x.count]),events.map(x=>[x.metadata.language,1]));
});
test('MIZORA tax defaults, quantity arithmetic and six Happy Hour prices are retained',()=>{
 assert.equal(selectionEstimate({dish:2},new Map([['dish',50]]),'USD',restaurantChargeDefaults('mizora')).totalMinor,11880);
 const moments=initialMoments('mizora',true);
 for(const [suffix,regular,promo] of [['01',22,18],['12',19,16],['19',20,17],['16',21,18],['22',19,16],['04',29,24]]){
  const dish={id:'mizora-drink-'+suffix,price:regular,pricing:{priceCents:regular*100,source:'proposed_demo'}};
  assert.equal(itemPrice(dish,moments,Date.parse('2026-12-02T22:00:00Z')).priceCents,promo*100);
 }
});

import {refreshDefaultDishNames} from '../src/prototype.ts';
test('new locale defaults preserve an owner recipe and explicit translated copy',()=>{
 const seed={id:'dish',name:'Dish',summary:'Seed recipe',translations:{ru:{name:'Dish',summary:'Базовый рецепт'}}};
 const [owner]=refreshDefaultDishNames([{id:'dish',name:'Dish',summary:'Owner recipe',translations:{}}],[seed]);assert.equal(owner.summary,'Owner recipe');assert.equal(owner.translations.ru.summary,undefined);
 const [saved]=refreshDefaultDishNames([{id:'dish',name:'Dish',summary:'Owner recipe',translations:{ru:{summary:'Рецепт владельца'}}}],[seed]);assert.equal(saved.translations.ru.summary,'Рецепт владельца');
});
