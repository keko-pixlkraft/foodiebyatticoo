import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SalesSession,resolveSalesContext,exposeSalesSession,browserStorage} from '../src/sales-session.ts';
import {readFileSync} from 'node:fs';
import {salesShell,salesWorkspace} from '../scripts/release.mjs';

test('public shell excludes both frames and only the authorized workspace contains the controls',()=>{
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const template=read('public/sales-demo.html'),shell=salesShell(template),workspace=salesWorkspace(template);
 assert.match(shell,/data-sales-gate/);
 assert.doesNotMatch(shell,/<iframe|studio-reset|studio-open/);
 assert.match(workspace,/studio-owner"/);
 assert.match(workspace,/studio-guest"/);
 assert.ok(workspace.includes('Version '+JSON.parse(read('package.json')).version));
 assert.throws(()=>salesShell('<main>unexpected markup</main>'));
});

test('one presentation shares synchronous state while sessions and normal persistence remain independent',()=>{
 const first=new SalesSession(),second=new SalesSession(),owner=first.connect('owner'),guest=first.connect('guest'),other=second.connect('guest');
 const events=[];guest.subscribe(event=>events.push(event));
 owner.storage.setItem('menu',JSON.stringify({price:32}));
 assert.equal(guest.storage.getItem('menu'),'{"price":32}');assert.equal(other.storage.getItem('menu'),null);
 assert.equal(events.length,1);assert.equal(events[0].key,'menu');
 owner.storage.setItem('menu',JSON.stringify({price:32}));assert.equal(events.length,1,'unchanged values do not rerender');
 guest.sessionStorage.setItem('guest-session','abc');assert.equal(owner.sessionStorage.getItem('guest-session'),null);
 const reload=first.connect('guest');assert.equal(reload.sessionStorage.getItem('guest-session'),'abc');
 guest.storage.setItem('wishlist','one');guest.storage.setItem('feedback','private');guest.storage.setItem('analytics','one');
 for(const key of ['wishlist','feedback','analytics'])assert.equal(other.storage.getItem(key),null);
 assert.equal(guest.storage.length,4);assert.equal(guest.storage.key(0),'menu');
});

test('reset invalidates pending old writers and clears all presentation data without touching another presentation',()=>{
 const first=new SalesSession(),second=new SalesSession(),old=first.connect('owner'),other=second.connect('owner'),changes=[];
 old.subscribe(change=>changes.push(change));old.storage.setItem('menu','edited');other.storage.setItem('menu','separate');
 first.reset();assert.equal(changes.at(-1).kind,'reset');
 assert.throws(()=>old.storage.setItem('menu','late stale write'));assert.throws(()=>old.storage.getItem('menu'));
 const fresh=first.connect('owner');assert.equal(fresh.storage.length,0);assert.equal(fresh.sessionStorage.length,0);
 assert.equal(other.storage.getItem('menu'),'separate');
 first.destroy();assert.throws(()=>fresh.storage.getItem('menu'));assert.throws(()=>first.connect('guest'));
});

test('same-origin frames/popups require their active presentation; orphaned or invalid demo links never fall back to normal storage',()=>{
 const origin='https://foodie.test',parent={location:{origin}},session=new SalesSession();exposeSalesSession(parent,session);
 const frame={parent,opener:null,name:'guest',location:{origin,search:'?restaurant=mizora&salesSession='+session.id}};
 const context=resolveSalesContext(frame);assert.equal(context.mode,'sales-demo');assert.equal(context.sessionId,session.id);
 const popup={...frame,parent:null,opener:parent,name:'popup'};popup.parent=popup;
 context.storage.setItem('price','39');assert.equal(resolveSalesContext(popup).storage.getItem('price'),'39');
 assert.throws(()=>resolveSalesContext({...frame,parent:{},opener:null}));
 assert.throws(()=>resolveSalesContext({...frame,location:{origin,search:'?restaurant=mizora&salesSession='}}));
 assert.throws(()=>resolveSalesContext({...frame,location:{origin,search:'?restaurant=aurel-house&salesSession='+session.id}}));
 assert.equal(resolveSalesContext({...frame,location:{origin,search:'?restaurant=mizora'}}),null);
 session.destroy();assert.throws(()=>resolveSalesContext(frame));
});

test('normal browser forwarding is lazy and confined to the selected native store',()=>{
 const local=new Map(),tab=new Map();
 const storage=map=>({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key),key:index=>[...map.keys()][index]??null,get length(){return map.size;}});
 const target={localStorage:storage(local),sessionStorage:storage(tab)};
 browserStorage(target,'localStorage').setItem('normal','untouched');browserStorage(target,'sessionStorage').setItem('session','own');
 assert.equal(local.size,1);assert.equal(tab.size,1);assert.equal(tab.get('normal'),undefined);
 const blocked={get localStorage(){throw Error('blocked');}};
 const adapter=browserStorage(blocked,'localStorage');assert.throws(()=>adapter.getItem('x'));
});
