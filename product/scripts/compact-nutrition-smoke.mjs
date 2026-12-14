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
 const capture=async name=>{await run(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('iframe')].map(async f=>{const d=f.contentDocument;if(!d)return;await d.fonts.ready;await Promise.all([...d.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<f.clientHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));}));await Promise.all([...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.width;}).map(i=>{i.loading='eager';return i.decode();}));});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(new URL('../../docs/screenshots/compact-nutrition/'+name+'.png',import.meta.url),Buffer.from(shot.data,'base64'));};







 const geometry=[];await size(1440,1000);await goto('/sales-demo');await wait(()=>document.querySelector('#studio-status').textContent==='Live preview connected','live studio');const original=await run(()=>({session:window.__foodieSalesStudio.id,url:document.querySelector('#studio-guest').src}));
 for(const [w,h]of [[1440,1000],[1680,1050],[1920,1000]]){await size(w,h);await run(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));const m=await run(()=>{const stage=document.querySelector('.studio-preview-stage'),g=document.querySelector('.studio-guest-panel'),grid=document.querySelector('.studio-workspace'),device=document.querySelector('.sales-device').getBoundingClientRect(),screen=document.querySelector('.sales-screen').getBoundingClientRect(),f=document.querySelector('#studio-guest').getBoundingClientRect(),o=document.querySelector('.studio-owner-panel').getBoundingClientRect(),ps=getComputedStyle(stage),gs=getComputedStyle(grid),bs=getComputedStyle(g);const paddingX=parseFloat(ps.paddingLeft)+parseFloat(ps.paddingRight),borderX=parseFloat(bs.borderLeftWidth)+parseFloat(bs.borderRightWidth),available=grid.clientWidth-parseFloat(gs.paddingLeft)-parseFloat(gs.paddingRight),baseline=Math.min(480,Math.max(380,available*.28)),contentH=stage.clientHeight-parseFloat(ps.paddingTop)-parseFloat(ps.paddingBottom),oldPhoneH=Math.min(contentH-16,(baseline-borderX-paddingX-16)*844/390);return {viewport:innerWidth,owner:o.width,preview:g.getBoundingClientRect().width,reclaimed:baseline-g.getBoundingClientRect().width,leftGap:device.left-stage.getBoundingClientRect().left,rightGap:stage.getBoundingClientRect().right-device.right,screenWidth:screen.width,oldScreenWidth:oldPhoneH*390/844,iframeFits:Math.abs(f.width-screen.width)<1&&Math.abs(f.height-screen.height)<1,overflow:document.documentElement.scrollWidth>innerWidth};});assert.ok(m.leftGap>=16&&m.leftGap<20&&m.rightGap>=16&&m.rightGap<20);assert.ok(Math.abs(m.screenWidth-m.oldScreenWidth)<1.5&&m.iframeFits&&!m.overflow);geometry.push(m);if(w===1920)await capture('sales-1920');}
 assert.ok(geometry.at(-1).reclaimed>40);assert.deepEqual(await run(()=>({session:window.__foodieSalesStudio.id,url:document.querySelector('#studio-guest').src})),original);
 await size(1100,900);await run(()=>document.querySelector('#studio-guest-tab').click());assert.ok(await run(()=>!document.querySelector('#studio-guest-panel').hidden&&document.documentElement.scrollWidth<=innerWidth));
 await size(390,844);await goto('/guest?restaurant=mizora&table=7');await tap('welcome-enter');await tap('mode','overview');await tap('open',undefined,'mizora-20');const nutrition=[];
 for(const [w,h]of [[320,780],[390,844],[430,932]]){await size(w,h);for(const l of ['en','de','es','ru','fr','pt-BR']){await tap('language');await tap('set-language',l);const m=await run(()=>{const b=document.querySelector('.nutrition-trigger'),s=b.querySelector('small'),r=b.getBoundingClientRect();return {width:r.width,height:r.height,text:s.textContent,oneLine:s.getBoundingClientRect().height<=parseFloat(getComputedStyle(s).lineHeight)+1,fits:s.scrollWidth<=s.clientWidth+1,overflow:document.documentElement.scrollWidth>innerWidth,badges:[...document.querySelectorAll('.badge-strip')].every(e=>e.scrollWidth<=e.clientWidth+1)};});assert.ok(m.oneLine&&m.fits&&!m.overflow&&m.badges&&m.height<=42);if(l==='en'){assert.equal(m.text,'Tap for Nutrition');nutrition.push({viewport:w,...m});await capture('nutrition-'+w);}}}
 await tap('nutrition',undefined,'mizora-20');assert.ok(await run(()=>document.querySelector('.nutrition-card')?.textContent.includes('490')));await tap('close-modal');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await writeFile(new URL('../../docs/screenshots/compact-nutrition/results.json',import.meta.url),JSON.stringify({passed:true,geometry,nutrition,sixLanguagesSingleLine:true,sessionPreserved:true,errors,network},null,2));console.log('Compact nutrition and reclaimed Sales Demo space passed.');
}finally{ws?.close();chrome.kill();server.close();}
