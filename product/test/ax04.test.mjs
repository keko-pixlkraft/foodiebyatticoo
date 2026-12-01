import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultChargeSettings,restaurantChargeDefaults,resolveRestaurantCharges,selectionEstimate} from '../src/prototype.ts';
import {initialMoments,itemPrice,LocalMomentsRepository,validateCampaign} from '../src/moments.ts';

const inventory=JSON.parse(readFileSync(new URL('../public/mizora-drinks.json',import.meta.url))).dishes;
const active=Date.parse('2026-12-01T22:00:00Z'),outside=Date.parse('2026-12-02T00:00:00Z');
const makeStorage=state=>({value:JSON.stringify(state),writes:0,getItem(){return this.value;},setItem(key,value){this.value=value;this.writes++;},removeItem(){this.value=null;}});

test('MIZORA seed enables 8% exclusive sales tax and taxable 10% Automatic gratuity only for MIZORA',()=>{
 const defaults=restaurantChargeDefaults('mizora');
 assert.deepEqual(defaults.salesTax,{enabled:true,ratePpm:80000,inclusive:false});
 assert.equal(defaults.serviceCharge.enabled,true);assert.equal(defaults.serviceCharge.ratePpm,100000);
 assert.equal(defaults.serviceCharge.taxTreatment,'taxable');assert.equal(defaults.serviceCharge.label,defaultChargeSettings().serviceCharge.label);
 assert.deepEqual(restaurantChargeDefaults('aurel-house'),defaultChargeSettings());
 const estimate=selectionEstimate({dish:1},new Map([['dish',100]]),'USD',defaults);
 assert.equal(estimate.serviceChargeMinor,1000);assert.equal(estimate.taxMinor,880);assert.equal(estimate.totalMinor,11880);
});

test('legacy factory policy migrates once; missing settings get the MIZORA defaults',()=>{
 for(const legacy of [undefined,defaultChargeSettings()]){
  const first=resolveRestaurantCharges('mizora',legacy);
  assert.deepEqual(first.charges,restaurantChargeDefaults('mizora'));assert.equal(first.chargeSeedRevision,4);
  const second=resolveRestaurantCharges('mizora',first.charges,first.chargeSeedRevision,first.chargeOwnerEdited);
  assert.deepEqual(second,first);
 }
});

test('custom Owner tax policy and explicit all-off override survive migration/reloads',()=>{
 const custom=restaurantChargeDefaults('mizora');custom.salesTax={enabled:true,ratePpm:82500,inclusive:true};
 custom.serviceCharge={...custom.serviceCharge,ratePpm:200000,label:'Service charge',taxTreatment:'exempt'};
 assert.deepEqual(resolveRestaurantCharges('mizora',custom).charges,custom);
 assert.equal(resolveRestaurantCharges('mizora',custom).chargeOwnerEdited,true);
 const off=defaultChargeSettings();
 assert.deepEqual(resolveRestaurantCharges('mizora',off,0,true).charges,off);
 assert.deepEqual(resolveRestaurantCharges('mizora',off,4,true).charges,off);
 assert.deepEqual(resolveRestaurantCharges('aurel-house',off).charges,off);
});

test('six existing eligible drinks retain regular prices; three additions have valid lower promotions',()=>{
 const state=initialMoments('mizora',true),campaign=state.campaigns[0];
 assert.equal(campaign.items.length,6);assert.equal(new Set(campaign.items.map(i=>i.itemId)).size,6);
 assert.equal(validateCampaign(campaign,inventory,state.campaigns,'mizora'),null);
 const expected=[['mizora-drink-16',2100,1800],['mizora-drink-22',1900,1600],['mizora-drink-04',2900,2400]];
 for(const [id,regular,promo] of expected){
  const dish=inventory.find(d=>d.id===id);assert.equal(dish.live,true);assert.equal(dish.serving.format,'glass');
  assert.equal(itemPrice(dish,state,active).baseCents,regular);assert.equal(itemPrice(dish,state,active).priceCents,promo);
  assert.equal(itemPrice(dish,state,outside).priceCents,regular);
 }
 const drink=inventory.find(d=>d.id==='mizora-drink-16'),policy=restaurantChargeDefaults('mizora');
 assert.equal(selectionEstimate({[drink.id]:2},new Map([[drink.id,itemPrice(drink,state,active).priceCents/100]]),'USD',policy).totalMinor,4277);
 assert.equal(selectionEstimate({[drink.id]:2},new Map([[drink.id,itemPrice(drink,state,outside).priceCents/100]]),'USD',policy).totalMinor,4990);
});

test('legacy three-item campaign expands once without replacing Owner campaign fields, pairings or quotes',()=>{
 const old=initialMoments('mizora',true);delete old.demoSeedRevision;
 old.campaigns[0]={...old.campaigns[0],items:old.campaigns[0].items.slice(0,3),status:'paused',title:'Owner title',schedule:{...old.campaigns[0].schedule,start:'16:00'}};
 old.quotes=[{visitId:'visit',itemId:'mizora-drink-01',campaignId:old.campaigns[0].id,priceCents:1800,scope:'demo'}];
 const storage=makeStorage(old),repo=new LocalMomentsRepository(storage,'mizora'),migrated=repo.load(true);
 assert.equal(migrated.campaigns[0].items.length,6);assert.equal(migrated.campaigns[0].title,'Owner title');assert.equal(migrated.campaigns[0].status,'paused');
 assert.deepEqual(migrated.campaigns[0].schedule,old.campaigns[0].schedule);assert.deepEqual(migrated.pairings,old.pairings);assert.deepEqual(migrated.quotes,old.quotes);
 repo.load(true);assert.equal(storage.writes,1);
 migrated.campaigns[0].items.pop();repo.save(migrated);assert.equal(repo.load(true).campaigns[0].items.length,5);
});

test('custom legacy item prices remain intact; old visibility migration is persisted together',()=>{
 const custom=initialMoments('mizora',true);delete custom.demoSeedRevision;
 custom.campaigns[0].items=custom.campaigns[0].items.slice(0,3);custom.campaigns[0].items[0].promotionalCents=1700;
 assert.equal(new LocalMomentsRepository(makeStorage(custom),'mizora').load(true).campaigns[0].items.length,3);
 const legacy=initialMoments('mizora',false);delete legacy.demoSeedRevision;delete legacy.visibilityRevision;
 legacy.campaigns[0].items=legacy.campaigns[0].items.slice(0,3);
 const storage=makeStorage(legacy),repo=new LocalMomentsRepository(storage,'mizora');
 assert.equal(repo.load(true).previewDemo,true);assert.equal(repo.load(true).previewDemo,true);assert.equal(storage.writes,1);
});
