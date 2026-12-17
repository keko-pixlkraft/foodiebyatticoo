import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {refreshMenuPresentation} from '../src/explore-media.ts';

const food=JSON.parse(await readFile(new URL('../public/mizora.json',import.meta.url)));
const drinks=JSON.parse(await readFile(new URL('../public/mizora-drinks.json',import.meta.url)));
test('FM02 maps the four original clips to existing stable menu IDs',()=>{
 const records=[...food.dishes,...drinks.dishes];
 for(const id of ['mizora-20','mizora-drink-04','mizora-17','mizora-16']){
  const found=records.filter(d=>d.id===id);
  assert.equal(found.length,1);
  assert.equal(found[0].media.exploreVideo?.src,`assets/mizora-videos/${id}.mp4`);
  assert.ok(found[0].media.exploreVideo.poster);
 }
 assert.equal(records.filter(d=>d.media.exploreVideo).length,20); // Four original clips, seven AX-07 clips and nine AX-08 clips.
});
test('drink presentation supplies approximate serving estimates without verified food claims',()=>{
 for(const d of drinks.dishes.filter(d=>d.live)){
  assert.ok(d.summary.length>10,d.id);
  assert.ok(d.translations.de.summary&&d.translations.es.summary,d.id);
  assert.equal(d.nutrition.source,'sample');
  assert.ok(d.nutrition.serving&&d.nutrition.kcal>=0,d.id);
  assert.equal(d.allergensVerified,false);
  assert.equal(d.dietaryVerified,false);
  assert.equal(d.pricing.source,'proposed_demo');
  assert.equal(d.media.exploreFrame.image,d.media.backdrop);
 }
 assert.equal(drinks.dishes.filter(d=>!d.live).length,2);
});
test('presentation migration preserves owner edits and backfills only the first content revision',()=>{
 const seed=drinks.dishes.find(d=>d.id==='mizora-drink-01');
 const old={...seed,summary:'',nutrition:null,translations:{de:{name:'Owner name'}},media:{explore:seed.media.explore},price:99,live:false,customPhoto:'data:original'};
 const [upgraded]=refreshMenuPresentation([old],[seed],true);
 assert.equal(upgraded.summary,seed.summary);
 assert.equal(upgraded.nutrition.kcal,seed.nutrition.kcal);
 assert.equal(upgraded.translations.de.name,'Owner name');
 assert.equal(upgraded.price,99);assert.equal(upgraded.live,false);assert.equal(upgraded.customPhoto,'data:original');
 const edited={...upgraded,summary:'Owner recipe',nutrition:{kcal:55,source:'entered'}};
 assert.equal(refreshMenuPresentation([edited],[seed],true)[0].summary,'Owner recipe');
 assert.equal(refreshMenuPresentation([edited],[seed],true)[0].nutrition.kcal,55);
 assert.equal(refreshMenuPresentation([{...upgraded,nutrition:null}],[seed],false)[0].nutrition,null);
});
