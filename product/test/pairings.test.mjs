import test from 'node:test';
import assert from 'node:assert/strict';
import {initialMoments,pairingsFor,replacePairings,upgradePairings,validPairingList} from '../src/moments.ts';
import {readFile} from 'node:fs/promises';

const catalog=async file=>JSON.parse(await readFile(new URL('../public/'+file,import.meta.url),'utf8')).dishes;
const menu=[...await catalog('mizora.json'),...await catalog('mizora-drinks.json')];
const picks=(state,id,items=menu)=>pairingsFor(id,state,items,Date.now()).map(p=>p.targetId);

test('Three MIZORA groups use available menu IDs in order, never another scope or venue',()=>{
 const state=initialMoments('mizora',true);
 assert.deepEqual(picks(state,'mizora-03'),['mizora-drink-26','mizora-29']);
 assert.deepEqual(picks(state,'mizora-02'),['mizora-drink-24','mizora-19']);
 assert.deepEqual(picks(state,'mizora-23'),['mizora-24','mizora-drink-02','mizora-08']);
 assert.deepEqual(picks({...state,previewDemo:false},'mizora-23'),[]);
 assert.deepEqual(initialMoments('another',true).pairings,[]);
 const hidden=menu.map(d=>d.id==='mizora-drink-26'?{...d,live:false}:d);
 assert.deepEqual(picks(state,'mizora-03',hidden),['mizora-29']);
 assert.deepEqual(picks(state,'mizora-03',hidden.map(d=>d.id==='mizora-29'?{...d,restaurantId:'another'}:d)),[]);
});

test('Pairings preserve IDs on reorder and reject duplicates, missing, unpublished and self targets',()=>{
 const state=initialMoments('mizora',true);
 const original=pairingsFor('mizora-03',state,menu,Date.now());
 const changes=replacePairings(state,menu,'mizora-03',['mizora-29','mizora-drink-26'],true);
 assert.deepEqual(changes.slice(-2).map(p=>p.id),original.reverse().map(p=>p.id));
 for(const targets of [['mizora-03'],['mizora-drink-03'],['unknown'],['mizora-01','mizora-01'],['mizora-01','mizora-02','mizora-04','mizora-05']])
  assert.equal(replacePairings(state,menu,'mizora-03',targets,false),null);
 const ids=new Set(menu.map(d=>d.id));
 assert.equal(validPairingList(changes,ids,'mizora'),true);
 assert.equal(validPairingList(changes,ids,'another'),false);
 const restaurant={...state,previewDemo:false};
 restaurant.pairings=replacePairings(restaurant,menu,'mizora-drink-26',['mizora-29','mizora-24'],false);
 assert.deepEqual(picks(restaurant,'mizora-drink-26'),['mizora-29','mizora-24']);
 assert.deepEqual(picks({...restaurant,previewDemo:true},'mizora-03'),['mizora-drink-26','mizora-29']);
});

test('Upgrade untouched MIZORA examples once without restoring removed owner choices',()=>{
 const initial=initialMoments('mizora',true);
 const old={...initial,pairings:initial.pairings.slice(0,2),pairingRevision:undefined};
 assert.deepEqual(upgradePairings(old).pairings,initial.pairings);
 assert.deepEqual(upgradePairings({...old,pairings:[]}).pairings,[]);
 const edited=structuredClone(old);
 edited.pairings[0].targetId='mizora-05';
 assert.deepEqual(upgradePairings(edited).pairings,edited.pairings);
 const removed=replacePairings(initial,menu,'mizora-23',[],false);
 assert.deepEqual(picks(upgradePairings({...initial,pairings:removed}),'mizora-23'),[]);
});
