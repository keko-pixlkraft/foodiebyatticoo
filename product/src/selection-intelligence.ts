import type {AnalyticsEvent} from './analytics.ts';

export type SelectionItem={id:string; category:string; kind?:string; live?:boolean; price:number};
type Edge={source:string;target:string};
type Action={item:string;at:number;sid:string;before:number;after:number};
type Visit={actions:Action[];last:number;receipt?:Map<string,number>|null};
type Result={id:string;saved:number;kept:number;returned:number;matched:number;paid:number;amount:number};
type Switch=Edge & {count:number;removed:number;matched:number;paid:number};
type Combo=Edge & {together:number;withSource:number;other:number;withoutSource:number;lift:number;pairedChecks:number;sourceChecks:number};
const minute=60_000;
const edge=(source:string,target:string)=>JSON.stringify([source,target]);
const result=(id:string):Result=>({id,saved:0,kept:0,returned:0,matched:0,paid:0,amount:0});
const addon=(p:SelectionItem)=>p.kind==='drink'||['vegetables','desserts','sides'].includes(p.category);

// The caller supplies validated, deduplicated events within one venue and date range.
// Shared selections count once. A potential substitution must happen on the same device.
export function recordedSelections(events:readonly AnalyticsEvent[],menu:SelectionItem[],blocked:Edge[],now:number){
  const groups=new Map<string,Visit>();
  const excluded=blocked.slice();
  for(const e of events){
    if(e.event_type==='filters_applied')continue;
    const at=Date.parse(e.occurred_at);
    if(!Number.isFinite(at)||at>now)continue;
    const key=e.table_visit_id?'table:'+e.table_visit_id:'session:'+e.guest_session_id;
    let group=groups.get(key);
    if(!group){group={actions:[],last:at};groups.set(key,group);}
    group.last=Math.max(group.last,at);
    if(!e.dish_id)continue;
    const m=e.metadata;
    if('quantity_after' in m){
      group.actions.push({item:e.dish_id,at,sid:e.guest_session_id,before:m.quantity_before,after:m.quantity_after});
      if('pairing' in m&&m.pairing)excluded.push({source:m.pairing.source,target:e.dish_id});
    }else if('source' in m)excluded.push({source:m.source,target:e.dish_id});
  }
  return summarize([...groups.values()].filter(v=>v.last<=now-30*minute),menu,excluded,false);
}

function summarize(groups:Visit[],menu:SelectionItem[],blocked:Edge[],preview:boolean){
  const catalog=new Map(menu.filter(p=>p.live!==false).map(p=>[p.id,p]));
  const excluded=new Set(blocked.flatMap(p=>[edge(p.source,p.target),edge(p.target,p.source)]));
  const stats=new Map<string,Result>(),swaps=new Map<string,Switch>(),combos=new Map<string,Edge & {count:number;paid:number}>();
  let visits=0;
  for(const v of groups){
    if(!v.actions.length)continue;
    const final=new Map<string,Action>(),returned=new Set<string>();
    const actions=v.actions.sort((a,b)=>a.at-b.at);
    // A non-zero starting quantity or a gap means this basket is only partially observed.
    let complete=true;
    for(const a of actions){
      if((final.get(a.item)?.after??0)!==a.before){complete=false;break;}
      if(a.before===0&&final.has(a.item))returned.add(a.item);
      final.set(a.item,a);
    }
    if(!complete)continue;
    const kept:string[]=[];
    for(const [id,a] of final){
      if(!catalog.has(id))continue;
      const r=stats.get(id)??result(id);
      r.saved++;stats.set(id,r);
      if(!a.after)continue;
      kept.push(id);r.kept++;
      if(returned.has(id))r.returned++;
      if(v.receipt){
        r.matched++;
        if(v.receipt.has(id)){r.paid++;r.amount+=v.receipt.get(id)!;}
      }
    }
    // Only the very next basket action can be a switch. Never infer intent from browsing.
    for(let i=1;i<actions.length;i++){
      const a=actions[i-1],b=actions[i];
      if(a.after||b.before||a.sid!==b.sid||b.at<=a.at||b.at-a.at>5*minute||
         a.item===b.item||final.get(a.item)!==a||!final.get(b.item)?.after||returned.has(b.item)||
         !catalog.has(a.item)||catalog.get(a.item)?.category!==catalog.get(b.item)?.category)continue;
      const key=edge(a.item,b.item);
      const row=swaps.get(key)??{source:a.item,target:b.item,count:0,removed:0,matched:0,paid:0};
      if(v.receipt){row.matched++;if(v.receipt.has(b.item))row.paid++;}
      row.count++;swaps.set(key,row);
    }
    if(!kept.length)continue;
    visits++;
    const targets=kept.filter(id=>addon(catalog.get(id)!));
    for(const source of kept){
      if(addon(catalog.get(source)!))continue;
      for(const target of targets){
        const key=edge(source,target);
        if(excluded.has(key))continue;
        const row=combos.get(key)??{source,target,count:0,paid:0};
        if(v.receipt?.has(source)&&v.receipt.has(target))row.paid++;
        row.count++;combos.set(key,row);
      }
    }
  }
  const dishes=[...stats.values()].sort((a,b)=>b.saved-a.saved||a.id.localeCompare(b.id));
  const alternatives=[...swaps.values()].filter(s=>{
    const d=stats.get(s.source)!;
    s.removed=d.saved-d.kept;
    return d.saved>=30&&s.count>=5;
  }).sort((a,b)=>b.count-a.count);
  const organic:Combo[]=[];
  for(const {source,target,count:together,paid:pairedChecks} of combos.values()){
    const withSource=stats.get(source)!.kept,withoutSource=visits-withSource,other=stats.get(target)!.kept-together;
    if(withSource<30||withoutSource<30||together<5||other<5)continue;
    const rate=together/withSource,base=other/withoutSource;
    if(rate-base>=.1&&rate/base>=1.5)organic.push({source,target,together,withSource,other,withoutSource,lift:rate/base,
      pairedChecks,sourceChecks:stats.get(source)!.paid});
  }
  organic.sort((a,b)=>b.together-a.together||b.lift-a.lift);
  return {dishes,alternatives,organic,visits,preview};
}
export type SelectionReport=ReturnType<typeof recordedSelections>;

