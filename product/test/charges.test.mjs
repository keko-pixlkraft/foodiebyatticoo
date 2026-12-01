import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultChargeSettings,normalizeChargeSettings,percentagePartsPerMillion,selectionEstimate,validateChargeSettings} from '../src/prototype.ts';
import {initialMoments,itemPrice} from '../src/moments.ts';
import {refreshMenuPresentation} from '../src/explore-media.ts';
const prices=new Map([['food',100]]),items={food:1};
const policy=(inclusive=false,taxTreatment='exempt')=>({version:1,salesTax:{enabled:true,ratePpm:82500,inclusive},serviceCharge:{kind:'mandatory_service_charge',enabled:true,ratePpm:200000,label:'Automatic gratuity',basis:'pre_tax',taxTreatment,approved:true}});
test('tax-exclusive and exempt mandatory charge match the requested estimate',()=>{
 const e=selectionEstimate(items,prices,'USD',policy());assert.equal(e.subtotalMinor,10000);assert.equal(e.taxMinor,825);assert.equal(e.serviceChargeMinor,2000);assert.equal(e.totalMinor,12825);
});
test('taxable mandatory charge includes its separately rounded sales tax',()=>{
 const e=selectionEstimate(items,prices,'USD',policy(false,'taxable'));assert.equal(e.serviceTaxMinor,165);assert.equal(e.taxMinor,990);assert.equal(e.totalMinor,12990);
});
test('included tax is extracted once; the mandatory charge uses the net amount',()=>{
 const inclusivePrices=new Map([['food',108.25]]);
 const exempt=selectionEstimate(items,inclusivePrices,'USD',policy(true));assert.equal(exempt.includedTaxMinor,825);assert.equal(exempt.foodNetMinor,10000);assert.equal(exempt.addedTaxMinor,0);assert.equal(exempt.totalMinor,12825);
 const taxable=selectionEstimate(items,inclusivePrices,'USD',policy(true,'taxable'));assert.equal(taxable.serviceTaxMinor,165);assert.equal(taxable.totalMinor,12990);
});
test('disabled settings do not silently add charges to old records',()=>{
 assert.deepEqual(normalizeChargeSettings(undefined),defaultChargeSettings());
 assert.equal(selectionEstimate(items,prices,'USD',defaultChargeSettings()).totalMinor,10000);
 const p=policy();p.serviceCharge.enabled=false;assert.equal(selectionEstimate(items,prices,'USD',p).totalMinor,10825);
 p.salesTax.enabled=false;assert.equal(selectionEstimate(items,prices,'USD',p).totalMinor,10000);
 p.serviceCharge.enabled=true;assert.equal(selectionEstimate(items,prices,'USD',p).totalMinor,12000);
});
test('precise rates, half-up rounding, zero, validation and large safe integer amounts',()=>{
 assert.equal(percentagePartsPerMillion('8.875'),88750);assert.equal(percentagePartsPerMillion('0.0001'),1);
 for(const raw of ['-1','8.12345','NaN','100.0001','1e1'])assert.throws(()=>percentagePartsPerMillion(raw));
 const p=policy();p.salesTax.ratePpm=500000;p.serviceCharge.ratePpm=500000;
 const e=selectionEstimate({food:1},new Map([['food',.01]]),'USD',p);assert.equal(e.taxMinor,1);assert.equal(e.serviceChargeMinor,1);assert.equal(e.totalMinor,3);
 assert.equal(selectionEstimate({},prices,'USD',p).totalMinor,0);
 assert.throws(()=>validateChargeSettings({...p,serviceCharge:{...p.serviceCharge,taxTreatment:null}}));
 assert.throws(()=>validateChargeSettings({...p,serviceCharge:{...p.serviceCharge,approved:false}}));
 const high=selectionEstimate({food:1000000},prices,'USD',policy());assert.equal(high.totalMinor,12825000000);
});
test('quantity changes and Happy Hour expiry feed the same estimate utility',()=>{
 const state=initialMoments('mizora',true),drink={id:'mizora-drink-01',price:22,pricing:{priceCents:2200,source:'proposed_demo'}};
 const active=itemPrice(drink,state,Date.parse('2026-12-01T22:00:00Z')).priceCents/100,regular=itemPrice(drink,state,Date.parse('2026-12-02T00:00:00Z')).priceCents/100;
 assert.equal(active,18);assert.equal(regular,22);
 assert.equal(selectionEstimate({food:2},new Map([['food',active]]),'USD',policy(false,'taxable')).totalMinor,4676);
 assert.equal(selectionEstimate({food:2},new Map([['food',regular]]),'USD',policy(false,'taxable')).totalMinor,5716);
});
test('editorial migration updates only unchanged supplied copy',()=>{
 const old={id:'x',name:'cocacola',summary:'Coca-Cola served chilled',translations:{de:{summary:'Kalt serviert'}}},seed={...old,name:'Coca-Cola',summary:'Coca-Cola served chilled.',editorialPrevious:old};
 assert.equal(refreshMenuPresentation([old],[seed],false)[0].name,'Coca-Cola');
 assert.equal(refreshMenuPresentation([{...old,name:'Owner name',summary:'Owner recipe'}],[seed],false)[0].summary,'Owner recipe');
});
