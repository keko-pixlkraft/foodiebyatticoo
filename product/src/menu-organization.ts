export type MenuLanguage='en'|'de'|'es'|'ru'|'fr'|'pt-BR';
export type MainMenuCollection={id:string;name:string;de:string;es:string;ru?:string;fr?:string;'pt-BR'?:string;video:string;poster:string;position:string};
export type MenuStructure={collections:MainMenuCollection[];sectionOrder:string[]};
type DemoRecipe = {note: string; preferences: readonly string[]};
type DemoFoodEntry = {spice?: 0 | 1 | 2; allergens?: readonly string[] | null; recipe?: DemoRecipe};
type DemoFoodProfile = {revision: number; items: Record<string, DemoFoodEntry>};
type DemoFoodItem = {
 id: string;
 name?: string;
 summary?: string;
 components?: readonly string[];
 dietary?: Record<string, boolean | number | undefined>;
 dietaryVerified?: boolean;
 kosherVerified?: boolean;
 allergensVerified?: boolean;
 allergenOwnerEdited?: boolean;
 demoFoodRevision?: number;
};

/** Layer fictional recipe data over the canonical menu without replacing owner-authored records. */
export function applyDemoFoodProfile<T extends DemoFoodItem>(items: readonly T[], baseline: readonly DemoFoodItem[], profile?: DemoFoodProfile): T[] {
 if (!profile) return [...items];
 const defaults = new Map(baseline.map(item => [item.id, item]));
 return items.map(item => {
  const entry = profile.items[item.id], seed = defaults.get(item.id);
  if (!entry || !seed || item.demoFoodRevision === profile.revision || item.allergenOwnerEdited || item.allergensVerified || item.dietaryVerified || item.kosherVerified) return item;
  if (item.name !== seed.name || item.summary !== seed.summary || JSON.stringify(item.components ?? []) !== JSON.stringify(seed.components ?? [])) return item;
  return {
   ...item,
   ...(entry.spice === undefined ? {} : {dietary: {...item.dietary, spice: entry.spice}}),
   ...(entry.allergens === undefined ? {} : {allergens: entry.allergens, allergensComplete: entry.allergens !== null && entry.recipe !== undefined}),
   ...(entry.recipe ? {demoRecipe: entry.recipe} : {}),
   demoFoodRevision: profile.revision,
  };
 });
}
type EstimatedItem={id:string;nutrition?:unknown;allergens?:string[]|null;allergensVerified?:boolean;nutritionOwnerEdited?:boolean;allergenOwnerEdited?:boolean;fm04EstimateRevision?:number;allergenEstimate?:unknown;nutritionEstimate?:unknown};
/** Fill previously blank FM-04 fields once, leaving owner-entered values authoritative. */
export function applyMenuEstimates<T extends EstimatedItem>(items:T[],baseline:readonly T[]):T[]{
 return items.map(item=>{
  const seed=baseline.find(d=>d.id===item.id);
  if(!seed?.fm04EstimateRevision||item.fm04EstimateRevision===seed.fm04EstimateRevision)return item;
  return {...item,
   ...(item.nutrition==null&&!item.nutritionOwnerEdited?{nutrition:structuredClone(seed.nutrition),nutritionEstimate:seed.nutritionEstimate}:{}),
   ...(item.allergens==null&&!item.allergenOwnerEdited&&!item.allergensVerified?{allergens:structuredClone(seed.allergens),allergenEstimate:seed.allergenEstimate,allergensVerified:false,allergensComplete:false}:{}),
   fm04EstimateRevision:seed.fm04EstimateRevision,
  };
 });
}
/** Import this expansion once; an owner's later deletion must not be silently undone. */
export function mergeMenuExpansion<T extends {id:string}>(items:T[],baseline:readonly T[],ids:readonly string[],revision:unknown):T[]{
 if(revision===1)return items;
 const existing=new Set(items.map(item=>item.id));
 return [...items,...baseline.filter(item=>ids.includes(item.id)&&!existing.has(item.id)).map(item=>structuredClone(item))];
}
type OrganizedItem={id:string;category:string;mainMenuCollections?:string[];editorialOrder?:number;organizationRevision?:number;editorialCategoryPrevious?:string};

/** One-time editorial defaults; retain owner edits, identities and all food/offer data. */
export function refreshMenuOrganization<T extends OrganizedItem>(items:T[],baseline:readonly T[]):T[]{
 return items.map(item=>{
  const source=baseline.find(seed=>seed.id===item.id);
  if(!source||item.organizationRevision===1)return item;
  return {...item,
   category:item.category===source.editorialCategoryPrevious?source.category:item.category,
   mainMenuCollections:item.mainMenuCollections??[...(source.mainMenuCollections??[])],
   editorialOrder:item.editorialOrder??source.editorialOrder??0,
   organizationRevision:1,
  };
 });
}
export function belongsToCollection(item:OrganizedItem,collection:string|null):boolean{
 return !collection||item.mainMenuCollections?.includes(collection)===true;
}
export function sortMenuItems<T extends OrganizedItem>(items:readonly T[],categories:readonly string[]=[]):T[]{
 const section=(id:string)=>categories.includes(id)?categories.indexOf(id):categories.length;
 return [...items].sort((a,b)=>section(a.category)-section(b.category)||(a.editorialOrder??9999)-(b.editorialOrder??9999)||a.id.localeCompare(b.id,'en'));
}
/** Existing filtering is applied before grouping. Every ID appears exactly once. */
export function menuSections<T extends OrganizedItem>(items:readonly T[],order:readonly string[]):{id:string;items:T[]}[]{
 const groups=new Map<string,T[]>(),seen=new Set<string>();
 for(const item of sortMenuItems(items)){
  if(seen.has(item.id))continue;
  seen.add(item.id);
  const group=groups.get(item.category)??[];group.push(item);groups.set(item.category,group);
 }
 const ids=[...order,...[...groups.keys()].filter(id=>!order.includes(id)).sort()];
 return ids.filter(id=>groups.has(id)).map(id=>({id,items:groups.get(id)!}));
}
export function parseMenuOrganization(collections:unknown[],order:unknown,allowed:readonly string[]){
 const value=Number(order);
 if(!Number.isInteger(value)||value<0||value>9999)throw Error('Use a whole editorial position from 0 to 9999.');
 if(collections.some(id=>typeof id!=='string'||!allowed.includes(id)))throw Error('Choose a valid Main Menu collection.');
 return {mainMenuCollections:[...new Set(collections as string[])],editorialOrder:value,organizationRevision:1};
}
