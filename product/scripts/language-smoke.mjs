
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


const before=process.argv.includes('--before');
await size(390,844);await goto('/?restaurant=mizora&embed=guest&table=7');await run(setup);
await run(()=>{
 window.readEvents=()=>Object.keys(localStorage).filter(k=>k.startsWith('foodie:analytics:v1:mizora:event:')).map(k=>JSON.parse(localStorage.getItem(k)));
 window.startSession=readEvents().find(e=>e.event_type==='menu_open').guest_session_id;
 window.opens=readEvents().filter(e=>e.event_type==='menu_open').length;
});
for(const width of before?[320,390]:[320,390,430,768,1440]){
 await size(width,844);
 await run(()=>tap('language'));
 await screenshot('ax01-language-'+(before?'before-':'after-')+width);
 await run(isBefore=>{
  const buttons=$$('.language-sheet [data-act="set-language"]');
  check(buttons.length===3,'three language choices');
  check(buttons.map(b=>b.getAttribute('aria-label')).join(',')==='English,Deutsch,Español','native accessible names');
  check(buttons.every(b=>b.querySelector('img')?.naturalWidth>0),'all three supplied flag SVGs render');
  check(buttons.filter(b=>b.getAttribute('aria-pressed')==='true').length===1,'single current language');
  check(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal page overflow');
  const sheet=$('.language-sheet');check(sheet.scrollWidth<=sheet.clientWidth+1,'no sheet overflow');
  if(!isBefore){
   const luminance=rgb=>rgb.reduce((sum,v,i)=>{const c=v/255;return sum+(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)*[.2126,.7152,.0722][i];},0);
   for(const button of buttons){
    const css=getComputedStyle(button),parse=value=>value.match(/[\d.]+/g).map(Number);
    const bg=parse(css.backgroundColor),alpha=bg[3]??1;
    const surface=bg.slice(0,3).map((v,i)=>v*alpha+[213,183,158][i]*(1-alpha));
    const a=luminance(parse(css.color).slice(0,3)),b=luminance(surface);
    check((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,'text contrast on the darkest approved sheet stop');
    check(css.opacity==='1','inactive choices remain fully readable');
   }
   const rows=buttons.map(b=>b.getBoundingClientRect());check(rows.every(r=>Math.abs(r.top-rows[0].top)<1),'three equal tiles in one row');
   check(Math.max(...rows.map(r=>r.width))-Math.min(...rows.map(r=>r.width))<=1,'equal column widths');
   check(buttons.filter(b=>b.querySelector('.ic')).length===1,'only selected tile has a checkmark');
   check(getComputedStyle($('.language-sheet h2')).fontFamily.includes('Georgia'),'approved heading typography');
   check(buttons.every(b=>getComputedStyle(b).fontFamily.includes('Instrument Sans')),'existing sans-serif tile font');
   check(buttons.map(b=>b.querySelector('.language-label')?.textContent).join(',')==='English,Deutsch,Español','visible native language names');
   check(buttons.every(b=>b.getBoundingClientRect().height>=44&&b.getBoundingClientRect().width>=44),'minimum touch targets');
   check(buttons.every(b=>b.querySelector('.language-label').scrollWidth<=b.querySelector('.language-label').clientWidth+1),'labels not clipped');
  }
  closeDialog();
 },before);
}
await size(390,844);
for(const [lang,label] of [['de','Salate'],['es','Ensaladas'],['en','Salads']]){
 await run(data=>{
  tap('language');tap('set-language',data.lang);
  check($('[data-act="category"][data-value="salads"]').textContent===data.label,'category translation updates');
  check($('[data-act="language"] img').getAttribute('src').endsWith('/'+(data.lang==='en'?'gb':data.lang)+'.svg'),'header flag updates');
  tap('language');check($('.language-sheet [aria-pressed="true"]').dataset.value===data.lang,'selection survives reopening');closeDialog();
 },{lang,label});
}
await run(()=>{
 const events=readEvents();
 check(events.filter(e=>e.event_type==='language_selected').length===3,'one event for each explicit language selection');
 check(events.filter(e=>e.event_type==='menu_open').length===opens,'opening dialogs does not add menu views');
 check(events.every(e=>e.guest_session_id===startSession),'language changes keep guest session');
});

if(!before){
 const press=async(key,code,virtual,modifiers=0)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:virtual,modifiers,...(key==='Enter'?{text:String.fromCharCode(13),unmodifiedText:String.fromCharCode(13)}:{})});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:virtual,modifiers});};
 await run(()=>tap('language'));
 await press('Tab','Tab',9,8);await run(()=>check(document.activeElement.dataset.value==='es','Shift+Tab traps focus at dialog end'));
 await press('Tab','Tab',9);await run(()=>check(document.activeElement.classList.contains('icon-close'),'Tab traps focus at dialog start'));
 await press('Tab','Tab',9);await run(()=>{
  check(document.activeElement.dataset.value==='en','keyboard reaches first tile');
  const css=getComputedStyle(document.activeElement);check(css.outlineStyle==='solid'&&parseFloat(css.outlineWidth)>=2,'visible keyboard focus');
 });
 await press('Enter','Enter',13);await run(()=>check(!$('.language-sheet')&&document.activeElement.dataset.act==='language','Enter selects and restores trigger focus: '+JSON.stringify({dialog:!!$('.language-sheet'),active:document.activeElement.outerHTML.slice(0,500),events:readEvents().filter(e=>e.event_type==='language_selected').length})));
 await press('Enter','Enter',13);await press('Escape','Escape',27);
 await run(()=>check(!$('.language-sheet')&&document.activeElement.dataset.act==='language','Escape closes and restores focus'));
 await run(async()=>{
  tap('open',undefined,'mizora-03');tap('nutrition');
  const card=$('.nutrition-card'),back=$('.guest-modal-backdrop'),close=card.querySelector('.icon-close');
  window.nutritionStyle=Object.fromEntries(['backgroundImage','borderColor','borderRadius','boxShadow'].map(k=>[k,getComputedStyle(card)[k]]));
  window.nutritionOverlay={backgroundColor:getComputedStyle(back).backgroundColor,backdropFilter:getComputedStyle(back).backdropFilter};
  window.nutritionClose=getComputedStyle(close).backgroundColor;
  closeDialog();tap('language');
  const sheet=$('.language-sheet');
  for(const [key,value] of Object.entries(nutritionStyle))check(getComputedStyle(sheet)[key]===value,'shared Nutrition surface token '+key);
  for(const [key,value] of Object.entries(nutritionOverlay))check(getComputedStyle($('.guest-modal-backdrop'))[key]===value,'shared Nutrition overlay token '+key);
  check(getComputedStyle(sheet.querySelector('.icon-close')).backgroundColor===nutritionClose,'shared close control colour');
  closeDialog();tap('mode','overview');
  tap('wishlist-toggle',undefined,'mizora-03');
  await waitFor(()=>JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1:table-visits:v1')).visits[7].items['mizora-03']===1,'wishlist selection saved');
  tap('category','salads');tap('filters');tap('toggle-diet','vegan');tap('set-price','40');tap('apply-filters');
 });
 for(const lang of ['de','en','es'])await run(language=>{
  tap('language');const before=readEvents().filter(e=>e.event_type==='language_selected').length;
  tap('set-language',language);
  check(readEvents().filter(e=>e.event_type==='language_selected').length===before+1,'one explicit language event');
  check($('[data-act="category"].is-active').dataset.value==='salads','category remains selected');
  const card=$('[data-act="open"][data-id="mizora-03"]');check(card,'translated menu card retained');
  tap('filters');
  check($('[data-act="toggle-diet"][data-value="vegan"]').getAttribute('aria-pressed')==='true','dietary filter retained');
  check($('[data-act="set-price"][data-value="40"]').getAttribute('aria-pressed')==='true','price filter retained');
  closeDialog();
  const visit=JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1:table-visits:v1')).visits[7];
  check(visit.items['mizora-03']===1,'wishlist quantity retained');
 },lang);
 await run(async()=>{
  const profile=await fetch('./mizora.json').then(r=>r.json()),dish=profile.dishes.find(d=>d.id==='mizora-03');
  check($('[data-act="open"][data-id="mizora-03"]').textContent.includes(dish.translations.es.name),'existing dish translation retained');
  tap('guest-information');
  const form=$('#gx-feedback-form');form.elements.rating.value='5';form.elements.message.value='AX-01 browser verification.';form.requestSubmit();
  await waitFor(()=>$('.gx-confirmation'),'private feedback saved');
  window.feedbackBefore=localStorage.getItem('foodie:attico:mizora:demo:v1:guest-feedback:v1');
  closeDialog();tap('language');tap('set-language','de');
  check(localStorage.getItem('foodie:attico:mizora:demo:v1:guest-feedback:v1')===feedbackBefore,'language change preserves private feedback');
 });
 const snapshot=await run(()=>({sessions:[...new Set(readEvents().map(e=>e.guest_session_id))],opens:readEvents().filter(e=>e.event_type==='menu_open').length,languageEvents:readEvents().filter(e=>e.event_type==='language_selected').length}));
 await goto('/?restaurant=mizora&embed=guest&table=7');await run(setup);
 await run(prior=>{
  const events=Object.keys(localStorage).filter(k=>k.startsWith('foodie:analytics:v1:mizora:event:')).map(k=>JSON.parse(localStorage.getItem(k)));
  check(document.documentElement.lang==='de','language persists after reload');
  check($('[data-act="language"] img').getAttribute('src').endsWith('/de.svg'),'persisted compact flag');
  tap('language');check($('.language-sheet [aria-pressed="true"]').dataset.value==='de','persisted selected tile');
  check($('.language-sheet h2').textContent==='Sprache wählen','localized sheet title');closeDialog();
  check(events.filter(e=>e.event_type==='language_selected').length===prior.languageEvents,'reload/reopen does not invent a language selection');
  check(events.filter(e=>e.event_type==='menu_open').length===prior.opens+1,'reload adds one actual menu open');
  check(events.filter(e=>e.event_type==='menu_open').at(-1).metadata.language==='de'||events.some(e=>e.event_type==='menu_open'&&e.metadata.language==='de'),'menu-open language is consistent');
  check(events.every(e=>prior.sessions.includes(e.guest_session_id)),'reload retains guest session');
  check(events.some(e=>e.event_type==='wishlist_add')&&events.some(e=>e.event_type==='dish_interaction'),'existing guest recording preserved');
  check(JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1:table-visits:v1')).visits[7].items['mizora-03']===1,'wishlist survives reload');
 },snapshot);
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await run(()=>{tap('language');check(getComputedStyle($('.language-sheet [data-act="set-language"]')).transitionProperty==='none','reduced-motion preference respected');});
}
assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
console.log(before?'AX-01 preflight passed: existing EN/DE/ES switching, selected state, stable session/menu opens and before screenshots.':'AX-01 passed: five widths, contrast, keyboard, Nutrition token parity, translations, preserved filters/wishlist/feedback, reload persistence and analytics attribution.');
ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();chrome.kill();server.close();
} catch(error){ws?.close();chrome.kill();server.close();throw error;}
