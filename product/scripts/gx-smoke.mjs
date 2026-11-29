
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createPreviewServer } from './dev.mjs';

const server=createPreviewServer().listen(0,'127.0.0.1');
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
await send('Page.navigate',{url:base+(process.env.FOODIE_BASE_URL&&path.startsWith('/?')?'/app.html'+path.slice(1):path)});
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
const guest = '/?restaurant=mizora&embed=guest&table=';
const owner = '/?restaurant=mizora&embed=owner';
const shot = async name => {if(process.env.FOODIE_SCREENSHOTS)await screenshot('gx-'+name);};
if(process.argv.includes('--warm-settings')){
 for(const width of [320,390,768,1197,1440]){
  await size(width,width===1440?1290:844);await goto(owner);await run(setup);
  await run(()=>{
   tap('owner-tab','settings');
   const parse=color=>color.match(/[\d.]+/g).map(Number);
   const luma=rgb=>rgb.slice(0,3).reduce((sum,value,i)=>{
    const channel=value/255,linear=channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4;
    return sum+linear*[0.2126,0.7152,0.0722][i];
   },0);
   const background=node=>{
    const fill=parse(getComputedStyle(node).backgroundColor),alpha=fill[3]??1;
    if(alpha===1||!node.parentElement)return fill;
    return background(node.parentElement).map((channel,i)=>fill[i]*alpha+channel*(1-alpha));
   };
   const contrast=(node,color=getComputedStyle(node).color)=>{
    const text=luma(parse(color)),surface=luma(background(node));
    return (Math.max(text,surface)+0.05)/(Math.min(text,surface)+0.05);
   };
   const text=$$('.settings-layout :is(h2,p,small,dt,dd,label,.data-tag,.primary-btn,.secondary-btn,.settings-action-row b,.translation-entry b,.language-summary span)');
   for(const node of text)check(contrast(node)>=4.5,'low contrast in Settings: '+node.textContent.trim());
   for(const input of $$('#profile-form input[type=url]'))check(contrast(input,getComputedStyle(input,'::placeholder').color)>=4.5,'URL placeholder contrast');
   for(const mark of $$('.settings-layout .ic'))check(contrast(mark)>=3,'Settings icon contrast');
   check(document.documentElement.scrollWidth<=innerWidth&&$$('.settings-layout .panel').every(panel=>panel.scrollWidth<=panel.clientWidth+1),'Settings stay within the viewport');
   check($$('.settings-action-row').every(row=>row.scrollWidth<=row.clientWidth+1),'workspace controls fit');
  });
  if(process.env.FOODIE_SCREENSHOTS&&[390,1440].includes(width))await screenshot(`warm-settings-${width}`,width===390?'.data-settings':null);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('Settings passed: text, placeholder and icon contrast, and responsive containment at five widths.');
}else if(process.argv.includes('--warm-guest')){
 for(const width of [320,390,430,768,1440]){
  await size(width,width===1440?960:844);await goto(guest+7);await run(setup);
  await run(async()=>{
   const overviewTile=$('.quick-tab:not(.is-active)');
   window.warmCategory=getComputedStyle(overviewTile).backgroundColor;
   window.warmDock=()=>['.mizora-dock','.mizora-dock button.is-active','.mizora-dock button:not(.is-active)'].map(selector=>{
    const {backgroundColor,borderColor,color}=getComputedStyle($(selector));
    return [backgroundColor,borderColor,color];
   });
   window.overviewDock=JSON.stringify(warmDock());
   tap('guest-information');
   window.warmSheet=getComputedStyle($('.restaurant-information-sheet')).backgroundImage;
   closeDialog();tap('filters');
   const panel=$('.icon-filter-sheet'),scroll=$('.filter-scroll');
   window.warmAction=getComputedStyle($('.filter-sheet-actions .primary-btn')).backgroundColor;
   check(getComputedStyle(panel).backgroundImage===warmSheet,'Filters share the Your Experience surface');
   check(getComputedStyle($('.icon-filter-sheet h2')).fontWeight==='700','Filters heading uses Georgia Bold');
   check(getComputedStyle($('.allergen-icon-grid')).gridTemplateColumns.split(' ').length===5,'allergen tiles retain five columns');
   check(scroll.scrollWidth<=scroll.clientWidth+1,'filter sheet fits the viewport');
   check($$('.icon-filter > span').every(label=>label.scrollWidth<=label.clientWidth+1),'filter tile labels fit');
   await Promise.all(panel.getAnimations().map(animation=>animation.finished));
   const price=$('.budget-options [data-value="40"]'),card=$('[data-act=open]:not(:disabled)');
   scroll.scrollTop=110;
   price.focus({preventScroll:true});
   const top=panel.getBoundingClientRect().top,scrollTop=scroll.scrollTop;
   tap('set-price','40');
   check(price.getAttribute('aria-pressed')==='true'&&$('[data-act=apply-filters] span').textContent==='11','price selection and count update immediately');
   check(panel===$('.icon-filter-sheet')&&card===$('[data-act=open]:not(:disabled)'),'filter and menu stay mounted during selection');
   check(panel.getBoundingClientRect().top===top&&scroll.scrollTop===scrollTop&&document.activeElement===price,'filter position, scroll and focus stay stable');
   scroll.scrollTop=0;
  });
  if(width===390)await shot('warm-filters-390');
  await run(async()=>{
   tap('apply-filters');check($('[data-act=open]:disabled'),'budget changes Overview results');
   tap('clear-filters');tap('category','salads');
   const salads=$('.quick-tab[data-value="salads"]');
   check(salads.getAttribute('aria-pressed')==='true','Overview selection is announced');
   window.selectedCategoryColor=getComputedStyle(salads).backgroundColor;
   check(selectedCategoryColor==='rgb(149, 81, 52)','selected category uses copper');
   tap('clear-filters');tap('open',undefined,'mizora-03');
   check(getComputedStyle($('.quick-tab:not(.is-active)')).backgroundColor===warmCategory,'Explore and Overview category tiles match');
   check(JSON.stringify(warmDock())===overviewDock,'Explore and Overview use the same dock palette');
   check(getComputedStyle($('.nutrition-peek')).backgroundColor===warmAction,'energy uses the shared warm action surface');
   const categories=$('.quick-tabs');check(categories.scrollWidth>categories.clientWidth,'category strip still scrolls');
   tap('category','tapas');
   const tapas=$('.quick-tab[data-value="tapas"]');
   check(tapas.getAttribute('aria-pressed')==='true'&&getComputedStyle(tapas).backgroundColor===selectedCategoryColor,'Explore uses the same active category color');
   await $('.hero-image').decode();
   tap('nutrition');
   const nutrition=$('.nutrition-card');
   check(getComputedStyle(nutrition).backgroundImage===warmSheet,'Nutrition shares the warm dialog surface');
   check($$('.nutrition-values dd').length===3&&$('.nutrition-source').textContent==='Estimate','macros and estimate are preserved');
  });
  if(width===390)await shot('warm-nutrition-390');
  await run(()=>{closeDialog();tap('menu-return');tap('clear-filters');tap('open',undefined,'mizora-03');});
  if(width===390)await shot('warm-explore-390');
  await run(async()=>{
   tap('wishlist-toggle',undefined,'mizora-03');
   await waitFor(()=>$('.dock-badge')?.textContent==='1','wishlist badge updates');
   tap('wishlist');await waitFor(()=>$('.wishlist-sheet'),'wishlist opens from Explore');
   check(getComputedStyle($('.wishlist-sheet')).backgroundImage===warmSheet,'Wishlist shares the Your Experience surface');
   const scroll=$('.gx-wishlist-scroll');check(scroll.scrollWidth<=scroll.clientWidth+1,'wishlist fits the viewport');
   tap('wishlist-increase',undefined,'mizora-03');await waitFor(()=>$('.gx-wishlist-totals')?.textContent.includes('$64'),'quantity and total increase');
   tap('wishlist-decrease',undefined,'mizora-03');await waitFor(()=>$('.gx-wishlist-totals')?.textContent.includes('$32'),'quantity and total decrease');
  });
  if(width===390)await shot('warm-wishlist-390');
  await run(async()=>{
   tap('wishlist-remove',undefined,'mizora-03');await waitFor(()=>$('.gx-wishlist-empty'),'removal reaches the empty state');
  });
 }
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('Warm guest controls passed at five widths: shared dialog surfaces, responsive tiles, price filtering, Explore category rail and wishlist controls.');
}else if(process.argv.includes('--refresh-visuals')){
 for(const width of [320,390,430,768,1440]){
  const capture=[390,1440].includes(width);
  await size(width,width===1440?1000:844);await goto(guest+7);await run(setup);
  await run(async desktop=>{
   const name=desktop?'desktop.webp':'mobile.webp',screen=$('.phone-screen');
   check(getComputedStyle(screen).backgroundImage.includes(name),'responsive Overview artwork');
   const art=new Image();art.src='/assets/background-refresh/'+name;await art.decode();
   check(document.documentElement.scrollWidth<=innerWidth&&$('#overview-scroll').scrollWidth<=$('#overview-scroll').clientWidth+1,'Overview fits');
   tap('filters');tap('set-price','40');tap('apply-filters');
   check($('[data-act=open]:not(:disabled)')&&$('[data-act=open]:disabled'),'price filter still separates matches');
   tap('clear-filters');
  },width>=761);
  if(capture)await shot(`after-overview-${width}`);
  await run(()=>{
   tap('guest-information');
   const sheet=$('.restaurant-information-sheet'),title=getComputedStyle($('#gx-title'));
   check(document.body.dataset.background==='warm'&&getComputedStyle(sheet).backgroundImage.includes('linear-gradient'),'warm guest sheet is the local default');
   check(title.fontFamily.startsWith('Georgia')&&title.fontWeight==='700','Georgia Bold appears without URL parameters');
   check($$('.gx-link').length===5&&$('.restaurant-information-scroll').scrollWidth<=$('.restaurant-information-scroll').clientWidth+1,'all social actions fit');
   $('.gx-stars input[value="4"]').click();
   tap('feedback-category','food');
   check($('.gx-stars input:checked')?.value==='4'&&$('[data-act=feedback-category][data-value=food]').getAttribute('aria-pressed')==='true','feedback tiles react');
  });
  if(width===390)await shot('warm-experience-390');
  await goto(owner);await run(setup);
  await run(desktop=>{
   check(getComputedStyle($('.owner-main')).backgroundImage.includes(desktop?'desktop.webp':'mobile.webp'),'responsive Owner background');
   check(document.documentElement.scrollWidth<=innerWidth,'Owner fits');
   const title=getComputedStyle($('.owner-page-head h1')),row=getComputedStyle($('.owner-menu-table td'));
   check(title.fontFamily.startsWith('Georgia')&&title.fontWeight==='700','Owner headings default to Georgia Bold');
   check(row.backgroundColor.startsWith('rgba(234, 208, 186,'),'Owner menu tiles use the warm palette');
  },width>=761);
  if(capture)await shot(`after-owner-${width}`);
  for(const variant of ['current','georgia-regular','georgia-bold']){
   const suffix=`&type=${variant}`;
   await goto(guest+7+'&dish=mizora-03'+suffix);await run(setup);
   await run(async variant=>{
    const title=$('.hero-title-row h1'),price=$('.hero-price'),photo=$('.hero-image');
    const style=getComputedStyle(title);
    check(style.fontFamily.startsWith('Georgia')===(variant!=='current'),'Explore heading variant');
    if(variant!=='current')check(style.fontWeight===(variant==='georgia-bold'?'700':'400'),'Explore weight');
    check(getComputedStyle(price).fontFamily.includes('Instrument Sans'),'price remains sans-serif');
    check(title.getBoundingClientRect().right<=price.getBoundingClientRect().left,'heading and price fit');
    await photo.decode();check(photo.src.includes('dish-')&&photo.naturalWidth>0,'original dish photograph');
    tap('nutrition');check($('.nutrition-card'),'Nutrition opens');closeDialog();
   },variant);
   if(capture)await shot(`type-${variant}-explore-${width}`);
   if(capture){
    await goto(owner+suffix);await run(setup);
    await run(variant=>{
     const style=getComputedStyle($('.owner-page-head h1'));
     check(style.fontFamily.startsWith('Georgia')===(variant!=='current'),'Owner heading variant');
     if(variant!=='current')check(style.fontWeight===(variant==='georgia-bold'?'700':'400'),'Owner weight');
    },variant);
    await shot(`type-${variant}-owner-${width}`);
   }
  }
 }
 await goto(guest+7+'&background=original');await run(()=>{if(!getComputedStyle(document.querySelector('.phone-screen')).backgroundImage.includes('slate-background.png'))throw Error('original backdrop option');});
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('Refresh visuals passed: Georgia Bold by default, all three heading variants, warm backgrounds and tiles, guest links, feedback controls, Explore photography, Filters and Nutrition across five widths.');
}else if(process.argv.includes('--refresh-contract')){
 await size(390,844);await goto(guest+7);await run(setup);
 await run(async()=>{
  const {tableVisitLifetime,tableVisitIsActive}=await import('/prototype.js');
  check(tableVisitLifetime===30*60_000,'wishlist idle lifetime must be 30 minutes');
  check(tableVisitIsActive({updatedAt:1},tableVisitLifetime),'legacy timestamp survives until the edge');
  check(!tableVisitIsActive({updatedAt:1},tableVisitLifetime+1),'expires at exactly 30 minutes');
  const key='foodie:attico:mizora:demo:v1:table-visits:v1';
  window.visitAt=(table=7)=>JSON.parse(localStorage.getItem(key)).visits[table];
  window.ageVisit=(age,table=7)=>{
   const state=JSON.parse(localStorage.getItem(key)),visit=state.visits[table];
   visit.updatedAt=visit.lastActivityAt=Date.now()-age;
   localStorage.setItem(key,JSON.stringify(state));return visit;
  };
  tap('wishlist-toggle',undefined,'mizora-03');await waitFor(()=>visitAt().items['mizora-03']===1,'initial quantity');
  const aged=ageVisit(tableVisitLifetime-10_000);
  window.dispatchEvent(new Event('focus'));
  tap('category','all');await waitFor(()=>visitAt().lastActivityAt>aged.lastActivityAt,'meaningful browsing updates activity');
  check(visitAt().id===aged.id&&visitAt().items['mizora-03']===1,'active browse preserves id and items');
  tap('wishlist');await waitFor(()=>$('.gx-wishlist-totals')?.textContent.includes('$32'),'active wishlist total');
  ageVisit(tableVisitLifetime+1);
  window.dispatchEvent(new Event('focus'));
  await waitFor(()=>$('.gx-wishlist-expired')&&$('.gx-wishlist-totals').textContent.includes('$0'),'focus expires wishlist kindly');
  check(visitAt().id!==aged.id,'expiry rotates visit id');
  closeDialog();tap('wishlist-toggle',undefined,'mizora-03');await waitFor(()=>visitAt().items['mizora-03']===1,'new visit accepts items');
  ageVisit(tableVisitLifetime+1);
  tap('wishlist-toggle',undefined,'mizora-03');
  await waitFor(()=>$('.floating-toast')?.textContent.includes('expired'),'an expired add reports why');
  check(Object.keys(visitAt().items).length===0,'stale add cannot cross visits');
  tap('wishlist-toggle',undefined,'mizora-03');await waitFor(()=>visitAt().items['mizora-03']===1,'fresh add');
  const beforeVisibility=ageVisit(tableVisitLifetime+1).id;
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(()=>visitAt().id!==beforeVisibility,'visible tab expires its stale visit');
  tap('wishlist-toggle',undefined,'mizora-03');await waitFor(()=>visitAt().items['mizora-03']===1,'save after visibility return');
  const beforeReset=visitAt().id;
  tap('wishlist');window.confirm=()=>true;tap('wishlist-reset');
  await waitFor(()=>visitAt().id!==beforeReset,'reset creates a fresh visit id');
  check(Object.keys(visitAt().items).length===0,'reset clears selection');
 });
 await goto(guest+8);await run(setup);
 await run(async()=>{tap('wishlist-toggle',undefined,'mizora-20');await waitFor(()=>$('.dock-badge')?.textContent==='1','separate table saves');});
 await goto('/?restaurant=aurel-house&embed=guest&table=8');await run(setup);
 await run(()=>{check($('[data-act=cart]')&&!$('[data-act=wishlist]'),'Aurel House uses its independent cart');});
 await goto(guest+7);await run(setup);
 await run(()=>{tap('wishlist');check($('.gx-wishlist-totals').textContent.includes('$0'),'other restaurant and table cannot refill reset visit');});
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('Visit safety passed: exact timeout, legacy timestamps, active browsing, focus and visibility return, stale writes, reset and table/restaurant isolation.');
}else if(process.argv.includes('--links')){
 const values={websiteUrl:'https://example.com/mizora',instagramUrl:'https://www.instagram.com/mizora_fixture/',tiktokUrl:'https://www.tiktok.com/@mizora_fixture',facebookUrl:'https://www.facebook.com/mizora_fixture',reviewUrl:'https://g.page/r/test-fixture/review'};
 await size(390,844);await goto(guest+7);await run(setup);
 await run(async()=>{
  tap('guest-information');
  check($$('.gx-links button:disabled').length===5&&!$('.gx-links a'),'all missing URLs render disabled buttons');
  check($$('.gx-links button').every(button=>button.textContent.includes('Unavailable')),'disabled state is visible');
  check($$('.gx-link-icon').every(mark=>getComputedStyle(mark).borderStyle==='none'),'social marks have no surrounding tile border');
  check($$('.gx-links img').length===4,'Instagram, TikTok, Facebook and Google all show their logos');
  await Promise.all($$('.gx-links img').map(image=>image.decode()));
 });
 await shot('links-unconfigured-390');
 await goto(owner);await run(setup);
 await run(website=>{
  tap('owner-tab','settings');const form=$('#profile-form');
  form.elements.websiteUrl.value=website;form.requestSubmit();
 },values.websiteUrl);
 await goto(guest+7);await run(setup);
 await run(website=>{
  tap('guest-information');check($$('.gx-links button:disabled').length===4&&$('.gx-links a')?.href===website,'configuring Website leaves the other actions inactive');
 },values.websiteUrl);
 await shot('links-mixed-390');
 await goto(owner);await run(setup);
 await run(values=>{
  tap('owner-tab','settings');const form=$('#profile-form');
  check(form.elements.websiteUrl.value===values.websiteUrl,'saved website survives reload');
  form.elements.tiktokUrl.value='https://tiktok.com.example.org/@mizora';form.requestSubmit();
  check(!form.elements.tiktokUrl.validity.valid,'TikTok lookalike domain is rejected');
  form.elements.tiktokUrl.dispatchEvent(new Event('input',{bubbles:true}));
  for(const [field,url] of Object.entries(values))form.elements[field].value=url;
  form.requestSubmit();
 },values);
 await goto(guest+7);await run(setup);
 for(const width of [320,390,430,768,1440]){
  await size(width,width===1440?960:844);
  await run(async urls=>{
   closeDialog();tap('guest-information');await document.fonts.ready;
   const controls=$$('.gx-links a'),rects=controls.map(link=>link.getBoundingClientRect());
   check(controls.map(link=>link.href).join('|')===urls.join('|'),'owner settings activate the five destinations after navigation');
   check(controls.every(link=>link.rel==='noopener noreferrer'&&link.target==='_blank'),'safe new-tab navigation');
   check(rects.every(rect=>rect.width>=48&&rect.height>=48&&Math.abs(rect.top-rects[0].top)<1),'equal row alignment and touch targets');
   const body=$('.gx-scroll');check(body.scrollWidth<=body.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth,'no overflow');
   check(getComputedStyle($('.gx-google-inset')).borderRadius==='50%','Google is round');
   await Promise.all($$('.gx-links img').map(image=>image.decode()));
   check(document.activeElement.classList.contains('icon-close'),'close control receives focus');
   body.scrollTop=body.scrollHeight;
   const submit=$('#gx-feedback-form [type=submit]').getBoundingClientRect();
   check(submit.top>=body.getBoundingClientRect().top-1&&submit.bottom<=body.getBoundingClientRect().bottom+1,'feedback submit remains reachable');
   body.scrollTop=0;
  },Object.values(values));
  if(width===390)await shot('links-configured-390');
 }
 await run(review=>{
  const link=()=>$('.gx-links a[href*="g.page"]')?.href;
  for(const rating of [1,5]){$(`.gx-stars input[value="${rating}"]`).click();check(link()===review,'review independent of rating');}
  $('#gx-feedback-form').requestSubmit();
  check($('.gx-confirmation')&&link()===review,'local feedback works and review stays available');
 },values.reviewUrl);
 assert.deepEqual(errors,[],'browser exceptions');assert.deepEqual(network,[],'failed asset requests');
 console.log('Restaurant links passed: missing and configured destinations, URL settings, five viewports and independent Google reviews.');
}else{
await size(390,844);await goto(guest+7);await run(setup);
await run(()=>{
 tap('guest-information');check($$('.gx-links button:disabled').length===5&&$('.guest-events-empty').textContent==='No upcoming events announced','unconfigured links stay disabled and events show the empty state');
});
await goto(owner);await run(setup);
await run(()=>{
 tap('owner-tab','analytics');check($('.gx-owner-feedback').textContent.includes('No private feedback yet'),'empty feedback analytics');
 tap('owner-tab','settings');const settings=$('#profile-form');
 settings.elements.websiteUrl.value='https://example.com/mizora';
 settings.elements.instagramUrl.value='https://www.instagram.com/mizora_fixture/';
 settings.elements.reviewUrl.value='https://g.page/r/test-fixture/review';settings.requestSubmit();
 const key='foodie:attico:mizora:demo:v1',db=JSON.parse(localStorage.getItem(key));
 db.restaurantEvents=[{id:'future',title:'Tasting evening',date:'2099-12-12',time:'19:30',description:'Seasonal menu preview',published:true},{id:'past',title:'Past event',date:'2000-01-02',published:true},{id:'draft',title:'Draft event',date:'2099-12-12',published:false}];
 db.wishlist=['mizora-03','mizora-09'];db.carts={'07':{'mizora-03':2},'08':{'mizora-20':3}};
 localStorage.setItem(key,JSON.stringify(db));
 localStorage.removeItem(key+':table-visits:v1');
});
await goto(guest+7);await run(setup);
await run(()=>{
 tap('guest-information');check($('.nutrition-card.gx-sheet h2').textContent==='Your experience','experience uses nutrition-card surface');
 check(document.activeElement.classList.contains('icon-close'),'initial dialog focus');
 const links=$$('.gx-links a');check(links.map(a=>a.href).join('|')==='https://example.com/mizora|https://www.instagram.com/mizora_fixture/|https://g.page/r/test-fixture/review','configured restaurant URLs');
 check(links.every(a=>a.target==='_blank'&&a.rel==='noopener noreferrer'),'safe links');
 check($('.guest-events').textContent.includes('Tasting evening')&&!/Past event|Draft event/.test($('.guest-events').textContent),'published upcoming events only');
 check($('#gx-feedback-form [type=submit]').disabled,'rating required');
 check(!$('.gx-categories [aria-pressed=true]'),'no default category');
});
await shot('experience');
await run(()=>{
 for(let i=1;i<=5;i++){$('.gx-stars input[value="'+i+'"]').click();check($$('.gx-stars input:checked').length===1&&$('.gx-stars input:checked').value===String(i),'single overall rating '+i);}
 tap('feedback-category','food');tap('feedback-category','service');check($$('.gx-categories [aria-pressed=true]').length===1,'single category');
 tap('feedback-category','service');check(!$('.gx-categories [aria-pressed=true]'),'optional category can clear');
 tap('feedback-category','food');
 const text=$('#gx-feedback-message');check(text.maxLength===500,'native 500 character constraint');text.value='a'.repeat(500);text.dispatchEvent(new Event('input',{bubbles:true}));check($('#gx-feedback-count').value==='500 / 500','live counter');
 text.value='a'.repeat(501);$('#gx-feedback-form').requestSubmit();check(!$('.gx-confirmation'),'submission rejects 501 characters');
 text.value='Wonderful food. Glad we could share the table.';text.dispatchEvent(new Event('input',{bubbles:true}));
});
await shot('feedback-selected');
await run(()=>{
 const form=$('#gx-feedback-form');form.requestSubmit();form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
 check($('.gx-confirmation').textContent.includes('saved in this demo browser'),'truthful confirmation');check($$('.gx-links a').length===3,'review link independent after rating');
 const records=JSON.parse(localStorage.getItem('foodie:attico:mizora:demo:v1:guest-feedback:v1'));
 check(records.length===1&&records[0].table===7&&records[0].visitId&&records[0].category==='food','single feedback with table and visit');
});
await shot('feedback-saved');
await goto(guest+7);await run(setup);
await run(()=>{
 tap('guest-information');$('.gx-stars input[value="1"]').click();$('#gx-feedback-form').requestSubmit();
 check($('.gx-confirmation')&&$('.gx-links a[href*="g.page"]'),'rating-only submission with independent Google link');
 closeDialog();check(document.activeElement.dataset.act==='guest-information','escape restores hamburger focus');
});
await size(1440,900);await goto(owner);await run(setup);
await run(()=>{
 tap('owner-tab','analytics');const panel=$('.gx-owner-feedback');
 check(panel.querySelector('.gx-owner-feedback-summary').textContent.includes('3.0 / 5'),'average 3 from 1 and 5');
 check([...panel.querySelectorAll('meter')].map(m=>m.value).join(',')==='1,0,0,0,1','correct rating distribution');
 check(panel.querySelector('.gx-owner-feedback-insights section:last-child li').textContent.trim()==='Food1','category count');
 check(panel.querySelector('.gx-owner-feedback-message').textContent.includes('Wonderful food'),'saved message');
 const select=panel.querySelector('[data-feedback-status]');
 for(const status of ['review','resolved']){select.value=status;select.dispatchEvent(new Event('change',{bubbles:true}));}
 panel.scrollIntoView({block:'start'});
});
if(process.env.FOODIE_SCREENSHOTS){
 const panel=await run(()=>{const el=$('.gx-owner-feedback'),r=el.getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1};});
 const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:panel});
 await writeFile(join(process.env.FOODIE_SCREENSHOTS,'mizora-gx-owner-feedback.png'),Buffer.from(r.data,'base64'));
}
await goto(owner);await run(setup);
await run(()=>{tap('owner-tab','analytics');check($('[data-feedback-status]').value==='resolved','status persisted');});
await size(390,844);await goto(guest+7);await run(setup);
await run(async()=>{
 const totals=()=>$('.gx-wishlist-totals').textContent;
 tap('wishlist');check($('.gx-eyebrow').textContent.includes('07')&&totals().includes('$102'),'legacy basket and personal selection merged once');closeDialog();
 tap('open',undefined,'mizora-03');tap('wishlist-toggle',undefined,'mizora-03');tap('menu-return');tap('wishlist-toggle',undefined,'mizora-20');tap('wishlist');
 await waitFor(()=>totals().includes('$153'),'Explore and Overview additions');
 tap('wishlist-increase',undefined,'mizora-20');await waitFor(()=>totals().includes('$172'),'plus adds a unit');
 tap('wishlist-decrease',undefined,'mizora-20');await waitFor(()=>totals().includes('$153'),'minus subtracts a unit');
 check(!$( '[data-act=checkout]')&&$('.gx-wishlist-footer').textContent.includes('For planning only'),'planning footer');
});
await shot('wishlist');
await run(async()=>{
 const other=window.open(location.href,'gx-second-tab');
 try{
  await waitFor(()=>other?.document.querySelector('[data-act=wishlist-toggle][data-id=mizora-20]'),'second tab ready');
  other.document.querySelector('[data-act=wishlist-toggle][data-id=mizora-20]').click();
  await waitFor(()=>$('.gx-wishlist-totals').textContent.includes('$172'),'open wishlist updates from a second tab');
  tap('wishlist-decrease',undefined,'mizora-20');
  await waitFor(()=>$('.gx-wishlist-totals').textContent.includes('$153'),'restore screenshot quantities');
 }finally{other?.close();}
 tap('wishlist-decrease',undefined,'mizora-20');await waitFor(()=>!$('[data-act=wishlist-remove][data-id=mizora-20]'),'reaching zero removes row');
 tap('wishlist-remove',undefined,'mizora-03');await waitFor(()=>!$('[data-act=wishlist-remove][data-id=mizora-03]'),'explicit removal clears line');
 window.confirm=()=>true;tap('wishlist-reset');await waitFor(()=>$('.empty-wishlist'),'new visit clears selection');
});
await shot('wishlist-empty');
await goto(guest+8);await run(setup);
await run(()=>{tap('wishlist');check($('.gx-eyebrow').textContent.includes('08')&&$('.gx-wishlist-totals').textContent.includes('$57'),'other table retains independent selection');});
await run(()=>{
 const key='foodie:attico:mizora:demo:v1:table-visits:v1',state=JSON.parse(localStorage.getItem(key));
 state.visits[8].lastActivityAt=state.visits[8].updatedAt=Date.now()-31*60_000;localStorage.setItem(key,JSON.stringify(state));
});
await goto(guest+8);await run(setup);
await run(()=>{tap('wishlist');check($('.empty-wishlist'),'expired visit does not inherit earlier guests or reimport legacy data');});
for(const width of [320,390,430,768,1440]){
 await size(width,width<=768?740:900);
 await run(async()=>{
  closeDialog();tap('guest-information');
  for(const dialog of ['.restaurant-information-sheet','.wishlist-sheet']){
   const sheet=$(dialog),body=sheet.querySelector('.gx-scroll');
   check(sheet.getBoundingClientRect().top>=0&&sheet.getBoundingClientRect().bottom<=innerHeight+1,'sheet fits viewport');
   check(body.scrollWidth<=body.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth,'no horizontal overflow');
   body.scrollTop=body.scrollHeight;check(body.scrollHeight-body.clientHeight-body.scrollTop<=1,'sheet bottom reachable');
   closeDialog();if(dialog==='.restaurant-information-sheet')tap('wishlist');
  }
  await Promise.all([...document.images].filter(i=>i.getClientRects().length).map(i=>i.decode()));
 });
}
await size(390,844);await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
const trigger=await run(()=>{const r=$('[data-act=guest-information]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[trigger]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
await run(()=>check($('.restaurant-information-sheet'),'touch opens experience'));
const first=await run(()=>{const r=$('.gx-stars input').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[first]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
await run(()=>check($('.gx-stars input:checked')?.value==='1','touch selects star'));
await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
await run(()=>check($('.gx-stars input:checked')?.value==='2','keyboard changes rating'));
assert.deepEqual(errors,[],'browser exceptions');assert.deepEqual(network,[],'failed requests');
console.log('GX-01/02/03 passed: local feedback, configured links/events, analytics and statuses, wishlist quantities/totals and legacy/visit isolation, keyboard/touch and five viewports.');
}
 } finally {
  if(ws?.readyState===WebSocket.OPEN){ws.send(JSON.stringify({id:999999,method:'Browser.close'}));await Promise.race([once(chrome,'exit'),new Promise(resolve=>setTimeout(resolve,1500))]);}
  ws?.close();if(chrome.exitCode===null)chrome.kill();server.close();
}
