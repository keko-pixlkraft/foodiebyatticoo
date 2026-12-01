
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
// Existing isolated CDP harness is prepended below during initial authoring.
// Existing isolated browser harness is prepended during authoring.
const check=(condition,message)=>{if(!condition)throw Error(message);};
const tap=async(action,value,id)=>run(({action,value,id})=>{const selector='[data-act="'+action+'"]'+(value===undefined?'':'[data-value="'+value+'"]')+(id===undefined?'':'[data-id="'+id+'"]');const node=[...document.querySelectorAll(selector)].find(el=>el.getClientRects().length);if(!node)throw Error(selector);node.click();},{action,value,id});
const wait=async(fn,label)=>{for(let i=0;i<100;i++){if(await run(fn))return;await new Promise(r=>setTimeout(r,40));}throw Error(label);};
const capture=async name=>{
 await run(async()=>{await Promise.all([...document.images].filter(img=>{const r=img.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight;}).map(img=>{img.loading='eager';return img.decode();}));await document.fonts.ready;for(const a of document.getAnimations()){if(a.animationName==='welcome-drift'){a.currentTime=4000;a.pause();}else a.finish();}});
 const image=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(process.env.FOODIE_SCREENSHOTS||process.env.TEMP,'mizora-ax03-'+name+'.png'),Buffer.from(image.data,'base64'));
};
await size(1440,1000);await goto('/owner?restaurant=mizora');
check(await run(()=>getComputedStyle(document.querySelector('[data-dish-price]')).fontFamily.includes('Georgia')),'Owner monetary inputs use Georgia');
const names=await run(()=>[...document.querySelectorAll('.dish-row-name strong')].map(n=>n.textContent));
for(const name of ['Coca-Cola','Red Bull','Ginger Ale','8 oz Wagyu Skirt Steak','Sancerre White Wine'])check(names.includes(name),'correct source title '+name);
await tap('owner-tab','settings');
check(await run(()=>!document.querySelector('[name="taxEnabled"]').checked&&!document.querySelector('[name="serviceEnabled"]').checked),'no silent default charges');
await run(()=>{const f=document.querySelector('#charge-settings-form');f.elements.taxEnabled.checked=true;f.elements.taxRate.value='8.25';f.elements.serviceEnabled.checked=true;f.elements.serviceRate.value='20';f.elements.serviceTax.value='exempt';f.requestSubmit();});
check(await run(()=>!document.querySelector('#charge-settings-error').hidden),'mandatory policy requires approval');
await run(()=>{const f=document.querySelector('#charge-settings-form');f.elements.serviceApproved.checked=true;f.requestSubmit();});
check(await run(()=>document.querySelector('#charge-settings-error').hidden&&document.querySelector('#charge-settings-status').textContent.includes('saved')),'valid Owner charge policy saved');
check(await run(()=>document.querySelector('.language-summary img').getAttribute('src').endsWith('/us.svg')),'Owner English uses US flag');
await capture('owner-settings');
// Set up an actual 21-item eligible offer through the existing Owner workflow.
await tap('owner-tab','offers');await tap('moment-edit',undefined,'mizora-demo-happy-hour');
await run(()=>{const f=document.querySelector('#offer-form');f.elements.status.value='paused';f.requestSubmit();});
await tap('moment-new','happy_hour');
await run(async()=>{
 const catalog=await (await fetch('./mizora-drinks.json')).json(),selected=catalog.dishes.filter(d=>d.live).slice(0,21),f=document.querySelector('#offer-form');
 window.beforeOfferIds=[...document.querySelectorAll('.offer-list-item')].map(n=>n.dataset.id);
 f.elements.title.value='Sip & Saver';f.elements.status.value='published';f.elements.timeZone.value='UTC';f.elements.start.value='00:00';f.elements.end.value='23:59';f.elements.priority.value='99';
 f.querySelectorAll('[name="weekday"]').forEach(n=>n.checked=true);
 f.querySelectorAll('[name="item"]').forEach(n=>n.checked=selected.some(d=>d.id===n.value));
 for(const d of selected)f.elements['promo_'+d.id].value=String(Math.round(d.price*80)/100);
 f.requestSubmit();
});
check(await run(()=>document.querySelector('#offer-error').hidden),'21-item campaign valid');
await run(()=>{const id=[...document.querySelectorAll('.offer-list-item')].map(n=>n.dataset.id).find(id=>!window.beforeOfferIds.includes(id));if(!id)throw Error('Missing new campaign');sessionStorage.setItem('test:ax03-offer',id);});
await size(390,844);await goto('/guest?restaurant=mizora&table=3&lang=en');
check(await run(()=>!!document.querySelector('.mizora-welcome')&&!document.querySelector('video')),'Splash and media deferral preserved');
await tap('welcome-enter');await wait(()=>!document.querySelector('.mizora-welcome')&&!!document.querySelector('#overview-scroll'),'enter normal menu');
check(await run(()=>document.querySelector('.language-flag').src.endsWith('/us.svg')),'Guest English uses US flag');
const geometry=await run(()=>{
 const rail=document.querySelector('.moment-drinks'),hero=document.querySelector('.moment-hero'),before=hero.getBoundingClientRect(),copy=document.querySelector('.moment-hero-copy').getBoundingClientRect();
 const count=rail.querySelectorAll('.moment-product').length,scrollable=rail.scrollWidth>rail.clientWidth;rail.scrollLeft=rail.scrollWidth;
 const after=hero.getBoundingClientRect(),afterCopy=document.querySelector('.moment-hero-copy').getBoundingClientRect();
 return {count,scrollable,outerStable:before.x===after.x&&before.width===after.width&&copy.x===afterCopy.x,noOverflow:document.documentElement.scrollWidth<=innerWidth+1,scrolled:rail.scrollLeft>0};
});
check(geometry.count===21&&geometry.scrollable&&geometry.outerStable&&geometry.noOverflow&&geometry.scrolled,'only the inner 21-product row scrolls');
await run(()=>document.querySelector('.moment-drinks').scrollLeft=0);
check(await run(()=>document.querySelectorAll('.moment-prices del').length===21&&getComputedStyle(document.querySelector('.moment-prices b')).fontFamily.includes('Georgia')),'actual lower prices crossed out in Georgia');
check(await run(()=>!!document.querySelector('.guest-charge-notice')&&document.querySelectorAll('video').length===0),'mandatory charge disclosed before Wishlist; Overview stays static');
await capture('happy-hour');
await tap('moment-open',undefined,await run(()=>document.querySelector('.moment-hero').dataset.id));
check(await run(()=>document.querySelectorAll('.menu-photo-card:not(.is-muted)').length===21),'View all opens every eligible offer item');
await tap('moment-clear');await tap('open',undefined,'mizora-drink-01');
check(await run(()=>document.querySelector('.guest-information-trigger')&&document.querySelector('.language-flag').src.endsWith('/us.svg')),'Explore reuses the same restaurant menu beside US flag');
await tap('guest-information');check(await run(()=>!!document.querySelector('.information-sheet,.gx-information,.gx-sheet')),'shared experience overlay opens');
await run(()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})));
await tap('wishlist-toggle',undefined,'mizora-drink-01');await tap('wishlist');
await tap('wishlist-increase',undefined,'mizora-drink-01');
check(await run(()=>document.querySelector('.estimate-total dd').textContent==='$45.14'),'tax-exclusive exempt estimate after quantity change');
check(await run(()=>document.querySelector('.charge-breakdown').textContent.includes('$35.20')&&document.querySelector('.charge-breakdown').textContent.includes('$2.90')&&document.querySelector('.charge-breakdown').textContent.includes('$7.04')),'subtotal, tax and mandatory fee line amounts');
check(await run(()=>!document.querySelector('.wishlist-sheet input,.wishlist-sheet select,.wishlist-sheet [role="slider"]')&&getComputedStyle(document.querySelector('.estimate-total dd')).fontFamily.includes('Georgia')),'no Guest gratuity controls; Georgia totals');
await capture('wishlist');
if(process.env.FOODIE_AX03_CAPTURE_ONLY){console.log('Captured final Owner, carousel and Wishlist after monetary formatting refinement.');ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();process.exit(0);}
// Real same-origin Owner tab: saving its form must update the open Guest receipt.
await run(async()=>{window.ownerTab=window.open(location.origin+'/owner?restaurant=mizora','ax03-owner');for(let i=0;i<100&&!window.ownerTab.document.querySelector('.owner-main');i++)await new Promise(r=>setTimeout(r,40));window.ownerTab.document.querySelector('[data-act="owner-tab"][data-value="settings"]').click();});
await run(()=>{const f=window.ownerTab.document.querySelector('#charge-settings-form');f.elements.serviceTax.value='taxable';f.requestSubmit();});
await wait(()=>document.querySelector('.estimate-total dd')?.textContent==='$45.72','cross-tab taxable-charge recalculation');
await run(()=>{const f=window.ownerTab.document.querySelector('#charge-settings-form');f.elements.serviceEnabled.checked=false;f.requestSubmit();});
await wait(()=>document.querySelector('.estimate-total dd')?.textContent==='$38.10','disabled charge recalculation');
check(await run(()=>!document.querySelector('.charge-breakdown').textContent.includes('Automatic gratuity')),'disabled charge line is omitted');
await run(()=>{const f=window.ownerTab.document.querySelector('#charge-settings-form');f.elements.taxMode.value='inclusive';f.elements.serviceEnabled.checked=true;f.requestSubmit();});
await wait(()=>document.querySelector('.estimate-total dd')?.textContent==='$42.24','included tax recalculation without double charging');
check(await run(()=>document.querySelector('.charge-breakdown').textContent.includes('Sales tax included')&&document.querySelector('.charge-breakdown').textContent.includes('$2.68')),'included tax and separate charge tax shown');
await capture('wishlist-inclusive');
await run(()=>{const doc=window.ownerTab.document;doc.querySelector('[data-act="owner-tab"][data-value="offers"]').click();const id=sessionStorage.getItem('test:ax03-offer');doc.querySelector('[data-act="moment-edit"][data-id="'+id+'"]').click();const f=doc.querySelector('#offer-form');f.elements.status.value='paused';f.requestSubmit();});
await wait(()=>document.querySelector('.estimate-total dd')?.textContent==='$52.80','regular prices return when the promotion stops');
await run(()=>window.ownerTab.close());
await run(()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})));await tap('mode','overview');
await tap('open',undefined,'mizora-16');
await wait(()=>{const v=document.querySelector('video');return v?.dataset.exploreVideo==='mizora-16'&&!v.paused&&v.currentTime>0;},'cinematic Explore video preserved');
check(await run(()=>getComputedStyle(document.querySelector('.hero-price')).fontFamily.includes('Georgia')&&document.querySelector('.guest-charge-notice').getBoundingClientRect().bottom<document.querySelector('.mizora-dock').getBoundingClientRect().top),'Explore money and disclosure fit above navigation');
await capture('explore');
for(const lang of ['de','es']){await tap('language');await tap('set-language',lang);check(await run(()=>document.querySelector('.language-flag').src.endsWith('/'+document.documentElement.lang+'.svg')),'DE/ES flags preserved');}
// Sales state still uses the shared settings/price renderer independently of normal storage.
await size(1440,1000);await goto('/sales-demo');
check(await run(async()=>{for(let i=0;i<120&&document.querySelector('#studio-status').textContent!=='Live preview connected';i++)await new Promise(r=>setTimeout(r,30));const owner=document.querySelector('#studio-owner').contentDocument,guest=document.querySelector('#studio-guest').contentDocument;owner.querySelector('[data-act="owner-tab"][data-value="settings"]').click();const f=owner.querySelector('#charge-settings-form');f.elements.taxEnabled.checked=true;f.elements.taxRate.value='8.875';f.requestSubmit();for(let i=0;i<80&&!guest.querySelector('.guest-charge-notice');i++)await new Promise(r=>setTimeout(r,30));return guest.querySelector('.guest-charge-notice')?.textContent.includes('8.875')&&guest.querySelector('.language-flag').src.endsWith('/us.svg');}), 'Sales live preview shares precise restaurant tax settings');
assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log(JSON.stringify({result:'AX03 passed',carousel:geometry,exclusiveExempt:'45.14',exclusiveTaxable:'45.72',includedTaxable:'42.24',offerStopped:'52.80',crossTabSync:true,noGuestTipControls:true,georgiaPrices:true,videoSplashNavigation:true,consoleErrors:errors,failedRequests:network},null,2));
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}catch(error){ws?.close();chrome.kill();server.close();throw error;}