// Owner-only fixture. Signed, one-based item indexes represent saves/removals.
// A null check is unmatched. An empty check matched but included none of the items.
type PreviewBasket=[number[],number[]|null];
type SelectionPreview={items:string[];days:PreviewBasket[][]};
export function mizoraSelectionPreview(days=30):SelectionPreview{
  const data:SelectionPreview={items:[],days:[]};
  const mains=['23','03','16','07','02','14','17','29'];
  for(let day=0;day<days;day++){
    const rows:PreviewBasket[]=[];
    data.days.push(rows);
    for(let i=0;i<32+[2,4,0,6,9,13,8][day%7];i++){
      const n=day*47+i,main='mizora-'+mains[i%mains.length],actions:number[]=[];
      const basket=new Set<string>();
      function change(item:string,add=true){
        if(basket.has(item)===add)return;
        if(!data.items.includes(item))data.items.push(item);
        actions.push((data.items.indexOf(item)+1)*(add?1:-1));
        if(add)basket.add(item);else basket.delete(item);
      }
      change(main);
      if(main==='mizora-23'&&n%5<2){change(main,false);if(n%3!==0)change('mizora-17');}
      else if(n%11===0){change(main,false);if(n%22===0)change(main);}
      if(n%7===0||main==='mizora-03'&&n%3===0)change('mizora-drink-22');
      if(n%6===1||main==='mizora-16'&&n%5<2)change('mizora-19');
      if(n%13<2||main==='mizora-23'&&n%4===0)change('mizora-24');
      if(n%9===3)change('mizora-20');
      const receipt:number[]|null=n%17<3?null:[];
      if(receipt)for(const id of basket){
        if((n+Number(id.slice(-2)))%13<3)continue;
        receipt.push(data.items.indexOf(id)+1);
      }
      rows.push([actions,receipt]);
    }
  }
  return data;
}

export function previewSelections(days:number,menu:SelectionItem[],blocked:Edge[],data=mizoraSelectionPreview(days)):SelectionReport{
  const catalog=new Map(menu.filter(d=>d.live!==false).map(d=>[d.id,d]));
  const groups:Visit[]=[];
  for(const day of data.days.slice(0,days))for(const [steps,check] of day){
    const actions:Action[]=[];
    for(const step of steps){
      const item=data.items[Math.abs(step)-1];
      if(catalog.has(item))actions.push({item,at:actions.length*minute,sid:'preview',before:step>0?0:1,after:step>0?1:0});
    }
    const receipt=check?new Map<string,number>():null;
    for(const index of check??[]){
      const item=catalog.get(data.items[index-1]);
      if(item)receipt!.set(item.id,Math.round(item.price*100));
    }
    groups.push({actions,last:0,receipt});
  }
  return summarize(groups,menu,blocked,true);
}
