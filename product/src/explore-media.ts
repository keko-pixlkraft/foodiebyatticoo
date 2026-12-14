export type ExploreFrame={image:string;position:string;scale:number};
export type ExploreVideo={src:string;type:'video/mp4';poster:string;loadingPoster?:string;position:string;scale:number;playback:{muted:true;loop:true;inline:true;preload:'none'}};
/** Full-photo focal coordinates and zoom, independent of Explore/Overview crops. */
export type MomentFrame={x?:number;y?:number;scale?:number;originY?:number;label?:string};
export type MenuMedia={explore?:string;overview?:string;backdrop?:string;exploreFrame?:ExploreFrame;exploreVideo?:ExploreVideo;momentFrame?:MomentFrame;presentationRevision?:number};
export function momentImagePresentation(frame?:MomentFrame){
 const bounded=(value:number|undefined,fallback:number,min:number,max:number)=>Number.isFinite(value)?Math.min(max,Math.max(min,value!)):fallback;
 return {x:bounded(frame?.x,50,0,100),y:bounded(frame?.y,50,0,100),scale:bounded(frame?.scale,1,1,2),originY:bounded(frame?.originY,50,0,100)};
}
type EditorialText={name?:string;summary?:string;translations?:Record<string,{name?:string;summary?:string}>};
type PresentationItem={id:string;name?:string;kind?:string;media?:MenuMedia;summary?:string;nutrition?:unknown;translations?:Record<string,{name?:string;summary?:string}>;presentationSource?:unknown;editorialPrevious?:EditorialText;editorialPreviousVersions?:EditorialText[]};

/** Update supplied presentation assets without replacing owner-authored menu data. */
export function refreshMenuPresentation<T extends PresentationItem>(items:T[],baseline:readonly T[],fillDrinkContent:boolean):T[]{
 return items.map(item=>{
  const source=baseline.find(seed=>seed.id===item.id);
  if(!source)return item;
  const next={...item,media:{...source.media,...item.media,
   ...((source.media?.presentationRevision??0)>(item.media?.presentationRevision??0)?{explore:source.media?.explore,overview:source.media?.overview,presentationRevision:source.media?.presentationRevision}:{}),
   ...(source.media?.exploreFrame?{exploreFrame:source.media.exploreFrame}:{}),
   ...(source.media?.exploreVideo?{exploreVideo:source.media.exploreVideo}:{}),
   ...(source.media?.momentFrame?{momentFrame:source.media.momentFrame}:{}),
  }};
  if(fillDrinkContent&&item.kind==='drink'){
   if(!item.summary)next.summary=source.summary;
   if(!item.nutrition)next.nutrition=source.nutrition;
   next.translations={...item.translations};
   for(const [lang,text] of Object.entries(source.translations??{}))next.translations[lang]={...text,...item.translations?.[lang],summary:item.translations?.[lang]?.summary||text.summary};
   next.presentationSource=item.presentationSource??source.presentationSource;
  }
  for(const previous of [source.editorialPrevious,...(source.editorialPreviousVersions??[])]){
   if(!previous)continue;
   if(item.name===previous.name)next.name=source.name;
   if(item.summary===previous.summary)next.summary=source.summary;
   next.translations={...next.translations};
   for(const [lang,text] of Object.entries(source.translations??{})){
    const saved=item.translations?.[lang],old=previous.translations?.[lang];
    next.translations[lang]={...next.translations[lang],...(saved?.name&&saved.name===old?.name?{name:text.name}:{}),...(saved?.summary&&saved.summary===old?.summary?{summary:text.summary}:{})};
   }
  }
  return next;
 });
}

type DataConnection=EventTarget&{saveData?:boolean;effectiveType?:string};
/** A single active Explore element, never a preloaded carousel of players. */
export class ExploreMediaController{
 private root:HTMLElement;
 private video:HTMLVideoElement|null=null;
 private allowed=false;
 private failed=false;
 private motion:MediaQueryList;
 private connection:DataConnection|undefined;
 constructor(root:HTMLElement){
  this.root=root;
  this.motion=matchMedia('(prefers-reduced-motion: reduce)');
  this.connection=(navigator as Navigator&{connection?:DataConnection}).connection;
  this.motion.addEventListener('change',this.sync);
  this.connection?.addEventListener('change',this.sync);
  document.addEventListener('visibilitychange',this.sync);
  window.addEventListener('pagehide',this.pause);
  window.addEventListener('pageshow',this.sync);
 }
 prepareRender(){this.video?.pause();}
 update(allowed:boolean){
  this.allowed=allowed;
  const candidate=this.root.querySelector<HTMLVideoElement>('[data-explore-video]');
  if(candidate!==this.video){
   if(candidate&&this.video&&candidate.dataset.src===this.video.dataset.src){
    candidate.replaceWith(this.video);
   }else{
    if(this.video){this.video.pause();this.video.removeAttribute('src');this.video.load();}
    this.video=candidate;
    this.failed=false;
    if(candidate){
     candidate.muted=true;candidate.defaultMuted=true;candidate.volume=0;
     candidate.addEventListener('playing',()=>{
      if(this.eligible())this.revealFirstFrame(candidate);else candidate.pause();
     });
     candidate.addEventListener('error',()=>this.fallback(candidate));
    }
   }
  }
  this.sync();
 }
 private eligible(){return this.allowed&&!document.hidden&&!this.motion.matches&&!this.connection?.saveData&&!['slow-2g','2g'].includes(this.connection?.effectiveType??'')&&!this.failed;}
 private revealFirstFrame(video:HTMLVideoElement){
  if(video.classList.contains('is-playing'))return;
  // `playing` can precede the first presented frame. Keep the matching still until then.
  const reveal=()=>{
   if(this.video===video&&this.eligible()&&!video.paused&&video.readyState>=2)video.classList.add('is-playing');
  };
  if(typeof video.requestVideoFrameCallback==='function')video.requestVideoFrameCallback(reveal);
  else requestAnimationFrame(()=>requestAnimationFrame(reveal));
 }
 private fallback(video:HTMLVideoElement){
  if(this.video!==video)return;
  this.failed=true;video.pause();video.classList.remove('is-playing');
  const photo=video.parentElement?.querySelector<HTMLImageElement>('.explore-poster'),src=video.dataset.fallbackPoster;
  if(src){if(photo)photo.src=src;video.poster=src;}
 }
 private pause=()=>{this.video?.pause();};
 private sync=()=>{
  const video=this.video;
  if(!video)return;
  video.autoplay=this.eligible();
  if(!this.eligible()){
   video.pause();
   if(this.motion.matches||this.connection?.saveData||['slow-2g','2g'].includes(this.connection?.effectiveType??'')){
    video.classList.remove('is-playing');
    if(video.hasAttribute('src')){video.removeAttribute('src');video.load();}
   }
   return;
  }
  if(!video.hasAttribute('src')){video.src=video.dataset.src!;video.load();}
  if(video.paused)void video.play().catch(error=>{if(error?.name!=='AbortError')this.fallback(video);});
 };
}
