
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createPreviewServer } from './dev.mjs';

const built=process.argv.includes('--built');
const server=createPreviewServer({built}).listen(0,'127.0.0.1');
await once(server,'listening');
const base=process.env.FOODIE_BASE_URL||'http://127.0.0.1:'+server.address().port;
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
'--headless=new','--no-first-run','--disable-popup-blocking','--remote-debugging-port=0',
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
await send('Page.navigate',{url:base+((process.env.FOODIE_BASE_URL||built)&&path.startsWith('/?')?'/app.html'+path.slice(1):path)});
for(let i=0;i<80;i++){if(await run(()=>!!document.querySelector('.phone-screen,.owner-main')))return;await new Promise(r=>setTimeout(r,100));}throw Error('App boot timeout '+errors);
};
const size=async(w,h=900)=>send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<500});
const screenshot=async(name,anchor=null)=>{
await run(async selector=>{await Promise.all([...document.images].filter(i=>i.getClientRects().length).map(i=>{i.loading='eager';return i.decode();}));if(selector)document.querySelector(selector).scrollIntoView({behavior:'instant'});else window.scrollTo(0,0);await document.fonts.ready;await Promise.all(document.getAnimations().map(animation=>animation.finished.catch(()=>{})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},anchor);
await new Promise(resolve=>setTimeout(resolve,200));
const r=await send('Page.captureScreenshot',{format:'png'});
await writeFile(join(process.env.FOODIE_SCREENSHOTS||process.env.TEMP,'mizora-'+name+'.png'),Buffer.from(r.data,'base64'));
};
const setup=()=>{
window.$=s=>document.querySelector(s);
window.$$=s=>[...document.querySelectorAll(s)];
window.check=(ok,msg)=>{if(!ok)throw Error(msg);};
window.waitFor=async(predicate,message)=>{for(let i=0;i<60;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,15));}throw Error(message);};
window.tap=(a,v,id)=>{const s='[data-act="'+a+'"]'+(v===undefined?'':'[data-value="'+v+'"]')+(id===undefined?'':'[data-id="'+id+'"]');const el=$$(s).find(e=>e.getClientRects().length);check(el,s);el.click();};
window.closeDialog=()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
};

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const results=[];
if(!process.argv.includes('--visual-only')){
await size(390,844);await goto('/?restaurant=mizora&embed=guest&table=7');await run(setup);
await run(()=>{
 window.events=()=>Object.keys(localStorage).filter(key=>key.startsWith('foodie:analytics:v1:mizora:event:')).map(key=>JSON.parse(localStorage.getItem(key)));
 check(events().filter(e=>e.event_type==='menu_open').length===1,'initial menu open');
 check(events().every(e=>e.restaurant_id==='mizora'&&e.table_id==='7'&&e.table_visit_id),'guest attribution');
 window.initialSession=events().find(e=>e.event_type==='menu_open').guest_session_id;
});
await pause(1200);
await run(async()=>{
 check(events().some(e=>e.event_type==='dish_impression'),'Overview qualified impressions');
 const cards=$$('[data-impression-dish]');window.target=cards.at(-1).dataset.impressionDish;
 cards.at(-1).scrollIntoView();tap('open',undefined,target);tap('nutrition');
});
await pause(1100);
await run(()=>check(!events().some(e=>e.event_type==='dish_impression'&&e.dish_id===target),'overlay cancels pending dwell'));
await run(()=>closeDialog());await pause(1200);
await run(async()=>{
 check(events().filter(e=>e.event_type==='dish_impression'&&e.dish_id===target).length===1,'Explore continuous dwell qualifies');
 tap('nutrition');closeDialog();
 tap('wishlist-toggle',undefined,target);await waitFor(()=>events().some(e=>e.event_type==='wishlist_add'),'first wishlist addition');
 tap('wishlist');tap('wishlist-increase',undefined,target);await waitFor(()=>events().some(e=>e.event_type==='wishlist_increase'),'quantity increase');
 tap('wishlist-decrease',undefined,target);await waitFor(()=>events().some(e=>e.event_type==='wishlist_decrease'),'quantity decrease');
 tap('wishlist-remove',undefined,target);await waitFor(()=>events().some(e=>e.event_type==='wishlist_remove'),'wishlist removal');
 const changes=events().filter(e=>e.event_type.startsWith('wishlist_'));
 check(changes.length===4,'one event per committed action');
 check(changes.find(e=>e.event_type==='wishlist_increase').metadata.quantity_after===2,'correct transition');
 closeDialog();tap('language');tap('set-language','de');
 check(events().some(e=>e.event_type==='language_selected'&&e.metadata.language==='de'),'language choice recorded');
 window.priorIds=events().map(e=>e.event_id);
});
results.push('Guest: continuous impressions, overlay interruption, menu/interaction/language events and all four wishlist quantity transitions.');
await goto('/?restaurant=mizora&embed=guest&table=7');await run(setup);await pause(1100);
await run(()=>{
 window.events=()=>Object.keys(localStorage).filter(key=>key.startsWith('foodie:analytics:v1:mizora:event:')).map(key=>JSON.parse(localStorage.getItem(key)));
 const opens=events().filter(e=>e.event_type==='menu_open');
 check(opens.length===2&&new Set(opens.map(e=>e.guest_session_id)).size===1,'reload keeps guest session and adds menu open');
 check(new Set(events().filter(e=>e.event_type==='dish_impression').map(e=>e.guest_session_id+e.dish_id)).size===events().filter(e=>e.event_type==='dish_impression').length,'session/dish impression deduplication');
});
await goto('/?restaurant=mizora&embed=guest&table=8');await run(setup);
await run(async()=>{
 window.events=()=>Object.keys(localStorage).filter(key=>key.startsWith('foodie:analytics:v1:mizora:event:')).map(key=>JSON.parse(localStorage.getItem(key)));
 const open=events().find(e=>e.event_type==='menu_open'&&e.table_id==='8');
 check(open.table_id==='8','new table attribution');
 check(open.guest_session_id!==events().find(e=>e.table_id==='7').guest_session_id,'table session isolation');
 const key='foodie:attico:mizora:demo:v1:table-visits:v1',state=JSON.parse(localStorage.getItem(key));
 window.expiredVisit=state.visits[8].id;state.visits[8].lastActivityAt=Date.now()-31*60_000;state.visits[8].items={'mizora-03':2};localStorage.setItem(key,JSON.stringify(state));
 window.historyCount=events().length;
});
await goto('/?restaurant=mizora&embed=guest&table=8');await run(setup);
await run(()=>{
 const key='foodie:attico:mizora:demo:v1:table-visits:v1',visit=JSON.parse(localStorage.getItem(key)).visits[8];
 const events=Object.keys(localStorage).filter(key=>key.startsWith('foodie:analytics:v1:mizora:event:')).map(key=>JSON.parse(localStorage.getItem(key)));
 check(events.some(e=>e.table_visit_id!==visit.id&&e.table_id==='8'),'expired visit history preserved');
 check(Object.keys(visit.items).length===0,'new visit selection is empty');
});
results.push('Persistence: reload deduplication, table attribution and expiration retain historical events.');
await goto('/?restaurant=aurel-house&embed=guest');await run(setup);
await run(()=>check($('[data-act="cart"]'),'Aurel reference cart remains separate'));
}
await size(1448,1086);await goto('/?restaurant=mizora&embed=owner');await run(setup);
await run(()=>tap('owner-tab','analytics'));
await screenshot('analytics-local-after');
await run(()=>{
 check($('.ai-dashboard').dataset.analyticsSource==='local','Local default');
 check($('.ai-kpis').textContent.includes('Wishlist additions'),'new KPI semantics');
 check($('.ai-scatter-empty')&&$('.ai-engineering-list[open]'),'insufficient data and accessible list');
 const db=JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1'));
 check(typeof db?.events?.views==='number'||db===null,'legacy workspace format preserved');
 window.localCount=Object.keys(localStorage).filter(k=>k.startsWith('foodie:analytics:')).length;
 tap('analytics-source','example');
 check($('.ai-dashboard').dataset.analyticsSource==='example','global Example source');
 check($$('.ai-dish-marker').length>1,'real dish markers');
 check($('.ai-kpis article:last-child').textContent.includes('—'),'current value not fabricated in Example');
 check($('.ai-feedback').textContent.includes('No private feedback'),'no fictional private responses');
 check(Object.keys(localStorage).filter(k=>k.startsWith('foodie:analytics:')).length===localCount,'Example does not persist');
});
await screenshot('analytics-example-after');
await run(()=>window.scrollTo(0,0));
const layout=await send('Page.getLayoutMetrics');
const full=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:1448,height:layout.cssContentSize.height,scale:1}});
await writeFile(join(process.env.FOODIE_SCREENSHOTS||process.env.TEMP,'mizora-analytics-overview-full.png'),Buffer.from(full.data,'base64'));
console.log(await run(()=>Object.fromEntries(['.owner-page-head','.ai-kpis','.ai-feedback','.ai-top-grid','.ai-engineering'].map(s=>{const r=$(s).getBoundingClientRect();return [s,{y:Math.round(r.y),height:Math.round(r.height)}]}))));
await run(()=>{
 window.select=(key,value)=>{const el=$('[data-analytics-control="'+key+'"]');el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));};
 const initial=$$('.ai-dish-marker').length;select('category','desserts');check($$('.ai-engineering-list tbody tr').length===3,'category filters cohort');
 select('days','7');check($('.ai-toolbar').textContent.includes('Last 7 days'),'period selector');
 select('sort','addRate');check($('.ai-sort select').value==='addRate','popular sort');
 select('days','30');select('category','all');
 $('.ai-dish-marker').click();check($('.ai-dish-insight')?.textContent.includes('Qualified views'),'marker detail opens');
 check(document.activeElement===$('.ai-dish-insight'),'detail receives keyboard focus');
});
await screenshot('analytics-dish-insight','.ai-engineering');
await run(()=>tap('engineering-close'));
results.push('Analytics: Local/Example isolation, source-correct values, category/date/sort controls and accessible marker details.');
for(const width of [320,390,430,768,1440]){
 await size(width,width<500?844:1086);
 await run(()=>{
  check(document.documentElement.scrollWidth<=innerWidth+1,'page width overflow');
  for(const el of $$('.ai-dashboard .panel')){const r=el.getBoundingClientRect();check(r.left>=-1&&r.right<=innerWidth+1,'panel outside viewport');}
  check($$('.ai-dish-marker').every(el=>el.getBoundingClientRect().width>=29),'readable markers');
 });
 if(width===390){await screenshot('analytics-mobile-390');await screenshot('analytics-engineering-mobile-390','.ai-engineering');}
}
results.push('Responsive: 320, 390, 430, 768 and 1440px; no page/card overflow.');
await run(()=>{tap('analytics-source','local');});
await run(async()=>{
 const {createGuestFeedback}=await import('./prototype.js');
 const key='foodie:attico:mizora:demo:v1:guest-feedback:v1';
 const record=createGuestFeedback(5,'service','Browser verification response.',{id:'analytics-test-feedback',restaurantId:'mizora',table:7,visitId:null,createdAt:new Date().toISOString()});
 localStorage.setItem(key,JSON.stringify([record]));
 tap('owner-tab','settings');tap('owner-tab','analytics');
 check($('.ai-feedback').textContent.includes('5.0'),'feedback summary');
 const status=$('[data-feedback-status]');status.value='review';status.dispatchEvent(new Event('change',{bubbles:true}));
 check(JSON.parse(localStorage.getItem(key))[0].status==='review','feedback status persists');
 tap('analytics-source','example');check($('.ai-feedback').textContent.includes('Browser verification response.'),'private feedback stays real with Example');
 const entry=JSON.parse(localStorage.getItem(key))[0];check(entry.message==='Browser verification response.','feedback preserved');
});
results.push('Feedback: known rating summary, preserved private record, status edit and Local-only source.');
await size(1448,1086);await screenshot('analytics-feedback-after');
assert.deepEqual(errors,[],'console exceptions');assert.deepEqual(network,[],'failed local requests');
console.log(JSON.stringify({results,consoleErrors:errors,failedRequests:network},null,2));
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
} catch(error){ws?.close();chrome.kill();server.close();throw error;}
