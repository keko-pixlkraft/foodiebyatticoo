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
 const wait=async(fn,label,data=null)=>{for(let i=0;i<100;i++){if(await run(fn,data))return;await new Promise(r=>setTimeout(r,50));}throw Error(label);};
 const tap=async(action,value,id)=>run(({action,value,id})=>{
  const selector='[data-act="'+action+'"]'+(value===undefined?'':'[data-value="'+value+'"]')+(id===undefined?'':'[data-id="'+id+'"]');
  const el=[...document.querySelectorAll(selector)].find(el=>el.getClientRects().length);if(!el)throw Error(selector);el.click();
 },{action,value,id});
 const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
 const goto=async path=>{await send('Page.navigate',{url:base+path});await wait(()=>document.readyState==='complete'&&!!document.querySelector('.phone-screen,.owner-main,.studio-workspace'),'app boot');};
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await size(390,844);
 const capture=async name=>{await run(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/fm05-names/'+name+'.png',import.meta.url),Buffer.from(shot.data,'base64'));};



 await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');await tap('mode','overview');await tap('category','salads');
 await tap('language');await tap('set-language','fr');
 // Reproduce an existing FM-05 workspace with English title placeholders.
 await run(()=>{const key='foodie:attico:mizora:demo:v1',data=JSON.parse(localStorage.getItem(key));for(const d of data.dishes)for(const l of ['ru','fr','pt-BR'])if(d.translations?.[l])d.translations[l].name=d.name;localStorage.setItem(key,JSON.stringify(data));});
 const epoch=await run(()=>performance.timeOrigin);await send('Page.reload');await wait(epoch=>document.readyState==='complete'&&!!document.querySelector('.phone-screen.overview')&&performance.timeOrigin!==epoch,'legacy reload',epoch);
 await wait(()=>document.querySelector('[data-act="open"][data-id="mizora-08"] strong')?.textContent==='Salade maison','legacy English placeholder migration');
 const expected={fr:'Salade maison',ru:'Фирменный салат','pt-BR':'Salada da casa'};
 for(const lang of ['fr','ru','pt-BR']){
  await tap('language');await tap('set-language',lang);await tap('mode','overview');await tap('category','salads');
  assert.equal(await run(()=>document.querySelector('[data-act="open"][data-id="mizora-08"] strong').textContent),expected[lang]);await capture('overview-'+lang);
  await tap('open',undefined,'mizora-08');assert.equal(await run(()=>document.querySelector('.hero-title-row h1').textContent),expected[lang]);await capture('explore-'+lang);
  if(lang==='fr')await tap('wishlist-toggle',undefined,'mizora-08');await tap('wishlist');assert.ok(await run(text=>document.querySelector('[role="dialog"]').textContent.includes(text),expected[lang]));await tap('close-modal');
 }
 await tap('language');await tap('set-language','fr');await tap('mode','overview');await tap('clear-filters');await tap('open',undefined,'mizora-18');
 for(const [w,h]of [[320,780],[430,932]]){await size(w,h);assert.ok(await run(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await run(()=>{const t=document.querySelector('.hero-title-row h1').getBoundingClientRect(),p=document.querySelector('.hero-summary').getBoundingClientRect(),s=document.querySelector('.phone-screen').getBoundingClientRect();return t.right<=s.right&&p.top>=t.bottom-1;}));await capture('long-title-fr-'+w);}
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/fm05-names/results.json',import.meta.url),JSON.stringify({passed:true,threeLanguageTitles:true,legacyEnglishPlaceholdersMigrated:true,overviewExploreWishlist:true,longTitleWidths:[320,430],errors,network},null,2));
 console.log('Localized names: Overview, Explore, Wishlist and existing workspace passed.');
}finally{ws?.close();chrome.kill();server.close();}
