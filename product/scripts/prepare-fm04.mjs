import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const root=new URL('../../',import.meta.url),file=new URL('../public/mizora.json',import.meta.url),menu=JSON.parse(fs.readFileSync(file));
const estimates=JSON.parse(fs.readFileSync(new URL('../data/fm04-estimates.json',import.meta.url)));
const rows=[
 ['25','starters/starter edamame hummus.png','Edamame Hummus','starters',22,'Edamame hummus, served as a starter.',['lunch','dinner'],20,50,62,'Edamame-Hummus','Hummus de edamame'],
 ['26','starters/starter parma ham, avocado,.png','Parma Ham & Avocado','starters',28,'Parma ham with avocado.',['dinner'],30,51,62,'Parmaschinken & Avocado','Jamón de Parma y aguacate'],
 ['27','tapas/tapas Calamares.png','Calamares','tapas',32,'Calamari, served as a small plate.',['lunch','dinner'],50,48,53,'Calamares','Calamares'],
 ['28','tapas/tapas shrimp.png','Shrimp Small Plate','tapas',36,'Shrimp, prepared for sharing.',['dinner'],60,52,61,'Garnelen zum Teilen','Gambas para compartir'],
 ['29','sushi/sushi roll .png','House Sushi Roll','sushi',30,'Rolled sushi in the house presentation.',['lunch','dinner','sushi'],20,50,55,'Sushi-Rolle des Hauses','Rollo de sushi de la casa'],
 ['30','sushi/Tuna Sushi.png','Tuna Sushi','sushi',38,'Tuna sushi, presented on rice.',['lunch','dinner','sushi'],30,51,59,'Thunfisch-Sushi','Sushi de atún'],
 ['31','pasta/pasta 1.png','Spaghetti','signatures',44,'Spaghetti in the house presentation.',['lunch','dinner'],10,49,49,'Spaghetti','Espaguetis'],
 ['32','pasta/pasta 2.png','Penne','signatures',42,'Penne in the house presentation.',['dinner'],20,52,53,'Penne','Penne'],
 ['02','replacements/wagyu-beef-tartare/wagyu Beef tartare.png','Wagyu Beef Tartare','starters',44,'',[],10,50,60,'',''],
];
const out=new URL('../public/assets/mizora-fm04/',import.meta.url);fs.mkdirSync(out,{recursive:true});
const inventory=[];
for(const [num,source,name,category,price,summary,collections,order,x,y,de,es] of rows){
 const input=new URL('reference/mizora-menu-expansion-fm04/incoming/'+source,root);
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height','-of','json',decodeURIComponent(input.pathname.replace(/^\//,''))],{encoding:'utf8',windowsHide:true})).streams[0];
 const cropHeight=Math.floor(probe.width*3/4),top=Math.max(0,Math.min(probe.height-cropHeight,Math.round(probe.height*y/100-cropHeight/2)));
 const media={explore:`assets/mizora-fm04/dish-${num}-explore.jpg`,overview:`assets/mizora-fm04/dish-${num}-overview.jpg`,exploreFrame:{image:`assets/mizora-fm04/dish-${num}-explore.jpg`,position:`${x}% ${y}%`,scale:1},presentationRevision:4};
 const path=url=>decodeURIComponent(url.pathname.replace(/^\//,''));
 for(const [variant,filter] of [['explore','scale=1200:-2'],['overview',`crop=${probe.width}:${cropHeight}:0:${top},scale=960:720`]])execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',path(input),'-vf',filter,'-frames:v','1','-q:v','2','-y',path(new URL(`dish-${num}-${variant}.jpg`,out))],{windowsHide:true});
 if(media.exploreFrame){
  const offset=({'02':-170,'25':-60,'26':-60,'27':50,'28':-70,'29':90,'30':-20,'31':100,'32':60})[num];
  const filter="[0:v]split[b][f];[b]scale=960:1706:force_original_aspect_ratio=increase,crop=960:1706,boxblur=24:2[back];[f]scale=960:-2,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*min(1,min(Y/80,(H-1-Y)/80))'[front];[back][front]overlay=0:"+offset+":format=auto,format=yuv420p";
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',path(input),'-filter_complex',filter,'-frames:v','1','-q:v','2','-y',path(new URL('dish-'+num+'-explore.jpg',out))],{windowsHide:true});
  media.exploreFrame.position='50% 50%';
 }
 if(num==='02'){menu.dishes.find(d=>d.id==='mizora-02').media=media;inventory.push({id:'mizora-02',name,source,replacement:true,media});continue;}
 const pricing={currency:'USD',priceCents:price*100,source:'proposed_demo',verified:false,accessDate:'2026-12-07',referenceUrls:['https://www.noburestaurants.com/miami/menus','https://www.zumarestaurant.com/en/miami/menu'],rationale:'Editorial USD proposal within existing MIZORA pricing; comparable menu context only, not a quoted MIZORA price.'};
 const d={id:'mizora-'+num,name,category,price,pricing,summary,components:[],live:true,featured:false,source:'MIZORA FM-04 supplied photo',menuMatched:false,media,allergens:null,allergensComplete:false,allergensVerified:false,allergenSource:'Not supplied. Ask restaurant staff about ingredients and cross-contact.',dietary:{},dietaryVerified:false,nutrition:null,mainMenuCollections:collections,editorialOrder:order,organizationRevision:1,translations:{de:{name:de,summary:['pasta','signatures'].includes(category)?'Pasta in der Präsentation des Hauses.':category==='sushi'?'Sushi in der Präsentation des Hauses.':num==='25'?'Edamame-Hummus als Vorspeise.':num==='26'?'Parmaschinken mit Avocado.':num==='27'?'Calamares als kleines Gericht.':'Garnelen zum Teilen.'},es:{name:es,summary:['pasta','signatures'].includes(category)?'Pasta en la presentación de la casa.':category==='sushi'?'Sushi en la presentación de la casa.':num==='25'?'Hummus de edamame como entrante.':num==='26'?'Jamón de Parma con aguacate.':num==='27'?'Calamares para compartir.':'Gambas para compartir.'}},editorialReview:'Recipe, preparation, portion, allergens and service membership need restaurant confirmation. Generic pasta/roll names do not assert unverified fillings or sauces.'};
 Object.assign(d,estimates[d.id]??{});
 menu.dishes=menu.dishes.filter(item=>item.id!==d.id).concat(d);inventory.push({id:d.id,name,category,source,priceUSD:price,pricing,collections,editorialOrder:order,media,dimensions:probe,review:d.editorialReview});
}
menu.categories=menu.categories.filter(c=>c.id!=='pasta');Object.assign(menu.categories.find(c=>c.id==='signatures'),{name:'Pasta',de:'Pasta',es:'Pasta'});menu.mainMenu.sectionOrder=menu.mainMenu.sectionOrder.filter(id=>id!=='pasta');
menu.expansionFm04Ids=rows.filter(r=>r[0]!=='02').map(r=>'mizora-'+r[0]);
fs.writeFileSync(file,JSON.stringify(menu,null,2)+'\n');fs.writeFileSync(new URL('docs/FM04_INVENTORY.json',root),JSON.stringify(inventory,null,2)+'\n');
