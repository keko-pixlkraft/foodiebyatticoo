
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
// Harness prepended from the existing isolated CDP smoke runner.
const videoIds=['mizora-20','mizora-drink-04','mizora-17','mizora-16'];
const evidence=[];
async function videoReady(){
 return run(async()=>{
  for(let i=0;i<100;i++){
   const v=document.querySelector('[data-explore-video]');
   if(v?.readyState>=2&&!v.paused&&v.currentTime>0.05)return {id:v.dataset.exploreVideo,width:v.videoWidth,height:v.videoHeight,time:v.currentTime,duration:v.duration};
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  const v=document.querySelector('video');throw Error('Active video failed to play: '+JSON.stringify({id:v?.dataset.exploreVideo,ready:v?.readyState,error:v?.error?.message,paused:v?.paused}));
 });
}
if(process.env.FOODIE_FM02_CAPTURE){
 await size(390,844);
 for(const item of [...videoIds,'mizora-drink-06','mizora-drink-17','mizora-drink-01']){
  await goto('/guest?restaurant=mizora&dish='+item+'&lang=en');await run(setup);
  if(videoIds.includes(item)){
   await videoReady();
   await run(async()=>{const v=document.querySelector('video');v.pause();v.currentTime=v.dataset.exploreVideo==='mizora-drink-04'?4.2:2.4;await new Promise(resolve=>v.addEventListener('seeked',resolve,{once:true}));});
  }
  await screenshot('fm02-'+item+'-390');
  if(item==='mizora-drink-01'){await run(()=>tap('nutrition'));await screenshot('fm02-drink-nutrition');}
 }
 console.log('Captured final Explore screenshots after the focused readability refinement.');
 ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();process.exit(0);
}
// Safari-compatible range serving and source-only video inventory.
const range=await fetch(base+'/assets/mizora-videos/mizora-20.mp4',{headers:{Range:'bytes=0-127'}});
assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,128);assert.ok(range.headers.get('content-range').startsWith('bytes 0-127/'));
const invalid=await fetch(base+'/assets/mizora-videos/mizora-20.mp4',{headers:{Range:'bytes=999999999-'}});assert.equal(invalid.status,416);
if(!process.env.FOODIE_FM02_CONTINUE){
for(const width of [320,390,430]){
 await size(width,844);
 for(const item of videoIds){
  await goto('/guest?restaurant=mizora&dish='+item);await run(setup);
  evidence.push({width,...await videoReady()});
  await run(()=>{
   const v=document.querySelector('video'),hero=document.querySelector('.explore-hero').getBoundingClientRect(),r=v.getBoundingClientRect();
   check(v.muted&&v.defaultMuted&&v.volume===0&&v.loop&&v.playsInline&&!v.controls,'muted inline looping without controls');
   check(document.querySelectorAll('video').length===1,'one player, only the active dish');
   check(getComputedStyle(v).objectFit==='cover'&&Math.abs(r.width-hero.width)<1&&Math.abs(r.height-hero.height)<1,'video fills Explore without distortion');
   check(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal overflow');
   for(const node of document.querySelectorAll('.hero-title-row,.dish-information,.guest-bottom-nav')){const b=node.getBoundingClientRect();check(b.left>=0&&b.right<=innerWidth+1,'readable overlay bounds');}
  });
  await screenshot('fm02-'+item+'-'+width);
 }
}
}
await size(390,844);await goto('/guest?restaurant=mizora&dish=mizora-16');await run(setup);await videoReady();
if(process.env.FOODIE_FM02_CONTINUE!=='final'){
// Retain the same decoder/playhead through wishlist and language re-renders.
await run(()=>{window.originalVideo=document.querySelector('video');tap('wishlist-toggle',undefined,'mizora-16');check(document.querySelector('video')===window.originalVideo,'wishlist keeps existing player');});
await videoReady();
await run(()=>{tap('language');check(document.querySelector('video').paused,'dialog pauses active video');tap('set-language','de');});
await videoReady();
// Vertical swipe changes dish and releases the previous player.
await run(()=>{window.oldVideo=document.querySelector('video');const node=document.querySelector('.explore-hero');node.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[new Touch({identifier:1,target:node,clientX:150,clientY:500})]}));node.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[new Touch({identifier:1,target:node,clientX:150,clientY:250})]}));check(window.oldVideo.paused&&!window.oldVideo.hasAttribute('src'),'inactive video is paused and released');});
// Real looping: advance close to the source end and observe the playhead wrap.
await goto('/guest?restaurant=mizora&dish=mizora-20');await run(setup);await videoReady();
await run(async()=>{const v=document.querySelector('video');v.currentTime=v.duration-.25;await new Promise(r=>setTimeout(r,700));check(!v.paused&&v.currentTime<1.5,'playback loops at the source end');});
// Hidden-tab lifecycle, through the actual visibility event consumed by the controller.
await run(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));check(document.querySelector('video').paused,'hidden document pauses playback');delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
await videoReady();
await run(()=>{window.overviewVideo=document.querySelector('video');tap('mode','overview');check(!document.querySelector('video')&&window.overviewVideo.paused,'Overview has photos and releases video');check(document.querySelectorAll('.menu-photo-card img').length>0,'Overview thumbnails remain still photography');});
await size(390,844);
// Static drink Explore: full source photograph, translated descriptive copy, approximate values.
for(const item of ['mizora-drink-06','mizora-drink-17','mizora-drink-01']){
 await goto('/guest?restaurant=mizora&dish='+item);await run(setup);
 await run(()=>{const img=document.querySelector('.explore-full-image'),hero=document.querySelector('.explore-hero').getBoundingClientRect(),r=img.getBoundingClientRect();check(img.src.endsWith('-backdrop.jpg'),'uses the full original scene');check(getComputedStyle(img).objectFit==='cover'&&Math.abs(r.height-hero.height)<1&&Math.abs(r.width-hero.width)<1,'drink photograph fills the screen');check(!document.querySelector('.hero-image.drink-photo'),'no floating image layer');check(document.querySelector('.hero-summary').textContent.length>10,'descriptive drink copy');check(!document.querySelector('.explore-hero').textContent.includes('Proposed demo price'),'no internal price label');check(document.querySelector('.nutrition-peek').textContent.includes('≈'),'approximate calories visible');tap('nutrition');check(document.querySelector('.nutrition-card').textContent.includes('ml'),'estimate specifies assumed serving');closeDialog();});
 await screenshot('fm02-'+item+'-390');
}
}else{await goto('/guest?restaurant=mizora&dish=mizora-drink-01');await run(setup);await run(()=>tap('wishlist-toggle',undefined,'mizora-drink-01'));}
// Existing local content is upgraded without resetting owner-edited recipes/prices.
await run(()=>{const key='foodie:attico:mizora:demo:v1';const db=JSON.parse(localStorage.getItem(key));const drink=db.dishes.find(d=>d.id==='mizora-drink-01');drink.summary='Owner house recipe';drink.price=28;drink.pricing.priceCents=2800;drink.nutrition={kcal:222,source:'entered'};delete db.drinkPresentationRevision;localStorage.setItem(key,JSON.stringify(db));});
await goto('/guest?restaurant=mizora&dish=mizora-drink-01&lang=en');await run(setup);
await run(()=>{check(document.querySelector('.hero-summary').textContent==='Owner house recipe','Owner description preserved');check(document.querySelector('.hero-price').textContent.includes('28'),'Owner price preserved');check(document.querySelector('.nutrition-peek').textContent.includes('222'),'Owner nutrition preserved');});
// Reduced motion and data saving: still photos, no assigned video source/request.
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
await goto('/guest?restaurant=mizora&dish=mizora-20');await run(setup);
await run(()=>{const v=document.querySelector('video');check(!v.hasAttribute('src')&&v.paused,'reduced motion stays static');check(document.querySelector('.explore-poster').complete,'poster stays visible');});
await screenshot('fm02-reduced-motion');
await send('Emulation.setEmulatedMedia',{features:[]});
const injection=await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(navigator,'connection',{configurable:true,value:Object.assign(new EventTarget(),{saveData:true})});"});
await goto('/guest?restaurant=mizora&dish=mizora-drink-04');await run(setup);await run(()=>{const v=document.querySelector('video');check(!v.hasAttribute('src')&&v.paused,'save-data skips video download');});
await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:injection.identifier});
// Network failure leaves the existing still image visible rather than a black player.
await send('Network.setBlockedURLs',{urls:['*mizora-videos/mizora-17.mp4*']});
await goto('/guest?restaurant=mizora&dish=mizora-17');await run(setup);
await run(async()=>{const v=document.querySelector('video');for(let i=0;i<50&&!v.error;i++)await new Promise(r=>setTimeout(r,50));check(v.error&&v.paused&&!v.classList.contains('is-playing'),'failed playback falls back');await document.querySelector('.explore-poster').decode();});
await screenshot('fm02-playback-fallback');
await send('Network.setBlockedURLs',{urls:[]});
// Pairings and the normal Owner UI remain available with the same data.
await goto('/guest?restaurant=mizora&dish=mizora-03');await run(setup);
await run(()=>{check(document.querySelector('.compact-pairing'),'pairing teaser preserved');tap('pairing-open',undefined,document.querySelector('[data-act="pairing-open"]').dataset.id);check(document.querySelector('.explore-hero'),'pairing opens Explore');});
await goto('/owner?restaurant=mizora');await run(setup);await run(()=>{check(document.querySelector('.owner-main'),'Owner Control still loads');});
const unexpected=errors.filter(message=>!message.includes('ERR_BLOCKED_BY_CLIENT'));
assert.deepEqual(unexpected,[]);assert.deepEqual(network,[]);
console.log(JSON.stringify({result:'FM02 passed',videoEvidence:evidence,resumedPhase:process.env.FOODIE_FM02_CONTINUE||null,rangeRequests:true,looping:process.env.FOODIE_FM02_CONTINUE==='final'?'previously passed':true,staticDrinks:process.env.FOODIE_FM02_CONTINUE==='final'?'previously passed':3,preservedOwnerEdits:true,reducedMotion:true,saveData:true,networkFallback:true,consoleErrors:unexpected,failedRequests:network},null,2));
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}catch(error){ws?.close();chrome.kill();server.close();throw error;}
