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
 const capture=async name=>{await run(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/fm05/'+name+'.png',import.meta.url),Buffer.from(shot.data,'base64'));};

 await send('Page.addScriptToEvaluateOnNewDocument',{source:"Date.now=()=>Date.parse('2026-12-02T22:00:00Z');"});await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');assert.equal(await run(()=>!!document.querySelector('.drinks-shortcut')),false);
 for(const c of ['lunch','dinner','sushi','desserts']){await tap('main-collection',c);assert.ok(await run(()=>!!document.querySelector('.drinks-shortcut')));await tap('mode','main-menu');}
 await tap('main-collection','dinner');await run(()=>document.querySelector('#overview-scroll').scrollTo({top:170,behavior:'instant'}));const scroll=await run(()=>document.querySelector('#overview-scroll').scrollTop);await capture('drinks-shortcut-390');await tap('drinks-shortcut');assert.ok(await run(()=>!!document.querySelector('.drinks-context-return')&&!document.querySelector('.drinks-shortcut')));await tap('drinks-return');assert.ok(await run(scroll=>Math.abs(document.querySelector('#overview-scroll').scrollTop-scroll)<2,scroll));
 await tap('filters');assert.equal(await run(()=>!!document.querySelector('.drinks-shortcut')),false);await tap('toggle-diet','kosher');await tap('apply-filters');assert.equal(await run(()=>document.querySelectorAll('.menu-photo-card').length),0);await capture('kosher-empty-390');await tap('clear-filters');assert.ok(await run(()=>location.search.includes('collection=dinner')));await tap('full-menu');assert.equal(await run(()=>!!document.querySelector('.drinks-shortcut')),false);
 await tap('chefs-pick');assert.ok(await run(()=>document.querySelectorAll('.menu-photo-card').length===1));assert.equal(await run(()=>document.querySelector('.menu-photo-card [data-act="open"]').dataset.id),'mizora-03');await tap('moment-clear');
 for(const [w,h]of [[320,780],[390,844],[430,932],[1440,1000]]){await size(w,h);assert.ok(await run(()=>document.documentElement.scrollWidth<=innerWidth+1));await capture('after-moments-'+w);await tap('category','salads');const b=await run(()=>{const el=document.querySelector('[data-act="clear-filters"]'),r=el.getBoundingClientRect();return {height:r.height,font:parseFloat(getComputedStyle(el).fontSize)};});assert.ok(b.height>=44&&b.font>=14);await capture('after-clear-'+w);await tap('clear-filters');}
 await size(390,844);
 for(const l of ['en','de','es','ru','fr','pt-BR']){await tap('language');assert.equal(await run(()=>document.querySelectorAll('[data-act="set-language"]').length),6);await capture('languages-'+l);await tap('set-language',l);await tap('mode','main-menu');assert.ok(await run(()=>!!document.querySelector('.main-menu-heading h1')?.textContent));await capture('main-'+l);await tap('main-collection','sushi');await capture('overview-'+l);await tap('filters');assert.ok(await run(()=>!document.querySelector('[role="dialog"]').textContent.includes('undefined')));await capture('filters-'+l);await tap('close-modal');await tap('wishlist');assert.ok(await run(()=>!document.querySelector('[role="dialog"]').textContent.includes('undefined')));await tap('close-modal');await tap('guest-information');await capture('experience-'+l);await tap('close-modal');await send('Page.reload');await wait(()=>!!document.querySelector('.phone-screen'),'language reload');assert.equal(await run(()=>document.querySelector('.guest-stage').getAttribute('lang')),l);await tap('full-menu');}
 await goto('/owner?restaurant=mizora');await tap('edit',undefined,'mizora-25');await run(()=>{const f=document.querySelector('#dish-form');f.querySelector('[name="diet_kosher"]').checked=true;f.querySelector('[name="kosherVerified"]').checked=true;f.requestSubmit();});await wait(()=>!document.querySelector('#dish-form'),'kosher owner save');await goto('/guest?restaurant=mizora');if(await run(()=>!!document.querySelector('.welcome-enter')))await tap('welcome-enter');await tap('mode','overview');await tap('filters');await tap('toggle-diet','kosher');await tap('apply-filters');assert.equal(await run(()=>document.querySelectorAll('.menu-photo-card').length),1);
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/fm05/results.json',import.meta.url),JSON.stringify({passed:true,sixLanguages:true,shortcutReturn:true,kosherVerifiedOnly:true,errors,network},null,2));console.log('FM05 consolidated checks passed.');
}finally{ws?.close();chrome.kill();server.close();}
