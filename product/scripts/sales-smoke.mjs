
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




if(process.argv.includes('--layout-only')){
 const cases=[[1440,900,1,'1440'],[1920,1080,1,'1920'],[2560,1320,.75,'zoom-75'],[390,844,1,'mobile-390']];
 const geometry=[];
 for(const [width,height,density,label] of cases){
  await size(width,height,density);
  if(label==='1440'){
   await goto('/sales-demo');await run(setup);
   await run(async()=>{
    for(let i=0;i<150&&document.querySelector('#studio-status').textContent!=='Live preview connected';i++)await new Promise(r=>setTimeout(r,20));
    check(document.querySelector('#studio-status').textContent==='Live preview connected','presentation ready');
    const owner=document.querySelector('#studio-owner').contentDocument,guest=document.querySelector('#studio-guest').contentDocument;
    window.previewSource=document.querySelector('#studio-guest').src;
    window.presentationId=window.__foodieSalesStudio.id;
    const regular=(node,description)=>{const css=node.ownerDocument.defaultView.getComputedStyle(node);check(css.fontFamily.includes('Georgia')&&css.fontWeight==='400',description);};
    for(const page of ['menu','media','events','qr','analytics','settings']){
     owner.querySelector('[data-act="owner-tab"][data-value="'+page+'"]').click();
     regular(owner.querySelector('.owner-page-head h1'),'regular Owner heading: '+page);
     for(const heading of owner.querySelectorAll('.owner-main h2'))regular(heading,'regular Owner card heading');
     if(page==='analytics')for(const value of owner.querySelectorAll('.ai-kpis strong,.ai-table-grid strong'))regular(value,'regular analytics serif');
    }
    owner.querySelector('[data-act="owner-tab"][data-value="menu"]').click();
    guest.querySelector('[data-act="open"][data-id="mizora-03"]').click();regular(guest.querySelector('.hero-title-row h1'),'regular Explore title');
    for(const action of ['language','filters','wishlist','guest-information']){
     if(action==='guest-information')guest.querySelector('[data-act="mode"][data-value="overview"]').click();
     guest.querySelector('[data-act="'+action+'"]').click();regular(guest.querySelector('[role="dialog"] h2'),'regular guest sheet: '+action);
     guest.dispatchEvent(new guest.defaultView.KeyboardEvent('keydown',{key:'Escape'}));
    }
    guest.querySelector('[data-act="open"][data-id="mizora-03"]').click();
    guest.querySelector('[data-act="wishlist-toggle"][data-id="mizora-03"]').click();
    for(let i=0;i<100&&guest.querySelector('.dock-badge')?.textContent!=='1';i++)await new Promise(r=>setTimeout(r,10));
   });
  }
  if(width<1280)await run(()=>document.querySelector('#studio-guest-tab').click());
  geometry.push(await run(async config=>{
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const device=document.querySelector('.sales-device'),screen=document.querySelector('.sales-screen'),frame=document.querySelector('#studio-guest');
   const d=device.getBoundingClientRect(),r=screen.getBoundingClientRect(),f=frame.getBoundingClientRect();
   check(document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1,'page fits');
   check(Math.abs(f.width-r.width)<1&&Math.abs(f.height-r.height)<1,'guest fills its screen mask exactly');
   check(r.left>=d.left&&r.right<=d.right&&r.top>=d.top&&r.bottom<=d.bottom,'screen stays inside bezel');
   check(frame.src===previewSource&&window.__foodieSalesStudio.id===presentationId,'resizing does not reload or replace the presentation');
   const guest=frame.contentDocument;
   check(guest.querySelector('.explore-hero').dataset.impressionDish==='mizora-03','selected dish retained while resizing');
   check(guest.querySelector('.dock-badge')?.textContent==='1','Wishlist retained while resizing');
   check(guest.documentElement.scrollWidth<=frame.contentWindow.innerWidth+1,'guest does not overflow');
   const owner=document.querySelector('#studio-owner-panel').getBoundingClientRect();
   if(config.width>=1280){
    const panel=document.querySelector('#studio-guest-panel').getBoundingClientRect();
    check(owner.width/(owner.width+panel.width)>=.70&&(owner.width/(owner.width+panel.width)<=.74||panel.width>=479),'70–74 percent Owner workspace');
    check(Math.abs(r.width/r.height-390/844)<.005,'mobile aspect ratio preserved');
    check(Math.abs(r.left-d.left-8)<1&&Math.abs(d.bottom-r.bottom-8)<1,'equal bezel inset on all edges');
    check(getComputedStyle(screen).borderRadius==='34px'&&getComputedStyle(screen).clipPath.includes('round 34px')&&getComputedStyle(device).clipPath.includes('round 42px')&&getComputedStyle(device).maskImage!=='none','screen and outer bezel both have rounded clipping');
   }
   if(config.label==='zoom-75')check(r.height>844&&parseFloat(frame.style.width)===390,'large view grows beyond former 844px cap while keeping mobile viewport');
   return {view:config.label,ownerWidth:Math.round(owner.width),screenWidth:Math.round(r.width),screenHeight:Math.round(r.height),displayHeight:Math.round(r.height*config.density)};
  },{width,height,density,label}));
  await screenshot('studio-fit-'+label);
  if(label==='zoom-75'){
   const detail=await run(()=>{const r=document.querySelector('.sales-device').getBoundingClientRect();return{x:r.left-4,y:r.bottom-64,width:r.width+8,height:72,scale:1};});
   const shot=await send('Page.captureScreenshot',{format:'png',clip:detail});await writeFile(join(process.env.FOODIE_SCREENSHOTS||process.env.TEMP,'mizora-studio-fit-frame-detail.png'),Buffer.from(shot.data,'base64'));
  }
 }
 await size(1440,900);await goto('/owner?restaurant=mizora');await run(setup);
 await run(()=>{const css=getComputedStyle(document.querySelector('.owner-page-head h1'));check(css.fontFamily.includes('Georgia')&&css.fontWeight==='400','standalone Owner is Georgia Regular');});
 await goto('/guest?restaurant=mizora&dish=mizora-03');await run(setup);
 await run(()=>{const css=getComputedStyle(document.querySelector('.hero-title-row h1'));check(css.fontFamily.includes('Georgia')&&css.fontWeight==='400','standalone Guest is Georgia Regular');});
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log(JSON.stringify({result:'Studio fit passed',geometry,consoleErrors:errors,failedRequests:network},null,2));
 ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}else
