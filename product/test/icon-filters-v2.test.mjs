import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as rules from '../src/prototype.ts';
import {applyDemoFoodProfile} from '../src/menu-organization.ts';

test('maximum dish price is inclusive and rejects unknown or invalid prices', () => {
  assert.equal(typeof rules.matchesDishPriceLimit,'function');
  for(const limit of [20,40,60,80,100,150,200]){
    assert.equal(rules.matchesDishPriceLimit(limit,limit),true);
    assert.equal(rules.matchesDishPriceLimit(limit+.01,limit),false);
    assert.equal(rules.matchesDishPriceLimit(limit-.01,limit),true);
  }
  for(const price of [null,undefined,NaN,Infinity,-1,'20'])assert.equal(rules.matchesDishPriceLimit(price,20),false);
  assert.equal(rules.matchesDishPriceLimit(0,20),true);
  assert.equal(rules.matchesDishPriceLimit(undefined,null),true);
});

test('budget labels follow restaurant currency and guest language', () => {
  assert.equal(typeof rules.formatGuestPriceLimit,'function');
  assert.match(rules.formatGuestPriceLimit(20,'USD','en','Any'),/^≤.*\$20$/);
  assert.match(rules.formatGuestPriceLimit(20,'EUR','de','Beliebig'),/^≤.*20.*€$/);
  assert.doesNotMatch(rules.formatGuestPriceLimit(20,'EUR','de','Beliebig'),/\$/);
  assert.match(rules.formatGuestPriceLimit(20,'JPY','en','Any'),/¥20/);
  assert.equal(rules.formatGuestPriceLimit(null,'USD','es','Cualquiera'),'Cualquiera');
});

test('listed allergen exclusions combine with verified dietary preferences, budget, spice and calories', () => {
  assert.equal(typeof rules.matchesDeclaredGuestFilters,'function');
  const filters={preferences:['lactoseFree'],exclude:['Milk'],spice:1,calorie:500,price:20};
  const dish={price:20,allergens:['Soy'],allergensVerified:true,dietaryVerified:true,dietary:{lactoseFree:true,spice:1},nutrition:{kcal:499,source:'sample'}};
  const known=['Soy','Milk'];
  assert.equal(rules.matchesDeclaredGuestFilters(dish,filters,known),true);
  for(const changed of [{allergens:undefined},{allergens:['Unknown']},{allergens:['Milk']},{dietaryVerified:false},{price:20.01},{nutrition:{kcal:500,source:'sample'}},{dietary:{lactoseFree:true}},{dietary:{lactoseFree:true,spice:2}}]){
    assert.equal(rules.matchesDeclaredGuestFilters({...dish,...changed},filters,known),false,JSON.stringify(changed));
  }
  assert.equal(rules.matchesDeclaredGuestFilters({...dish,allergens:[]},filters,known),true,'verified explicit empty declaration');
  assert.equal(rules.matchesDeclaredGuestFilters({...dish,allergensVerified:false},filters,known),true,'unconfirmed listed allergens can be filtered');
  assert.equal(rules.matchesDeclaredGuestFilters({...dish,allergensComplete:false},filters,known),true,'incomplete lists remain estimates rather than confirmed declarations');
  assert.equal(rules.matchesDeclaredGuestFilters({...dish,allergens:['Milk']},{...filters,exclude:[]},known),true,'lactose-free does not remove milk allergens');
  assert.equal(rules.matchesDeclaredGuestFilters({}, {preferences:[],exclude:[],spice:null,calorie:null,price:null},known),true,'unrestricted menu remains visible');
});

test('allergen exclusion uses stored lists without changing verification status', () => {
  const known=['Fish','Milk','Soy'],filters={preferences:[],exclude:['Fish'],spice:null,calorie:null,price:null};
  const dish={allergens:['Milk'],allergensVerified:false,allergensComplete:false};
  assert.equal(rules.matchesDeclaredGuestFilters(dish,filters,known),true);
  assert.equal(rules.hasVerifiedAllergenDeclaration(dish,known),false);
  assert.equal(dish.allergensVerified,false);
  assert.equal(rules.matchesDeclaredGuestFilters({...dish,allergens:['Fish']},filters,known),false);
  assert.equal(rules.matchesDeclaredGuestFilters({...dish,allergens:[]},filters,known),true,'an explicit empty list has no listed Fish');
  for(const allergens of [undefined,null,'Fish',['Unknown']])assert.equal(rules.matchesDeclaredGuestFilters({...dish,allergens},filters,known),false,'missing or invalid data are not an empty list');
  assert.equal(rules.matchesDeclaredGuestFilters(dish,{...filters,exclude:['Fish','Milk']},known),false,'all selected exclusions apply');
  assert.equal(rules.matchesDeclaredGuestFilters(dish,{...filters,exclude:['Unknown']},known),false);
});

test('MIZORA exclusions account for the demo recipes and withhold records with unknown ingredients', () => {
  const read=name=>JSON.parse(readFileSync(new URL('../public/'+name,import.meta.url)));
  const food=read('mizora.json');
  const baseline=[...food.dishes,...read('mizora-drinks.json').dishes];
  const menu=applyDemoFoodProfile(baseline,baseline,food.demoFoodProfile).filter(d=>d.live);
  const known=['Gluten','Crustaceans','Eggs','Fish','Peanuts','Soy','Milk','Tree nuts','Celery','Mustard','Sesame','Sulphites','Lupin','Molluscs'];
  const filters={preferences:[],exclude:['Fish'],spice:null,calorie:null,price:null};
  const matches=menu.filter(d=>rules.matchesDeclaredGuestFilters(d,filters,known,true));
  assert.equal(menu.length,56);
  assert.ok(matches.some(d=>d.id==='mizora-drink-17'),'defined plain cucumber water remains visible');
  assert.ok(!matches.some(d=>['mizora-22','mizora-drink-04'].includes(d.id)),'unknown Mochi and Champagne are omitted');
  assert.ok(matches.some(d=>d.id==='mizora-20'),'Yuzu Cheesecake has no listed Fish');
  assert.ok(!matches.some(d=>['mizora-03','mizora-18'].includes(d.id)),'Fish-listed crudo and lamb are excluded');
  assert.ok(menu.every(d=>d.allergensVerified===false),'sample declarations remain unverified');
  const combined=menu.filter(d=>rules.matchesDeclaredGuestFilters(d,{...filters,exclude:['Fish','Milk'],price:20,calorie:300},known,true));
  assert.ok(combined.length>0);
  assert.ok(combined.every(d=>!d.allergens.includes('Fish')&&!d.allergens.includes('Milk')&&d.price<=20&&d.nutrition.kcal<300));
});
