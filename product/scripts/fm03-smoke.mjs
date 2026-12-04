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
 const checks=[],geometry=[];
 const check=(name,value)=>{assert.ok(value,name);checks.push(name);};
 const capture=async name=>{
  await run(async()=>{await Promise.all([...document.images].filter(img=>{const r=img.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight;}).map(img=>{img.loading='eager';return img.decode();}));await document.fonts.ready;});
  const dir=new URL('../../docs/screenshots/fm03/',import.meta.url);await mkdir(dir,{recursive:true});
  const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL(name+'.png',dir),Buffer.from(shot.data,'base64'));
 };
 const cardIds=()=>[...document.querySelectorAll('.menu-photo-card [data-act="open"]')].map(n=>n.dataset.id);
 const main=async()=>{await tap('mode','main-menu');await wait(()=>!!document.querySelector('#main-menu-scroll'),'Main Menu');};
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 // Freeze only the scheduling clock: media and browser timers remain real.
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"Date.now=()=>Date.parse('2026-12-02T22:00:00Z');"});
 if(!['overview','history','remaining'].includes(process.env.FOODIE_FM03_FROM)){
 await size(390,844);await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 await goto('/guest?restaurant=mizora&table=7&lang=en&context=fm03');
 check('Welcome remains present at QR entry',await run(()=>!!document.querySelector('.mizora-welcome')));
 await tap('welcome-enter');await wait(()=>!document.querySelector('.mizora-welcome')&&!!document.querySelector('#main-menu-scroll'),'Welcome → Main Menu');
 check('five supplied 4:3 category cards',await run(()=>{const cards=[...document.querySelectorAll('.cinematic-category')];return cards.length===5&&cards.every(c=>Math.abs(c.offsetWidth/c.offsetHeight-4/3)<.02);}));
 check('QR table and unknown URL parameters retained',await run(()=>new URL(location.href).searchParams.get('table')==='7'&&new URL(location.href).searchParams.get('context')==='fm03'));
 await wait(()=>[...document.querySelectorAll('[data-main-video]')].some(v=>!v.paused&&v.currentTime>0),'first video playing');
 check('one active/loaded player only',await run(()=>[...document.querySelectorAll('[data-main-video]')].filter(v=>v.hasAttribute('src')).length===1));
 await capture('main-menu-390');
 const cycle=await run(async()=>{
  const video=document.querySelector('[data-main-video]');
  // Wait for the first held frame, then prove it is unchanged before the restart.
  await new Promise(resolve=>{if(video.paused&&video.currentTime>4)resolve();else video.addEventListener('pause',resolve,{once:true});});
  const held=video.currentTime;
  await new Promise(r=>setTimeout(r,3500));const stable=video.paused&&Math.abs(video.currentTime-held)<.02;
  await new Promise(r=>setTimeout(r,2200));return {held,stable,restarted:!video.paused&&video.currentTime<3};
 });
 check('5 seconds playback / held frame / automatic restart',cycle.held>=4.8&&cycle.held<=5.08&&cycle.stable&&cycle.restarted);
 geometry.push({viewport:390,cycle});
 // Actual card activation through the viewport, including the final supplied clip.
 for(const [index,id] of ['lunch','dinner','sushi','desserts','drinks'].entries()){
  await run(id=>{const card=document.querySelector('[data-act="main-collection"][data-value="'+id+'"]'),scroll=document.querySelector('#main-menu-scroll');scroll.scrollTo({top:card.offsetTop-(scroll.clientHeight-card.offsetHeight)/2,behavior:'instant'});},id);
  await wait(()=>[...document.querySelectorAll('[data-main-video]')].filter(v=>!v.paused).length===1,'one most-visible card plays');
  await wait(()=>{const scroll=document.querySelector('#main-menu-scroll'),c=[...document.querySelectorAll('.cinematic-category')].sort((a,b)=>{const r=scroll.getBoundingClientRect(),area=n=>{const v=n.getBoundingClientRect();return Math.max(0,Math.min(v.bottom,r.bottom)-Math.max(v.top,r.top));};return area(b)-area(a);})[0];return c.querySelector('video').getAttribute('src')===c.querySelector('video').dataset.src;},'active card source');
  if(index===4)await capture('main-menu-drinks-390');
 }
 check('all five category videos activated successfully',await run(()=>[...document.querySelectorAll('[data-main-video]')].every(v=>v.networkState!==3)));
 for(const [id,count] of [['lunch',17],['dinner',21],['sushi',1],['desserts',3],['drinks',24]]){
  await main();await tap('main-collection',id);await wait(()=>!!document.querySelector('#overview-scroll'),'collection Overview');
  const ids=await run(cardIds);check(id+' collection count and no duplicates',ids.length===count&&new Set(ids).size===count);
  if(id==='sushi')assert.deepEqual(ids,['mizora-06']);
 }
 }else{
 await size(390,844);await goto('/guest?restaurant=mizora&table=7&lang=en&context=fm03');await tap('welcome-enter');
 if(!['history','remaining'].includes(process.env.FOODIE_FM03_FROM))for(const id of ['lunch','dinner','sushi','desserts','drinks']){
  await run(id=>{const scroll=document.querySelector('#main-menu-scroll'),card=scroll.querySelector('[data-value="'+id+'"]');scroll.scrollTo({top:card.offsetTop-(scroll.clientHeight-card.offsetHeight)/2,behavior:'instant'});},id);
  await wait(()=>[...document.querySelectorAll('[data-main-video]')].filter(v=>!v.paused).length===1,'single active player');
  for(let n=0;n<100;n++){if(await run(id=>{const v=document.querySelector('[data-act="main-collection"][data-value="'+id+'"] video');return !v.paused&&v.currentTime>0;},id))break;if(n===99)throw Error('Video activation '+id);await new Promise(r=>setTimeout(r,50));}
  check('actual '+id+' clip plays while visible',true);
 }
 await tap('mode','overview');

 }
 if(!['history','remaining'].includes(process.env.FOODIE_FM03_FROM)){
 await run(()=>document.querySelector('[data-act="full-menu"]')?.click());
 const overview=await run(()=>({ids:[...document.querySelectorAll('.menu-photo-card [data-act="open"]')].map(n=>n.dataset.id),sections:[...document.querySelectorAll('.overview-menu-section')].map(n=>n.querySelector('h2').textContent)}));
 check('All has 48 unique dishes across nonempty editorial sections',overview.ids.length===48&&new Set(overview.ids).size===48&&overview.sections.length===16);
 check('All begins with Starters, not a random/video-only mix',overview.sections[0]==='Starters'&&overview.ids[0]==='mizora-02');
 await capture('structured-overview-390');
 await tap('category','desserts');
 check('specific category omits redundant headings',await run(()=>document.querySelectorAll('.overview-menu-section h2').length===0&&document.querySelectorAll('.menu-photo-card').length===3));
 await tap('category','all');await tap('filters');await tap('toggle-allergen','Fish');await tap('set-price','40');await tap('apply-filters');
 const filtered=await run(cardIds);check('allergen and per-dish budget filters still combine',filtered.length>0&&filtered.length<40&&!filtered.includes('mizora-03'));
 }
 if(process.env.FOODIE_FM03_FROM!=='remaining'){
 await run(()=>document.querySelector('[data-act="clear-filters"]')?.click());await main();await tap('main-collection','lunch');await tap('filters');await tap('set-price','60');await tap('apply-filters');
 await run(()=>document.querySelector('#overview-scroll').scrollTo({top:260,behavior:'instant'}));
 const context=await run(()=>{const scroll=document.querySelector('#overview-scroll'),bounds=scroll.getBoundingClientRect(),card=[...scroll.querySelectorAll('[data-act="open"]')].find(n=>{const r=n.getBoundingClientRect();return r.top>bounds.top&&r.bottom<bounds.bottom;});return {id:card.dataset.id,scroll:scroll.scrollTop,ids:[...scroll.querySelectorAll('.menu-photo-card [data-act="open"]')].map(n=>n.dataset.id)};});
 await tap('open',undefined,context.id);check('existing immersive viewer remains accessible',await run(()=>!!document.querySelector('.explore-hero')));
 await run(()=>history.back());await wait(()=>!!document.querySelector('#overview-scroll'),'browser back restores Overview');
 check('browser back preserves collection, filters, scroll and no Welcome',await run(ctx=>!document.querySelector('.mizora-welcome')&&new URL(location.href).searchParams.get('collection')==='lunch'&&Math.abs(document.querySelector('#overview-scroll').scrollTop-ctx.scroll)<2&&JSON.stringify([...document.querySelectorAll('.menu-photo-card [data-act="open"]')].map(n=>n.dataset.id))===JSON.stringify(ctx.ids),context));
 await run(()=>history.forward());await wait(()=>!!document.querySelector('.explore-hero'),'browser forward to detail');
 await tap('menu-return');check('detail Menu return retains Overview scroll',await run(ctx=>Math.abs(document.querySelector('#overview-scroll').scrollTop-ctx.scroll)<2,context));
 await tap('clear-filters');await tap('open',undefined,'mizora-04');
 check('Bluefin exact ID displays new full-screen photography',await run(()=>document.querySelector('.explore-hero').dataset.impressionDish==='mizora-04'&&document.querySelector('.explore-full-image').src.endsWith('dish-04-fm03-explore.jpg')));
 await capture('bluefin-detail-390');
 await tap('menu-return');await tap('open',undefined,'mizora-16');await wait(()=>!!document.querySelector('[data-explore-video]'),'existing cod video');
 await tap('wishlist-toggle',undefined,'mizora-16');await tap('wishlist');
 check('Wishlist quantity and dish identity retained',await run(()=>!!document.querySelector('[data-act="wishlist-increase"][data-id="mizora-16"]')));
 await capture('wishlist-390');await tap('close-modal');
 }
 await run(()=>document.querySelector('[data-act="menu-return"]')?.click());await tap('open',undefined,'mizora-03');
 check('existing pairing teaser preserved',await run(()=>!!document.querySelector('.compact-pairing')));
 const pairing=await run(()=>document.querySelector('[data-act="pairing-open"]').dataset.id);await tap('pairing-open',undefined,pairing);await tap('pairing-return');
 check('pairing returns to same dish',await run(()=>document.querySelector('.explore-hero').dataset.impressionDish==='mizora-03'));
 await tap('menu-return');await run(()=>document.querySelector('[data-act="clear-filters"]')?.click());
 check('Happy Hour six products and prices unchanged',await run(()=>JSON.stringify([...document.querySelectorAll('.moment-prices')].map(n=>[n.querySelector('del')?.textContent,n.querySelector('b').textContent]))===JSON.stringify([['$22','$18'],['$19','$16'],['$20','$17'],['$21','$18'],['$19','$16'],['$29','$24']])));
 await capture('overview-moments-390');
 for(const [width,height] of [[430,932],[1440,1000]]){
  await size(width,height);await main();await run(()=>document.querySelector('#main-menu-scroll').scrollTo({top:0,behavior:'instant'}));
  const shapes=await run(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,cards:[...document.querySelectorAll('.cinematic-category')].map(c=>{const r=c.getBoundingClientRect();return {width:r.width,height:r.height};})}));geometry.push({viewport:width,...shapes});
  check('Main Menu '+width+'px has uniform 4:3 cards and no overflow',!shapes.overflow&&shapes.cards.every(c=>Math.abs(c.width/c.height-4/3)<.02));
  await capture('main-menu-'+width);await tap('mode','overview');await capture('structured-overview-'+width);
 }
 await size(390,844);await main();
 for(const [language,label] of [['de','Hauptmenü'],['es','Menú principal'],['en','Main Menu']]){
  await tap('language');await tap('set-language',language);check(language+' translated Main Menu and collections',await run(label=>document.querySelector('.main-menu-heading h1').textContent===label,label));
 }
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await wait(()=>[...document.querySelectorAll('[data-main-video]')].every(v=>v.paused&&!v.hasAttribute('src')),'reduced-motion posters only');
 check('reduced-motion avoids loading and playing video',true);await capture('main-menu-reduced-motion-390');
 await send('Emulation.setEmulatedMedia',{features:[]});
 await goto('/guest?restaurant=mizora&dish=mizora-20&lang=es&table=9');if(await run(()=>!!document.querySelector('.mizora-welcome')))await tap('welcome-enter');
 check('shared dish deep link remains intact through Welcome',await run(()=>document.querySelector('.explore-hero')?.dataset.impressionDish==='mizora-20'&&new URL(location.href).searchParams.get('table')==='9'));
 await size(1440,1000);await goto('/owner?restaurant=mizora');await tap('edit',undefined,'mizora-02');
 check('Owner compact collection controls populated',await run(()=>[...document.querySelectorAll('[name="main_collection"]:checked')].map(n=>n.value).join(',')==='lunch,dinner'));
 await run(()=>{const form=document.querySelector('#dish-form');form.elements.editorial_order.value='77';form.querySelector('[name="main_collection"][value="lunch"]').checked=false;form.requestSubmit();});
 await wait(()=>!document.querySelector('#dish-form'),'Owner organization save');await send('Page.reload');await wait(()=>!!document.querySelector('.owner-main'),'Owner reload');await tap('edit',undefined,'mizora-02');
 check('Owner organization persists after reload',await run(()=>document.querySelector('[name="editorial_order"]').value==='77'&&[...document.querySelectorAll('[name="main_collection"]:checked')].map(n=>n.value).join(',')==='dinner'));
 await capture('owner-collections-1440');
 check('no console errors',errors.length===0);check('no failed application requests',network.length===0);
 await writeFile(new URL('../../docs/screenshots/fm03/results.json',import.meta.url),JSON.stringify({checks,geometry,errors,network},null,2));
 console.log(JSON.stringify({passed:checks.length,checks,errors,network},null,2));
}catch(error){
 if(ws?.readyState===WebSocket.OPEN){try{let id=999999;ws.send(JSON.stringify({id,method:'Page.captureScreenshot',params:{format:'png'}}));const shot=await new Promise(resolve=>{const listener=e=>{const m=JSON.parse(e.data);if(m.id===id){ws.removeEventListener('message',listener);resolve(m.result);}};ws.addEventListener('message',listener);});await writeFile(new URL('../../docs/screenshots/fm03/failure.png',import.meta.url),Buffer.from(shot.data,'base64'));}catch{}}
 throw error;
}finally{ws?.close();chrome.kill();server.close();}
