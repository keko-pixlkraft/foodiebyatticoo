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
 const capture=async name=>{await run(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('iframe')].map(async f=>{const d=f.contentDocument;if(!d)return;await d.fonts.ready;await Promise.all([...d.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<f.clientHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));}));await Promise.all([...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/ax06-followup/'+name+'.png',import.meta.url),Buffer.from(shot.data,'base64'));};






 await send('Page.addScriptToEvaluateOnNewDocument',{source:"Date.now=()=>Date.parse('2026-12-14T22:00:00Z');"});

 if(process.argv.includes('--visual-only')){
 await size(1440,1050);await goto('/owner?restaurant=mizora');await tap('owner-tab','analytics');await tap('analytics-source','example');await run(()=>document.querySelector('#menu-engineering').scrollIntoView({block:'start',behavior:'instant'}));await capture('owner-engineering-1440');
 await size(320,780);await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');await tap('mode','overview');await tap('open',undefined,'mizora-20');assert.ok(await run(()=>[...document.querySelectorAll('.foodie-micro-badge>span')].every(e=>e.clientHeight<=parseFloat(getComputedStyle(e).lineHeight)+1)));assert.ok(await run(()=>document.documentElement.scrollWidth<=innerWidth));await capture('explore-nutrition-320');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/ax06-followup/visual-correction.json',import.meta.url),JSON.stringify({passed:true,allergenLabelsSingleLineAt320:true,errors,network},null,2));console.log('Affected 320px labels and chart-spacing verification passed.');
 }else{
 await size(1440,1050);await goto('/owner?restaurant=mizora');await tap('owner-tab','analytics');await tap('analytics-source','example');
 const chart=await run(()=>{const c=document.querySelector('.ai-chart-column').getBoundingClientRect(),l=document.querySelector('.ai-engineering-layout').getBoundingClientRect(),g=document.querySelector('.ai-engineering-guide').getBoundingClientRect(),p=document.querySelector('.ai-scatter').getBoundingClientRect();return {width:c.width,available:l.width,guideBelow:g.top>=c.bottom-1,photos:document.querySelectorAll('.ai-marker-photo img').length,positions:[...document.querySelectorAll('.ai-dish-marker')].map(e=>e.style.left+':'+e.style.top),plotWidth:p.width};});
 assert.ok(chart.width/chart.available>.98&&chart.guideBelow&&chart.photos>0);assert.equal(new Set(chart.positions).size,chart.positions.length);
 assert.ok(await run(()=>!document.querySelector('.owner-main').textContent.includes('deterministic')&&!document.querySelector('.owner-main').textContent.includes('Local workspace')&&document.querySelector('.ai-engineering .ai-source').textContent==='Sample data'));
 await run(()=>document.querySelector('#menu-engineering').scrollIntoView({block:'start',behavior:'instant'}));await capture('owner-engineering-1440');
 const chartDishId=await run(()=>document.querySelector('.ai-dish-marker').dataset.id);await tap('engineering-dish',undefined,chartDishId);assert.ok(await run(()=>!!document.querySelector('.ai-dish-insight')));await tap('engineering-close');
 await tap('owner-tab','settings');assert.ok(await run(()=>document.querySelector('.data-settings').textContent.includes('Restaurant data')&&!document.querySelector('.data-settings').textContent.includes('prototype')));
 await size(1680,1050);await goto('/sales-demo');await wait(()=>document.querySelector('#studio-status').textContent==='Live preview connected','live studio');
 await run(()=>document.querySelector('#studio-owner').contentDocument.querySelector('[data-act="owner-tab"][data-value="analytics"]').click());await run(()=>document.querySelector('#studio-owner').contentDocument.querySelector('[data-act="analytics-source"][data-value="example"]').click());
 assert.ok(await run(()=>{const d=document.querySelector('#studio-owner').contentDocument,c=d.querySelector('.ai-chart-column').getBoundingClientRect(),g=d.querySelector('.ai-engineering-guide').getBoundingClientRect();return g.top>=c.bottom-1;}));await run(()=>document.querySelector('#studio-owner').contentDocument.querySelector('#menu-engineering').scrollIntoView({block:'start',behavior:'instant'}));await capture('sales-engineering-1680');
 await size(390,844);await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');await tap('mode','overview');await tap('open',undefined,'mizora-20');
 for(const [w,h]of [[320,780],[390,844],[430,932]]){await size(w,h);assert.ok(await run(()=>document.querySelector('.nutrition-trigger small').textContent==='Tap to view nutrition'&&document.documentElement.scrollWidth<=innerWidth));assert.ok(await run(()=>[...document.querySelectorAll('.badge-strip')].every(e=>e.scrollWidth<=e.clientWidth+1)));assert.ok(await run(()=>[...document.querySelectorAll('.foodie-micro-badge>span')].every(e=>e.clientHeight<=parseFloat(getComputedStyle(e).lineHeight)+1)));await capture('explore-nutrition-'+w);}
 await tap('nutrition',undefined,'mizora-20');assert.ok(await run(()=>document.querySelector('.nutrition-card')?.textContent.includes('490')));await tap('close-modal');
 for(const lang of ['en','de','es','ru','fr','pt-BR']){await tap('language');await tap('set-language',lang);assert.ok(await run(()=>document.querySelector('.nutrition-trigger small').textContent.length>0&&document.documentElement.scrollWidth<=innerWidth));}
 await tap('language');await tap('set-language','en');await tap('mode','overview');await tap('chefs-pick');
 const compact=await run(()=>{const c=document.querySelector('.full-menu-cta'),h=document.querySelector('.featured-heading-title');return {buttonHeight:c.getBoundingClientRect().height,headingHeight:h.getBoundingClientRect().height,extraTarget:parseFloat(getComputedStyle(c,'::before').top)};});assert.ok(compact.buttonHeight>=36&&compact.buttonHeight<=39&&compact.headingHeight<=39&&compact.buttonHeight-compact.extraTarget*2>=44);await capture('chefs-pick-compact');
 await tap('nutrition',undefined,'mizora-03');assert.ok(await run(()=>document.querySelector('.nutrition-card')?.textContent.includes('350')));await tap('close-modal');await tap('moment-clear');await tap('mode','main-menu');await tap('main-collection','lunch');assert.ok(await run(()=>document.querySelector('.full-menu-cta').getBoundingClientRect().height<=39));await capture('collection-compact');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/ax06-followup/results.json',import.meta.url),JSON.stringify({passed:true,chart,compact,nutritionSixLanguages:true,guestWidths:[320,390,430],allergenLabelsFit:true,correctNutritionTargets:true,standaloneAndSales:true,errors,network},null,2));console.log('AX06 follow-up checks passed.');
}
}finally{ws?.close();chrome.kill();server.close();}
