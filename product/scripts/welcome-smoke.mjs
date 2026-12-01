
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createPreviewServer } from './dev.mjs';

const server=createPreviewServer({built:!process.env.FOODIE_WELCOME_POLISH}).listen(0,'127.0.0.1');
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
const capture=async name=>{
 await run(async()=>{await Promise.all([...document.images].filter(img=>{const box=img.getBoundingClientRect();return box.width&&box.height&&box.bottom>0&&box.top<innerHeight;}).map(img=>{img.loading='eager';return img.decode();}));await document.fonts.ready;for(const animation of document.getAnimations()){if(animation.animationName==='welcome-drift'){animation.currentTime=4000;animation.pause();}else animation.finish();}});
 const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(process.env.FOODIE_SCREENSHOTS||process.env.TEMP,'mizora-welcome-'+name+'.png'),Buffer.from(shot.data,'base64'));
};
const readyMenu=async()=>run(async()=>{for(let i=0;i<80;i++){if(document.querySelector('#overview-scroll,.explore-hero')&&!document.querySelector('.mizora-welcome'))return;await new Promise(r=>setTimeout(r,25));}throw Error('Welcome did not enter menu: '+JSON.stringify({active:document.activeElement?.outerHTML.slice(0,250),welcome:!!document.querySelector('.mizora-welcome'),hero:!!document.querySelector('.explore-hero')}));});
const cases=[];
if(process.env.FOODIE_WELCOME_POLISH){
 await size(390,844);await goto('/guest?restaurant=mizora');
 assert.equal(await run(()=>getComputedStyle(document.querySelector('.welcome-platform-accent')).filter),'none');
 await capture('orange-dot-390');
 await run(()=>document.querySelector('[data-act="welcome-enter"]').click());await readyMenu();
 const firstVideos=['mizora-16','mizora-17','mizora-20','mizora-drink-04'];
 const firstIds=()=>[...document.querySelectorAll('.menu-photo-card [data-act="open"]')].slice(0,4).map(node=>node.dataset.id);
 assert.deepEqual(await run(firstIds),firstVideos);
 assert.equal(await run(()=>document.querySelectorAll('video').length),0,'Overview keeps still thumbnails');
 await capture('videos-first-390');
 await run(()=>document.querySelector('[data-act="category"][data-value="desserts"]').click());
 assert.equal(await run(()=>{const cards=[...document.querySelectorAll('.menu-photo-card')],firstMuted=cards.findIndex(card=>card.classList.contains('is-muted'));return firstMuted>0&&cards.slice(firstMuted).every(card=>card.classList.contains('is-muted'));}),true,'category matches retain priority');
 await run(()=>document.querySelector('[data-act="category"][data-value="all"]').click());
 assert.deepEqual(await run(firstIds),firstVideos,'All restores video-first order');
 await run(()=>document.querySelector('.menu-photo-card [data-act="open"]').click());
 assert.equal(await run(()=>document.querySelector('video')?.dataset.exploreVideo),'mizora-16');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log(JSON.stringify({result:'Welcome orange dot and video-first All passed',firstVideos,filtersPreserved:true,overviewAutoplay:false,consoleErrors:errors,failedRequests:network}));
 ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();process.exit(0);
}
if(!process.env.FOODIE_WELCOME_CONTINUE){
await size(390,844);await goto('/guest?restaurant=mizora&table=3');
assert.equal(await run(()=>!!document.querySelector('.mizora-welcome')&&!document.querySelector('#overview-scroll,.explore-hero,video')),true);
await new Promise(r=>setTimeout(r,1450));
assert.equal(await run(()=>!!document.querySelector('.mizora-welcome')),true,'never auto-advance');
await capture('390');
await run(()=>document.querySelector('[data-act="welcome-enter"]').click());await readyMenu();
assert.equal(await run(()=>!!document.querySelector('#overview-scroll')&&new URLSearchParams(location.search).get('table')==='3'&&document.activeElement.id==='overview-scroll'),true,'normal entry, table and focus preserved');
await run(()=>{document.querySelector('[data-act="mode"][data-value="explore"]').click();document.querySelector('[data-act="mode"][data-value="overview"]').click();});
assert.equal(await run(()=>!!document.querySelector('#overview-scroll')&&!document.querySelector('.mizora-welcome')),true,'no repeated intro within menu navigation');
for(const [width,lang,hint] of [[320,'de','Tippen'],[430,'es','Toca'],[1440,'en','Tap']]){
 await size(width,844);await goto('/guest?restaurant=mizora&lang='+lang);
 const geometry=await run(()=>{const root=document.querySelector('.phone-screen'),r=root.getBoundingClientRect(),logo=document.querySelector('.welcome-restaurant').getBoundingClientRect(),hint=document.querySelector('.welcome-guidance').getBoundingClientRect();return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,logoFits:logo.left>=r.left&&logo.right<=r.right&&logo.bottom<hint.top,cover:getComputedStyle(document.querySelector('.welcome-photo')).objectFit,label:document.querySelector('.welcome-guidance').textContent.trim()};});
 assert.equal(geometry.overflow,false);assert.equal(geometry.logoFits,true);assert.equal(geometry.cover,'cover');assert.ok(geometry.label.includes(hint));cases.push(geometry);
 await capture(String(width));
}
}
// Keyboard activation and video deep-link preservation; no source is mounted on the intro.
await size(390,844);await goto('/guest?restaurant=mizora&dish=mizora-20&table=9');
assert.equal(await run(()=>document.querySelectorAll('video').length),0);
await send('Page.bringToFront');await run(()=>document.querySelector('[data-act="welcome-enter"]').focus());
await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',text:'\r',windowsVirtualKeyCode:13});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await readyMenu();
assert.equal(await run(()=>document.querySelector('.explore-hero')?.dataset.impressionDish==='mizora-20'&&new URLSearchParams(location.search).get('table')==='9'),true);
await run(async()=>{const v=document.querySelector('video');for(let i=0;i<80&&v.paused;i++)await new Promise(r=>setTimeout(r,50));if(v.paused||!v.muted)throw Error('Video must start only after entering the menu');});
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
await goto('/guest?restaurant=mizora');
assert.equal(await run(()=>[...document.querySelectorAll('.mizora-welcome,.mizora-welcome *')].every(node=>getComputedStyle(node).animationName==='none')),true);
await run(()=>document.querySelector('[data-act="welcome-enter"]').click());await readyMenu();
await send('Emulation.setEmulatedMedia',{features:[]});
await goto('/owner?restaurant=mizora');assert.equal(await run(()=>!!document.querySelector('.owner-main')&&!document.querySelector('.mizora-welcome')),true);
await goto('/guest?restaurant=aurel-house');assert.equal(await run(()=>!!document.querySelector('.phone-screen')&&!document.querySelector('.mizora-welcome')),true);
await size(1440,1000);await goto('/sales-demo');
assert.equal(await run(async()=>{for(let i=0;i<100&&document.querySelector('#studio-status').textContent!=='Live preview connected';i++)await new Promise(r=>setTimeout(r,30));return !!document.querySelector('#studio-guest').contentDocument.querySelector('#overview-scroll')&&!document.querySelector('#studio-guest').contentDocument.querySelector('.mizora-welcome');}),true);
assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log(JSON.stringify({result:'Welcome passed',cases,tap:true,keyboard:true,dishAndTablePreserved:true,videoDeferred:true,reducedMotion:true,ownerSalesAurelPreserved:true,consoleErrors:errors,failedRequests:network},null,2));
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}catch(error){ws?.close();chrome.kill();server.close();throw error;}
