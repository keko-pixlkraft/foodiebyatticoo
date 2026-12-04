import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {createPreviewServer} from './dev.mjs';

const server=createPreviewServer({built:true}).listen(0,'127.0.0.1');
await once(server,'listening');
const base=process.env.FOODIE_BASE_URL||'http://127.0.0.1:'+server.address().port;
const publicCheck=!!process.env.FOODIE_BASE_URL;
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
 '--headless=new','--no-first-run','--disable-background-timer-throttling','--remote-debugging-port=0',
 '--user-data-dir='+await mkdtemp(join(tmpdir(),'mizora-ax04-')),'about:blank'
],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let ws;
try{
 const port=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Chrome timeout')),10000);
  chrome.stderr.on('data',chunk=>{const port=String(chunk).match(/DevTools listening on ws:\/\/127.0.0.1:(\d+)/)?.[1];if(port){clearTimeout(timer);resolve(port);}});
 });
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await once(ws,'open');
 let id=0;const pending=new Map(),errors=[],network=[];
 ws.addEventListener('message',e=>{
  const msg=JSON.parse(e.data);
  if(pending.has(msg.id)){const {ok,fail}=pending.get(msg.id);pending.delete(msg.id);msg.error?fail(Error(msg.error.message)):ok(msg.result);}
  if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description);
  if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value??a.description).join(' '));
  if(msg.method==='Network.responseReceived'&&msg.params.response.url.startsWith(base)&&msg.params.response.status>=400)network.push(msg.params.response.url);
 });
 const send=(method,params={})=>new Promise((ok,fail)=>{pending.set(++id,{ok,fail});ws.send(JSON.stringify({id,method,params}));});
 const run=async(fn,data=null)=>{const r=await send('Runtime.evaluate',{expression:'('+fn+')('+JSON.stringify(data)+')',awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value;};
 const wait=async(fn,label)=>{for(let i=0;i<100;i++){if(await run(fn))return;await new Promise(r=>setTimeout(r,50));}throw Error(label);};
 const tap=async(action,value,id)=>run(({action,value,id})=>{
  const selector='[data-act="'+action+'"]'+(value===undefined?'':'[data-value="'+value+'"]')+(id===undefined?'':'[data-id="'+id+'"]');
  const el=[...document.querySelectorAll(selector)].find(el=>el.getClientRects().length);if(!el)throw Error(selector);el.click();
 },{action,value,id});
 const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
 const goto=async path=>{await send('Page.navigate',{url:base+path});await wait(()=>document.readyState==='complete'&&!!document.querySelector('.phone-screen,.owner-main,.studio-workspace'),'app boot');};
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await size(390,844);
 await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');
 await run(()=>{const root=document.querySelector('#main-menu-scroll'),card=root.querySelector('[data-value="dinner"]');root.scrollTo({top:card.offsetTop-(root.clientHeight-card.offsetHeight)/2,behavior:'instant'});});
 await wait(()=>{const v=document.querySelector('[data-value="dinner"] video');return !v.paused&&v.currentTime>0;},'replacement Dinner playback');
 const media=await run(()=>{const card=document.querySelector('[data-value="dinner"]'),v=card.querySelector('video'),img=card.querySelector('img'),rect=card.getBoundingClientRect();return {src:v.currentSrc,poster:v.poster,duration:v.duration,muted:v.muted,inline:v.playsInline,controls:v.controls,ratio:rect.width/rect.height,imageLoaded:img.complete&&img.naturalWidth>0,playing:[...document.querySelectorAll('[data-main-video]')].filter(v=>!v.paused).length};});
 assert.match(media.src,/dinner-v2.mp4$/);assert.match(media.poster,/dinner-v2.jpg$/);assert.equal(media.duration,7.4);
 assert.ok(media.muted&&media.inline&&!media.controls&&media.imageLoaded);assert.ok(Math.abs(media.ratio-4/3)<.02);assert.equal(media.playing,1);
 await new Promise(r=>setTimeout(r,1400));await run(()=>document.fonts.ready);
 const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/fm03-dinner-swap/dinner-390.png',import.meta.url),Buffer.from(shot.data,'base64'));
 const cycle=await run(async()=>{
  const video=document.querySelector('[data-value="dinner"] video');
  await new Promise(resolve=>{if(video.paused&&video.currentTime>4)resolve();else video.addEventListener('pause',resolve,{once:true});});
  const held=video.currentTime;await new Promise(r=>setTimeout(r,3500));const stable=video.paused&&Math.abs(video.currentTime-held)<.02;
  await new Promise(r=>setTimeout(r,2200));return {held,stable,restarted:!video.paused&&video.currentTime<3};
 });
 // Native timeupdate delivery can lag the five-second target by one event interval.
 assert.ok(cycle.held>=4.8&&cycle.held<5.3&&cycle.stable&&cycle.restarted);
 await tap('main-collection','dinner');await wait(()=>!!document.querySelector('#overview-scroll'),'Dinner collection');
 assert.equal(await run(()=>document.querySelectorAll('.menu-photo-card').length),21);
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 await writeFile(new URL('../../docs/screenshots/fm03-dinner-swap/results.json',import.meta.url),JSON.stringify({media,cycle,dinnerItems:21,errors,network},null,2));
 console.log(JSON.stringify({passed:true,media,cycle,dinnerItems:21,errors,network},null,2));
}finally{ws?.close();chrome.kill();server.close();}
