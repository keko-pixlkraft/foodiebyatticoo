import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {drinkPresentation} from '../src/drink-presentation.ts';
import {editorialItem} from './prepare-ax03-copy.mjs';
const incoming=new URL('../../reference/mizora-drinks-25/incoming/',import.meta.url);
// Individually inspected subject bounds, including rims, garnish and bases. Originals are immutable.
const inventory=[
 ['Amber Mirage cocktail.png','cocktails',2200,'glass',[.25,.27,.56,.55],'58% 45%'],
 ['Bordeaux wine.png','wine',2200,'glass',[.25,.04,.53,.90],'50% 42%'],
 ['Casa Dragones Blanco.png','spirits',null,null,[.38,.28,.27,.49],'51% 43%'],
 ['Champagne.png','wine',2900,'glass',[.28,.07,.49,.91],'53% 43%'],
 ['Clase azul Alta bottle service.png','spirits',65000,'bottle',[.30,.08,.43,.86],'52% 42%'],
 ['cocacola.png','soft-drinks',700,'can',[.14,.16,.75,.62],'52% 46%'],
 ['coedo beer .png','beer',1100,'glass',[.25,.18,.66,.79],'55% 43%'],
 ['cranberry juice.png','soft-drinks',800,'glass',[.24,.28,.57,.59],'52% 46%'],
 ['Don Julio bottle service.png','spirits',32500,'bottle',[.12,.11,.74,.80],'49% 43%'],
 ['fever tree soda.png','soft-drinks',700,'glass',[.28,.12,.46,.81],'51% 42%'],
 ['Fever-Tree Ginger Beer.png','soft-drinks',800,'glass',[.20,.08,.60,.90],'50% 42%'],
 ['Gin & Tonic.png','cocktails',1900,'glass',[.24,0,.65,.98],'54% 43%'],
 ['ginger ale.png','soft-drinks',700,'glass',[.24,.08,.52,.90],'51% 43%'],
 ['grapefruit juice .png','soft-drinks',900,'glass',[.08,.15,.69,.82],'46% 43%'],
 ['Grapefruit Soda .png','soft-drinks',800,'glass',[.25,.13,.53,.82],'52% 43%'],
 ['green Margarita cocktail.png','cocktails',2100,'glass',[.12,.02,.67,.93],'47% 44%'],
 ['Longevity.png','house-drinks',2200,'glass',[.28,0,.60,.98],'54% 44%'],
 ['orange juice.png','soft-drinks',800,'glass',[.22,.12,.64,.77],'53% 45%'],
 ['Paloma cocktail.png','cocktails',2000,'glass',[.27,.07,.46,.86],'51% 43%'],
 ['Patrón Reposado.png','spirits',null,null,[.12,.01,.72,.88],'48% 43%'],
 ['pienapple juice.png','soft-drinks',900,'glass',[.23,.20,.60,.66],'51% 46%'],
 ['Provence rosé wine.png','wine',1900,'glass',[.23,0,.53,.94],'50% 43%'],
 ['Redbull.png','soft-drinks',800,'can',[.06,.14,.92,.80],'56% 45%'],
 ['Saint-Émilion red wine.png','wine',2600,'glass',[.25,.02,.56,.90],'53% 43%'],
 ['Sapporo Beer.png','beer',1000,'glass',[.25,.18,.53,.77],'52% 44%'],
 ['white wine sancerre.png','wine',2400,'glass',[.23,.04,.55,.92],'49% 43%'],
];
const files=(await readdir(incoming)).filter(f=>f.endsWith('.png'));
if(files.length!==inventory.length||files.some(f=>!inventory.some(row=>row[0]===f)))throw Error('Source inventory changed; review before importing');
const menu=JSON.parse(await readFile(new URL('../public/mizora.json',import.meta.url),'utf8'));
const categories=[['cocktails','Cocktails','Cocktails','Cócteles'],['wine','Wine','Wein','Vinos'],['spirits','Spirits','Spirituosen','Destilados'],['beer','Beer','Bier','Cervezas'],['soft-drinks','Soft Drinks & Juices','Softdrinks & Säfte','Refrescos y zumos'],['house-drinks','Drinks','Getränke','Bebidas']].map(([id,name,de,es])=>({id,name,de,es}));
const dishes=[];
for(const [index,[sourceFile,category,priceCents,format,crop,exploreObjectPosition]] of inventory.entries()){
 const id='mizora-drink-'+String(index+1).padStart(2,'0'),name=sourceFile.slice(0,-4).trim();
 if(menu.dishes.some(d=>d.id===id||d.name.toLowerCase()===name.toLowerCase()))throw Error('Existing menu duplicate: '+name);
 const raw=await readFile(new URL(encodeURIComponent(sourceFile),incoming));
 const issues=['Official price, recipe, allergens, dietary declarations and serving volume not supplied. No DE/ES descriptions supplied; localized content needs review.'];
 if(format===null)issues.push('Bottle pictured; glass/pour versus bottle-service format requires confirmation. Kept unpublished.');
 if(name==='Longevity')issues.push('Beverage type and alcohol status unknown; generic Drinks category pending confirmation.');
 if(['Longevity','Gin & Tonic'].includes(name))issues.push('Straw reaches the original source edge; no missing photograph content has been fabricated.');
 if(name==='pienapple juice')issues.push('Source spelling preserved; confirm intended product spelling.');
 if(['coedo beer','cocacola','Redbull'].includes(name))issues.push('Can/bottle and glass pictured together; proposed service unit requires restaurant approval.');
 dishes.push({id,restaurantId:'mizora',kind:'drink',name,category,price:priceCents===null?0:priceCents/100,
  pricing:{currency:'USD',priceCents,source:'proposed_demo',verified:false},
  proposedFormats:format===null?(index===2?[{format:'pour',priceCents:2800},{format:'bottle',priceCents:37500}]:[{format:'pour',priceCents:2000},{format:'bottle',priceCents:27500}]):[],
  serving:{format,status:format?'proposed_from_photo':'needs_review',volume:null},
  summary:'',components:[],live:format!==null,featured:false,allergens:[],allergensVerified:false,dietary:{},dietaryVerified:false,nutrition:null,...drinkPresentation[id],
  media:{id:id+'-media',restaurantId:'mizora',explore:`assets/mizora-drinks/${id}-subject.jpg`,overview:`assets/mizora-drinks/${id}-subject.jpg`,backdrop:`assets/mizora-drinks/${id}-backdrop.jpg`,exploreFrame:{image:`assets/mizora-drinks/${id}-backdrop.jpg`,position:exploreObjectPosition,scale:1},...([1,12,19].includes(index+1)?{momentCutout:`assets/mizora-drinks/${id}-moment.png`}:{}),...(index===3?{exploreVideo:{src:'assets/mizora-videos/mizora-drink-04.mp4',type:'video/mp4',poster:`assets/mizora-drinks/${id}-backdrop.jpg`,position:'50% 50%',scale:1,playback:{muted:true,loop:true,inline:true,preload:'none'}}}:{}),exploreObjectPosition,overviewObjectPosition:exploreObjectPosition.replace(/\d+%$/,'50%'),subjectCrop:crop},
  source:'Restaurant-supplied drink image',importSource:{filename:sourceFile,sha256:createHash('sha256').update(raw).digest('hex'),width:raw.readUInt32BE(16),height:raw.readUInt32BE(20),nameStatus:'source_filename',descriptionStatus:'missing',issues},
 });
}
if(new Set(dishes.map(d=>d.importSource.sha256)).size!==dishes.length)throw Error('Duplicate source images');
await writeFile(new URL('../public/mizora-drinks.json',import.meta.url),JSON.stringify({restaurantId:'mizora',importVersion:1,declaredAssetCount:25,actualAssetCount:dishes.length,currency:'USD',categories,dishes:dishes.map(editorialItem)},null,2)+'\n');
await mkdir(new URL('../../docs/',import.meta.url),{recursive:true});
await writeFile(new URL('../../docs/FM01_DRINK_INVENTORY.md',import.meta.url),`# MIZORA drink inventory\n\n${dishes.length} actual PNG sources were found, against the brief's stated 25. All were individually inspected; no duplicate names/IDs or image hashes. Source filename stems are preserved, including spelling/case, pending restaurant confirmation. All prices below are proposed_demo USD, never restaurant_verified. Glass/can formats are photographic proposals, not verified serving declarations. No restaurant-verified recipe, allergen or dietary claims have been added. FM-02 adds descriptive EN/DE/ES copy and illustrative per-serving nutrition assumptions; prices and food declarations remain unverified.\n\n| ID | Exact source/name | Category | Proposed USD | Format/status |\n|---|---|---|---|---|\n${dishes.map(d=>`| ${d.id} | ${d.importSource.filename} → ${d.name} | ${d.category} | ${d.pricing.priceCents===null?d.proposedFormats.map(p=>'$'+p.priceCents/100+' / '+p.format).join('; '):'$'+d.price} | ${d.serving.format||'Unresolved — draft'} |`).join('\n')}\n\n## Outstanding source questions\n\n${dishes.map(d=>`- **${d.name}**: ${d.importSource.issues.join(' ')}`).join('\n')}\n\n## Composition\n\nEach source has an individually selected normalized subject crop preserving rim, garnish and stem/base or bottle shape. Explore now uses the full original scene as a centered, sharp cover image; Overview retains the approved 4:3 contained-thumbnail composition. Separate Explore/Overview object positions are recorded in mizora-drinks.json. Originals remain in reference/.\n`);
console.log(`Inventoried ${dishes.length} drinks; ${dishes.filter(d=>d.live).length} usable demo entries, ${dishes.filter(d=>!d.live).length} serving-review drafts.`);