if(process.argv.includes('--capture-only')){
 for(const [width,height] of [[1440,900],[1920,1080]]){
  await size(width,height);await goto('/sales-demo');await run(setup);
  await run(async()=>{
   for(let i=0;i<100;i++){if(document.querySelector('#studio-status').textContent==='Live preview connected')break;await new Promise(r=>setTimeout(r,20));}
   check(document.querySelector('#studio-status').textContent==='Live preview connected','actual frame readiness');
   const guest=document.querySelector('#studio-guest').contentDocument;
   guest.querySelector('[data-act="open"][data-id="mizora-03"]').click();
  });
  await screenshot('sd01-sales-studio-'+width);
  if(width===1440){
   await run(()=>document.querySelector('#studio-reset').click());
   await run(async()=>{for(let i=0;i<100;i++){if(document.querySelector('#studio-status').textContent==='Live preview connected')break;await new Promise(r=>setTimeout(r,20));}check(document.querySelector('#studio-status').textContent==='Live preview connected','readiness recovers after reset');});
  }
 }
 await send('Runtime.evaluate',{expression:'document.querySelector("#studio-fullscreen").click()',userGesture:true});
 await run(async()=>{for(let i=0;i<100&&!document.fullscreenElement;i++)await new Promise(r=>setTimeout(r,10));check(!!document.fullscreenElement||document.querySelector('#studio-status').textContent.includes('Fullscreen is unavailable'),'fullscreen enters or reports browser limitation');if(document.fullscreenElement)document.querySelector('#studio-fullscreen').click();});
 await run(async()=>{for(let i=0;i<100&&document.fullscreenElement;i++)await new Promise(r=>setTimeout(r,10));check(!document.fullscreenElement,'native fullscreen exits');});
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('Final readiness, reset, fullscreen and desktop screenshots passed.');
 ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}else{
const guestPath='/guest?restaurant=mizora&table=07',ownerPath='/owner?restaurant=mizora';
await size(1440,900);
await goto(guestPath);await run(setup);
await run(async()=>{
 window.waitFor=async(predicate,message)=>{for(let i=0;i<160;i++){if(predicate())return;await new Promise(r=>setTimeout(r,25));}throw Error(message);};
 tap('wishlist-toggle',undefined,'mizora-03');await waitFor(()=>$('.dock-badge')?.textContent==='1','normal Wishlist');
 tap('guest-information');const form=$('#gx-feedback-form');form.elements.rating.value='4';form.elements.message.value='Normal browser only.';form.requestSubmit();
 await waitFor(()=>$('.gx-confirmation'),'normal feedback saved');
});
await goto(ownerPath);await run(setup);
await run(()=>{const input=$('[data-dish-price="mizora-03"]');input.value='94';input.dispatchEvent(new Event('change',{bubbles:true}));});
const normal=await run(()=>({local:JSON.stringify(Object.entries(localStorage).sort()),tab:JSON.stringify(Object.entries(sessionStorage).sort())}));
await goto('/');await run(setup);await run(()=>{
 check(document.querySelectorAll('.experiences .experience').length===2,'existing homepage cards preserved');
 const entry=document.querySelector('.live-entry');check(entry.textContent.includes('Experience Foodie Live')&&entry.querySelector('a').getAttribute('href')==='/sales-demo','new live entry');
});
await goto('/sales-demo');await run(setup);
const studioSetup=()=>{
 window.O=()=>document.querySelector('#studio-owner').contentDocument;
 window.G=()=>document.querySelector('#studio-guest').contentDocument;
 window.waitFor=async(predicate,message)=>{for(let i=0;i<200;i++){if(predicate())return;await new Promise(r=>setTimeout(r,25));}throw Error(message);};
 window.pressIn=(doc,action,value,id)=>{const sel='[data-act="'+action+'"]'+(value===undefined?'':'[data-value="'+value+'"]')+(id===undefined?'':'[data-id="'+id+'"]');const el=doc.querySelector(sel);check(el,sel);el.click();};
 window.memory=target=>{const context=target.__foodieSalesStudio.connect('qa-reader');const data=Object.fromEntries(Array.from({length:context.storage.length},(_,i)=>{const k=context.storage.key(i);return[k,context.storage.getItem(k)];}));context.release();return data;};
};
await run(studioSetup);
await run(async()=>{
 await waitFor(()=>O()?.querySelector('.owner-menu-table')&&G()?.querySelector('.phone-screen.overview'),'both real views loaded');
 check(O().querySelector('[data-owner-page="menu"]'),'start in Menu Editing');
 check(O().querySelector('[data-dish-price="mizora-03"]').value==='32','fresh approved sample, not normal edits');
 check(!Object.values(memory(window)).some(value=>value.includes('Normal browser only.')),'normal feedback excluded');
 const price=O().querySelector('[data-dish-price="mizora-03"]');price.value='39';price.dispatchEvent(new Event('change',{bubbles:true}));
 await waitFor(()=>G().querySelector('[data-act="open"][data-id="mizora-03"]').textContent.includes('$39'),'live Overview price');
 pressIn(G(),'open',undefined,'mizora-03');await waitFor(()=>G().querySelector('.phone-screen.explore')?.textContent.includes('$39'),'Explore price');
 pressIn(O(),'toggle-dish',undefined,'mizora-03');
 await waitFor(()=>G().querySelector('.explore-hero')?.dataset.impressionDish!=='mizora-03','disabled selection falls back');
 pressIn(G(),'mode','overview');check(!G().querySelector('[data-act="open"][data-id="mizora-03"]'),'unavailable dish removed');
 pressIn(O(),'toggle-dish',undefined,'mizora-03');await waitFor(()=>G().querySelector('[data-act="open"][data-id="mizora-03"]'),'dish restored');
 pressIn(O(),'edit',undefined,'mizora-03');const form=O().querySelector('#dish-form');form.elements.summary.value='Avocado cream, lime pearls and fresh yuzu.';form.requestSubmit();
 await waitFor(()=>!O().querySelector('.editor-drawer'),'dish saved');
 pressIn(G(),'open',undefined,'mizora-03');await waitFor(()=>G().querySelector('.hero-content').textContent.includes('fresh yuzu.'),'description updates');
 pressIn(G(),'language');pressIn(G(),'set-language','de');pressIn(G(),'language');pressIn(G(),'set-language','en');
 check(O().querySelector('[data-dish-price="mizora-03"]').value==='39','guest counter writes cannot overwrite owner menu changes');
 pressIn(G(),'nutrition');check(G().querySelector('.nutrition-values'),'real Nutrition');pressIn(G(),'close-modal');
 pressIn(G(),'wishlist-toggle',undefined,'mizora-03');await waitFor(()=>G().querySelector('.dock-badge')?.textContent==='1','demo Wishlist');
 pressIn(G(),'wishlist');check(G().querySelector('.gx-wishlist-totals').textContent.includes('$39'),'updated menu price in Wishlist');pressIn(G(),'close-modal');
 pressIn(G(),'mode','overview');pressIn(G(),'filters');check(G().querySelector('.icon-filter-sheet'),'real Filters');pressIn(G(),'close-modal');
 pressIn(G(),'guest-information');const feedback=G().querySelector('#gx-feedback-form');check(feedback,'no normal feedback confirmation leaks');
 feedback.elements.rating.value='5';feedback.elements.message.value='Sales presentation only.';feedback.requestSubmit();await waitFor(()=>G().querySelector('.gx-confirmation'),'demo feedback');pressIn(G(),'close-modal');
 pressIn(O(),'owner-tab','analytics');await waitFor(()=>O().querySelector('.ai-feedback')?.textContent.includes('Sales presentation only.'),'live scoped feedback in Owner');
 check(!O().querySelector('.ai-feedback').textContent.includes('Normal browser only.'),'private records remain isolated');pressIn(O(),'owner-tab','menu');
});
await run(async()=>{
 const original=window.open.bind(window);window.open=(...args)=>{const result=original(...args);window.lastOpened=result;return result;};
 document.querySelector('#studio-open').click();
 await waitFor(()=>window.lastOpened?.document.querySelector('.phone-screen'),'Open Guest Preview').catch(()=>{throw Error('Open Guest Preview: '+JSON.stringify({opened:!!window.lastOpened,closed:window.lastOpened?.closed,url:window.lastOpened?.location.href,body:window.lastOpened?.document.body?.textContent?.slice(0,500),status:document.querySelector('#studio-status').textContent}));});
 window.guestPopup=window.lastOpened;
 check(guestPopup.location.search.includes('salesSession='+window.__foodieSalesStudio.id),'popup keeps presentation context');
});
await send('Page.bringToFront');
await run(async()=>{
 const price=O().querySelector('[data-dish-price="mizora-03"]');price.value='41';price.dispatchEvent(new Event('change',{bubbles:true}));
 await waitFor(()=>G().querySelector('[data-act="open"][data-id="mizora-03"]').textContent.includes('$41'),'Studio foreground preview updates');
});
const guestTarget=(await send('Target.getTargets')).targetInfos.find(t=>t.type==='page'&&t.url.includes('/guest?')&&t.url.includes('salesSession='));
assert.ok(guestTarget,'separate guest target');await send('Target.activateTarget',{targetId:guestTarget.targetId});
await run(async()=>{
 await waitFor(()=>guestPopup.document.querySelector('[data-act="open"][data-id="mizora-03"]').textContent.includes('$41'),'separate preview synchronizes when foregrounded');
 window.secondStudio=window.open('/sales-demo','sd01-second-presentation');
 await waitFor(()=>secondStudio.document.querySelector('#studio-owner')?.contentDocument?.querySelector('[data-dish-price="mizora-03"]'),'second independent presentation');
 const secondOwner=secondStudio.document.querySelector('#studio-owner').contentDocument;
 check(secondOwner.querySelector('[data-dish-price="mizora-03"]').value==='32','second presentation starts clean');
 check(secondStudio.__foodieSalesStudio.id!==window.__foodieSalesStudio.id,'distinct presentation identities');
 const secondData=memory(secondStudio);
 check(!Object.values(secondData).some(value=>value.includes('Sales presentation only.')||value.includes('Normal browser only.')),'feedback not shared across presentations');
 const secondPrice=secondOwner.querySelector('[data-dish-price="mizora-03"]');secondPrice.value='44';secondPrice.dispatchEvent(new Event('change',{bubbles:true}));
 check(O().querySelector('[data-dish-price="mizora-03"]').value==='41','separate edits do not interfere');
 window.oldEventIds=Object.keys(memory(window)).filter(k=>k.startsWith('foodie:analytics:'));
 document.querySelector('#studio-reset').click();
 await waitFor(()=>O()?.querySelector('[data-dish-price="mizora-03"]')?.value==='32'&&G()?.querySelector('.phone-screen.overview'),'Reset Demo restores both original views');
 await waitFor(()=>guestPopup.document.querySelector('[data-act="open"][data-id="mizora-03"]')?.textContent.includes('$32'),'popup resets too');
 check(!G().querySelector('.dock-badge'),'demo Wishlist cleared');
 check(secondOwner.querySelector('[data-dish-price="mizora-03"]').value==='44','reset does not touch another presentation');
 const fresh=memory(window);check(!Object.values(fresh).some(value=>value.includes('Sales presentation only.')),'demo feedback cleared');
 check(oldEventIds.every(key=>!Object.hasOwn(fresh,key)),'old demo analytics removed');
 guestPopup.close();secondStudio.close();
 pressIn(G(),'open',undefined,'mizora-03');
});
await send('Page.bringToFront');
for(const [width,height] of [[1440,900],[1920,1080]]){
 await size(width,height);
 await run(async()=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  check(document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1,'workspace fits screen');
  for(const frame of document.querySelectorAll('iframe')){
   const d=frame.contentDocument,w=frame.contentWindow;
   check(d.documentElement.scrollWidth<=w.innerWidth+1,'application frame horizontal overflow');
  }
  const a=document.querySelector('#studio-owner-panel').getBoundingClientRect(),b=document.querySelector('#studio-guest-panel').getBoundingClientRect();
  check(a.width/(a.width+b.width)>.63&&a.width/(a.width+b.width)<.65,'responsive 70–74 percent Owner composition');
  check(parseFloat(O().defaultView.getComputedStyle(O().querySelector('.dish-row-name strong')).fontSize)>=13,'readable actual Owner typography');
  const device=document.querySelector('.sales-device');check(Math.abs(device.clientWidth/device.clientHeight-390/844)<.01,'mobile aspect ratio');
 });
 await screenshot('sd01-sales-studio-'+width);
}
for(const width of [390,768]){
 await size(width,844);
 await run(()=>{
  check(document.querySelector('#studio-guest-panel').hidden,'narrow layout starts in Owner');
  document.querySelector('#studio-guest-tab').click();
  check(document.querySelector('#studio-owner-panel').hidden&&!document.querySelector('#studio-guest-panel').hidden,'narrow view switch');
  check(document.documentElement.scrollWidth<=innerWidth+1,'narrow workspace fits');
 });
 if(width===390)await screenshot('sd01-sales-studio-mobile-390');
 await run(()=>document.querySelector('#studio-owner-tab').click());
}
await run(prior=>{
 check(JSON.stringify(Object.entries(localStorage).sort())===prior.local,'normal restaurant persistence unchanged');
 check(JSON.stringify(Object.entries(sessionStorage).sort())===prior.tab,'normal guest sessions unchanged');
},normal);
// A copied/expired presentation URL must not silently become the normal restaurant app.
await goto('/guest?restaurant=mizora&salesSession=00000000-0000-4000-8000-000000000000');await run(setup);
await run(prior=>{
 check(document.querySelector('.sales-unavailable')&&!document.querySelector('.phone-screen'),'orphaned links fail closed');
 check(JSON.stringify(Object.entries(localStorage).sort())===prior.local,'orphaned preview never writes normal data');
},normal);
assert.deepEqual(errors,[],'JavaScript exceptions');assert.deepEqual(network,[],'broken local assets');
console.log(JSON.stringify({result:'SD-01 passed',checks:['real Owner/Guest composition','price and description synchronization','availability off/on','Explore/Overview, filters, nutrition, Wishlist and feedback','separate popup preview','reset all presentation data','normal persistence unchanged','separate presentations isolated','1440x900 and 1920x1080 layouts','390px and 768px view switching','orphaned links fail closed'],consoleErrors:errors,failedRequests:network},null,2));
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}
} catch(error){ws?.close();chrome.kill();server.close();throw error;}
