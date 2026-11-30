/** A presentation owns one in-memory store. No browser or remote persistence is used. */
export type DemoStorage = Pick<Storage,'getItem'|'setItem'|'removeItem'|'key'|'length'>;
export type DemoChange = {kind:'change'; key:string; oldValue:string|null; newValue:string|null} | {kind:'reset'|'ended'};
export type SalesContext = {
  readonly mode:'sales-demo'; readonly sessionId:string; readonly storage:DemoStorage; readonly sessionStorage:DemoStorage;
  subscribe(listener:(change:DemoChange)=>void):()=>void; release():void; openGuestPreview():void;
};
const validSession = (id:string) => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);

function memoryPort(map:Map<string,string>, valid:()=>void, changed:(key:string,oldValue:string|null,newValue:string|null)=>void):DemoStorage {
  return {
    getItem(key){valid();return map.get(key)??null;},
    setItem(key,value){valid();const old=map.get(key)??null;if(old===value)return;map.set(key,value);changed(key,old,value);},
    removeItem(key){valid();const old=map.get(key)??null;if(old===null)return;map.delete(key);changed(key,old,null);},
    key(index){valid();return Number.isInteger(index)&&index>=0?[...map.keys()][index]??null:null;},
    get length(){valid();return map.size;},
  };
}

export class SalesSession {
  readonly id:string;
  private values=new Map<string,string>();
  private tabs=new Map<string,Map<string,string>>();
  private listeners=new Map<symbol,Set<(change:DemoChange)=>void>>();
  private generation=0;
  private ended=false;
  private preview:()=>void;
  constructor(id:string=crypto.randomUUID(),preview:()=>void=()=>{}) {
    if(!validSession(id))throw new Error('Invalid presentation session');
    this.id=id;this.preview=preview;
  }
  connect(tab:string):SalesContext {
    if(this.ended)throw new Error('Presentation ended');
    const generation=this.generation, actor=Symbol(tab), subscribers=new Set<(change:DemoChange)=>void>();
    let released=false;
    const valid=()=>{if(this.ended||released||generation!==this.generation)throw new Error('Presentation is no longer active');};
    this.listeners.set(actor,subscribers);
    const local=memoryPort(this.values,valid,(key,oldValue,newValue)=>this.emit({kind:'change',key,oldValue,newValue},actor));
    let tabValues=this.tabs.get(tab);if(!tabValues){tabValues=new Map();this.tabs.set(tab,tabValues);}
    const session=memoryPort(tabValues,valid,()=>{});
    return Object.freeze({
      mode:'sales-demo' as const,sessionId:this.id,storage:local,sessionStorage:session,
      subscribe:(listener:(change:DemoChange)=>void)=>{valid();subscribers.add(listener);return()=>subscribers.delete(listener);},
      release:()=>{released=true;this.listeners.delete(actor);subscribers.clear();},
      openGuestPreview:()=>{valid();this.preview();},
    });
  }
  private emit(change:DemoChange,except?:symbol) {
    for(const [actor,listeners] of [...this.listeners])if(actor!==except)for(const listener of [...listeners])listener(change);
  }
  reset() {
    if(this.ended)return;
    this.generation++;this.values.clear();this.tabs.clear();
    this.emit({kind:'reset'});
    this.listeners.clear();
  }
  destroy() {
    if(this.ended)return;
    this.ended=true;this.values.clear();this.tabs.clear();this.emit({kind:'ended'});this.listeners.clear();
  }
}

type SalesBridge={readonly id:string; readonly origin:string; connect(tab:string):SalesContext};
type StudioWindow=Window & {__foodieSalesStudio?:SalesBridge};
export function exposeSalesSession(target:Window,session:SalesSession) {
  const bridge:SalesBridge=Object.freeze({id:session.id,origin:target.location.origin,connect:(tab:string)=>session.connect(tab)});
  Object.defineProperty(target,'__foodieSalesStudio',{value:bridge,configurable:false,writable:false});
}

/** An invalid/orphaned demo URL fails closed; it must never select normal persistence. */
export function resolveSalesContext(target:Window):SalesContext|null {
  const query=new URLSearchParams(target.location.search);
  if(!query.has('salesSession'))return null;
  const id=query.get('salesSession')??'';
  if(!validSession(id)||query.get('restaurant')!=='mizora')throw new Error('Invalid presentation link');
  for(const candidate of [target.parent!==target?target.parent:null,target.opener as Window|null]) {
    try {
      const bridge=(candidate as StudioWindow|null)?.__foodieSalesStudio;
      if(!bridge||bridge.id!==id||bridge.origin!==target.location.origin)continue;
      if(!target.name)target.name='foodie-sales-view-'+crypto.randomUUID();
      return bridge.connect(target.name);
    }catch{/* Cross-origin or ended presentations cannot provide persistence. */}
  }
  throw new Error('This presentation is no longer available');
}

/** Lazy forwarding retains the application's existing storage-blocked fallback behavior. */
export function browserStorage(target:Window,kind:'localStorage'|'sessionStorage'):DemoStorage {
  return {
    getItem:key=>target[kind].getItem(key),setItem:(key,value)=>target[kind].setItem(key,value),
    removeItem:key=>target[kind].removeItem(key),key:index=>target[kind].key(index),get length(){return target[kind].length;},
  };
}
