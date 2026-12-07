import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {belongsToCollection,refreshMenuOrganization,sortMenuItems,menuSections,parseMenuOrganization} from '../src/menu-organization.ts';
import {refreshMenuPresentation} from '../src/explore-media.ts';
const food=JSON.parse(readFileSync(new URL('../public/mizora.json',import.meta.url)));
const drinks=JSON.parse(readFileSync(new URL('../public/mizora-drinks.json',import.meta.url)));
const inventory=[...food.dishes,...drinks.dishes],live=inventory.filter(d=>d.live);
test('curated collections overlap without duplicate records or unrelated Sushi',()=>{
 assert.equal(inventory.length,58);assert.equal(new Set(inventory.map(d=>d.id)).size,58);assert.equal(live.length,56);
 assert.deepEqual(Object.fromEntries(food.mainMenu.collections.map(c=>[c.id,live.filter(d=>belongsToCollection(d,c.id)).length])),{lunch:22,dinner:29,sushi:3,desserts:3,drinks:24});
 assert.deepEqual(live.filter(d=>belongsToCollection(d,'sushi')).map(d=>d.id),['mizora-06','mizora-29','mizora-30']);
 assert.ok(live.some(d=>belongsToCollection(d,'lunch')&&belongsToCollection(d,'dinner')));
 for(const d of live.filter(d=>belongsToCollection(d,'desserts')))assert.equal(d.category,'desserts');
 for(const d of live.filter(d=>belongsToCollection(d,'drinks')))assert.equal(d.kind,'drink');
 assert.equal(inventory.find(d=>d.id==='mizora-drink-17').name,'Longevity');
 for(const id of ['mizora-drink-03','mizora-drink-20'])assert.equal(inventory.find(d=>d.id===id).live,false);
});
test('All sections are explicit, nonempty, stable and unique; input order cannot affect output',()=>{
 const sections=menuSections(live,food.mainMenu.sectionOrder),reversed=menuSections([...live].reverse(),food.mainMenu.sectionOrder);
 assert.deepEqual(sections,reversed);assert.ok(sections.every(s=>s.items.length));
 assert.deepEqual(sections.map(s=>s.id),food.mainMenu.sectionOrder);
 assert.equal(new Set(sections.flatMap(s=>s.items.map(d=>d.id))).size,56);
 assert.equal(sections.reduce((sum,s)=>sum+s.items.length,0),56);
 assert.deepEqual(menuSections([...live,live[0]],food.mainMenu.sectionOrder),sections);
 assert.deepEqual(sortMenuItems(live,food.mainMenu.sectionOrder),sections.flatMap(s=>s.items));
});
test('one-time migration preserves custom owner fields and subsequent organization edits',()=>{
 const seed=inventory.find(d=>d.id==='mizora-02');
 const old={...seed,category:'tapas',name:'Owner name',price:71,customPhoto:'data:owner',allergens:['Milk'],nutrition:{kcal:777}};
 delete old.organizationRevision;delete old.mainMenuCollections;delete old.editorialOrder;
 const first=refreshMenuOrganization([old],inventory)[0];
 assert.equal(first.category,'starters');assert.deepEqual(first.mainMenuCollections,['lunch','dinner']);
 for(const key of ['id','name','price','allergens','nutrition','customPhoto'])assert.deepEqual(first[key],old[key]);
 const edited={...first,category:'salads',mainMenuCollections:['dinner'],editorialOrder:77};
 assert.deepEqual(refreshMenuOrganization([edited],inventory)[0],edited);
 assert.equal(refreshMenuOrganization([{...old,category:'water'}],inventory)[0].category,'water');
});
test('owner can set overlapping collections, empty collections and deterministic editorial position',()=>{
 const allowed=food.mainMenu.collections.map(c=>c.id);
 assert.deepEqual(parseMenuOrganization(['lunch','dinner','lunch'],'23',allowed),{mainMenuCollections:['lunch','dinner'],editorialOrder:23,organizationRevision:1});
 assert.deepEqual(parseMenuOrganization([],0,allowed).mainMenuCollections,[]);
 for(const position of [-1,1.5,10000,'no'])assert.throws(()=>parseMenuOrganization([],position,allowed));
 assert.throws(()=>parseMenuOrganization(['breakfast'],1,allowed));
});
test('Bluefin media revision refreshes saved default paths and retains all dish/owner data',()=>{
 const source=inventory.find(d=>d.id==='mizora-04');
 const saved={...source,media:{explore:'old.jpg',overview:'old-thumb.jpg'},customPhoto:'data:owner'};
 const next=refreshMenuPresentation([saved],inventory,false)[0];
 assert.match(next.media.overview,/dish-04-fm03-overview.jpg$/);
 assert.match(next.media.explore,/dish-04-fm03-explore.jpg$/);
 for(const key of ['id','name','summary','price','components','allergens','customPhoto'])assert.deepEqual(next[key],saved[key]);
});
