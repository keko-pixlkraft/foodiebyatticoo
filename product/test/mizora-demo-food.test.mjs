import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyDemoFoodProfile} from '../src/menu-organization.ts';
import {hasDeclaredPreference, matchesDeclaredGuestFilters} from '../src/prototype.ts';

const read = name => JSON.parse(readFileSync(new URL('../public/'+name,import.meta.url)));
const food = read('mizora.json');
const seeds = [...food.dishes,...read('mizora-drinks.json').dishes];
const profile = food.demoFoodProfile;
const menu = applyDemoFoodProfile(seeds,seeds,profile).filter(item=>item.live);
const filters = {preferences:[],exclude:[],spice:null,calorie:null,price:null};
const known = ['Gluten','Crustaceans','Eggs','Fish','Peanuts','Soy','Milk','Tree nuts','Celery','Mustard','Sesame','Sulphites','Lupin','Molluscs'];
const match = options => menu.filter(dish=>matchesDeclaredGuestFilters(dish,{...filters,...options},known,true));

test('MIZORA has a baseline for all six demo preferences and no invented verification',()=>{
 const expected = {vegan:7,vegetarian:10,glutenFree:16,lactoseFree:17,kosher:2,halal:3};
 for(const [key,count] of Object.entries(expected)){
  const result=match({preferences:[key]});
  assert.equal(result.length,count,key);
  assert.ok(result.some(d=>d.id==='mizora-12'),key);
  assert.ok(result.every(d=>!hasDeclaredPreference(d,key)),key);
 }
 assert.deepEqual(match({preferences:['kosher','halal']}).map(d=>d.id),['mizora-12','mizora-25']);
 assert.ok(match({preferences:['glutenFree'],exclude:['Soy']}).every(d=>!d.allergens.includes('Soy')));
});

test('MIZORA heat levels are exact and classify all available food across the ten existing sections',()=>{
 assert.deepEqual([0,1,2].map(spice=>match({spice}).length),[23,7,2]);
 assert.deepEqual(match({spice:2}).map(d=>d.id),['mizora-18','mizora-32']);
 assert.ok(match({spice:0}).some(d=>d.id==='mizora-01'));
 const classified=[0,1,2].flatMap(spice=>match({spice}));
 assert.deepEqual(new Set(classified.map(d=>d.category)),new Set(food.dishes.map(d=>d.category)));
 assert.ok(classified.every(d=>d.kind!=='drink'));
});

test('the allergen path distinguishes unknown, listed and explicitly empty demo data',()=>{
 const excludesAll = new Set(match({exclude:known}).map(d=>d.id));
 assert.ok(excludesAll.has('mizora-drink-17'));
 assert.ok(!excludesAll.has('mizora-drink-04'));
 assert.ok(!excludesAll.has('mizora-22'));
 assert.ok(!match({exclude:['Gluten']}).some(d=>['mizora-drink-25','mizora-25'].includes(d.id)));
 assert.ok(!match({exclude:['Eggs']}).some(d=>d.id==='mizora-02'));
 assert.ok(!match({exclude:['Fish']}).some(d=>d.id==='mizora-18'));
});

test('upgrading a saved menu retains owner prices, collections and explicit recipe edits',()=>{
 const tartare=seeds.find(d=>d.id==='mizora-12');
 const customPrice={...tartare,price:31,mainMenuCollections:['dinner']};
 const customRecipe={...tartare,summary:'House variation',allergens:['Milk'],allergenOwnerEdited:true};
 const [upgraded,preserved]=applyDemoFoodProfile([customPrice,customRecipe],seeds,profile);
 assert.equal(upgraded.price,31);
 assert.deepEqual(upgraded.mainMenuCollections,['dinner']);
 assert.ok(upgraded.demoRecipe.preferences.includes('kosher'));
 assert.equal(preserved,customRecipe);
 assert.equal(applyDemoFoodProfile([upgraded],seeds,profile)[0],upgraded);
});
