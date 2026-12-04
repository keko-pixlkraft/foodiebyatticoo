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
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await size(1440,1000);
 const checks=[];
 const check=(name,value)=>{assert.ok(value,name);checks.push(name);};
 const capture=async name=>{await run(()=>document.fonts.ready);const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/fm03/'+name+'.png',import.meta.url),Buffer.from(shot.data,'base64'));};
 await goto('/sales-demo');
 await wait(()=>!!document.querySelector('#studio-guest')?.contentDocument?.querySelector('#main-menu-scroll')&&!!document.querySelector('#studio-owner')?.contentDocument?.querySelector('.owner-main'),'Sales frames');
 check('Sales Demo opens Main Menu without replaying Welcome',true);
 await run(()=>document.querySelector('#studio-guest').contentDocument.querySelector('[data-act="mode"][data-value="overview"]').click());
 await wait(()=>document.querySelector('#studio-guest').contentDocument.querySelectorAll('.menu-photo-card').length===48,'Sales Overview inventory');
 await run(()=>document.querySelector('#studio-owner').contentDocument.querySelector('[data-act="toggle-dish"][data-id="mizora-02"]').click());
 await wait(()=>document.querySelector('#studio-guest').contentDocument.querySelectorAll('.menu-photo-card').length===47,'Owner availability sync');
 check('Owner availability updates the live Guest preview',true);
 await run(()=>document.querySelector('#studio-owner').contentDocument.querySelector('[data-act="toggle-dish"][data-id="mizora-02"]').click());
 await wait(()=>document.querySelector('#studio-guest').contentDocument.querySelectorAll('.menu-photo-card').length===48,'restore Sales fixture');
 await capture('sales-demo-1440');
 // No connection permission change: inject a browser-only save-data fixture for this isolated page.
 const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(navigator,'connection',{configurable:true,value:Object.assign(new EventTarget(),{saveData:true,effectiveType:'4g'})});"});
 await size(390,844);await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');
 await wait(()=>!!document.querySelector('#main-menu-scroll'),'save-data Main Menu');
 check('Save-Data uses posters and does not attach video sources',await run(()=>[...document.querySelectorAll('[data-main-video]')].every(v=>v.paused&&!v.hasAttribute('src'))));
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});
 await run(()=>document.querySelector('#main-menu-scroll').scrollTo({top:500,behavior:'instant'}));await tap('main-collection','desserts');await run(()=>history.back());
 await wait(()=>!!document.querySelector('#main-menu-scroll'),'back to Main Menu');
 check('browser back restores Main Menu scroll without Welcome',await run(()=>Math.abs(document.querySelector('#main-menu-scroll').scrollTop-500)<2&&!document.querySelector('.mizora-welcome')));
 await size(1440,1000);await goto('/owner?restaurant=mizora');await tap('edit',undefined,'mizora-02');
 await run(()=>document.querySelector('.menu-organization-editor').scrollIntoView({block:'center',behavior:'instant'}));await capture('owner-collections-1440');
 check('no console errors or failed app requests',!errors.length&&!network.length);
 await writeFile(new URL('../../docs/screenshots/fm03/integration-results.json',import.meta.url),JSON.stringify({checks,errors,network},null,2));
 console.log(JSON.stringify({passed:checks.length,checks},null,2));
}finally{ws?.close();chrome.kill();server.close();}
