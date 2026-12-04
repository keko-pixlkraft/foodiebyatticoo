import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=new URL('../../',import.meta.url),out=new URL('../public/assets/mizora-main-menu/',import.meta.url);
await mkdir(out,{recursive:true});
const run=(exe,args)=>execFileSync(exe,args,{encoding:'utf8',windowsHide:true});
const probe=file=>JSON.parse(run('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate,pix_fmt','-of','json',file]));
const definitions=[
 ['lunch','lunch.mp4','Lunch','Mittagessen','Almuerzo','50% 50%',.6],
 ['dinner','dinner 2.mp4','Dinner','Abendessen','Cena','52% 50%',.8,{asset:'dinner-v2',trimStart:8/30}],
 ['sushi','sushi.mp4','Sushi','Sushi','Sushi','50% 52%',.5],
 ['desserts','desert .mp4','Desserts','Desserts','Postres','50% 50%',.6],
 ['drinks','drinks.mp4','Drinks','Getränke','Bebidas','52% 48%',.7],
];
const inventory=[],collections=[];
for(const [id,file,name,de,es,position,posterTime,options={}] of definitions){
 const input=fileURLToPath(new URL('reference/mizora-main-menu-videos/incoming/'+encodeURIComponent(file),root));
 const assetName=options.asset??id;
 const video=fileURLToPath(new URL(assetName+'.mp4',out)),poster=fileURLToPath(new URL(assetName+'.jpg',out));
 // Preserve almost-4:3 originals: only 8–10 source pixels are trimmed horizontally.
 run('ffmpeg',['-hide_banner','-loglevel','error',...(options.trimStart?['-ss',String(options.trimStart)]:[]),'-i',input,'-map','0:v:0','-an','-vf','crop=iw:ih:0:0,scale=960:720:force_original_aspect_ratio=increase,crop=960:720','-c:v','libx264','-preset','medium','-crf','21','-pix_fmt','yuv420p','-profile:v','high','-level','3.1','-movflags','+faststart','-y',video]);
 run('ffmpeg',['-hide_banner','-loglevel','error','-ss',String(posterTime),'-i',video,'-frames:v','1','-q:v','2','-y',poster]);
 const asset={id,name,de,es,video:'assets/mizora-main-menu/'+assetName+'.mp4',poster:'assets/mizora-main-menu/'+assetName+'.jpg',position};collections.push(asset);
 inventory.push({source:file,...asset,...(options.trimStart?{trimStartSeconds:options.trimStart}:{}),original:probe(input),optimized:probe(video),bytes:(await stat(video)).size});
}
const unused=fileURLToPath(new URL('reference/mizora-main-menu-videos/incoming/dinner.mp4',root));
inventory.push({source:'dinner.mp4',selected:false,reason:'Previous Dinner clip retained; explicitly replaced by dinner 2.mp4.',original:probe(unused)});
const foodFile=new URL('../public/mizora.json',import.meta.url),drinkFile=new URL('../public/mizora-drinks.json',import.meta.url);
const food=JSON.parse(await readFile(foodFile)),drinks=JSON.parse(await readFile(drinkFile));
const starter={id:'starters',name:'Starters',de:'Vorspeisen',es:'Entrantes'},sushi={id:'sushi',name:'Sushi',de:'Sushi',es:'Sushi'};
const category=id=>food.categories.find(c=>c.id===id);
Object.assign(category('raw'),{name:'Raw Bar',de:'Raw Bar',es:'Crudos'});
Object.assign(category('tapas'),{name:'Tapas & Small Plates',de:'Tapas & kleine Gerichte',es:'Tapas y platos para compartir'});
Object.assign(category('signatures'),{name:'Pasta & Specialties',de:'Pasta & Spezialitäten',es:'Pasta y especialidades'});
food.categories=[category('all'),starter,category('tapas'),sushi,category('raw'),category('salads'),category('signatures'),category('water'),category('earth'),category('vegetables'),category('desserts')];
food.mainMenu={collections,sectionOrder:[...food.categories.slice(1).map(c=>c.id),...drinks.categories.map(c=>c.id)]};
// Explicit editorial review of the supplied 24-item menu. No name-based classification rules.
const foodMap={
 'mizora-02':['starters',10,true,'Raw beef starter with potato wafers; not sushi. Reassigned from source Tapas.'],
 'mizora-05':['tapas',10,true,'Crispy rice small plate; retain source Tapas rather than assuming traditional sushi.'],
 'mizora-10':['tapas',20,true,'Pan-seared gyoza are a small plate, not a Wagyu main. Reassigned from Signatures.'],
 'mizora-11':['tapas',30,true,'Single grilled octopus skewer; source Tapas retained.'],
 'mizora-15':['tapas',40,false,'Tempura lettuce wraps suggest a sharing plate; source Signatures and portion/service need review.'],
 'mizora-06':['sushi',10,true,'Explicit six-piece nigiri selection; the only clearly rice-based sushi preparation.'],
 'mizora-01':['raw',10,true,'Sliced raw fish without stated rice: Raw Bar, separate from the curated Sushi collection.'],
 'mizora-03':['raw',20,true,'Crudo with avocado and citrus is a raw seafood starter, not nigiri.'],
 'mizora-04':['raw',30,true,'Raw tuna tartare; retained in Raw Bar. Supplied replacement photograph assigned to this ID only.'],
 'mizora-08':['salads',10,true,'Source Salad; radish, beet and avocado.'],
 'mizora-12':['salads',20,true,'Vegetable tartare explicitly listed under Salads in the supplied menu.'],
 'mizora-09':['salads',30,true,'Source Salad; crab with cucumber, avocado and citrus.'],
 'mizora-07':['signatures',10,true,'Pasta main; source Signatures narrowed to Pasta & Specialties.'],
 'mizora-13':['water',10,true,'Grilled shrimp with miso butter; preserve seafood main grouping pending portion review.'],
 'mizora-16':['water',20,true,'Cooked cod main, not Sushi. Lunch inclusion is editorial, not confirmed service availability.'],
 'mizora-14':['water',30,false,'Whole 2 lb fish is a substantial seafood main; conservatively Dinner only.'],
 'mizora-17':['earth',10,true,'Steak main; supplied Lunch video explicitly features this preparation, supporting curated overlap.'],
 'mizora-18':['earth',20,false,'Lamb-chop main; conservatively Dinner only pending service confirmation.'],
 'mizora-23':['earth',30,false,'14 oz ribeye main; conservatively Dinner only pending service confirmation.'],
 'mizora-19':['vegetables',10,true,'Vegetable side/small plate; preserve dedicated source section.'],
 'mizora-24':['vegetables',20,true,'Grilled corn side; preserve dedicated source section.'],
 'mizora-20':['desserts',10,false,'Cheesecake dessert.'],
 'mizora-21':['desserts',20,false,'Warm chocolate fondant dessert.'],
 'mizora-22':['desserts',30,false,'Mochi dessert selection.'],
};
const report=[];
for(const item of food.dishes){
 const [primary,order,lunch,rationale]=foodMap[item.id];
 const old=item.editorialCategoryPrevious??item.category;
 if(primary!==old)item.editorialCategoryPrevious=old;
 item.category=primary;item.editorialOrder=order;item.organizationRevision=1;
 item.mainMenuCollections=primary==='desserts'?['desserts']:[...(lunch?['lunch']:[]),'dinner',...(primary==='sushi'?['sushi']:[])];
 report.push({id:item.id,name:item.name,primary,collections:item.mainMenuCollections,editorialOrder:order,published:item.live,rationale,review:primary==='desserts'?'No new service claim.':'Lunch/Dinner curation requires restaurant approval; no service hours asserted.'});
}
for(const [index,item] of drinks.dishes.entries()){
 item.editorialOrder=(index+1)*10;item.organizationRevision=1;item.mainMenuCollections=['drinks'];
 report.push({id:item.id,name:item.name,primary:item.category,collections:item.mainMenuCollections,editorialOrder:item.editorialOrder,published:item.live,rationale:item.category==='spirits'?'Spirit/bottle service stays in Spirits; existing draft status preserved.':item.id==='mizora-drink-17'?'Longevity remains unchanged in Drinks, per owner instruction.':'Existing beverage subtype supported by the recorded product and serving description.',review:!item.live?'Draft retained; do not infer availability.':'No new ingredient, availability or nutrition claims.'});
}
const replacement=fileURLToPath(new URL('reference/mizora-dish-replacements/incoming/bluefintartarenew.png',root));
const target=new URL('../public/assets/mizora/',import.meta.url);
run('ffmpeg',['-hide_banner','-loglevel','error','-i',replacement,'-vf','scale=1200:-2','-q:v','2','-frames:v','1','-y',fileURLToPath(new URL('dish-04-fm03-explore.jpg',target))]);
run('ffmpeg',['-hide_banner','-loglevel','error','-i',replacement,'-vf','crop=1744:1308:0:500,scale=960:720','-q:v','2','-frames:v','1','-y',fileURLToPath(new URL('dish-04-fm03-overview.jpg',target))]);
const bluefin=food.dishes.find(d=>d.id==='mizora-04');
bluefin.media={...bluefin.media,explore:'assets/mizora/dish-04-fm03-explore.jpg',overview:'assets/mizora/dish-04-fm03-overview.jpg',exploreFrame:{image:'assets/mizora/dish-04-fm03-explore.jpg',position:'55% 50%',scale:1},presentationRevision:3};
await writeFile(foodFile,JSON.stringify(food,null,2)+'\n');await writeFile(drinkFile,JSON.stringify(drinks,null,2)+'\n');
await writeFile(new URL('docs/FM03_MEDIA_INVENTORY.json',root),JSON.stringify(inventory,null,2)+'\n');
await writeFile(new URL('docs/FM03_CLASSIFICATION.json',root),JSON.stringify(report,null,2)+'\n');
const categories=[...food.categories,...drinks.categories];
await writeFile(new URL('docs/FM03_CLASSIFICATION.md',root),'# FM-03 · MIZORA menu classification\n\n50 existing records; 48 published and 2 drafts. Stable product IDs; no duplicate records. Source: existing JSON catalogues, supplied “Demo Menu – Base for Hugo.docx”, and six supplied category videos. Source menu headings are reference information, not immutable primary categories in this approved editorial pass.\n\nLunch/Dinner are proposed curated collections, **not confirmed service availability or service hours**. Owner Control can edit each membership and editorial position. Dinner includes 21 savoury foods; Lunch overlaps deliberately. Desserts and Drinks have dedicated collections. Sushi is intentionally conservative: Nigiri only; Sashimi, Crudo and Toro remain Raw Bar. No sake record exists; none was invented. Existing “Wine & Champagne” and Spirits groupings remain.\n\n## Restaurant review\n\n- Confirm Lunch/Dinner selections, especially steak (supported visually by lunch.mp4), cod and premium tempura. No lunch schedule was supplied.\n- Confirm lobster-tempura sharing-plate portion and grilled-shrimp main-course placement.\n- Bluefin replacement supplied as bluefintartarenew.png shows tuna/avocado, seeds and wafers; visual garnish differs from the stored caviar/kimchi/nori description. The brief explicitly requires preserving that description/allergens; they have not been inferred from the image or changed.\n- Historical owner changes equal to former defaults cannot be distinguished from untouched defaults; one-time migration changes only matching old categories and missing organization fields. Owner saves then remain authoritative.\n\n## Complete inventory\n\n| ID | Product | Primary category | Collections | Position | State | Rationale | Review |\n|---|---|---|---|---:|---|---|---|\n'+report.map(r=>`| ${r.id} | ${r.name} | ${categories.find(c=>c.id===r.primary)?.name??r.primary} (${r.primary}) | ${r.collections.join(', ')} | ${r.editorialOrder} | ${r.published?'Published':'Draft'} | ${r.rationale} | ${r.review} |`).join('\n')+'\n');
console.log(JSON.stringify({videos:inventory.map(i=>({source:i.source,bytes:i.bytes,selected:i.selected??true})),records:report.length,collections:Object.fromEntries(collections.map(c=>[c.id,report.filter(r=>r.published&&r.collections.includes(c.id)).length]))}));
