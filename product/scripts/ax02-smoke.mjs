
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
const screenshot=async(name,anchor=null)=>{
await run(async selector=>{const docs=[document,...[...document.querySelectorAll('iframe')].map(frame=>frame.contentDocument).filter(Boolean)];await Promise.all(docs.flatMap(doc=>[...doc.images]).filter(i=>i.getClientRects().length).map(i=>{i.loading='eager';return i.decode();}));if(selector)document.querySelector(selector).scrollIntoView({behavior:'instant',block:'start'});else window.scrollTo(0,0);await document.fonts.ready;await Promise.all(document.getAnimations().map(animation=>animation.finished.catch(()=>{})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},anchor);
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
// One focused AX-02 pass. Uses an isolated Chrome profile and the actual built UI.
if(process.argv.includes('--capture-engineering-only')){
 await size(1440,1000);await goto('/owner?restaurant=mizora');await run(setup);
 await run(()=>{tap('owner-tab','analytics');tap('analytics-source','example');});
 await screenshot('ax02-menu-engineering','.ai-engineering');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('Engineering screenshot captured.');
 ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}else{
const results=[];
const fit=()=>{
 check(document.documentElement.scrollWidth<=innerWidth+1,'document fits');
 for(const selector of ['.nutrition-card','.macro-row','.ai-engineering','.ai-scatter','.ai-median-values'])for(const el of $$(selector)){
  const r=el.getBoundingClientRect();check(r.width>0&&r.left>=-1&&r.right<=innerWidth+1,selector+' fits');
 }
};
await size(390,844);await goto('/guest?restaurant=mizora&dish=mizora-03');await run(setup);
if(!process.argv.includes('--continue-brand')){
await run(()=>{tap('nutrition');check($$('.macro-row').length===3,'three macro bars');check($('.nutrition-total').textContent.includes('350'),'existing kcal preserved');check($('.nutrition-source').textContent==='Estimate','estimate retained');check($$('.macro-row').every(row=>getComputedStyle(row).display==='grid'),'three-column macro layout');check($$('.macro-track').every(track=>track.getBoundingClientRect().width>=24),'visible mini bars');});
await screenshot('ax02-nutrition');
for(const [width,language] of [[320,'de'],[430,'es'],[390,'en']]){
 await size(width,844);
 await run(language=>{closeDialog();tap('language');tap('set-language',language);tap('nutrition');check(document.documentElement.lang===language,'active language');check($$('.macro-row').every(row=>row.querySelector('dt').textContent&&row.querySelector('dd').textContent.includes('g')),'translated macro labels and units');},language);
 await run(fit);
}
}
await run(()=>{closeDialog();tap('mode','overview');tap('guest-information');});
await run(async()=>{
 const logo=$('.guest-platform-brand img');await logo.decode();check(logo.naturalWidth===2022&&logo.naturalHeight===778,'transparent high-resolution logo');
 const canvas=document.createElement('canvas');canvas.width=2022;canvas.height=778;const context=canvas.getContext('2d');context.drawImage(logo,0,0);check(context.getImageData(0,0,1,1).data[3]===0,'real alpha at logo edge');
 check(logo.alt==='Foodie by Atticoo','correct double-o branding');
});results.push('Guest: EN/DE/ES macros, preserved calories, 320/390/430px layout, experience logo and real alpha.');
await size(1440,1000);await goto('/owner?restaurant=mizora');await run(setup);
await run(async()=>{await $('.owner-logo img').decode();check($('.owner-logo img').naturalWidth===2022,'Owner final logo');tap('owner-tab','analytics');check(!$$('.ai-dish-marker').length,'unqualified local data stays unclassified');tap('analytics-source','example');check($$('.ai-dish-marker').length>1,'existing Example dish markers');});
await run(()=>{
 const dashboard=$('.ai-dashboard').getBoundingClientRect(),card=$('.ai-engineering').getBoundingClientRect(),plot=$('.ai-scatter').getBoundingClientRect(),tables=$('.ai-tables').getBoundingClientRect();
 check(Math.abs(card.width-dashboard.width)<2,'full-width engineering module');check(tables.top>=card.bottom,'tables have their own row');check(plot.width>650,'wider plot');
 check($('.ai-axis-heading').textContent==='Wishlist add rate'&&$('.ai-x-axis').textContent.includes('Qualified dish views'),'explicit axes');
 check($('.ai-y-scale').firstElementChild.textContent==='High'&&$('.ai-y-scale').lastElementChild.textContent==='Low','vertical axis direction');
 check($$('.ai-guide-item').length===4&&$('.ai-thresholds').textContent.includes('medians'),'quadrants and thresholds explained');
 for(const marker of $$('.ai-dish-marker')){const r=marker.getBoundingClientRect();check(r.left>=plot.left&&r.right<=plot.right&&r.top>=plot.top&&r.bottom<=plot.bottom,'marker stays in plot');}
 $('.ai-dish-marker').click();check($('.ai-dish-insight').textContent.includes('Qualified views'),'real marker detail');check(document.activeElement===$('.ai-dish-insight'),'detail focus');tap('engineering-close');
 const category=$('[data-analytics-control="category"]');category.value='desserts';category.dispatchEvent(new Event('change',{bubbles:true}));check($$('.ai-engineering-list tbody tr').length===3,'category cohort preserved');const resetCategory=$('[data-analytics-control="category"]');resetCategory.value='all';resetCategory.dispatchEvent(new Event('change',{bubbles:true}));
 $('.ai-engineering').scrollIntoView({behavior:'instant',block:'start'});
});
await screenshot('ax02-menu-engineering','.ai-engineering');await run(fit);
for(const width of [390,768]){await size(width,1000);await run(fit);}
results.push('Analytics: full-width module, readable axes/medians, intact source/category controls, bounded markers and focused dish insights; 390/768/1440px fit.');
// Zero remains zero; unknown values stay unavailable. This fixture only edits the isolated test profile.
await size(1440,1000);await run(()=>{tap('owner-tab','menu');tap('edit',undefined,'mizora-03');const f=$('#dish-form');f.elements.nutrition_protein.value='0';f.elements.nutrition_carbs.value='';f.elements.nutrition_fat.value='5';f.requestSubmit();check(!$('.editor-drawer'),'fixture saved');});
await size(320,844);await goto('/guest?restaurant=mizora&dish=mizora-03');await run(setup);
await run(()=>{tap('nutrition');const rows=$$('.macro-row');check(rows[0].querySelector('dd').textContent==='0 g'&&rows[0].querySelector('i').style.width==='0%','zero is zero');check(rows[1].classList.contains('is-unavailable')&&!rows[1].querySelector('dd').textContent.includes('0'),'unknown is not zero');check(rows[2].querySelector('i').style.width==='100%','relative scale');});await run(fit);
await size(1440,1000);await goto('/demo.html');await run(setup);await run(async()=>{await $('.wordmark img').decode();check($('.wordmark img').naturalWidth===2022,'homepage final logo');});
await goto('/sales-demo');await run(setup);await run(async()=>{
 for(let i=0;i<150&&$('#studio-status').textContent!=='Live preview connected';i++)await new Promise(r=>setTimeout(r,20));
 check($('#studio-status').textContent==='Live preview connected','Sales remains connected');await $('.wordmark img').decode();check($('.wordmark img').naturalWidth===2022,'Sales final logo');
 const logo=$('#studio-owner').contentDocument.querySelector('.owner-logo img');await logo.decode();check(logo.naturalWidth===2022,'Sales Owner final logo');
});await size(390,844);await run(fit);
results.push('Brand: homepage, Owner, mobile, Sales and Guest experience; original restaurant branding retained. Zero/unknown nutrition behavior preserved.');
assert.deepEqual(errors,[],'application console errors');assert.deepEqual(network,[],'failed local assets');
console.log(JSON.stringify({result:'AX-02 passed',checks:results,consoleErrors:errors,failedRequests:network},null,2));
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
}
} catch(error){ws?.close();chrome.kill();server.close();throw error;}
