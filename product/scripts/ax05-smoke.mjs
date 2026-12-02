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

 const stage=process.env.FOODIE_AX05_STAGE||'after',compositionOnly=process.env.FOODIE_AX05_FOCUS==='composition';
 const directory=new URL('../../docs/screenshots/'+(process.env.FOODIE_AX05_FOLLOWUP?'ax05-edges':'ax05')+'/'+stage+'/',import.meta.url);await mkdir(directory,{recursive:true});
 const settle=()=>run(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const geometry=()=>run(()=>{
  const rail=document.querySelector('.moment-drinks'),hero=document.querySelector('.moment-hero').getBoundingClientRect();
  return {viewport:innerWidth,hero:{x:hero.x,y:hero.y,width:hero.width,height:hero.height},rail:{width:rail.clientWidth,scrollWidth:rail.scrollWidth,scroll:rail.scrollLeft,snap:getComputedStyle(rail).scrollSnapType},pageOverflow:document.documentElement.scrollWidth>innerWidth+1,products:[...rail.children].map(c=>{
   const frame=c.querySelector('.moment-product-frame'),img=frame.querySelector('.moment-product-subject')||frame.querySelector('img'),r=frame.getBoundingClientRect(),s=getComputedStyle(img),n=c.querySelector('.moment-product-name').getBoundingClientRect(),p=c.querySelector('.moment-prices').getBoundingClientRect();
   const paintedWidth=Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight)*img.naturalWidth;
   const bounds=img.getBoundingClientRect();
   return {id:c.dataset.id,source:img.getAttribute('src'),naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,frame:{width:r.width,height:r.height,top:r.top,radius:getComputedStyle(frame).borderRadius},fit:s.objectFit,paintedWidthIfContained:paintedWidth,sideGapIfContained:(r.width-paintedWidth)/2,flexShrink:getComputedStyle(c).flexShrink,productWidth:c.getBoundingClientRect().width,nameTop:n.top,nameBottom:n.bottom,priceTop:p.top,priceBottom:p.bottom,imageCount:frame.querySelectorAll('img').length,coversFrame:bounds.left<=r.left+.01&&bounds.right>=r.right-.01&&bounds.top<=r.top+.01&&bounds.bottom>=r.bottom-.01,mask:s.maskImage,scale:frame.style.getPropertyValue('--moment-scale'),name:c.getAttribute('aria-label')};
  })};
 });
 const shot=async(name,full=false)=>{
  await settle();const clip=await run(()=>{const r=document.querySelector('.moment-hero').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:2};});
  const image=await send('Page.captureScreenshot',{format:'png',...(full?{}:{clip})});await writeFile(new URL(name+'.png',directory),Buffer.from(image.data,'base64'));
 };
 const positions=async width=>{
  for(const [name,portion] of [['first',0],['middle',.5],['last',1]]){
   await run(portion=>{const rail=document.querySelector('.moment-drinks');rail.scrollTo({left:(rail.scrollWidth-rail.clientWidth)*portion,behavior:'instant'});},portion);await new Promise(r=>setTimeout(r,140));await shot(width+'-'+name);
  }
 };
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"Date.now=()=>Date.parse('2026-12-02T22:00:00Z');"});
 await size(390,844);await goto('/guest?restaurant=mizora&table=7&lang=en');await tap('welcome-enter');await wait(()=>!document.querySelector('.mizora-welcome')&&document.querySelectorAll('.moment-product').length===6,'Happy Hour ready');
 const beforeDecode=await geometry();
 await run(async()=>{await Promise.all([...document.querySelectorAll('.moment-product-frame img')].map(img=>img.decode()));await document.fonts.ready;});await settle();
 const baseline=await geometry();
 assert.deepEqual(beforeDecode.products.map(p=>p.frame),baseline.products.map(p=>p.frame),'reserved frames do not shift when images decode');
 assert.equal(baseline.products.length,6);assert.equal(baseline.pageOverflow,false);
 assert.deepEqual(baseline.products.map(p=>p.id),['mizora-drink-01','mizora-drink-12','mizora-drink-19','mizora-drink-16','mizora-drink-22','mizora-drink-04']);
 for(const p of baseline.products){assert.equal(p.frame.width,48);assert.equal(p.frame.height,64);assert.equal(p.frame.radius,'6px');assert.equal(p.productWidth,58);assert.equal(p.flexShrink,'0');assert.ok(p.frame.top+64<=p.nameTop+.1);assert.ok(p.nameBottom<=p.priceTop+.1);}
 await positions(390);await shot('390-overview',true);
 const reports=[baseline];
 if(stage==='after'){
  for(const width of [320,430,1440]){
   await size(width,width===1440?1000:844);await settle();const g=await geometry();reports.push(g);assert.equal(g.pageOverflow,false);assert.equal(g.products.length,6);assert.equal(g.hero.height,132);
   for(const p of g.products){assert.equal(p.frame.width,48);assert.equal(p.frame.height,64);assert.equal(p.productWidth,58);assert.equal(p.imageCount,1);assert.equal(p.fit,'cover');assert.equal(p.mask,'none');assert.ok(p.coversFrame);assert.ok(p.frame.top+64<=p.nameTop+.1);assert.ok(p.nameBottom<=p.priceTop+.1);assert.equal(p.nameTop,g.products[0].nameTop);assert.equal(p.priceBottom,g.products[0].priceBottom);}
   await positions(width);
  }
  if(!compositionOnly){
  await size(390,844);await run(()=>document.querySelector('.moment-drinks').scrollTo({left:0,behavior:'instant'}));await settle();
  assert.deepEqual(await run(()=>[...document.querySelectorAll('.moment-prices')].map(n=>[n.querySelector('del')?.textContent,n.querySelector('b').textContent])),[['$22','$18'],['$19','$16'],['$20','$17'],['$21','$18'],['$19','$16'],['$29','$24']]);
  assert.equal(await run(()=>getComputedStyle(document.querySelector('.moment-prices')).fontFamily.includes('Georgia')),true);
  const before=await geometry();await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const t=await run(()=>{const r=document.querySelector('.moment-drinks').getBoundingClientRect();return {x:r.right-8,y:r.top+35};});
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[t]});for(let i=1;i<=12;i++){await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:t.x-i*11,y:t.y}]});await new Promise(r=>setTimeout(r,20));}await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await wait(()=>document.querySelector('.moment-drinks').scrollLeft>50,'native touch swipe');const after=await geometry();assert.deepEqual(after.hero,before.hero);assert.match(after.rail.snap,/x/);
  await tap('moment-open',undefined,'mizora-demo-happy-hour');assert.equal(await run(()=>document.querySelectorAll('.menu-photo-card').length),6);
  await tap('moment-clear');
  // Exercise the same component with 20 existing drink records in this isolated browser only.
  await run(async()=>{const {initialMoments}=await import('./moments.js'),catalog=await(await fetch('./mizora-drinks.json')).json(),state=initialMoments('mizora',true);state.campaigns[0].items=catalog.dishes.filter(d=>d.live).slice(0,20).map(d=>({itemId:d.id,promotionalCents:d.pricing.priceCents-100}));const key='foodie:moments:v1:mizora';localStorage.setItem(key,JSON.stringify(state));window.dispatchEvent(new StorageEvent('storage',{key}));});
  assert.equal(await run(()=>document.querySelectorAll('.moment-product').length),20);const many=await geometry();assert.equal(many.pageOverflow,false);assert.ok(many.products.every(p=>p.productWidth===58&&p.frame.width===48&&p.frame.height===64&&p.imageCount===1&&p.coversFrame));
  }
 }
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 await writeFile(new URL(compositionOnly?'geometry-refined.json':'geometry.json',directory),JSON.stringify({stage,compositionOnly,beforeDecode,viewports:reports,errors,network},null,2));
 console.log(JSON.stringify({stage,compositionOnly,viewports:reports.map(g=>g.viewport),images:baseline.products.map(({id,naturalWidth,naturalHeight,fit,imageCount,coversFrame,mask,scale})=>({id,naturalWidth,naturalHeight,fit,imageCount,coversFrame,mask,scale})),...(stage==='after'&&!compositionOnly?{touchSwipe:true,viewAll:6,twentyProducts:true,alignedNamesAndPrices:true,promotionalPricesUnchanged:true}:{}),errors,network},null,2));
 ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}catch(error){ws?.close();chrome.kill();server.close();throw error;}
