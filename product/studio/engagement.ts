type Like={item:string;count:number;liked:boolean};
const labels:Record<string,string[]>={en:['Selection','Add to selection','Like','Unlike'],de:['Auswahl','Zur Auswahl hinzufügen','Gefällt mir','Gefällt mir nicht mehr'],es:['Selección','Añadir a mi selección','Me gusta','Quitar Me gusta'],fr:['Sélection','Ajouter à la sélection','J’aime','Retirer la mention'],ru:['Выбор','Добавить в выбор','Нравится','Убрать отметку'],'pt-BR':['Seleção','Adicionar à seleção','Curtir','Descurtir']};
export function guestSignals(id:string,track:(v:unknown)=>void,request:(path:string,body?:object)=>Promise<Like[]>){
 let item='',session='',start=0,activeUntil=0,pending=false,seq=0;
 let likes:Like[]=[];
 function flush(now=performance.now()){
  const ms=Math.round(Math.min(now,activeUntil)-start);
  if(start&&ms>0)track({event_type:'explore_time',schema_version:2,event_id:'time:'+crypto.randomUUID(),
   occurred_at:new Date().toISOString(),restaurant_id:id,guest_session_id:session,dish_id:item,ms:Math.min(ms,12000)});
  start=0;
 }
 function resume(){
  if(!item||document.hidden||!document.hasFocus())return;
  const now=performance.now();
  if(start&&now>=activeUntil)flush(now);
  activeUntil=now+30000;start||=now;
 }
 function focus(next='',sid=''){
  if(next===item&&sid===session)return;
  flush();item=next;session=sid;resume();
 }
 for(const event of ['pointerdown','keydown','wheel','focus'])window.addEventListener(event,resume,{passive:true});
 window.addEventListener('blur',()=>flush());
 document.addEventListener('visibilitychange',()=>document.hidden?flush():resume());
 window.setInterval(()=>{
  if(!start)return;
  const now=performance.now();flush(now);
  if(!document.hidden&&document.hasFocus()&&now<activeUntil)start=now;
 },10000);
 function attrs(dish:string,lang:string){
  const found=likes.find(v=>v.item===dish);
  const title=labels[lang][found?.liked?3:2];
  return {count:found?.count||0,liked:!!found?.liked,title};
 }
 function paint(){
  const button=document.querySelector<HTMLButtonElement>('.dish-like');
  if(!button)return;
  const {count,liked,title}=attrs(button.dataset.id!,document.documentElement.lang);
  button.setAttribute('aria-pressed',String(liked));button.setAttribute('aria-label',title+' · '+count);
  button.querySelector('span')!.textContent=String(count);button.disabled=pending;
 }
 async function refresh(body?:object){
  const current=++seq;
  const result=await request('likes',body);
  if(current===seq){likes=result;paint();}
 }
 async function toggle(dish:string){
  if(pending)return;
  pending=true;paint();
  try{await refresh({item:dish,liked:!likes.some(v=>v.item===dish&&v.liked)});}
  finally{pending=false;paint();}
 }
 function button(dish:string,lang:string){
  const {count,liked,title}=attrs(dish,lang);
  return `<button class="dish-share dish-like" data-act="dish-like" data-id="${dish}" aria-label="${title} · ${count}" aria-pressed="${liked}">
   <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10h4v11H3zM7 11l5-6 1-3c3 0 3 3 2 7h5c1.6 0 2 1.2 1.6 3l-2 7q-.5 2-3 2H7"/></svg><span>${count}</span></button>`;
 }
 return {focus,flush,refresh,toggle,button,labels};
}
