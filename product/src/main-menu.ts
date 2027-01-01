import type {MenuLanguage,MenuStructure} from './menu-organization.js';

export const mainMenuCopy={
 en:{title:'Main Menu',subtitle:'Mediterranean soul. Japanese craft.',open:'Discover',full:'Full menu'},
 de:{title:'Hauptmenü',subtitle:'Mediterrane Seele. Japanische Handwerkskunst.',open:'Entdecken',full:'Gesamte Karte'},
 es:{title:'Menú principal',subtitle:'Alma mediterránea. Arte japonés.',open:'Descubrir',full:'Toda la carta'},
"ru":{ title: "\u0413\u043B\u0430\u0432\u043D\u043E\u0435 \u043C\u0435\u043D\u044E", subtitle: "\u0421\u0440\u0435\u0434\u0438\u0437\u0435\u043C\u043D\u043E\u043C\u043E\u0440\u0441\u043A\u0430\u044F \u0434\u0443\u0448\u0430. \u042F\u043F\u043E\u043D\u0441\u043A\u043E\u0435 \u043C\u0430\u0441\u0442\u0435\u0440\u0441\u0442\u0432\u043E.", open: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C", full: "\u0412\u0441\u0451 \u043C\u0435\u043D\u044E" },"fr":{ title: "Menu principal", subtitle: "Une \u00E2me m\u00E9diterran\u00E9enne. Un savoir-faire japonais.", open: "D\u00E9couvrir", full: "Toute la carte" },"pt-BR":{ title: "Menu principal", subtitle: "Alma mediterr\u00E2nea. Arte japonesa.", open: "Descobrir", full: "Card\u00E1pio completo" }};
export function renderMainMenu(structure:MenuStructure,language:MenuLanguage,escape:(value:string)=>string,subtitle?:string):string{
 const text=mainMenuCopy[language];
 return `<div class="main-menu-scroll" id="main-menu-scroll" tabindex="-1"><div class="main-menu-heading"><h1>${text.title}</h1><p>${escape(subtitle??text.subtitle)}</p></div><div class="cinematic-menu">${structure.collections.map((card,index)=>{
  const title=language==='en'?card.name:card[language]||card.name;
  return `<button type="button" class="cinematic-category" data-act="main-collection" data-value="${escape(card.id)}" aria-label="${escape(text.open+' · '+title)}" style="--category-focus:${escape(card.position)}"><img class="category-poster" src="${escape(card.poster)}" alt="" width="960" height="720" ${index?'loading="lazy"':'fetchpriority="high"'} draggable="false"><video data-main-video data-src="${escape(card.video)}" poster="${escape(card.poster)}" muted playsinline webkit-playsinline preload="none" aria-hidden="true" disablepictureinpicture disableremoteplayback></video><span class="category-atmosphere" aria-hidden="true"></span><span class="category-copy"><span class="category-index" aria-hidden="true">0${index+1}</span><strong>${escape(title)}</strong><span class="category-discover">${text.open}</span></span></button>`;
 }).join('')}</div></div>`;
}

type Connection=EventTarget&{saveData?:boolean;effectiveType?:string};
/** Exactly one visible player, 5s of footage / 5s held frame, with zero offscreen playback. */
export class MainMenuVideoController{
 private host:HTMLElement;
 private scroll:HTMLElement|null=null;
 private observer:IntersectionObserver|null=null;
 private areas=new Map<HTMLVideoElement,number>();
 private current:HTMLVideoElement|null=null;
 private timer:ReturnType<typeof setTimeout>|null=null;
 private holding=false;
 private allowed=false;
 private failed=new WeakSet<HTMLVideoElement>();
 private motion=matchMedia('(prefers-reduced-motion: reduce)');
 private connection=(navigator as Navigator&{connection?:Connection}).connection;
 constructor(host:HTMLElement){
  this.host=host;
  this.motion.addEventListener('change',this.select);
  this.connection?.addEventListener('change',this.select);
  document.addEventListener('visibilitychange',this.select);
  window.addEventListener('pagehide',this.suspend);
  window.addEventListener('pageshow',this.select);
 }
 prepareRender(){this.suspend();}
 update(allowed:boolean){
  this.allowed=allowed;
  const scroll=this.host.querySelector<HTMLElement>('#main-menu-scroll');
  if(scroll!==this.scroll){
   this.scroll?.removeEventListener('scroll',this.scrollEdge);
   this.observer?.disconnect();
   this.release();this.areas.clear();this.scroll=scroll;
   if(scroll){
    scroll.addEventListener('scroll',this.scrollEdge,{passive:true});
    this.observer=new IntersectionObserver(entries=>{
     for(const entry of entries){
      const video=entry.target.querySelector<HTMLVideoElement>('video')!;
      this.areas.set(video,entry.isIntersecting?entry.intersectionRect.width*entry.intersectionRect.height:0);
     }
     this.select();
    },{root:scroll,threshold:Array.from({length:21},(_,i)=>i/20)});
    for(const video of scroll.querySelectorAll<HTMLVideoElement>('[data-main-video]:not([data-src=""])')){
     video.muted=true;video.defaultMuted=true;video.volume=0;
     video.addEventListener('playing',()=>{
      if(this.current===video&&this.eligible()){video.classList.add('is-playing');}else video.pause();
     });
     video.addEventListener('timeupdate',()=>{
      if(this.current===video&&!this.holding&&video.currentTime>=Math.min(5,video.duration-1/30))this.hold(video);
     });
     video.addEventListener('ended',()=>this.hold(video));
     video.addEventListener('error',()=>{this.failed.add(video);video.classList.remove('is-playing');this.select();});
     this.observer.observe(video.parentElement!);
    }
   }
  }
  this.select();
 }
 private eligible(){return this.allowed&&!document.hidden&&!this.motion.matches&&!this.connection?.saveData&&!['2g','slow-2g'].includes(this.connection?.effectiveType??'');}
 private clearTimer(){if(this.timer!==null)clearTimeout(this.timer);this.timer=null;}
 private suspend=()=>{this.clearTimer();this.current?.pause();this.holding=false;};
 private release(){this.suspend();if(this.current){this.current.removeAttribute('src');this.current.load();}this.current=null;}
 private scrollEdge=()=>{if(this.scroll&&(this.scroll.scrollTop<1||this.scroll.scrollTop+this.scroll.clientHeight>=this.scroll.scrollHeight-2))this.select();};
 private select=()=>{
  if(!this.eligible()){
   this.suspend();
   if(this.motion.matches||this.connection?.saveData||['2g','slow-2g'].includes(this.connection?.effectiveType??'')){
    this.current?.classList.remove('is-playing');this.release();
   }
   return;
  }
  const atEnd=!!this.scroll&&this.scroll.scrollTop+this.scroll.clientHeight>=this.scroll.scrollHeight-2;
  const entries=[...this.areas];
  const candidate=entries.filter(([video,area])=>area>0&&!this.failed.has(video)).sort((a,b)=>Math.abs(b[1]-a[1])<50?(atEnd?entries.indexOf(b)-entries.indexOf(a):entries.indexOf(a)-entries.indexOf(b)):b[1]-a[1])[0]?.[0]??null;
  if(candidate!==this.current){
   this.release();this.current=candidate;
   if(candidate){candidate.src=candidate.dataset.src!;candidate.load();}
  }
  if(candidate&&candidate.paused&&!this.holding){
   if(candidate.ended||candidate.currentTime>=5)candidate.currentTime=0;
   void candidate.play().catch(error=>{if(error?.name!=='AbortError'){this.failed.add(candidate);candidate.classList.remove('is-playing');this.release();}});
  }
 };
 private hold(video:HTMLVideoElement){
  if(video!==this.current||this.holding||!this.eligible())return;
  video.pause();this.holding=true;this.clearTimer();
  this.timer=setTimeout(()=>{
   this.timer=null;this.holding=false;
   if(video!==this.current||!this.eligible())return;
   // Keep the decoded frame visible while seeking; no load()/source reset between cycles.
   video.currentTime=0;
   void video.play().catch(()=>{video.classList.remove('is-playing');this.failed.add(video);});
  },5000);
 }
}
