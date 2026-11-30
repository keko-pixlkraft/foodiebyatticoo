
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createPreviewServer } from './dev.mjs';

const server=createPreviewServer({built:true}).listen(0,'127.0.0.1');
await once(server,'listening');
const base=process.env.FOODIE_BASE_URL||'http://127.0.0.1:'+server.address().port;
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
'--headless=new','--no-first-run','--disable-popup-blocking','--disable-background-timer-throttling','--remote-debugging-port=0',
'--user-data-dir='+await mkdtemp(join(tmpdir(),'mizora-')),'about:blank'
],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let ws;
try {
const port=await new Promise((resolve,reject)=>{
const timer=setTimeout(()=>reject(Error('Chrome timeout')),10000);
chrome.stderr.on('data',chunk=>{const p=String(chunk).match(/DevTools listening on ws:\/\/127.0.0.1:(\d+)/)?.[1];if(p){clearTimeout(timer);resolve(p);}});
});
const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await once(ws,'open');
let id=0;const pending=new Map();const errors=[];const network=[];
ws.addEventListener('message',e=>{
const msg=JSON.parse(e.data);
if(pending.has(msg.id)){const {ok,fail}=pending.get(msg.id);pending.delete(msg.id);msg.error?fail(Error(msg.error.message)):ok(msg.result);}
if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description);
if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(arg=>arg.value??arg.description).join(' '));
if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error'&&msg.params.entry.url?.startsWith(base))errors.push(msg.params.entry.text);
if(msg.method==='Network.responseReceived'&&msg.params.response.url.startsWith(base)&&msg.params.response.status>=400)network.push(msg.params.response.url);
});
const send=(method,params={})=>new Promise((ok,fail)=>{pending.set(++id,{ok,fail});ws.send(JSON.stringify({id,method,params}));});
const run=async(fn,data=null)=>{const r=await send('Runtime.evaluate',{expression:'('+fn+')('+JSON.stringify(data)+')',awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value;};
await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await send('Log.enable');
const goto=async(path)=>{
const navigation=await send('Page.navigate',{url:base+path});
if(navigation.errorText)throw Error(`${path}: ${navigation.errorText}`);
for(let i=0;i<80;i++){if(await run(()=>document.readyState==='complete'&&!!document.querySelector('.phone-screen,.owner-main,.experiences,.studio-workspace,.sales-unavailable')))return;await new Promise(r=>setTimeout(r,100));}
throw Error(`App boot timeout at ${path}: ${JSON.stringify({errors,network})}`);
};
const size=async(w,h=900,density=1)=>send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:density,mobile:w<500});
const screenshot=async(name)=>{
await run(async()=>{const docs=[document,...[...document.querySelectorAll('iframe')].map(frame=>frame.contentDocument).filter(Boolean)];await Promise.all(docs.flatMap(doc=>[...doc.images]).filter(i=>i.getClientRects().length).map(i=>{i.loading='eager';return i.decode();}));window.scrollTo(0,0);await document.fonts.ready;await Promise.all(document.getAnimations().map(animation=>animation.finished.catch(()=>{})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
await new Promise(resolve=>setTimeout(resolve,200));
const r=await send('Page.captureScreenshot',{format:'png'});
await writeFile(join(process.env.FOODIE_SCREENSHOTS||process.env.TEMP,'mizora-'+name+'.png'),Buffer.from(r.data,'base64'));
};
const setup=()=>{
window.$=s=>document.querySelector(s);
window.$$=s=>[...document.querySelectorAll(s)];
window.check=(ok,msg)=>{if(!ok)throw Error(msg);};
window.tap=(a,v,id)=>{const s='[data-act="'+a+'"]'+(v===undefined?'':'[data-value="'+v+'"]')+(id===undefined?'':'[data-id="'+id+'"]');const el=$$(s).find(e=>e.getClientRects().length);check(el,s);el.click();};
window.closeDialog=()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
};
// Narrow regression check for the normal-Guest Moments visibility/compact-art follow-up.
await size(390,844);await goto('/guest?restaurant=mizora');await run(setup);
await run(()=>{check(document.querySelector('.moment-hero'),'normal Guest shows Moments without visiting Owner or Sales');check(document.querySelector('.moment-status').textContent.includes('Demo'),'preview source remains explicit');});
await run(async()=>{const {initialMoments}=await import('./moments.js');const old=initialMoments('mizora',false);delete old.visibilityRevision;localStorage.setItem('foodie:moments:v1:mizora',JSON.stringify(old));});
await goto('/guest?restaurant=mizora');await run(setup);
await run(async()=>{
 check(document.querySelector('.moment-hero'),'legacy normal-Guest setting upgrades correctly');
 const images=[...document.querySelectorAll('.moment-drinks img')];check(images.length===3&&images.every(img=>img.getAttribute('src').endsWith('-moment.png')),'only transparent assets, no rectangular source photos');
 for(const img of images){await img.decode();const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const context=canvas.getContext('2d');context.drawImage(img,0,0);check(context.getImageData(0,0,1,1).data[3]===0&&context.getImageData(canvas.width-1,canvas.height-1,1,1).data[3]===0,'real alpha at both corners');check(img.naturalHeight>=500,'high-resolution cutout');}
});
const geometry=[];
for(const [width,language] of [[390,'en'],[320,'de'],[430,'es']]){
 await size(width,844);
 await run(language=>{tap('language');tap('set-language',language);},language);
 geometry.push(await run(()=>{
  const card=document.querySelector('.moment-hero').getBoundingClientRect(),area=document.querySelector('.foodie-moments').getBoundingClientRect();
  check(card.height<=116&&card.height>=110,'compact 112–116px card');check(area.height<=160,'Moments no longer dominates the menu');check(document.documentElement.scrollWidth<=innerWidth+1,'normal Guest has no horizontal overflow');
  for(const node of document.querySelectorAll('.moment-drinks>span')){const r=node.getBoundingClientRect();check(r.top>=card.top&&r.bottom<=card.bottom+1,'drink image/name/price fit within compact card');}
  const heading=document.querySelector('.moments-title');check(heading.scrollWidth<=heading.clientWidth+1,'heading and short Chef label fit');
  return {width:innerWidth,cardHeight:card.height,momentsHeight:area.height};
 }));
 await screenshot('moments-normal-'+width);
}
await run(()=>{tap('moment-open',undefined,document.querySelector('.moment-hero').dataset.id);check(document.querySelectorAll('.menu-photo-card:not(.is-muted)').length===3,'offer still opens its actual drinks');tap('moment-clear');check(document.querySelector('.moment-hero'),'full menu returns');});
await size(1440,1000);await goto('/sales-demo');await run(setup);
await run(async()=>{for(let i=0;i<150&&document.querySelector('#studio-status').textContent!=='Live preview connected';i++)await new Promise(r=>setTimeout(r,20));const guest=document.querySelector('#studio-guest').contentDocument;check(guest.querySelector('.moment-hero').getBoundingClientRect().height<=116,'Sales uses the same compact component');check(guest.querySelectorAll('.moment-drinks img').length===3,'Sales uses transparent cutouts');});
await screenshot('moments-sales-desktop');
assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log(JSON.stringify({result:'Compact Moments passed',geometry,normalGuest:true,legacySetting:true,transparentAssets:3,sales:true,consoleErrors:errors,failedRequests:network},null,2));
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
} catch(error){ws?.close();chrome.kill();server.close();throw error;}
