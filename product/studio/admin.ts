import {sourceOf} from './sample.js';
import {venueView,type Venue} from './venue-view.js';

const cloud=document.documentElement.dataset.online==='true'?await import('./online.js'):null;
const connected=document.documentElement.dataset.connected==='true';
const view=venueView(true);
const el=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!;
const dialog=el<HTMLDialogElement>('dialog'), form=el<HTMLFormElement>('form');
const input=(name:string)=>form.elements.namedItem(name) as HTMLInputElement;
const rows=el('#rows'),search=el<HTMLInputElement>('[type=search]'),file=el<HTMLInputElement>('[type=file]');
const error=el('form [role=alert]'),submit=el<HTMLButtonElement>('form .primary-btn');
let venues:Venue[]=[],editing:Venue|undefined,logo='';
const query=new URLSearchParams(location.search);
let source=connected?'local' as const:sourceOf(query.get('source')??'example'),days=view.initialDays,generation=0;
const palettes=['Champagne','Lagoon','Olive','Slate'];
el('.swatches').innerHTML=palettes.map(p=>'<label data-palette="'+p+'"><input type="radio" name="palette" value="'+p+'">'+p+'</label>').join('');
input('zone').innerHTML=Intl.supportedValuesOf('timeZone').map(t=>'<option>'+t+'</option>').join('');
async function request(path:string,body?:object){
 if(cloud&&path.startsWith('venues?')&&!body)path+=cloud.initial();
 const response=await fetch('/local/'+path,body?{method:'POST',body:JSON.stringify(body)}:{});
 const data=await response.json();
 if(cloud&&response.status===403)location.replace('/owner?restaurant=mizora');
 else if(connected&&(response.status===401||response.status===403))cloud?cloud.signIn():location.reload();
 if(!response.ok)throw Error(data.error);
 return cloud&&Array.isArray(data)&&path.startsWith('venues?')?cloud.venues(data,Number(new URLSearchParams(path.split('?')[1]).get('days'))):data;
}
let lastQuery='';
async function refresh(){
 const seq=++generation;
 const key='days='+days+'&source='+source;
 try{
  const next=await request('venues?'+key);
  if(seq!==generation)return;
  el('#vp-status').textContent='';
  if(lastQuery!==key||JSON.stringify(next)!==JSON.stringify(venues)){
   venues=next;view.draw(venues,days,source);lastQuery=key;
  }
 }catch(e){if(seq===generation)el('#vp-status').textContent=String(e);}
}
document.querySelectorAll<HTMLButtonElement>('[data-days]').forEach(b=>b.onclick=()=>{days=Number(b.dataset.days);void refresh();});
document.querySelectorAll<HTMLButtonElement>('[data-source]').forEach(b=>b.onclick=()=>{source=sourceOf(b.dataset.source!);void refresh();});
if(!cloud)window.setInterval(()=>{if(!document.hidden&&!dialog.open&&source==='local')void refresh();},15000);
function sample(){
 const target=el('#sample');target.dataset.palette=input('palette').value;
 if(logo){const img=new Image();img.src=logo;img.alt='Logo preview';target.replaceChildren(img);}
 else target.textContent=input('name').value||'Venue name';
 el('.remove').hidden=!logo;
}
function edit(v?:Venue){
 form.reset();editing=v;logo=v?.logo||'';error.textContent='';
 input('id').readOnly=!!v;
 for(const key of ['name','type','id','tagline','zone','palette'] as const)input(key).value=v?.[key]??({type:'Restaurant',zone:'America/New_York',palette:'Champagne',name:'',id:'',tagline:''})[key];
 el('#title').textContent=v?'Venue identity':'Add venue';
 submit.textContent=v?'Save changes':'Create venue';
 sample();dialog.showModal();
}
input('name').oninput=()=>{
 if(!editing)input('id').value=input('name').value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^[\d-]+|-+$/g,'').slice(0,40);
 sample();
};
form.onchange=sample;
file.onchange=async()=>{
 const source=file.files?.[0];if(!source)return;
 submit.disabled=true;error.textContent='';
 try{
  if(source.size>8000000||!['image/png','image/webp','image/jpeg'].includes(source.type))throw Error();
  const img=await createImageBitmap(source),c=document.createElement('canvas'),s=Math.min(1,640/img.width,240/img.height);
  c.width=Math.max(1,img.width*s);c.height=Math.max(1,img.height*s);
  c.getContext('2d')!.drawImage(img,0,0,c.width,c.height);img.close();
  logo=c.toDataURL('image/webp',.94);sample();
 }catch{error.textContent='Select a valid image under 8 MB.';file.value='';}
 finally{submit.disabled=false;}
};
el('.remove').onclick=()=>{logo='';file.value='';sample();};
el('.close').onclick=()=>dialog.close();
el('#create').onclick=()=>edit();
rows.addEventListener('click',event=>{
 const id=(event.target as Element).closest<HTMLElement>('[data-edit]')?.dataset.edit;
 if(id)edit(venues.find(v=>v.id===id));
});
form.onsubmit=async e=>{
 e.preventDefault();submit.disabled=true;
 try{
  let image=logo;
  if(logo==='assets/cala-luma/logo.svg'){
   // The existing branding endpoint accepts raster uploads only.
   const img=new Image();img.src='/'+logo;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=384;
   canvas.getContext('2d')!.drawImage(img,0,0,1080,384);
   image=canvas.toDataURL('image/png');
  }
  const data={...Object.fromEntries(new FormData(form)),logo:image,revision:editing?.revision};
  await request((editing?'profile':'venues')+'?restaurant='+encodeURIComponent(input('id').value),data);
  dialog.close();search.value='';lastQuery='';await refresh();
 }catch(e){error.textContent=(e as Error).message;}
 finally{submit.disabled=false;}
};
window.onpageshow=e=>{if(e.persisted)void refresh();};
window.onfocus=()=>{if(!dialog.open)void refresh();};
if(connected){
 el('#foodie-logout').onclick=async()=>{await request('logout',{});location.reload();};
 await refresh();
 if(cloud){
  let last='',busy=false;
  async function poll(){
   if(busy||document.hidden||dialog.open)return;
   busy=true;
   try{
    const version=JSON.stringify(await request('versions'))+new Date().toDateString();
    if(version!==last){await refresh();last=version;}
   }catch{el('#vp-status').textContent='Reconnecting…';last='';}finally{busy=false;}
  }
  window.setInterval(poll,7000);
 }else{
 const updates=new EventSource('/local/portfolio-stream');
 let timer=0;
 updates.onmessage=()=>{
  if(timer||document.hidden)return;
  timer=window.setTimeout(()=>{timer=0;void refresh();},700);
 };
 window.onpagehide=()=>updates.close();
 }
}else await request('test-session',{}).then(refresh).catch(e=>{rows.textContent=String(e);});
