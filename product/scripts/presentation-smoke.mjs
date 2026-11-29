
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
'--headless=new','--no-first-run','--remote-debugging-port=0',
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
if(msg.method==='Network.responseReceived'&&msg.params.response.url.startsWith(base)&&msg.params.response.status>=400)network.push(msg.params.response.url);
});
const send=(method,params={})=>new Promise((ok,fail)=>{pending.set(++id,{ok,fail});ws.send(JSON.stringify({id,method,params}));});
const run=async(fn,data=null)=>{const r=await send('Runtime.evaluate',{expression:'('+fn+')('+JSON.stringify(data)+')',awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value;};
await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
const goto=async(path)=>{
const navigation=await send('Page.navigate',{url:base+path});
if(navigation.errorText)throw Error(`${path}: ${navigation.errorText}`);
for(let i=0;i<80;i++){if(await run(()=>document.readyState==='complete'&&!!document.querySelector('.phone-screen,.owner-main,.experiences')))return;await new Promise(r=>setTimeout(r,100));}
throw Error(`App boot timeout at ${path}: ${JSON.stringify({errors,network})}`);
};
const size=async(w,h=900)=>send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<500});
const screenshot=async(name)=>{
await run(async()=>{await Promise.all([...document.images].filter(i=>i.getClientRects().length).map(i=>{i.loading='eager';return i.decode();}));window.scrollTo(0,0);await document.fonts.ready;await Promise.all(document.getAnimations().map(animation=>animation.finished.catch(()=>{})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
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

const capturePreviews=process.argv.includes('--capture-previews');
const entryOnly=process.argv.includes('--landing');
if(capturePreviews){
 await size(390,740);await goto('/guest?restaurant=mizora');await run(setup);
 await run(()=>check(document.body.dataset.background==='warm'&&$('.phone-screen.overview'),'current guest overview'));
 await screenshot('landing-guest-source');
 await size(1440,960);await goto('/owner?restaurant=mizora');await run(setup);
 await run(()=>check(document.body.dataset.background==='warm'&&$('.owner-menu-table'),'current owner menu editor'));
 await screenshot('landing-owner-source');
}else for(const width of (entryOnly?[320,390,768,1024,1440]:[320,390,430,1280,1440,1586,1920])) {
  await size(width);await goto('/');await run(setup);
  await run(()=>{
    check($('.experiences'),'entry choice');
    check(document.querySelectorAll('h1').length===1,'one editorial page heading');
    check(!/[↗→]/.test($('.experiences').textContent)&&!$('.experience .arrow'),'card actions are text-only');
    check($('.guest-visual img[src$="guest-preview.webp"]')&&$('.owner-visual img[src$="owner-preview.webp"]'),'both previews show the current product');
    check(getComputedStyle(document.body).colorScheme==='light','landing uses light chrome');
    const luminance=color=>color.match(/\d+/g).slice(0,3).reduce((sum,value,index)=>{
      const channel=Number(value)/255;
      return sum+(channel<0.04045?channel/12.92:((channel+0.055)/1.055)**2.4)*[0.2126,0.7152,0.0722][index];
    },0);
    const page=getComputedStyle(document.body),card=getComputedStyle($('.experience'));
    check(luminance(page.backgroundColor)>.75&&luminance(card.backgroundColor)>.85,'page and cards are light');
    for(const node of $$('h2,.card-copy > p,.entry-cta')){
      check((luminance(card.backgroundColor)+.05)/(luminance(getComputedStyle(node).color)+.05)>=4.5,'readable card text');
    }
    check(getComputedStyle($('h1')).fontFamily.startsWith('Instrument'),'Foodie display heading');
    check(getComputedStyle($('h2')).fontFamily.includes('Libre Caslon'),'editorial card headings');
    check($('a.guest').getAttribute('href')==='/guest?restaurant=mizora','guest route');
    check($('a.owner').getAttribute('href')==='/owner?restaurant=mizora','owner route');
    check(document.documentElement.scrollWidth<=innerWidth,'entry overflow');
  });
  if(!entryOnly||[390,1440].includes(width))await screenshot('presentation-'+width);
  if(entryOnly)continue;
  await goto('/guest?restaurant=mizora');await run(setup);
  await run(async()=>{
    await Promise.all([...document.images].filter(i=>i.getClientRects().length).map(i=>i.decode()));
    check(document.body.dataset.embed==='guest','standalone guest route');
    check(!$('.topbar')?.getClientRects().length,'no prototype toolbar');
    check(document.documentElement.scrollWidth<=innerWidth,'guest overflow');
    if(!document.querySelector('.phone-screen.overview'))tap('mode','overview');
    check($$('.dish-card').length===24,'all 24 dishes');
    tap('category','tapas');check($$('.dish-card:not(.is-muted)').length===3,'category filter');
    tap('clear-filters');tap('wishlist-toggle',undefined,'mizora-03');await new Promise(r=>setTimeout(r,60));tap('wishlist');
    check($('.wishlist-item').textContent.includes('32'),'wishlist');closeDialog();
    tap('wishlist');tap('wishlist-remove',undefined,'mizora-03');await new Promise(r=>setTimeout(r,60));closeDialog();
    tap('language');tap('set-language','de');check($('.guest-stage').lang==='de','language');
    tap('language');tap('set-language','en');
  });
  await screenshot('public-guest-'+width);
  await goto('/owner?restaurant=mizora');await run(setup);
  await run(()=>{
    check(document.body.dataset.embed==='owner'&&$('.owner-main'),'standalone owner route');
    check(document.documentElement.scrollWidth<=innerWidth,'owner overflow');
    check($('[target=_blank][href*=embed]'),'owner guest preview link');
    tap('owner-tab','analytics');check($('.analytics-metrics'),'analytics');
  });
  await screenshot('public-owner-'+width);
}
if(entryOnly){
 await goto('/guest?restaurant=mizora');await run(setup);
 await run(()=>check(document.body.dataset.embed==='guest'&&$('.phone-screen.overview'),'guest entry opens Overview'));
 await goto('/owner?restaurant=mizora');await run(setup);
 await run(()=>check(document.body.dataset.embed==='owner'&&$('.owner-menu-table'),'owner entry opens Menu Editing'));
}
if(!capturePreviews&&!entryOnly){
 await goto('/guest?restaurant=aurel-house');await run(setup);
 await run(()=>check(document.title.includes('Aurel'),'Aurel House preserved'));
}
assert.deepEqual(errors,[],'browser exceptions');assert.deepEqual(network,[],'failed requests');
console.log(capturePreviews?'Captured current Guest Overview and Owner Menu Editing.':entryOnly?'Light landing passed: contrast, current previews, text-only links, entry routes and layout at 320/390/768/1024/1440px.':'Presentation passed: root, guest, owner; 320/390/430/1280/1440/1586/1920px; images, cart, filters, language, analytics, Aurel House; no console exceptions or failed requests.');
 } finally {
  if(ws?.readyState===WebSocket.OPEN){ws.send(JSON.stringify({id:999999,method:'Browser.close'}));await Promise.race([once(chrome,'exit'),new Promise(resolve=>setTimeout(resolve,1500))]);}
  ws?.close();if(chrome.exitCode===null)chrome.kill();server.close();
}
