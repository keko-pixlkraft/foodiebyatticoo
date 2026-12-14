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




 await send('Page.addScriptToEvaluateOnNewDocument',{source:"Date.now=()=>Date.parse('2026-12-14T22:00:00Z');"});
 const geometry=[];let fullscreen=null,chart=null;const featuredOnly=process.argv.includes('--resume-featured-states');const resumed=process.argv.includes('--resume-analytics')||featuredOnly;if(!resumed){await size(1440,1000);await goto('/sales-demo');
 await wait(()=>document.querySelector('#studio-status').textContent==='Live preview connected','live studio');
 for(const [w,h]of [[1440,1000],[1680,1050]]){await size(w,h);await run(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const g=await run(()=>{const o=document.querySelector('.studio-owner-panel').getBoundingClientRect(),p=document.querySelector('.studio-guest-panel').getBoundingClientRect(),d=document.querySelector('.sales-device').getBoundingClientRect(),stage=document.querySelector('.studio-preview-stage').getBoundingClientRect(),frame=document.querySelector('#studio-guest').getBoundingClientRect(),screen=document.querySelector('.sales-screen').getBoundingClientRect();return {width:innerWidth,ratio:o.width/(o.width+p.width),rightGap:stage.right-d.right,phoneWidth:screen.width,phoneRatio:screen.width/screen.height,iframeFits:Math.abs(frame.width-screen.width)<1&&Math.abs(frame.height-screen.height)<1,overflow:document.documentElement.scrollWidth>innerWidth};});assert.ok(g.ratio>=.70&&g.ratio<=.74);assert.ok(g.rightGap>=16&&g.rightGap<=24);assert.ok(g.phoneWidth>=300&&g.iframeFits&&!g.overflow);assert.ok(Math.abs(g.phoneRatio-390/844)<.002);geometry.push(g);await capture('sales-'+w);}
 await run(()=>{const o=document.querySelector('#studio-owner').contentDocument,g=document.querySelector('#studio-guest').contentDocument;g.querySelector('[data-act="mode"][data-value="overview"]').click();g.querySelector('[data-act="open"][data-id="mizora-08"]').click();const input=o.querySelector('[data-dish-price="mizora-08"]');input.value='27';input.dispatchEvent(new o.defaultView.Event('change',{bubbles:true}));});
 await wait(()=>document.querySelector('#studio-guest').contentDocument.querySelector('.hero-price')?.textContent==='$27','Owner to Guest price sync');
 await run(()=>{const g=document.querySelector('#studio-guest').contentDocument;g.querySelector('[data-act="wishlist-toggle"][data-id="mizora-08"]').click();const o=document.querySelector('#studio-owner').contentDocument;o.querySelector('[data-act="owner-tab"][data-value="analytics"]').click();});
 await wait(()=>document.querySelector('#studio-owner').contentDocument.querySelector('.ai-kpis article:nth-child(3) strong')?.textContent==='1','Guest to Owner activity sync');
 assert.equal(await run(()=>Object.keys(localStorage).filter(k=>k.startsWith('foodie:')).length),0);
 const targetsBefore=(await send('Target.getTargets')).targetInfos.map(t=>t.targetId);await run(()=>document.querySelector('#studio-open').click());await wait(async()=>true,'popup action');const popup=(await send('Target.getTargets')).targetInfos.find(t=>!targetsBefore.includes(t.targetId)&&t.url.includes('salesSession='));assert.ok(popup);await send('Target.closeTarget',{targetId:popup.targetId});
 await send('Runtime.evaluate',{expression:"document.querySelector('#studio-fullscreen').click()",userGesture:true});await wait(()=>!!document.fullscreenElement||document.querySelector('#studio-status').textContent.includes('Fullscreen is unavailable'),'fullscreen response');fullscreen=await run(()=>!!document.fullscreenElement);if(fullscreen){await send('Runtime.evaluate',{expression:'document.exitFullscreen()',userGesture:true,awaitPromise:true});}
 await run(()=>document.querySelector('#studio-reset').click());await wait(()=>document.querySelector('#studio-status').textContent==='Live preview connected'&&document.querySelector('#studio-owner').contentDocument.querySelector('[data-dish-price="mizora-08"]')?.value==='26','reset restores price');
 assert.equal(await run(()=>document.querySelector('#studio-guest').contentDocument.querySelector('.dock-badge')?.textContent||'0'),'0');
 await size(1100,900);await run(()=>document.querySelector('#studio-guest-tab').click());assert.ok(await run(()=>document.querySelector('#studio-owner-panel').hidden&&!document.querySelector('#studio-guest-panel').hidden&&document.documentElement.scrollWidth<=innerWidth));
 await size(390,844);await run(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.ok(await run(()=>document.documentElement.scrollWidth<=innerWidth));await capture('sales-narrow');
 }
 if(!featuredOnly){await size(1680,1050);await goto('/owner?restaurant=mizora');await tap('owner-tab','analytics');assert.equal(await run(()=>document.querySelector('.ai-dashboard').dataset.analyticsSource),'local');assert.ok(await run(()=>!!document.querySelector('.ai-scatter-empty')));await tap('analytics-source','example');
 assert.ok(await run(()=>document.querySelector('.ai-dish-marker')&&document.querySelector('.ai-signal-note').textContent.includes('not evidence of poor quality or low sales')));
 await run(()=>document.querySelector('#menu-engineering').scrollIntoView({block:'start',behavior:'instant'}));await capture('analytics-engineering-1680');
 chart=await run(()=>{const a=document.querySelector('.ai-axis-heading strong'),q=document.querySelector('.ai-quadrant b');return {axis:parseFloat(getComputedStyle(a).fontSize),quadrant:parseFloat(getComputedStyle(q).fontSize),source:document.querySelector('.ai-engineering .ai-source').textContent};});assert.ok(chart.axis>=14&&chart.quadrant>=14&&chart.source==='Sample data');
 await tap('engineering-dish',undefined,await run(()=>document.querySelector('.ai-dish-marker').dataset.id));assert.ok(await run(()=>!!document.querySelector('.ai-dish-insight')));await tap('engineering-close');
 await run(()=>{const s=document.querySelector('[data-analytics-control="category"]');s.value='desserts';s.dispatchEvent(new Event('change',{bubbles:true}));});assert.ok(await run(()=>{const n=document.querySelectorAll('.ai-dish-marker').length;return n>0&&n<=3&&n===Number(document.querySelector('.ai-median-values>div:last-child dd').textContent);}));await tap('analytics-source','local');assert.equal(await run(()=>document.querySelectorAll('.ai-dish-marker').length),0);
 await size(390,844);await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');await tap('mode','overview');await tap('chefs-pick');
 for(const [w,h]of [[390,844],[430,932]]){await size(w,h);assert.ok(await run(()=>document.querySelectorAll('.featured-dish').length===1&&document.querySelector('.featured-dish').dataset.featuredDish==='mizora-03'&&document.documentElement.scrollWidth<=innerWidth));assert.ok(await run(()=>document.querySelector('.full-menu-cta').getBoundingClientRect().height>=36));await capture('chefs-pick-'+w);}
 await tap('nutrition',undefined,'mizora-03');assert.ok(await run(()=>document.querySelector('.nutrition-card')?.textContent.includes('350')));await tap('close-modal');await tap('wishlist-toggle',undefined,'mizora-03');await tap('wishlist');assert.ok(await run(()=>document.querySelector('[role="dialog"]').textContent.includes('Hamachi Crudo')));await tap('close-modal');await tap('open',undefined,'mizora-03');assert.equal(await run(()=>document.querySelector('.explore-hero').dataset.impressionDish),'mizora-03');await tap('menu-return');assert.ok(await run(()=>!!document.querySelector('.featured-overview')));
 for(const l of ['en','de','es','ru','fr','pt-BR']){await tap('language');await tap('set-language',l);assert.ok(await run(()=>!document.querySelector('.featured-overview').textContent.includes('undefined')&&document.documentElement.scrollWidth<=innerWidth));}
 await tap('language');await tap('set-language','en');await tap('moment-clear');assert.equal(await run(()=>document.querySelectorAll('.menu-photo-card').length),56);
 }else{await size(430,932);await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');await tap('mode','overview');}
 await run(async()=>{const key='foodie:moments:v1:mizora',m=JSON.parse(localStorage.getItem(key))||(await import('./moments.js')).initialMoments('mizora',true);const c=m.campaigns.find(c=>c.kind==='featured'&&c.scope==='demo');c.items.push({itemId:'mizora-08',promotionalCents:null});localStorage.setItem(key,JSON.stringify(m));});
 const epoch=await run(()=>performance.timeOrigin);await send('Page.reload');await wait(t=>performance.timeOrigin!==t&&!!document.querySelector('.phone-screen.overview'),'multiple fixture reload',epoch);await tap('chefs-pick');assert.equal(await run(()=>document.querySelectorAll('.featured-dish').length),2);await capture('chefs-pick-multiple');await tap('filters');await tap('toggle-diet','kosher');await tap('apply-filters');assert.ok(await run(()=>!!document.querySelector('.featured-empty')));await capture('chefs-pick-empty');await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});assert.ok(await run(()=>parseFloat(getComputedStyle(document.querySelector('.full-menu-cta')).transitionDuration)<=.001));await tap('moment-clear');assert.equal(await run(()=>!!document.querySelector('.featured-overview')),false);
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/ax06/results.json',import.meta.url),JSON.stringify({passed:true,verificationAcrossPhases:resumed,executedScope:featuredOnly?'featured_multiple_empty_motion':resumed?'analytics_and_guest':'all',geometry,fullscreen,liveSyncBothWays:true,reset:true,popup:true,demoIsolation:true,chart,sourceSeparation:true,featuredOneMultipleZero:true,sixLanguages:true,errors,network},null,2));console.log('AX06 consolidated verification passed.');
}finally{ws?.close();chrome.kill();server.close();}
