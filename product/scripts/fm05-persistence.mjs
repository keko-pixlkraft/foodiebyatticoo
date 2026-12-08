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
 const wait=async(fn,label)=>{for(let i=0;i<100;i++){if(await run(fn))return;await new Promise(r=>setTimeout(r,50));}throw Error(label);};
 const tap=async(action,value,id)=>run(({action,value,id})=>{
  const selector='[data-act="'+action+'"]'+(value===undefined?'':'[data-value="'+value+'"]')+(id===undefined?'':'[data-id="'+id+'"]');
  const el=[...document.querySelectorAll(selector)].find(el=>el.getClientRects().length);if(!el)throw Error(selector);el.click();
 },{action,value,id});
 const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
 const goto=async path=>{await send('Page.navigate',{url:base+path});await wait(()=>document.readyState==='complete'&&!!document.querySelector('.phone-screen,.owner-main,.studio-workspace'),'app boot');};
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await size(390,844);
 const capture=async name=>{await run(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/fm05/'+name+'.png',import.meta.url),Buffer.from(shot.data,'base64'));};



 await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');await tap('main-collection','dinner');await capture('after-collection-390');
 await tap('language');await tap('set-language','ru');await tap('language');await capture('language-selector-six');await tap('close-modal');
 const text=await run(async()=>{
  const seed=await(await fetch('mizora.json')).json();const dish=seed.dishes.find(d=>d.id==='mizora-03');
  const saved=JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1'));
  for(const d of saved.dishes)for(const l of ['ru','fr','pt-BR'])if(d.translations)delete d.translations[l];
  localStorage.setItem('foodie:attico:mizora:demo:v1',JSON.stringify(saved));return dish.translations.ru.summary;
 });
 await send('Page.reload');await wait(()=>!!document.querySelector('.phone-screen'),'existing workspace reload');
 await tap('full-menu');await tap('open',undefined,'mizora-03');assert.ok(await run(text=>document.querySelector('.guest-stage').textContent.includes(text),text));
 await run(()=>{const key='foodie:attico:mizora:demo:v1',saved=JSON.parse(localStorage.getItem(key));const dish=saved.dishes.find(d=>d.id==='mizora-03');dish.summary='Owner recipe stays unchanged';for(const l of ['ru','fr','pt-BR'])delete dish.translations[l];localStorage.setItem(key,JSON.stringify(saved));});
 await send('Page.reload');await wait(()=>!!document.querySelector('.phone-screen.explore')&&document.querySelector('.guest-stage').textContent.includes('Owner recipe stays unchanged'),'owner text preserved after reload').catch(async error=>{console.log(await run(()=>({url:location.href,text:document.querySelector('.guest-stage')?.textContent,saved:JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1')).dishes.find(d=>d.id==='mizora-03')})));throw error;});
 await goto('/owner?restaurant=mizora');await tap('edit',undefined,'mizora-03');await run(()=>{const form=document.querySelector('#dish-form');for(const l of ['ru','fr','pt-BR'])if(!form.elements.namedItem(l+'_summary'))throw Error('Missing translation field '+l);form.elements.namedItem('ru_summary').value='Перевод владельца';form.requestSubmit();});await wait(()=>!document.querySelector('#dish-form'),'translated owner save');
 await goto('/guest?restaurant=mizora&view=explore&dish=mizora-03&lang=ru');if(await run(()=>!!document.querySelector('[data-act="welcome-enter"]')))await tap('welcome-enter');await wait(()=>!!document.querySelector('.phone-screen.explore'),'saved translation');assert.ok(await run(()=>document.querySelector('.guest-stage').textContent.includes('Перевод владельца')));
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/fm05/persistence-results.json',import.meta.url),JSON.stringify({passed:true,existingWorkspaceTranslated:true,ownerRecipePreserved:true,ownerTranslationEditor:true,errors,network},null,2));
 console.log('FM05 existing workspace translation and owner preservation passed.');
}finally{ws?.close();chrome.kill();server.close();}
