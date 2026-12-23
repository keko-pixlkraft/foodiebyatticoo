import {SalesSession,exposeSalesSession} from './sales-session.js';

const gated=document.body.hasAttribute('data-sales-gate');
const signIn='/sign-in.html?return=%2Fsales-demo';
async function authorize(initial=false){
  const response=await fetch(initial?'/local/sales-demo':'/local/sales-access',{cache:'no-store'});
  if(response.status===401||response.status===403){
    location.replace(signIn);
    return false;
  }
  if(!response.ok)throw Error('Presentation unavailable');
  if(initial){
    const {html}=await response.json();
    document.body.className='sales-studio';
    document.body.dataset.studioView='owner';
    document.body.innerHTML=html;
  }
  return true;
}
if(gated){
  try{
    if(await authorize(true))startPresentation();
  }catch{
    document.body.textContent='Unable to open the presentation. Please reload to try again.';
  }
}else startPresentation();

function startPresentation(){
const owner=document.querySelector<HTMLIFrameElement>('#studio-owner')!;
const guest=document.querySelector<HTMLIFrameElement>('#studio-guest')!;
const status=document.querySelector<HTMLOutputElement>('#studio-status')!;
const previewStage=document.querySelector<HTMLElement>('.studio-preview-stage')!;
const device=document.querySelector<HTMLElement>('.sales-device')!;
const workspace=document.querySelector<HTMLElement>('.studio-workspace')!;
const previewPanel=document.querySelector<HTMLElement>('.studio-guest-panel')!;
const fullBleed=matchMedia('(max-width:700px)');
// Keep native mobile typography on small previews; enlarge the entire mobile viewport on larger screens.
const previewSizing=new ResizeObserver(entries=>{
  const {width,height}=entries[0].contentRect;
  if(width<=0||height<=0)return;
  const bezel=fullBleed.matches?0:8;
  if(innerWidth>=1280){
    // Return height-limited whitespace to the Owner without reducing the phone.
    const stageStyle=getComputedStyle(previewStage),panelStyle=getComputedStyle(previewPanel),gridStyle=getComputedStyle(workspace);
    const horizontalPadding=parseFloat(stageStyle.paddingLeft)+parseFloat(stageStyle.paddingRight);
    const panelBorders=parseFloat(panelStyle.borderLeftWidth)+parseFloat(panelStyle.borderRightWidth);
    const available=workspace.clientWidth-parseFloat(gridStyle.paddingLeft)-parseFloat(gridStyle.paddingRight);
    const defaultWidth=Math.min(480,Math.max(380,available*.28));
    const fittedWidth=Math.ceil(Math.max(1,height-2*bezel)*390/844+2*bezel+horizontalPadding+panelBorders);
    const desired=Math.min(defaultWidth,fittedWidth);
    if(Math.abs(parseFloat(workspace.style.getPropertyValue('--studio-preview-width'))-desired)>.5||!workspace.style.getPropertyValue('--studio-preview-width'))workspace.style.setProperty('--studio-preview-width',desired+'px');
  }else workspace.style.removeProperty('--studio-preview-width');
  const screenHeight=fullBleed.matches?height:Math.max(1,Math.min(height-2*bezel,(width-2*bezel)*844/390));
  const screenWidth=fullBleed.matches?width:screenHeight*390/844;
  const viewportWidth=fullBleed.matches?screenWidth:Math.min(390,screenWidth);
  const scale=screenWidth/viewportWidth;
  device.style.width=screenWidth+'px';device.style.height=screenHeight+'px';
  guest.style.width=viewportWidth+'px';guest.style.height=screenHeight/scale+'px';guest.style.transform=`scale(${scale})`;
});
previewSizing.observe(previewStage);
let popup:Window|null=null;
const session=new SalesSession(crypto.randomUUID(),()=>openGuest());
exposeSalesSession(window,session);

function frameUrl(surface:'owner'|'guest') {
  const url=new URL(surface,location.href);
  url.search=new URLSearchParams({restaurant:'mizora',embed:surface,table:'07',salesSession:session.id}).toString();
  return url.href;
}
function openGuest() {
  popup=window.open(frameUrl('guest'),'foodie-sales-popup-'+session.id);
  if(popup)popup.focus();else status.textContent='Allow pop-ups to open the separate guest preview.';
}
owner.name='foodie-sales-owner-'+session.id;
guest.name='foodie-sales-guest-'+session.id;
owner.src=frameUrl('owner');guest.src=frameUrl('guest');
const ready=new Set<string>();
const readiness=new Map<HTMLIFrameElement,MutationObserver>();
for(const frame of [owner,guest])frame.addEventListener('load',()=>{
  readiness.get(frame)?.disconnect();ready.delete(frame.id);
  const doc=frame.contentDocument;
  const inspect=()=>{
    if(doc!==frame.contentDocument){readiness.get(frame)?.disconnect();return;}
    if(doc?.querySelector('.owner-main,.phone-screen')){
      ready.add(frame.id);readiness.get(frame)?.disconnect();
      status.textContent=ready.size===2?'Live preview connected':'Preparing your presentation…';
    }else if(doc?.querySelector('.sales-unavailable')){
      readiness.get(frame)?.disconnect();status.textContent='The preview could not be opened. Reset Demo to try again.';
    }
  };
  const observer=new MutationObserver(inspect);readiness.set(frame,observer);
  if(doc?.body)observer.observe(doc.body,{childList:true,subtree:true});
  inspect();
});
document.querySelector('#studio-reset')!.addEventListener('click',()=>{
  ready.clear();status.textContent='Restoring the original menu…';session.reset();
});
document.querySelector('#studio-open')!.addEventListener('click',openGuest);
const fullscreen=document.querySelector<HTMLButtonElement>('#studio-fullscreen')!;
if(!document.documentElement.requestFullscreen)fullscreen.hidden=true;
fullscreen.addEventListener('click',async()=>{
  try {if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{status.textContent='Fullscreen is unavailable in this browser.';}
});
document.addEventListener('fullscreenchange',()=>{fullscreen.textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen';});
const tabs=[...document.querySelectorAll<HTMLButtonElement>('button[data-studio-view]')];
const narrow=matchMedia('(max-width:1279px)');
function selectView(view:string) {
  document.body.dataset.studioView=view;
  for(const tab of tabs){
    const selected=tab.dataset.studioView===view;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
    const panel=document.getElementById(tab.getAttribute('aria-controls')!)!;
    panel.hidden=narrow.matches&&!selected;
    panel.setAttribute('role',narrow.matches?'tabpanel':'region');
    panel.setAttribute('aria-labelledby',narrow.matches?tab.id:panel.querySelector('h2')!.id);
  }
}
selectView('owner');
narrow.addEventListener('change',()=>selectView(document.body.dataset.studioView||'owner'));
for(const tab of tabs){
  tab.addEventListener('click',()=>selectView(tab.dataset.studioView!));
  tab.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();const index=event.key==='Home'?0:event.key==='End'?tabs.length-1:(tabs.indexOf(tab)+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    selectView(tabs[index].dataset.studioView!);tabs[index].focus();
  });
}
let checking=false;
async function confirmAccess(){
  if(checking||document.hidden)return;
  checking=true;
  try{
    if(!await authorize())session.destroy();
  }catch{
    status.textContent='Connection interrupted. Checking access again shortly.';
  }finally{checking=false;}
}
const timer=gated?window.setInterval(confirmAccess,60000):undefined;
if(gated){
  document.addEventListener('visibilitychange',confirmAccess);
  const logout=document.querySelector<HTMLButtonElement>('#studio-signout')!;
  logout.hidden=false;
  logout.onclick=async()=>{
    logout.disabled=true;
    try{
      const response=await fetch('/local/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!response.ok)throw Error('Sign out failed');
      session.destroy();popup?.close();location.replace(signIn);
    }catch{logout.disabled=false;status.textContent='Unable to sign out. Please try again.';}
  };
}
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
window.addEventListener('pagehide',()=>{
  clearInterval(timer);document.removeEventListener('visibilitychange',confirmAccess);
  previewSizing.disconnect();for(const observer of readiness.values())observer.disconnect();session.destroy();
},{once:true});
}
