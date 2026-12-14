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
 '--headless=new','--disable-popup-blocking','--no-first-run','--disable-background-timer-throttling','--remote-debugging-port=0',
 '--user-data-dir='+await mkdtemp(join(tmpdir(),'mizora-ax04-')),'about:blank'
],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let ws;let chromeLog='';chrome.stderr.on('data',chunk=>{chromeLog+=String(chunk);});
try{
 const port=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Chrome timeout: '+chromeLog)),10000);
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
 const wait=async(fn,label,data=null)=>{for(let i=0;i<100;i++){if(await run(fn,data))return;await new Promise(r=>setTimeout(r,50));}throw Error(label);};
 const tap=async(action,value,id)=>run(({action,value,id})=>{
  const selector='[data-act="'+action+'"]'+(value===undefined?'':'[data-value="'+value+'"]')+(id===undefined?'':'[data-id="'+id+'"]');
  const el=[...document.querySelectorAll(selector)].find(el=>el.getClientRects().length);if(!el)throw Error(selector);el.click();
 },{action,value,id});
 const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
 const goto=async path=>{await send('Page.navigate',{url:base+path});await wait(()=>document.readyState==='complete'&&!!document.querySelector('.phone-screen,.owner-main,.studio-workspace'),'app boot');};
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await size(390,844);
 const capture=async name=>{await run(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('iframe')].map(async f=>{const d=f.contentDocument;if(!d)return;await d.fonts.ready;await Promise.all([...d.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<f.clientHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));}));await Promise.all([...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/ax06/'+name+'.png',import.meta.url),Buffer.from(shot.data,'base64'));};





 const geometry=[];await size(1440,1000);await goto('/sales-demo');await wait(()=>document.querySelector('#studio-status').textContent==='Live preview connected','live studio');
 for(const [w,h]of [[1440,1000],[1680,1050]]){await size(w,h);await run(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));geometry.push(await run(()=>{const o=document.querySelector('.studio-owner-panel').getBoundingClientRect(),g=document.querySelector('.studio-guest-panel').getBoundingClientRect(),d=document.querySelector('.sales-device').getBoundingClientRect(),p=document.querySelector('.studio-preview-stage').getBoundingClientRect();return {width:innerWidth,ownerWidth:o.width,guestWidth:g.width,ownerRatio:o.width/(o.width+g.width),rightPadding:p.right-d.right};}));}
 await send('Runtime.evaluate',{expression:"document.querySelector('#studio-fullscreen').click()",userGesture:true});await wait(()=>!!document.fullscreenElement||document.querySelector('#studio-status').textContent.includes('Fullscreen is unavailable'),'fullscreen response');const fullscreen=await run(()=>!!document.fullscreenElement);if(fullscreen)await send('Runtime.evaluate',{expression:'document.exitFullscreen()',awaitPromise:true,userGesture:true});
 await goto('/owner?restaurant=mizora');await tap('owner-tab','analytics');await tap('analytics-source','example');await run(()=>document.querySelector('#menu-engineering').scrollIntoView({block:'start',behavior:'instant'}));
 const chart=await run(()=>({axisFont:parseFloat(getComputedStyle(document.querySelector('.ai-axis-heading strong')).fontSize),quadrantFont:parseFloat(getComputedStyle(document.querySelector('.ai-quadrant b')).fontSize),source:document.querySelector('.ai-engineering .ai-source').textContent,cohort:Number(document.querySelector('.ai-median-values>div:last-child dd').textContent)}));
 await run(()=>document.querySelector('.ai-dish-marker').focus());await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});assert.ok(await run(()=>{const m=document.activeElement;return m.matches('.ai-dish-marker:focus-visible')&&getComputedStyle(m.querySelector('.ai-marker-tooltip')).display!=='none';}));await capture('analytics-tooltip');
 await size(390,844);await run(()=>document.querySelector('#menu-engineering').scrollIntoView({block:'start',behavior:'instant'}));assert.ok(await run(()=>document.documentElement.scrollWidth<=innerWidth));await capture('analytics-narrow');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/ax06/evidence.json',import.meta.url),JSON.stringify({geometry,fullscreenEntered:fullscreen,chart,keyboardTooltip:true,analyticsNarrowFits:true,errors,network},null,2));console.log('AX06 geometry, fullscreen and tooltip evidence recorded.');
}finally{ws?.close();chrome.kill();server.close();}
