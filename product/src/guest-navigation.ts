export type GuestNavigationSnapshot={
 mode:'main-menu'|'overview'|'explore';category:string;mainMenuCollection:string|null;selected:string|null;
 overviewScroll:number;mainMenuScroll:number;categoryScroll:number;
 guestFilters:Record<string,unknown>;momentFilter:string|null;
 detailReturn:Record<string,unknown>|null;overviewReturn:Record<string,unknown>|null;
 pairingOrigin:Record<string,unknown>|null;
 collectionFromMain?:boolean;drinksReturn?:Record<string,unknown>|null;
};
type ScrollPositions={overviewScroll?:number;mainMenuScroll?:number;categoryScroll?:number};

/** Local history only. Table, language, sales-session and unknown query parameters survive. */
export class GuestNavigationController{
 private restaurant:string;
 private last:GuestNavigationSnapshot|null=null;
 private restoring=false;
 constructor(restaurant:string,restore:(snapshot:GuestNavigationSnapshot)=>void){
  this.restaurant=restaurant;
  window.addEventListener('popstate',event=>{
   const snapshot=this.read(event.state);
   if(!snapshot)return;
   this.restoring=true;this.last=snapshot;restore(structuredClone(snapshot));
  });
 }
 private read(state:unknown):GuestNavigationSnapshot|null{
  const entry=(state as {foodieGuestNavigation?:{restaurant:string;snapshot:GuestNavigationSnapshot}}|null)?.foodieGuestNavigation;
  const snapshot=entry?.snapshot;
  return entry?.restaurant===this.restaurant&&snapshot&&['main-menu','overview','explore'].includes(snapshot.mode)?snapshot:null;
 }
 initial(){const snapshot=this.read(history.state);if(snapshot)this.last=snapshot;return snapshot?structuredClone(snapshot):null;}
 private state(snapshot:GuestNavigationSnapshot){return {...history.state,foodieGuestNavigation:{restaurant:this.restaurant,snapshot}};}
 private signature({overviewScroll:_,mainMenuScroll:__,categoryScroll:___,...state}:GuestNavigationSnapshot){return JSON.stringify(state);}
 sync(snapshot:GuestNavigationSnapshot,previousScroll:ScrollPositions){
  const next=structuredClone(snapshot);
  if(this.restoring){this.restoring=false;this.last=next;return;}
  const previous=this.last?{...this.last,...previousScroll}:null;
  if(previous)history.replaceState(this.state(previous),'');
  const url=new URL(location.href);
  url.searchParams.set('view',next.mode);
  if(next.mode==='explore'&&next.selected)url.searchParams.set('dish',next.selected);else url.searchParams.delete('dish');
  if(next.mainMenuCollection)url.searchParams.set('collection',next.mainMenuCollection);else url.searchParams.delete('collection');
  if(next.category!=='all')url.searchParams.set('category',next.category);else url.searchParams.delete('category');
  if(previous&&this.signature(previous)!==this.signature(next))history.pushState(this.state(next),'',url);
  else history.replaceState(this.state(next),'',url);
  this.last=next;
 }
}
