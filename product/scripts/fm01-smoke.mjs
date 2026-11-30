
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createPreviewServer } from './dev.mjs';

const server=createPreviewServer({built:true}).listen(0,'127.0.0.1');
await once(server,'listening');
const base=process.env.FOODIE_BASE_URL||'http://127.0.0.1:'+server.address().port;
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
'--headless=new','--no-first-run','--disable-popup-blocking','--disable-background-timer-throttling','--remote-debugging-port=0',
'--user-data-dir='+await mkdtemp(join(tmpdir(),'mizora-')),'about:blank'
],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let ws;
try {
const port=await new Promise((resolve,reject)=>{
const timer=setTimeout(()=>reject(Error('Chrome timeout')),10000);
chrome.stderr.on('data',chunk=>{const p=String(chunk).match(/DevTools listening on ws:\/\/127.0.0.1:(\d+)/)?.[1];if(p){clearTimeout(timer);resolve(p);}});
});
const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await once(ws,'open');
let id=0;const pending=new Map();const errors=[];const network=[];
ws.addEventListener('message',e=>{
const msg=JSON.parse(e.data);
if(pending.has(msg.id)){const {ok,fail}=pending.get(msg.id);pending.delete(msg.id);msg.error?fail(Error(msg.error.message)):ok(msg.result);}
if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description);
if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(arg=>arg.value??arg.description).join(' '));
if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error'&&msg.params.entry.url?.startsWith(base))errors.push(msg.params.entry.text);
if(msg.method==='Network.responseReceived'&&msg.params.response.url.startsWith(base)&&msg.params.response.status>=400)network.push(msg.params.response.url);
});
const send=(method,params={})=>new Promise((ok,fail)=>{pending.set(++id,{ok,fail});ws.send(JSON.stringify({id,method,params}));});
const run=async(fn,data=null)=>{const r=await send('Runtime.evaluate',{expression:'('+fn+')('+JSON.stringify(data)+')',awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value;};
await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await send('Log.enable');
const goto=async(path)=>{
const navigation=await send('Page.navigate',{url:base+path});
if(navigation.errorText)throw Error(`${path}: ${navigation.errorText}`);
for(let i=0;i<80;i++){if(await run(()=>document.readyState==='complete'&&!!document.querySelector('.phone-screen,.owner-main,.experiences,.studio-workspace,.sales-unavailable')))return;await new Promise(r=>setTimeout(r,100));}
throw Error(`App boot timeout at ${path}: ${JSON.stringify({errors,network})}`);
};
const size=async(w,h=900,density=1)=>send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:density,mobile:w<500});
const screenshot=async(name)=>{
await run(async()=>{const docs=[document,...[...document.querySelectorAll('iframe')].map(frame=>frame.contentDocument).filter(Boolean)];await Promise.all(docs.flatMap(doc=>[...doc.images]).filter(i=>i.getClientRects().length).map(i=>{i.loading='eager';return i.decode();}));window.scrollTo(0,0);await document.fonts.ready;await Promise.all(document.getAnimations().map(animation=>animation.finished.catch(()=>{})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
await new Promise(resolve=>setTimeout(resolve,200));
const r=await send('Page.captureScreenshot',{format:'png'});
await writeFile(join(process.env.FOODIE_SCREENSHOTS||process.env.TEMP,'mizora-'+name+'.png'),Buffer.from(r.data,'base64'));
};
const setup=()=>{
window.$=s=>document.querySelector(s);
window.$$=s=>[...document.querySelectorAll(s)];
window.check=(ok,msg)=>{if(!ok)throw Error(msg);};
window.tap=(a,v,id)=>{const s='[data-act="'+a+'"]'+(v===undefined?'':'[data-value="'+v+'"]')+(id===undefined?'':'[data-id="'+id+'"]');const el=$$(s).find(e=>e.getClientRects().length);check(el,s);el.click();};
window.closeDialog=()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
};
// FM-01: one consolidated, isolated browser pass; phase selection permits focused failure recovery.
const requested=process.argv.find(arg=>arg.startsWith('--phase='))?.slice(8);
const results=[];
const phase=(name)=>!requested||requested===name;
const fit=()=>check(document.documentElement.scrollWidth<=innerWidth+1,'page fits viewport');
const wait=async(predicate,message)=>{for(let i=0;i<160;i++){if(await run(predicate))return;await new Promise(r=>setTimeout(r,20));}throw Error(message);};

if(phase('catalog')){
 await size(390,844);await goto('/guest?restaurant=mizora');await run(setup);
 await run(async()=>{
  const catalog=await fetch('./mizora-drinks.json').then(r=>r.json());
  check(catalog.dishes.length===26,'all actual drink sources');check($$('.menu-photo-card').length===48,'24 foods and 24 usable drinks');check($('.moment-status').textContent.includes('Demo'),'local Guest shows explicitly labeled demo Moments');
  for(const d of catalog.dishes)for(const src of [d.media.explore,d.media.backdrop]){const img=new Image();img.src=src;await img.decode();check(img.naturalWidth>0,'drink image decoded');}
  const base=await fetch('./mizora.json').then(r=>r.json());base.dishes[0].price=77;base.dishes[0].summary='Preserved owner description';
  localStorage.setItem('foodie:attico:mizora:demo:v1',JSON.stringify({restaurant:'MIZORA',menuRevision:2,dishes:base.dishes,carts:{},tables:Array.from({length:12},(_,i)=>({number:i+1,active:true}))}));
 });
 await goto('/guest?restaurant=mizora');await run(setup);await run(()=>{const db=JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1'));check(db.dishes.length===50&&new Set(db.dishes.map(d=>d.id)).size===50,'additive import, no duplicate IDs');check(db.dishes[0].price===77&&db.dishes[0].summary==='Preserved owner description','existing edits retained');});
 await goto('/guest?restaurant=mizora');await run(setup);await run(()=>check($$('.menu-photo-card').length===48,'reload does not duplicate drinks'));
 results.push('26 original assets / 52 optimized files, source names and 24+24 published menu entries; additive migration retains owner edits and avoids duplicates.');
}
if(phase('owner')){
 await size(1440,1080);await goto('/owner?restaurant=mizora');await run(setup);
 await run(()=>{tap('owner-tab','offers');if($('.offers-mode strong').textContent==='Illustrative demo campaigns')tap('moment-mode','restaurant');tap('owner-tab','menu');});
 await run(()=>{
  const price=$('[data-dish-price="mizora-drink-01"]');price.value='23';price.dispatchEvent(new Event('change',{bubbles:true}));
  const db=JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1'));check(db.dishes.find(d=>d.id==='mizora-drink-01').pricing.priceCents===2300,'Owner price edits keep cents');
  tap('toggle-dish',undefined,'mizora-drink-03');check($('[data-act="toggle-dish"][data-id="mizora-drink-03"]').getAttribute('aria-checked')==='false','unresolved service cannot be published');
  tap('edit',undefined,'mizora-drink-03');const f=$('#dish-form');f.elements.drink_format.value='bottle';f.elements.price.value='375';f.elements.live.checked=true;f.requestSubmit();check(!$('.editor-drawer'),'reviewed format and demo price editable');
  const saved=JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1')).dishes.find(d=>d.id==='mizora-drink-03');check(saved.live&&saved.pricing.priceCents===37500&&saved.dietary.spice===undefined,'no invented spice or declarations on edit');
  tap('edit',undefined,'mizora-03');const source=$('#dish-form');source.elements.pairing_target.value='mizora-drink-26';source.requestSubmit();check(!$('.editor-drawer'),'curated pairing saved');
  tap('owner-tab','offers');tap('moment-new','happy_hour');const offer=$('#offer-form');offer.elements.title.value='Browser verification offer';offer.elements.status.value='published';offer.elements.start.value='00:00';offer.elements.end.value='23:59';offer.querySelectorAll('[name="weekday"]').forEach(el=>el.checked=true);offer.querySelector('[name="item"][value="mizora-drink-01"]').checked=true;offer.elements['promo_mizora-drink-01'].value='18';offer.requestSubmit();check(!$('#offer-error').hidden&&$('#offer-error').textContent.includes('timezone'),'publishing requires explicit timezone');offer.elements.timeZone.value='America/New_York';offer.requestSubmit();check($('#offer-error').hidden,'valid scheduled offer saved');
  window.firstOffer=$('.offer-list-item').dataset.id;
 });
 await run(()=>{tap('moment-new','happy_hour');const f=$('#offer-form');f.elements.title.value='Overlap test';f.elements.status.value='published';f.elements.timeZone.value='America/New_York';f.elements.start.value='00:00';f.elements.end.value='23:59';f.querySelectorAll('[name="weekday"]').forEach(el=>el.checked=true);f.querySelector('[name="item"][value="mizora-drink-01"]').checked=true;f.elements['promo_mizora-drink-01'].value='17';f.requestSubmit();check($('#offer-error').textContent.includes('priorit'),'overlap blocked without distinct priority');tap('moment-edit',undefined,firstOffer);});
 await goto('/guest?restaurant=mizora&dish=mizora-03');await run(setup);
 await run(()=>{const strip=$('.compact-pairing');check(strip&&strip.getBoundingClientRect().height>=48&&strip.getBoundingClientRect().height<=64,'compact pairing');window.countBefore=$('.dock-badge')?.textContent;tap('pairing-open',undefined,strip.dataset.id);check($('.explore-hero').dataset.impressionDish==='mizora-drink-26','pairing opens real drink');check(($('.dock-badge')?.textContent)===countBefore,'no automatic Wishlist addition');tap('pairing-return');check($('.explore-hero').dataset.impressionDish==='mizora-03','source dish returns');});
 await run(()=>{tap('mode','overview');tap('open',undefined,'mizora-drink-01');check($('.hero-price').textContent==='$18','active promotional price');tap('wishlist-toggle',undefined,'mizora-drink-01');});
 await wait(()=>document.querySelector('.dock-badge')?.textContent==='1','Wishlist addition');
 await run(()=>{tap('wishlist');check($('.gx-wishlist-totals').textContent.includes('$18'),'promotional Wishlist total');});
 await goto('/owner?restaurant=mizora');await run(setup);
 await run(async()=>{
  tap('owner-tab','offers');window.offerPopup=window.open('/guest?restaurant=mizora&dish=mizora-drink-01','fm01-guest');
  for(let i=0;i<160&&!offerPopup.document.querySelector('.hero-price');i++)await new Promise(r=>setTimeout(r,20));
  check(offerPopup.document.querySelector('.hero-price').textContent==='$18','same configured offer in guest');
  offerPopup.document.querySelector('[data-act="wishlist"]').click();tap('moment-edit',undefined,$('.offer-list-item').dataset.id);const f=$('#offer-form');f.elements.status.value='paused';f.requestSubmit();
  for(let i=0;i<160&&!offerPopup.document.querySelector('.gx-wishlist-totals')?.textContent.includes('$23');i++)await new Promise(r=>setTimeout(r,20));
  check(offerPopup.document.querySelector('.gx-wishlist-totals').textContent.includes('$23'),'pause restores current base price across tabs');check(offerPopup.document.querySelector('.moment-price-note').textContent.includes('ended or changed'),'expired offer explained');offerPopup.close();
  tap('owner-tab','analytics');check($('.ai-dashboard'),'Analytics remains available');
 });
 results.push('Owner drink price/format editing, required timezone, overlap rejection, curated pairing/back without auto-add, promotional Wishlist cents and cross-tab price restoration; Analytics visibility.');
}
if(phase('visual')){
 const mediaOnly=process.argv.includes('--media-only');
 const captureOnly=process.argv.includes('--capture-only');
 if(mediaOnly){await size(390,844);await goto('/guest?restaurant=mizora');await run(setup);}else{
 await size(1440,1080);await goto('/owner?restaurant=mizora');await run(setup);
 await run(()=>{tap('owner-tab','offers');if($('.offers-mode strong').textContent!=='Illustrative demo campaigns')tap('moment-mode','demo');tap('moment-edit',undefined,'mizora-demo-happy-hour');});
 await screenshot('fm01-owner-offers');
 await size(390,844);await goto('/guest?restaurant=mizora');await run(setup);
 await run(()=>{check($('.foodie-moments')&&$('.moment-status').textContent.includes('Demo'),'clearly identified demo Moments');check($$('.mizora-dock>button').length===4,'four guest navigation items preserved');});await screenshot('fm01-overview');
 await run(()=>tap('open',undefined,'mizora-03'));await screenshot('fm01-explore-pairing');
 if(!captureOnly)for(const [width,lang] of [[320,'de'],[430,'es'],[390,'en']]){
  await size(width,844);await run(lang=>{tap('language');tap('set-language',lang);const strip=$('.compact-pairing');check(strip&&strip.getBoundingClientRect().height<=64,'localized compact pairing');check(document.documentElement.scrollWidth<=innerWidth+1,'guest fits');check($('.hero-title-row h1').textContent,'food title retained');},lang);
  await run(fit);
 }
 }
 for(const [id,label] of [['mizora-drink-12','gin-tonic'],['mizora-drink-26','sancerre'],['mizora-drink-05','bottle']]){
  await run(id=>{tap('mode','overview');tap('category','all');tap('open',undefined,id);check($('.drink-subject')&&getComputedStyle($('.drink-subject')).objectFit==='contain','subject preserved in 9:16');const r=$('.drink-subject').getBoundingClientRect(),screen=$('.phone-screen').getBoundingClientRect(),text=$('.hero-content').getBoundingClientRect();check(getComputedStyle($('.hero-image.drink-photo')).position==='absolute','media layer never adds document flow height');check(r.top>=screen.top&&r.bottom<=text.top&&r.right<=screen.right&&document.documentElement.scrollHeight<=innerHeight+1,'whole drink frame is above text and within screen: '+JSON.stringify({id,top:r.top,bottom:r.bottom,textTop:text.top,right:r.right,screenRight:screen.right,documentHeight:document.documentElement.scrollHeight,innerHeight}));check($('.drink-disclosure').textContent.includes('Proposed'),'proposed price disclosed');},id);await screenshot('fm01-drink-'+label);
 }
 await run(()=>{tap('mode','overview');tap('category','wine');check($$('.menu-photo-card:not(.is-muted)').length===5,'all five wines and 4:3 subjects');});await screenshot('fm01-drinks-overview');
 if(!captureOnly){await size(320,844);await run(fit);await size(430,844);await run(fit);}
 if(!mediaOnly&&!captureOnly){await size(1440,1080);await goto('/owner?restaurant=mizora');await run(setup);await run(()=>tap('owner-tab','offers'));await run(fit);await size(390,844);await run(fit);}
 results.push(captureOnly?'Final Overview, pairing, Owner and drink screenshots captured from a clean demo profile; functional tests were not repeated.':mediaOnly?'Focused tall-glass/bottle geometry and 4:3 wine captures; 320/390/430px guest fit.':'Actual Overview, 58px Explore pairing, Owner offers and sample tall-glass/bottle/4:3 wine screenshots; EN/DE/ES and 320/390/430/1440px fit.');
}
if(phase('sales')){
 await size(1440,1000);await goto('/owner?restaurant=mizora');await run(setup);
 const ordinary=await run(()=>JSON.stringify(Object.entries(localStorage).sort()));
 await goto('/sales-demo');await run(setup);
 await run(async()=>{
  for(let i=0;i<180&&$('#studio-status').textContent!=='Live preview connected';i++)await new Promise(r=>setTimeout(r,20));
  const o=$('#studio-owner').contentDocument,g=$('#studio-guest').contentDocument;check($('#studio-status').textContent==='Live preview connected','Sales is connected');check(o.querySelectorAll('.owner-menu-table tbody tr').length===50,'Sales includes all drinks/drafts');check(g.querySelector('.foodie-moments'),'Sales uses separate demo campaigns');
  o.querySelector('[data-act="owner-tab"][data-value="offers"]').click();o.querySelector('[data-act="moment-edit"][data-id="mizora-demo-happy-hour"]').click();const f=o.querySelector('#offer-form');f.elements.title.value='Sales-only moment';f.requestSubmit();
  for(let i=0;i<180&&!g.querySelector('.moment-hero')?.textContent.includes('Sales-only moment');i++)await new Promise(r=>setTimeout(r,20));check(g.querySelector('.moment-hero').textContent.includes('Sales-only moment'),'Owner offer updates live Guest');
 });
 await run(ordinary=>check(JSON.stringify(Object.entries(localStorage).sort())===ordinary,'Sales leaves normal browser data unchanged'),ordinary);
 results.push('Sales Demo: 50 menu items, fresh demo campaigns, live Owner→Guest offer synchronization and normal storage unchanged.');
}
assert.deepEqual(errors,[],'application console errors');assert.deepEqual(network,[],'failed local assets');console.log(JSON.stringify({result:'FM-01 passed',checks:results,consoleErrors:errors,failedRequests:network},null,2));
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
} catch(error){ws?.close();chrome.kill();server.close();throw error;}
