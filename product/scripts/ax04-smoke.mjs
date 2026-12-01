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
 const capture=async name=>{
  if(publicCheck)return;
  await run(async()=>{await Promise.all([...document.images].filter(img=>{const r=img.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight;}).map(img=>{img.loading='eager';return img.decode();}));await document.fonts.ready;});
  const directory=new URL('../../docs/screenshots/ax04/',import.meta.url);await mkdir(directory,{recursive:true});
  const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('mizora-ax04-'+name+'.png',directory),Buffer.from(shot.data,'base64'));
 };
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 // Deterministic active Happy Hour, without changing the configured restaurant schedule.
 if(!publicCheck)await send('Page.addScriptToEvaluateOnNewDocument',{source:"const NativeDate=Date;window.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:['2026-12-01T22:00:00Z']));}static now(){return NativeDate.parse('2026-12-01T22:00:00Z');}};"});
 await size(390,844);await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 await goto('/guest?restaurant=mizora&table=7&lang=en');await tap('welcome-enter');
 await wait(()=>!document.querySelector('.mizora-welcome')&&!!document.querySelector('.moment-drinks'),'fresh Guest Happy Hour');
 const ids=await run(()=>[...document.querySelectorAll('.moment-drinks .moment-product')].map(n=>n.dataset.id));
 assert.deepEqual(ids,['mizora-drink-01','mizora-drink-12','mizora-drink-19','mizora-drink-16','mizora-drink-22','mizora-drink-04']);
 assert.equal(await run(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 if(!publicCheck){
  assert.deepEqual(await run(()=>[...document.querySelectorAll('.moment-prices')].map(n=>[n.querySelector('del')?.textContent,n.querySelector('b').textContent])),[['$22','$18'],['$19','$16'],['$20','$17'],['$21','$18'],['$19','$16'],['$29','$24']]);
  const geometry=await run(()=>{const rail=document.querySelector('.moment-drinks'),hero=document.querySelector('.moment-hero').getBoundingClientRect(),cards=[...rail.children].map(c=>c.getBoundingClientRect());return {hero:{x:hero.x,width:hero.width},peek:cards.some(c=>c.left<rail.getBoundingClientRect().right&&c.right>rail.getBoundingClientRect().right),snap:getComputedStyle(rail).scrollSnapType};});
  assert.equal(geometry.peek,true);assert.match(geometry.snap,/x/);
  // Real touch input: reach the final products while the outer card stays stationary.
  const touch=await run(()=>{const r=document.querySelector('.moment-drinks').getBoundingClientRect();return {x:r.right-8,y:r.top+35};});
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch]});
  for(let n=1;n<=12;n++){await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touch.x-n*11,y:touch.y}]});await new Promise(r=>setTimeout(r,20));}
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await wait(()=>document.querySelector('.moment-drinks').scrollLeft>100,'touch swipe scrolls the product rail');
  await run(()=>document.querySelector('.moment-drinks').scrollTo({left:10000,behavior:'instant'}));
  await wait(()=>{const r=document.querySelector('.moment-drinks');return r.scrollLeft+r.clientWidth>=r.scrollWidth-2;},'last product reached');
  const last=await run(()=>{const rail=document.querySelector('.moment-drinks'),r=rail.getBoundingClientRect(),hero=document.querySelector('.moment-hero').getBoundingClientRect();return {hero:{x:hero.x,width:hero.width},visible:[...rail.children].filter(c=>{const b=c.getBoundingClientRect();return b.right>r.left&&b.left<r.right;}).map(c=>c.dataset.id),overflow:document.documentElement.scrollWidth>innerWidth+1};});
  assert.deepEqual(last.hero,geometry.hero);assert.equal(last.overflow,false);
  for(const id of ids.slice(3))assert.ok(last.visible.includes(id));
  await run(()=>document.querySelector('.moment-drinks').scrollTo({left:0,behavior:'instant'}));await capture('happy-hour');
 }
 await tap('moment-open',undefined,'mizora-demo-happy-hour');
 assert.equal(await run(()=>document.querySelectorAll('.menu-photo-card:not(.is-muted)').length),6);
 await tap('wishlist-toggle',undefined,'mizora-drink-16');await tap('wishlist');
 assert.equal(await run(()=>!document.querySelector('.wishlist-sheet input,.wishlist-sheet select,.wishlist-sheet [role="slider"]')),true);
 if(!publicCheck){assert.equal(await run(()=>document.querySelector('.estimate-total dd').textContent),'$21.38');await capture('wishlist');}
 await size(1440,1000);await goto('/owner?restaurant=mizora');await tap('owner-tab','settings');
 const settings=await run(()=>{const f=document.querySelector('#charge-settings-form');return {tax:f.elements.taxEnabled.checked,rate:f.elements.taxRate.value,mode:f.elements.taxMode.value,service:f.elements.serviceEnabled.checked,serviceRate:f.elements.serviceRate.value,label:f.elements.serviceLabel.value,treatment:f.elements.serviceTax.value};});
 assert.deepEqual(settings,{tax:true,rate:'8',mode:'exclusive',service:true,serviceRate:'10',label:'Automatic gratuity',treatment:'taxable'});
 if(!publicCheck){
  await run(()=>document.querySelector('.charge-settings').scrollIntoView({block:'center'}));await capture('owner-settings');
  await tap('owner-tab','offers');await tap('moment-edit',undefined,'mizora-demo-happy-hour');
  assert.equal(await run(()=>document.querySelectorAll('#offer-form [name="item"]:checked').length),6);
  await tap('owner-tab','settings');
  await run(()=>{const f=document.querySelector('#charge-settings-form');f.elements.taxEnabled.checked=false;f.elements.serviceEnabled.checked=false;f.requestSubmit();});
  assert.equal(await run(()=>document.querySelector('#charge-settings-error').hidden),true);
  await goto('/owner?restaurant=mizora');await tap('owner-tab','settings');
  assert.equal(await run(()=>!document.querySelector('[name="taxEnabled"]').checked&&!document.querySelector('[name="serviceEnabled"]').checked),true);
  await goto('/sales-demo');await wait(()=>document.querySelector('#studio-status').textContent==='Live preview connected','Sales preview connected');
  assert.equal(await run(()=>{const owner=document.querySelector('#studio-owner').contentDocument;owner.querySelector('[data-act="owner-tab"][data-value="settings"]').click();const f=owner.querySelector('#charge-settings-form');return f.elements.taxRate.value==='8'&&f.elements.serviceRate.value==='10'&&f.elements.taxEnabled.checked&&f.elements.serviceEnabled.checked;}),true);
  assert.equal(await run(()=>document.querySelector('#studio-guest').contentDocument.querySelectorAll('.moment-product').length),6);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log(JSON.stringify({result:publicCheck?'AX04 public preview passed':'AX04 focused browser pass',happyHourProducts:ids.length,viewAll:6,settings,...(!publicCheck?{touchSwipe:true,stationaryContainer:true,nextCardPeek:true,lastThreeReachable:true,noHorizontalPageOverflow:true,ownerOverridePersists:true,salesPreview:true,wishlistTotal:'21.38',noGuestTipControls:true}:{}),consoleErrors:errors,failedRequests:network},null,2));
 ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}catch(error){ws?.close();chrome.kill();server.close();throw error;}
