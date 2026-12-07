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
 const capture=async name=>{await run(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/fm04/'+name+'.png',import.meta.url),Buffer.from(shot.data,'base64'));};

 await goto('/guest?restaurant=mizora&table=7');
 await run(async()=>{const f=await(await fetch('/mizora.json')).json(),d=await(await fetch('/mizora-drinks.json')).json();for(const item of f.dishes)if(f.expansionFm04Ids.includes(item.id)){item.nutrition=null;item.allergens=null;delete item.fm04EstimateRevision;}localStorage.setItem('foodie:attico:mizora:demo:v1',JSON.stringify({menuRevision:f.menuRevision,fm04ImportRevision:1,dishes:[...f.dishes,...d.dishes],drinkImportVersion:d.importVersion}));});
 await send('Page.reload');await wait(()=>!!document.querySelector('.welcome-enter'),'stored blank workspace');await tap('welcome-enter');await tap('mode','overview');
 const geometry=await run(()=>[...document.querySelectorAll('.menu-photo-card .menu-card-photo')].map(n=>{const r=n.getBoundingClientRect();return {w:r.width,h:r.height};}));assert.ok(geometry.every(g=>Math.abs(g.w/g.h-4/3)<.03));
 for(const c of ['starters','tapas','sushi','signatures']){await tap('category',c);await capture('estimate-'+c+'-390');}await tap('category','all');
 for(const id of ['25','26','27','28','29','30','31','32']){await tap('open',undefined,'mizora-'+id);assert.ok(await run(()=>document.querySelectorAll('.foodie-micro-badge').length>0));assert.ok(await run(()=>document.querySelector('.nutrition-peek').textContent.includes('kcal')));await capture('estimate-detail-'+id+'-390');await tap('nutrition');assert.ok(await run(()=>document.querySelector('[role="dialog"]').textContent.includes('Unverified estimate')));if(id==='25')await capture('estimate-nutrition-390');await tap('close-modal');await tap('menu-return');}
 await tap('filters');await tap('toggle-allergen','Fish');await tap('apply-filters');assert.equal(await run(()=>document.querySelectorAll('.menu-photo-card').length),46);await tap('clear-filters');
 await size(1440,1000);await tap('category','sushi');await capture('estimate-sushi-1440');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/fm04/estimate-results.json',import.meta.url),JSON.stringify({passed:true,geometry,allEightMigrated:true,nutritionAndBadges:true,fishAvoidCount:46,errors,network},null,2));console.log('Estimate checks passed: eight blank records migrated; 4:3 geometry consistent; eight nutrition panels and allergen badges; Fish avoid 46; zero console/network errors.');
}finally{ws?.close();chrome.kill();server.close();}
