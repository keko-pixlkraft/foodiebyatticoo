import {ownerGlyph,ownerIconDefs,categoryGlyph,offerGlyph} from './owner-icons.js';
import {renderFeaturedView,renderFullMenuButton,renderNutritionTrigger} from './featured-view.js';
/* Foodie by Atticoo — self-contained local UX prototype.
   No network APIs, no real orders, no shared table state, no AI processing.
   All menus/prices/content are fictional and illustrative. */
import { createGuestFeedback, guestFeedbackCategories, guestFeedbackStatuses, summarizeGuestFeedback, createMediaRequest, eventPhase, defaultTheme as aurelTheme, matchesCalorieLimit, matchesDeclaredGuestFilters, hasDeclaredPreference, formatGuestPriceLimit, hasVerifiedAllergenDeclaration, mediaStatus, nextMediaStatus, normalizeTheme, nutritionFields, parseNutrition, readableInk, guestLink, legacyTableItems, selectionTotal, tableVisitIsActive, tableVisitLastActivity, tableVisitLifetime, publicGuestOrigin, refreshDefaultDishNames, themePresets as sharedPresets, viewCartRate } from './prototype.js';

import {AnalyticsRecorder, LocalAnalyticsRepository, aggregateAnalytics, analyticsPeriod, currentWishlistValue, exampleAnalytics} from './analytics.js';
import {QualifiedImpressions} from './analytics-browser.js';
import {previewReport,previewReactions,mizoraZone} from './showcase.js';
import {ownerSignals} from './signals.js';
import {renderAnalyticsView} from './analytics-view.js';
import {menuOpportunities,minimumQualifiedViews,eventsInPeriod} from './analytics.js';
import {searchSnapshot,summarizeFilters,combineFilters,previewFilters,dimensions} from './filter-intelligence.js';
import {attribution, pairKey, summarizePairings, combinePairings, previewPairings, withMenu} from './pairing-analytics.js';
import {pairingView} from './pairing-view.js';
import {filterView,describeFilters} from './filter-view.js';
import {changeLog,comparisonDays,measureChange,illustrativeResults,replacement,coverageEdit} from './opportunity-impact.js';
import {impactView} from './impact-view.js';
import {opportunitiesView} from './opportunities-view.js';
import {previewSelections,recordedSelections} from './selection-intelligence.js';
import {selectionView} from './selection-view.js';
import {menuVisibility} from './menu-visibility.js';
import {menuVisibilityView} from './menu-visibility-view.js';
import {serviceIntelligence} from './service-intelligence.js';
import {serviceView} from './service-view.js';
import {browserStorage,resolveSalesContext} from './sales-session.js';
import {ExploreMediaController,refreshMenuPresentation,momentImagePresentation} from './explore-media.js';
import {mizoraWelcome,fadeWelcome} from './guest-welcome.js';
import {applyDemoFoodProfile,applyMenuEstimates,mergeMenuExpansion,belongsToCollection,refreshMenuOrganization,sortMenuItems,menuSections,parseMenuOrganization} from './menu-organization.js';
import {MainMenuVideoController,renderMainMenu,mainMenuCopy} from './main-menu.js';
import {GuestNavigationController} from './guest-navigation.js';
import {defaultChargeSettings,normalizeChargeSettings,percentagePartsPerMillion,selectionEstimate,validateChargeSettings,restaurantChargeDefaults,resolveRestaurantCharges} from './prototype.js';
import {renderChargeSettings,renderChargeBreakdown,renderChargeDisclosure} from './charges-view.js';
import {LocalMomentsRepository,initialMoments,activeCampaigns,firstFeatureDay,campaignStatus,campaignConflicts,validateCampaign,replacePairings,pairingLimit,pairingsFor,itemPrice,itemAvailable,validTimeZone} from './moments.js';

const studio=window.foodieStudio;
import {beachPanel,clubAreas,positionLabel} from './club-view.js';
const club=studio?studio.profile.id==='cala-luma':new URLSearchParams(location.search).get('restaurant')==='cala-luma' && document.documentElement.dataset.online!=='true';
const restaurantId = studio?.profile.id || (club?'cala-luma':new URLSearchParams(location.search).get('restaurant') === 'aurel-house' ? 'aurel-house' : 'mizora');
const restaurantProfile = studio?.profile || ((club||restaurantId === 'mizora') ? await fetch('./'+restaurantId+'.json').then(response => {
  if (!response.ok) throw new Error('Unable to load venue menu');
  return response.json();
}) : null);
const drinkCatalog=restaurantProfile&&!studio&&!club?await fetch('./mizora-drinks.json').then(r=>{if(!r.ok)throw Error('Unable to load drink inventory');return r.json();}):null;
if(drinkCatalog){restaurantProfile.dishes.push(...drinkCatalog.dishes);restaurantProfile.categories.push(...drinkCatalog.categories);}
const iconManifest=restaurantProfile?await fetch('./assets/icons-v2/ICON_MANIFEST.json').then(response=>{if(!response.ok)throw Error('Unable to load approved icon manifest');return response.json();}):null;
const defaultTheme = restaurantProfile?.theme || aurelTheme;
const themePresets = restaurantProfile ? [{name:restaurantProfile.name,theme:defaultTheme},...sharedPresets.slice(1)] : sharedPresets;

await (async () => {
'use strict';
let salesContext;
try { salesContext=studio?null:resolveSalesContext(window); }
catch {
  document.getElementById('app').innerHTML='<main class="sales-unavailable"><h1>This presentation has ended</h1><p>Open a new interactive demo to continue.</p><a href="/sales-demo">Launch Interactive Demo</a></main>';
  return;
}
const localStorage=salesContext?salesContext.storage:browserStorage(window,'localStorage');
const sessionStorage=salesContext?salesContext.sessionStorage:browserStorage(window,'sessionStorage');
const momentsRepository=new LocalMomentsRepository(localStorage,restaurantId);
const defaultMomentsPreview=club||restaurantId==='mizora';
let moments=studio?.settings.moments||momentsRepository.load(defaultMomentsPreview);
if(club&&!studio&&moments.campaigns.some(c=>c.id==='luma-golden'&&c.items.some(i=>i.itemId==='luma-drink-19'))){
 const current=initialMoments(restaurantId,true);
 const retired=id=>id.startsWith('luma-')&&!restaurantProfile.dishes.some(d=>d.id===id);
 moments.pairings=[...moments.pairings.filter(p=>!retired(p.sourceId)&&!retired(p.targetId)&&!p.id.startsWith('luma-pair-')),...current.pairings];
 moments.campaigns=moments.campaigns.map(c=>c.id==='luma-golden'?current.campaigns[0]:c);

 momentsRepository.save(moments);
}
let momentGeneration=0,momentStamp='',momentPrices=new Map(),momentActive=[];
function currentMomentOffers(){const stamp=momentGeneration+':'+Math.floor(Date.now()/1000);if(stamp!==momentStamp){momentStamp=stamp;momentPrices.clear();momentActive=activeCampaigns(moments,Date.now());}return momentActive;}
if(salesContext)document.body.dataset.salesDemo='true';
const DB_KEY = studio?'foodie:studio:'+(studio.preview?studio.source+':':'')+restaurantId:restaurantProfile ? 'foodie:attico:'+restaurantId+':demo:v1' : 'foodie.menu:aurel:demo:v8';
const M0_DB_KEY = 'foodie.menu:aurel:demo:v1';
const AUREL_CATS = [
 {id:'all',name:'All'}, {id:'raw',name:'Raw & Sushi'},
 {id:'starters',name:'Starters'}, {id:'pasta',name:'Pasta & Pizza'},
 {id:'classics',name:'House Classics'}, {id:'bowls',name:'Bowls'},
 {id:'desserts',name:'Desserts'}, {id:'drinks',name:'Drinks'}
];
// Older published menus keep the original English label. Preserve the category ID and translations.
const CATS = (restaurantProfile?.categories || AUREL_CATS).map(category=>
  club && category.id==='juices' && category.name==='Zero Proof' ? {...category,name:'Alcohol-Free'} : category);
const sd=(id,name,category,price,summary,components,extra={})=>({id,name,category,price,summary,components,live:true,featured:false,allergens:[],allergensVerified:false,source:'Concept photo',...extra});
const AUREL_SEED=[
 sd('sushi','Aurel Sushi Selection','raw',36,'Salmon, tuna and prawn nigiri, maki and house pickles',['Salmon nigiri','Tuna nigiri','Prawn nigiri','Maki rolls'],{featured:true}),
 sd('garlic-shrimp','Garlic Shrimp','starters',18,'Prawns in garlic oil with chilli, parsley and toasted bread',['Prawns','Garlic oil','Chilli & parsley','Toasted bread']),
 sd('caesar-salad','Caesar Salad','starters',16,'Crisp romaine, chicken, Parmesan and toasted croutons',['Romaine','Chicken','Parmesan','Croutons']),
 sd('taco-trio','Taco Trio','starters',21,'Three soft tacos with savoury fillings, salsa and lime',['Soft tortillas','House fillings','Salsa','Fresh lime']),
 sd('carbonara','Carbonara','pasta',24,'Spaghetti, cured pork, egg yolk and Pecorino',['Spaghetti','Cured pork','Egg yolk','Pecorino']),
 sd('margherita-pizza','Margherita Pizza','pasta',24,'San Marzano tomato, mozzarella, basil and olive oil',['San Marzano tomato','Mozzarella','Basil','Olive oil'],{featured:true}),
 sd('truffle-risotto','Truffle Risotto','pasta',28,'Creamy risotto with wild mushrooms, Parmesan and truffle',['Arborio rice','Wild mushrooms','Parmesan','Truffle']),
 sd('house-burger','Aurel House Burger','classics',26,'Beef patty, aged cheddar, house sauce and fries',['Beef patty','Aged cheddar','House sauce','French fries']),
 sd('aurel-steak','Aurel Steak','classics',42,'Seared beef, silky potato purée, greens and red wine jus',['Seared beef','Potato purée','Seasonal greens','Red wine jus'],{featured:true}),
 sd('roasted-salmon','Roasted Salmon','classics',36,'Herb-crusted salmon, baby potatoes, asparagus and lemon beurre blanc',['Atlantic salmon','Baby potatoes','Green asparagus','Lemon beurre blanc'],{featured:true}),
 sd('tonkotsu-ramen','Tonkotsu Ramen','bowls',23,'Rich pork broth, noodles, sliced pork, egg and nori',['Pork broth','Noodles','Sliced pork','Egg & nori']),
 sd('green-curry','Thai Green Curry','bowls',24,'Fragrant green curry with vegetables, herbs and jasmine rice',['Green curry','Vegetables','Thai basil','Jasmine rice']),
 sd('classic-tiramisu','Classic Tiramisu','desserts',14,'Mascarpone, espresso-soaked sponge and cocoa',['Mascarpone','Espresso','Sponge','Cocoa']),
 sd('chocolate-lava','Chocolate Lava Cake','desserts',15,'Warm chocolate fondant with vanilla ice cream and berries',['Chocolate fondant','Vanilla ice cream','Berries','Chocolate sauce']),
 sd('yuzu-spritz','Yuzu Sunset Spritz','drinks',16,'Yuzu, orange bitters, prosecco and citrus',['Yuzu','Orange bitters','Prosecco','Citrus'],{featured:true,source:'AI demo drink'}),
 sd('espresso-martini','Velvet Espresso Martini','drinks',18,'Espresso, vodka and coffee liqueur under a velvet crema',['Espresso','Vodka','Coffee liqueur','Crema'],{source:'AI demo drink'}),
 sd('lychee-highball','Lychee Basil Highball','drinks',16,'Lychee, basil, gin and sparkling lime',['Lychee','Basil','Gin','Sparkling lime'],{source:'AI demo drink'})
];
const SEED = restaurantProfile?.dishes || AUREL_SEED;
const demoFoodProfile = restaurantProfile?.demoFoodProfile;
const SAMPLE_NUTRITION = {
  'roasted-salmon': { kcal: 480, protein: 34, carbs: 29, fat: 25, serving: '1 plate', source: 'sample' },
  'green-curry': { kcal: 460, protein: 12, carbs: 58, fat: 20, source: 'sample' },
  'house-burger': { kcal: 680, protein: 32, carbs: 64, fat: 32, source: 'sample' },
  'yuzu-spritz': { kcal: 180, source: 'sample' },
};
const SEED_ALLERGENS={
 'sushi':['Fish','Crustaceans'],
 'garlic-shrimp':['Crustaceans','Gluten'],
 'caesar-salad':['Milk','Eggs','Gluten'],
 'taco-trio':['Gluten'],
 'carbonara':['Gluten','Eggs','Milk'],
 'margherita-pizza':['Gluten','Milk'],
 'truffle-risotto':['Milk'],
 'house-burger':['Gluten','Milk','Eggs'],
 'aurel-steak':['Milk'],
 'roasted-salmon':['Fish','Milk'],
 'tonkotsu-ramen':['Gluten','Eggs','Soy'],
 'green-curry':['Soy'],
 'classic-tiramisu':['Milk','Eggs','Gluten'],
 'chocolate-lava':['Milk','Eggs','Gluten'],
 'yuzu-spritz':['Sulphites'],
 'espresso-martini':['Sulphites'],
 'lychee-highball':['Sulphites']
};
SEED.forEach(d=>{if(SEED_ALLERGENS[d.id]){d.allergens=SEED_ALLERGENS[d.id];d.allergensVerified=false;}});
const uid = ()=>'dish-'+Math.random().toString(36).slice(2,10);
const clone = v => JSON.parse(JSON.stringify(v));
const fmt = v => new Intl.NumberFormat(restaurantProfile ? 'en-US' : 'en-IE',{style:'currency',currency:restaurantProfile?.currency || 'EUR',minimumFractionDigits:Number.isInteger(Number(v||0))?0:2,maximumFractionDigits:2}).format(Number(v||0));
const e = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function moneyText(value){return '<span class="money">'+e(fmt(value))+'</span>';}
const catsName=id=>CATS.find(x=>x.id===id)?.name||'Other';
const ALLERGEN_META={
 'Gluten':{icon:'wheat',label:'Gluten'},
 'Milk':{icon:'milk',label:'Milk'},
 'Eggs':{icon:'egg',label:'Eggs'},
 'Fish':{icon:'fish',label:'Fish'},
 'Crustaceans':{icon:'shell',label:'Shellfish'},
 'Molluscs':{icon:'shell',label:'Molluscs'},
 'Peanuts':{icon:'nut',label:'Peanuts'},
 'Tree nuts':{icon:'nut',label:'Tree nuts'},
 'Soy':{icon:'leaf',label:'Soy'},
 'Sesame':{icon:'seed',label:'Sesame'},
 'Celery':{icon:'leaf',label:'Celery'},
 'Mustard':{icon:'seed',label:'Mustard'},
 'Sulphites':{icon:'spark',label:'Sulphites'}
};

const ALLERGEN_LOCALIZED={
 de:{Gluten:'Gluten',Milk:'Milch',Eggs:'Eier',Fish:'Fisch',Crustaceans:'Krebstiere',Molluscs:'Weichtiere',Peanuts:'Erdnüsse','Tree nuts':'Schalenfrüchte',Soy:'Soja',Sesame:'Sesam',Celery:'Sellerie',Mustard:'Senf',Sulphites:'Sulfite',Lupin:'Lupinen'},
 es:{Gluten:'Gluten',Milk:'Leche',Eggs:'Huevos',Fish:'Pescado',Crustaceans:'Crustáceos',Molluscs:'Moluscos',Peanuts:'Cacahuetes','Tree nuts':'Frutos secos',Soy:'Soja',Sesame:'Sésamo',Celery:'Apio',Mustard:'Mostaza',Sulphites:'Sulfitos',Lupin:'Altramuces'}
};
const ICON_KEYS={Gluten:'gluten',Crustaceans:'crustaceans',Eggs:'eggs',Fish:'fish',Peanuts:'peanuts',Soy:'soybeans',Milk:'milk','Tree nuts':'tree_nuts',Celery:'celery',Mustard:'mustard',Sesame:'sesame',Sulphites:'sulphites',Lupin:'lupin',Molluscs:'molluscs',glutenFree:'gluten-free',lactoseFree:'lactose-free'};
function guestIconEntry(key){return [...(iconManifest?.allergens||[]),...(iconManifest?.preferences||[]),...(iconManifest?.utility||[])].find(entry=>entry.key===(ICON_KEYS[key]||key));}
function guestIconImage(key,className='foodie-filter-icon'){
 const entry=guestIconEntry(key);return entry?`<img class="${className}" src="assets/icons-v2/${e(entry.file.replace('assets/',''))}" width="34" height="34" alt="" aria-hidden="true" data-icon-key="${e(entry.key)}">`:'';
}
function guestAllergenName(key){return guestIconEntry(key)?.full[ui.lang]||allergenName(key);}
function filterAllergenLabel(key){
 if(key==='Sulphites')return {en:'Sulfur',de:'Sulfite',es:'Sulfitos',"ru":"\u0421\u0443\u043B\u044C\u0444\u0438\u0442\u044B","fr":"Sulfites","pt-BR":"Sulfitos"}[ui.lang];
 if(key==='Gluten'||key==='Sesame')return guestIconEntry(key).short[ui.lang];
 return guestAllergenName(key);
}
function confirmedPreferences(d){return DIET_KEYS.filter(key=>hasDeclaredPreference(d,key)&&!(key==='vegetarian'&&hasDeclaredPreference(d,'vegan')));}

const DEMO_FOOD_COPY={
 en:{heat:'Spice level',recipe:'Demo recipe',notice:'Filters use fictional demo recipes and available ingredient data. Kosher and Halal labels illustrate the filters. Cross-contact has not been assessed.',allergens:'Allergen details unavailable.'},
 de:{heat:'Schärfegrad',recipe:'Demo-Rezeptur',notice:'Die Filter nutzen fiktive Demo-Rezepturen und vorhandene Zutatenangaben. Koscher und Halal dienen der Demo. Kreuzkontakt wurde nicht geprüft.',allergens:'Allergenangaben fehlen.'},
 es:{heat:'Nivel de picante',recipe:'Receta de demostración',notice:'Los filtros usan recetas ficticias y datos de ingredientes disponibles. Las etiquetas kosher y halal ilustran los filtros. No se ha evaluado el contacto cruzado.',allergens:'Información de alérgenos no disponible.'},
 ru:{heat:'Степень остроты',recipe:'Демонстрационный рецепт',notice:'Фильтры используют вымышленные рецепты и доступные данные о составе. Метки «кошер» и «халяль» показывают работу фильтров. Перекрёстный контакт не оценивался.',allergens:'Данные об аллергенах отсутствуют.'},
 fr:{heat:'Niveau de piquant',recipe:'Recette de démonstration',notice:'Les filtres utilisent des recettes fictives et les données disponibles sur les ingrédients. Les mentions casher et halal illustrent les filtres. Les contacts croisés n’ont pas été évalués.',allergens:'Informations sur les allergènes indisponibles.'},
 'pt-BR':{heat:'Nível de picância',recipe:'Receita de demonstração',notice:'Os filtros usam receitas fictícias e os dados de ingredientes disponíveis. Os rótulos kosher e halal ilustram os filtros. O contato cruzado não foi avaliado.',allergens:'Informações sobre alérgenos indisponíveis.'},
};
const DEMO_ALLERGEN_FILTER_COPY={
 en:'Allergen exclusions use the available ingredient list. Items with unknown allergen data are omitted.',
 de:'Der Allergenfilter nutzt die vorhandene Zutatenliste. Einträge mit unbekannten Allergenangaben werden ausgeblendet.',
 es:'Las exclusiones usan la lista de ingredientes disponible. Se omiten los productos sin datos de alérgenos.',
 ru:'Фильтр использует доступные данные о составе. Позиции без данных об аллергенах скрываются.',
 fr:'Les exclusions utilisent les ingrédients renseignés. Les produits sans données sur les allergènes sont masqués.',
 'pt-BR':'As exclusões usam a lista de ingredientes disponível. Itens sem dados de alérgenos são ocultados.',
};
function demoFoodCopy(){return DEMO_FOOD_COPY[ui.lang]||DEMO_FOOD_COPY.en;}
function dishRecipeChanged(before,after){
 return before.name!==after.name || before.summary!==after.summary ||
  JSON.stringify(before.components??[])!==JSON.stringify(after.components??[]) ||
  JSON.stringify(before.allergens?.toSorted()??null)!==JSON.stringify(after.allergens?.toSorted()??null) ||
  before.dietary?.spice!==after.dietary?.spice ||
  DIET_KEYS.some(key=>Boolean(before.dietary?.[key])!==Boolean(after.dietary?.[key]));
}
function demoPreferenceDetails(d){
 const confirmed=confirmedPreferences(d);
 const demo=DIET_KEYS.filter(key=>hasDeclaredPreference(d,key,true)&&!hasDeclaredPreference(d,key));
 const badges=keys=>`<div class="guest-preference-details">${keys.map(key=>`<span>${guestIconImage(key)}${e(guestIconEntry(key).full[ui.lang])}</span>`).join('')}</div>`;
 return `${confirmed.length?`<h3 class="confirmed-preference-title">${e(tr('preferences'))}</h3>${badges(confirmed)}`:''}${demo.length?`<h3 class="confirmed-preference-title">${e(demoFoodCopy().recipe)}</h3>${badges(demo)}<p class="allergen-card-note">${e(demoFoodCopy().notice)}</p>`:''}`;
}
function allergenName(a){if(restaurantProfile && ui.lang==='en' && a==='Crustaceans')return 'Crustaceans';return ALLERGEN_LOCALIZED[ui.lang]?.[a] || ALLERGEN_META[a]?.label || a;}

const EXPLORE_FOCUS={
 'carbonara':'center 52%',
 'margherita-pizza':'center 52%',
 'roasted-salmon':'center 48%',
 'classic-tiramisu':'center 46%',
 'chocolate-lava':'center 45%',
 'house-burger':'center 48%',
 'espresso-martini':'center 42%',
 'yuzu-spritz':'center 44%',
 'lychee-highball':'center 40%'
};
function renderAllergenChips(list=[],compact=false){
 if(restaurantProfile&&ui.surface==='guest'&&list.length)return `<div class="allergen-icons guest-allergen-icons">${list.map(a=>`<span class="allergen-icon-pill" role="img" aria-label="${e(guestAllergenName(a))}">${guestIconImage(a)}<em>${e(guestAllergenName(a))}</em></span>`).join('')}</div>`;
 if(!list.length) return compact?'<span class="allergen-hint">Ask our team about allergens</span>':'<p class="allergen-copy compact-copy">Allergens are not confirmed in this demonstration. Please ask the restaurant team.</p>';
 return `<div class="allergen-icons ${compact?'compact':''}">${list.map(a=>{const meta=ALLERGEN_META[a]||{icon:'spark',label:a};return `<span class="allergen-icon-pill" title="${e(meta.label)}">${restaurantProfile?foodIcon(a):icon(meta.icon)}<em>${e(allergenName(a))}</em></span>`}).join('')}</div>`;
}

// Guest language strings and dish translations are bundled offline.
const UI_I18N={"en":{"all":"All","raw":"Raw & Sushi","starters":"Starters","pasta":"Pasta & Pizza","classics":"House Classics","bowls":"Bowls","desserts":"Desserts","drinks":"Drinks","explore":"Explore","overview":"Overview","filters":"Filters","clear":"Clear all","apply":"Show dishes","any":"Any","preferences":"Dietary preferences","allergyExclude":"Exclude listed allergens","spiceLevel":"Maximum spice level","noSpiceLimit":"Any heat","mild":"Mild","medium":"Medium","hot":"Hot","vegetarian":"Vegetarian","vegan":"Vegan","glutenFree":"Gluten-free","lactoseFree":"Lactose-free","halal":"Halal","demoWarning":"Demo filtering only. Dietary, allergen and halal claims have not been verified. Always confirm ingredients and cross-contact with staff.","filterCount":"matching dishes","noMatches":"No dishes match these filters.","resetFilters":"Reset filters","selection":"Your selection","changeTable":"Table","items":"items","viewCart":"View Cart","each":"each","subtotal":"Estimated subtotal","continue":"Continue browsing","emptyCart":"Nothing selected yet. Explore the menu and add dishes you like.","cartNotice":"This selection is saved only in this browser. No order is placed or shared with the restaurant.","details":"Details","allergens":"Allergens","dietaryDetails":"Dietary details","allergenNotVerified":"Illustrative allergen labels — not restaurant-verified. Please check with staff.","verifiedInfo":"Allergen details marked verified by restaurant owner. Ask staff about cross-contact.","noAllergens":"No allergen information has been supplied.","language":"Language","switchLanguage":"Choose language","review":"Review","googleReview":"Review on Google","reviewTitle":"Share your experience","reviewCopy":"Enjoyed your visit? An optional Google review helps the restaurant.","reviewNotSetup":"Demo only. A Google review link has not been configured by the restaurant.","notNow":"Not now","reviewAction":"Open Google review link","reviewFooter":"Optional · no incentives · based on your own experience","category":"Category","swipe":"Swipe for next dish","onMenu":"On the menu","selections":"selections","demoMenu":"Presentation menu. Proposed entries and prices require restaurant confirmation. Ask staff about allergens.","changeTableTitle":"Choose a table","tableNote":"Each table has a separate cart in this browser. QR links are placeholders.","unverifiedBadge":"Unverified demo match","add":"Add to cart","chooseLanguage":"English","reviewEntry":"Reviews","dismiss":"Close"},"de":{"all":"Alle","raw":"Roh & Sushi","starters":"Vorspeisen","pasta":"Pasta & Pizza","classics":"Hausklassiker","bowls":"Bowls","desserts":"Desserts","drinks":"Getränke","explore":"Entdecken","overview":"Übersicht","filters":"Filter","clear":"Zurücksetzen","apply":"Gerichte anzeigen","any":"Beliebig","preferences":"Ernährungswünsche","allergyExclude":"Angegebene Allergene ausschließen","spiceLevel":"Maximale Schärfe","noSpiceLimit":"Jede Schärfe","mild":"Mild","medium":"Mittel","hot":"Scharf","vegetarian":"Vegetarisch","vegan":"Vegan","glutenFree":"Glutenfrei","lactoseFree":"Laktosefrei","halal":"Halal","demoWarning":"Nur Demo-Filter: Ernährungs-, Allergen- und Halal-Angaben sind nicht geprüft. Zutaten und Kreuzkontakt immer beim Personal bestätigen.","filterCount":"passende Gerichte","noMatches":"Keine Gerichte mit diesen Filtern gefunden.","resetFilters":"Filter zurücksetzen","selection":"Deine Auswahl","changeTable":"Tisch","items":"Artikel","viewCart":"Warenkorb","each":"pro Stück","subtotal":"Geschätzte Zwischensumme","continue":"Weiter entdecken","emptyCart":"Noch keine Gerichte ausgewählt. Entdecke die Karte und füge Gerichte hinzu.","cartNotice":"Diese Auswahl wird nur in diesem Browser gespeichert. Es wird keine Bestellung an das Restaurant gesendet.","details":"Details","allergens":"Allergene","dietaryDetails":"Ernährungsinformationen","allergenNotVerified":"Beispielhafte Allergene, nicht vom Restaurant geprüft. Bitte beim Personal nachfragen.","verifiedInfo":"Vom Betreiber als geprüft markierte Angaben. Kreuzkontakt beim Personal erfragen.","noAllergens":"Keine Allergenangaben hinterlegt.","language":"Sprache","switchLanguage":"Sprache wählen","review":"Bewertung","googleReview":"Bei Google bewerten","reviewTitle":"Erlebnis teilen","reviewCopy":"Dir hat der Besuch gefallen? Eine freiwillige Google-Bewertung hilft dem Restaurant.","reviewNotSetup":"Demo: Es ist noch kein Google-Bewertungslink hinterlegt.","notNow":"Vielleicht später","reviewAction":"Google-Bewertung öffnen","reviewFooter":"Freiwillig · ohne Gegenleistung · basierend auf deinem Erlebnis","category":"Kategorie","swipe":"Wischen für nächstes Gericht","onMenu":"Auf der Karte","selections":"Gerichte","demoMenu":"Präsentationskarte. Vorschläge und Preise bitte vom Restaurant bestätigen lassen. Allergene beim Personal erfragen.","changeTableTitle":"Tisch wählen","tableNote":"Jeder Tisch hat einen eigenen Warenkorb in diesem Browser. QR-Links sind Platzhalter.","unverifiedBadge":"Ungeprüfte Demo-Auswahl","add":"Zum Warenkorb","chooseLanguage":"Deutsch","reviewEntry":"Bewerten","dismiss":"Schließen"},"es":{"all":"Todos","raw":"Crudos y sushi","starters":"Entrantes","pasta":"Pasta y pizza","classics":"Clásicos de la casa","bowls":"Bowls","desserts":"Postres","drinks":"Bebidas","explore":"Explorar","overview":"Carta","filters":"Filtros","clear":"Borrar filtros","apply":"Ver platos","any":"Cualquiera","preferences":"Preferencias alimentarias","allergyExclude":"Excluir alérgenos indicados","spiceLevel":"Nivel máximo de picante","noSpiceLimit":"Cualquier nivel","mild":"Suave","medium":"Medio","hot":"Picante","vegetarian":"Vegetariano","vegan":"Vegano","glutenFree":"Sin gluten","lactoseFree":"Sin lactosa","halal":"Halal","demoWarning":"Filtros de demostración: los datos dietéticos, de alérgenos y halal no están verificados. Consulta ingredientes y contaminación cruzada con el personal.","filterCount":"platos disponibles","noMatches":"Ningún plato coincide con estos filtros.","resetFilters":"Restablecer filtros","selection":"Tu selección","changeTable":"Mesa","items":"productos","viewCart":"Ver cesta","each":"unidad","subtotal":"Subtotal estimado","continue":"Seguir explorando","emptyCart":"Todavía no has seleccionado nada. Explora la carta y añade tus platos.","cartNotice":"Esta selección se guarda solo en este navegador. No se envía ningún pedido al restaurante.","details":"Detalles","allergens":"Alérgenos","dietaryDetails":"Información dietética","allergenNotVerified":"Alérgenos de ejemplo, no verificados por el restaurante. Consulta al personal.","verifiedInfo":"Información marcada como verificada por el restaurante. Consulta posible contaminación cruzada.","noAllergens":"No hay datos de alérgenos.","language":"Idioma","switchLanguage":"Elegir idioma","review":"Reseña","googleReview":"Reseñar en Google","reviewTitle":"Comparte tu experiencia","reviewCopy":"¿Te ha gustado la visita? Una reseña opcional en Google ayuda al restaurante.","reviewNotSetup":"Demo: todavía no hay enlace a reseñas de Google configurado.","notNow":"Ahora no","reviewAction":"Abrir reseña en Google","reviewFooter":"Opcional · sin incentivos · basada en tu experiencia","category":"Categoría","swipe":"Desliza para otro plato","onMenu":"En la carta","selections":"opciones","demoMenu":"Carta de presentación. Las propuestas y los precios requieren confirmación. Consulta los alérgenos al personal.","changeTableTitle":"Elegir mesa","tableNote":"Cada mesa tiene una cesta independiente en este navegador. Los QR son de muestra.","unverifiedBadge":"Coincidencia no verificada","add":"Añadir a la cesta","chooseLanguage":"Español","reviewEntry":"Reseñas","dismiss":"Cerrar"},"ru":{ "all": "\u0412\u0441\u0435", "raw": "\u0421\u044B\u0440\u0430\u044F \u0440\u044B\u0431\u0430 \u0438 \u0441\u0443\u0448\u0438", "starters": "\u0417\u0430\u043A\u0443\u0441\u043A\u0438", "pasta": "\u041F\u0430\u0441\u0442\u0430 \u0438 \u043F\u0438\u0446\u0446\u0430", "classics": "\u041A\u043B\u0430\u0441\u0441\u0438\u043A\u0430 \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u0430", "bowls": "\u0411\u043E\u0443\u043B\u044B", "desserts": "\u0414\u0435\u0441\u0435\u0440\u0442\u044B", "drinks": "\u041D\u0430\u043F\u0438\u0442\u043A\u0438", "explore": "\u041E\u0431\u0437\u043E\u0440 \u0431\u043B\u044E\u0434", "overview": "\u041C\u0435\u043D\u044E", "filters": "\u0424\u0438\u043B\u044C\u0442\u0440\u044B", "clear": "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432\u0441\u0451", "apply": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0431\u043B\u044E\u0434\u0430", "any": "\u041B\u044E\u0431\u043E\u0439", "preferences": "\u041F\u0438\u0449\u0435\u0432\u044B\u0435 \u043F\u0440\u0435\u0434\u043F\u043E\u0447\u0442\u0435\u043D\u0438\u044F", "allergyExclude": "\u0418\u0441\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u044B\u0435 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u044B", "spiceLevel": "\u041C\u0430\u043A\u0441\u0438\u043C\u0430\u043B\u044C\u043D\u0430\u044F \u043E\u0441\u0442\u0440\u043E\u0442\u0430", "noSpiceLimit": "\u041B\u044E\u0431\u0430\u044F \u043E\u0441\u0442\u0440\u043E\u0442\u0430", "mild": "\u041D\u0435\u043E\u0441\u0442\u0440\u043E\u0435", "medium": "\u0421\u0440\u0435\u0434\u043D\u044F\u044F", "hot": "\u041E\u0441\u0442\u0440\u043E\u0435", "vegetarian": "\u0412\u0435\u0433\u0435\u0442\u0430\u0440\u0438\u0430\u043D\u0441\u043A\u043E\u0435", "vegan": "\u0412\u0435\u0433\u0430\u043D\u0441\u043A\u043E\u0435", "glutenFree": "\u0411\u0435\u0437 \u0433\u043B\u044E\u0442\u0435\u043D\u0430", "lactoseFree": "\u0411\u0435\u0437 \u043B\u0430\u043A\u0442\u043E\u0437\u044B", "halal": "\u0425\u0430\u043B\u044F\u043B\u044C", "demoWarning": "\u0424\u0438\u043B\u044C\u0442\u0440\u044B \u0434\u043B\u044F \u043F\u0440\u0438\u043C\u0435\u0440\u0430. \u0414\u0438\u0435\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0435 \u0441\u0432\u0435\u0434\u0435\u043D\u0438\u044F, \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u044B \u0438 \u0445\u0430\u043B\u044F\u043B\u044C \u043D\u0435 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u044B. \u0423\u0442\u043E\u0447\u043D\u044F\u0439\u0442\u0435 \u0438\u043D\u0433\u0440\u0435\u0434\u0438\u0435\u043D\u0442\u044B \u0438 \u043F\u0435\u0440\u0435\u043A\u0440\u0451\u0441\u0442\u043D\u044B\u0439 \u043A\u043E\u043D\u0442\u0430\u043A\u0442 \u0443 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u043B\u0430.", "filterCount": "\u043F\u043E\u0434\u0445\u043E\u0434\u044F\u0449\u0438\u0445 \u0431\u043B\u044E\u0434", "noMatches": "\u041D\u0435\u0442 \u0431\u043B\u044E\u0434 \u0441 \u0442\u0430\u043A\u0438\u043C\u0438 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u0430\u043C\u0438.", "resetFilters": "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0444\u0438\u043B\u044C\u0442\u0440\u044B", "selection": "\u0412\u0430\u0448 \u0432\u044B\u0431\u043E\u0440", "changeTable": "\u0421\u0442\u043E\u043B", "items": "\u043F\u043E\u0437\u0438\u0446\u0438\u0439", "viewCart": "\u041F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C \u0432\u044B\u0431\u043E\u0440", "each": "\u0437\u0430 \u043F\u043E\u0440\u0446\u0438\u044E", "subtotal": "\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u0430\u044F \u043F\u0440\u043E\u043C\u0435\u0436\u0443\u0442\u043E\u0447\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430", "continue": "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440", "emptyCart": "\u041F\u043E\u043A\u0430 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u043E. \u041F\u043E\u0441\u043C\u043E\u0442\u0440\u0438\u0442\u0435 \u043C\u0435\u043D\u044E \u0438 \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043F\u043E\u043D\u0440\u0430\u0432\u0438\u0432\u0448\u0438\u0435\u0441\u044F \u0431\u043B\u044E\u0434\u0430.", "cartNotice": "\u0412\u044B\u0431\u043E\u0440 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442\u0441\u044F \u0442\u043E\u043B\u044C\u043A\u043E \u0432 \u044D\u0442\u043E\u043C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435. \u0417\u0430\u043A\u0430\u0437 \u043D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u0451\u0442\u0441\u044F \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u0443.", "details": "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u0435\u0435", "allergens": "\u0410\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u044B", "dietaryDetails": "\u041F\u0438\u0449\u0435\u0432\u0430\u044F \u0438\u043D\u0444\u043E\u0440\u043C\u0430\u0446\u0438\u044F", "allergenNotVerified": "\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u044B\u0435 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u044B \u043D\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u044B \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u043E\u043C. \u0423\u0442\u043E\u0447\u043D\u0438\u0442\u0435 \u0443 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u043B\u0430.", "verifiedInfo": "\u0421\u0432\u0435\u0434\u0435\u043D\u0438\u044F \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u044B \u0432\u043B\u0430\u0434\u0435\u043B\u044C\u0446\u0435\u043C. \u0423\u0442\u043E\u0447\u043D\u0438\u0442\u0435 \u043F\u0435\u0440\u0435\u043A\u0440\u0451\u0441\u0442\u043D\u044B\u0439 \u043A\u043E\u043D\u0442\u0430\u043A\u0442 \u0443 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u043B\u0430.", "noAllergens": "\u0418\u043D\u0444\u043E\u0440\u043C\u0430\u0446\u0438\u044F \u043E\u0431 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u0430\u0445 \u043D\u0435 \u043F\u0440\u0435\u0434\u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u0430.", "language": "\u042F\u0437\u044B\u043A", "switchLanguage": "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u044F\u0437\u044B\u043A", "review": "\u041E\u0442\u0437\u044B\u0432", "googleReview": "\u041E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043E\u0442\u0437\u044B\u0432 \u0432 Google", "reviewTitle": "\u041F\u043E\u0434\u0435\u043B\u0438\u0442\u0435\u0441\u044C \u0432\u043F\u0435\u0447\u0430\u0442\u043B\u0435\u043D\u0438\u044F\u043C\u0438", "reviewCopy": "\u041F\u043E\u043D\u0440\u0430\u0432\u0438\u043B\u0441\u044F \u0432\u0438\u0437\u0438\u0442? \u041F\u043E \u0436\u0435\u043B\u0430\u043D\u0438\u044E \u043E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u043E\u0442\u0437\u044B\u0432 \u0432 Google.", "reviewNotSetup": "\u0414\u0435\u043C\u043E\u043D\u0441\u0442\u0440\u0430\u0446\u0438\u044F: \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D \u043D\u0435 \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u043B \u0441\u0441\u044B\u043B\u043A\u0443 \u043D\u0430 \u043E\u0442\u0437\u044B\u0432\u044B Google.", "notNow": "\u041D\u0435 \u0441\u0435\u0439\u0447\u0430\u0441", "reviewAction": "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043E\u0442\u0437\u044B\u0432\u044B Google", "reviewFooter": "\u041F\u043E \u0436\u0435\u043B\u0430\u043D\u0438\u044E \u00B7 \u0431\u0435\u0437 \u0432\u043E\u0437\u043D\u0430\u0433\u0440\u0430\u0436\u0434\u0435\u043D\u0438\u044F \u00B7 \u043E \u0432\u0430\u0448\u0435\u043C \u043E\u043F\u044B\u0442\u0435", "category": "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F", "swipe": "\u0421\u043C\u0430\u0445\u043D\u0438\u0442\u0435 \u043A \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u043C\u0443 \u0431\u043B\u044E\u0434\u0443", "onMenu": "\u0412 \u043C\u0435\u043D\u044E", "selections": "\u043F\u043E\u0437\u0438\u0446\u0438\u0439", "demoMenu": "\u041F\u0440\u0435\u0437\u0435\u043D\u0442\u0430\u0446\u0438\u043E\u043D\u043D\u043E\u0435 \u043C\u0435\u043D\u044E. \u0411\u043B\u044E\u0434\u0430 \u0438 \u0446\u0435\u043D\u044B \u0442\u0440\u0435\u0431\u0443\u044E\u0442 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u0430. \u0423\u0442\u043E\u0447\u043D\u044F\u0439\u0442\u0435 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u044B \u0443 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u043B\u0430.", "changeTableTitle": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0442\u043E\u043B", "tableNote": "\u0423 \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u0441\u0442\u043E\u043B\u0430 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u0432\u044B\u0431\u043E\u0440 \u0432 \u044D\u0442\u043E\u043C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435. QR-\u0441\u0441\u044B\u043B\u043A\u0438 \u0441\u043B\u0443\u0436\u0430\u0442 \u043F\u0440\u0438\u043C\u0435\u0440\u043E\u043C.", "unverifiedBadge": "\u041D\u0435\u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0451\u043D\u043D\u044B\u0439 \u043F\u0440\u0438\u043C\u0435\u0440", "add": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0432 \u0432\u044B\u0431\u043E\u0440", "chooseLanguage": "English", "reviewEntry": "\u041E\u0442\u0437\u044B\u0432\u044B", "dismiss": "\u0417\u0430\u043A\u0440\u044B\u0442\u044C" },"fr":{ "all": "Tout", "raw": "Crus et sushi", "starters": "Entr\u00E9es", "pasta": "P\u00E2tes et pizza", "classics": "Classiques de la maison", "bowls": "Bowls", "desserts": "Desserts", "drinks": "Boissons", "explore": "D\u00E9couvrir", "overview": "La carte", "filters": "Filtres", "clear": "Tout effacer", "apply": "Voir les plats", "any": "Tous", "preferences": "Pr\u00E9f\u00E9rences alimentaires", "allergyExclude": "Exclure les allerg\u00E8nes indiqu\u00E9s", "spiceLevel": "Niveau de piquant maximal", "noSpiceLimit": "Sans limite de piquant", "mild": "Doux", "medium": "Moyen", "hot": "Fort", "vegetarian": "V\u00E9g\u00E9tarien", "vegan": "V\u00E9g\u00E9talien", "glutenFree": "Sans gluten", "lactoseFree": "Sans lactose", "halal": "Halal", "demoWarning": "Filtres de d\u00E9monstration. Les donn\u00E9es alimentaires, allerg\u00E8nes et halal ne sont pas v\u00E9rifi\u00E9es. Confirmez ingr\u00E9dients et contacts crois\u00E9s avec l\u2019\u00E9quipe.", "filterCount": "plats correspondants", "noMatches": "Aucun plat ne correspond \u00E0 ces filtres.", "resetFilters": "R\u00E9initialiser les filtres", "selection": "Votre s\u00E9lection", "changeTable": "Table", "items": "articles", "viewCart": "Voir la s\u00E9lection", "each": "l\u2019unit\u00E9", "subtotal": "Sous-total estim\u00E9", "continue": "Continuer la d\u00E9couverte", "emptyCart": "Votre s\u00E9lection est vide. Parcourez la carte et ajoutez vos plats pr\u00E9f\u00E9r\u00E9s.", "cartNotice": "Cette s\u00E9lection reste dans ce navigateur. Aucune commande n\u2019est transmise au restaurant.", "details": "D\u00E9tails", "allergens": "Allerg\u00E8nes", "dietaryDetails": "Informations alimentaires", "allergenNotVerified": "Allerg\u00E8nes indicatifs non v\u00E9rifi\u00E9s par le restaurant. Consultez l\u2019\u00E9quipe.", "verifiedInfo": "Donn\u00E9es marqu\u00E9es comme v\u00E9rifi\u00E9es par le restaurant. Consultez l\u2019\u00E9quipe pour les contacts crois\u00E9s.", "noAllergens": "Aucune information sur les allerg\u00E8nes n\u2019a \u00E9t\u00E9 fournie.", "language": "Langue", "switchLanguage": "Choisir la langue", "review": "Avis", "googleReview": "Donner un avis sur Google", "reviewTitle": "Partagez votre exp\u00E9rience", "reviewCopy": "Vous avez appr\u00E9ci\u00E9 votre visite ? Un avis Google, facultatif, aide le restaurant.", "reviewNotSetup": "D\u00E9monstration : aucun lien d\u2019avis Google n\u2019a \u00E9t\u00E9 configur\u00E9.", "notNow": "Pas maintenant", "reviewAction": "Ouvrir les avis Google", "reviewFooter": "Facultatif \u00B7 sans r\u00E9compense \u00B7 selon votre exp\u00E9rience", "category": "Cat\u00E9gorie", "swipe": "Balayez pour le plat suivant", "onMenu": "\u00C0 la carte", "selections": "s\u00E9lections", "demoMenu": "Carte de pr\u00E9sentation. Les plats et prix propos\u00E9s doivent \u00EAtre confirm\u00E9s. Consultez l\u2019\u00E9quipe pour les allerg\u00E8nes.", "changeTableTitle": "Choisir une table", "tableNote": "Chaque table a sa s\u00E9lection dans ce navigateur. Les liens QR sont des exemples.", "unverifiedBadge": "Exemple non v\u00E9rifi\u00E9", "add": "Ajouter \u00E0 la s\u00E9lection", "chooseLanguage": "English", "reviewEntry": "Avis", "dismiss": "Fermer" },"pt-BR":{ "all": "Todos", "raw": "Crus e sushi", "starters": "Entradas", "pasta": "Massas e pizza", "classics": "Cl\u00E1ssicos da casa", "bowls": "Bowls", "desserts": "Sobremesas", "drinks": "Bebidas", "explore": "Explorar", "overview": "Card\u00E1pio", "filters": "Filtros", "clear": "Limpar tudo", "apply": "Ver pratos", "any": "Qualquer", "preferences": "Prefer\u00EAncias alimentares", "allergyExclude": "Excluir al\u00E9rgenos indicados", "spiceLevel": "N\u00EDvel m\u00E1ximo de pic\u00E2ncia", "noSpiceLimit": "Qualquer pic\u00E2ncia", "mild": "Suave", "medium": "M\u00E9dio", "hot": "Picante", "vegetarian": "Vegetariano", "vegan": "Vegano", "glutenFree": "Sem gl\u00FAten", "lactoseFree": "Sem lactose", "halal": "Halal", "demoWarning": "Filtros de demonstra\u00E7\u00E3o. Informa\u00E7\u00F5es alimentares, al\u00E9rgenos e halal n\u00E3o foram verificados. Confirme ingredientes e contato cruzado com a equipe.", "filterCount": "pratos encontrados", "noMatches": "Nenhum prato corresponde aos filtros.", "resetFilters": "Redefinir filtros", "selection": "Sua sele\u00E7\u00E3o", "changeTable": "Mesa", "items": "itens", "viewCart": "Ver sele\u00E7\u00E3o", "each": "cada", "subtotal": "Subtotal estimado", "continue": "Continuar explorando", "emptyCart": "Nada selecionado ainda. Explore o card\u00E1pio e adicione os pratos que gostar.", "cartNotice": "A sele\u00E7\u00E3o fica apenas neste navegador. Nenhum pedido \u00E9 enviado ao restaurante.", "details": "Detalhes", "allergens": "Al\u00E9rgenos", "dietaryDetails": "Informa\u00E7\u00F5es alimentares", "allergenNotVerified": "Al\u00E9rgenos ilustrativos n\u00E3o confirmados pelo restaurante. Consulte a equipe.", "verifiedInfo": "Dados marcados como verificados pelo restaurante. Consulte a equipe sobre contato cruzado.", "noAllergens": "Informa\u00E7\u00F5es de al\u00E9rgenos n\u00E3o fornecidas.", "language": "Idioma", "switchLanguage": "Escolher idioma", "review": "Avalia\u00E7\u00E3o", "googleReview": "Avaliar no Google", "reviewTitle": "Compartilhe sua experi\u00EAncia", "reviewCopy": "Gostou da visita? Uma avalia\u00E7\u00E3o opcional no Google ajuda o restaurante.", "reviewNotSetup": "Demonstra\u00E7\u00E3o: o restaurante n\u00E3o configurou o link de avalia\u00E7\u00F5es Google.", "notNow": "Agora n\u00E3o", "reviewAction": "Abrir avalia\u00E7\u00F5es no Google", "reviewFooter": "Opcional \u00B7 sem incentivos \u00B7 com base na sua experi\u00EAncia", "category": "Categoria", "swipe": "Deslize para o pr\u00F3ximo prato", "onMenu": "No card\u00E1pio", "selections": "op\u00E7\u00F5es", "demoMenu": "Card\u00E1pio de apresenta\u00E7\u00E3o. Pratos e pre\u00E7os propostos precisam de confirma\u00E7\u00E3o. Consulte a equipe sobre al\u00E9rgenos.", "changeTableTitle": "Escolher mesa", "tableNote": "Cada mesa tem sua sele\u00E7\u00E3o neste navegador. Os links QR s\u00E3o exemplos.", "unverifiedBadge": "Exemplo n\u00E3o verificado", "add": "Adicionar \u00E0 sele\u00E7\u00E3o", "chooseLanguage": "English", "reviewEntry": "Avalia\u00E7\u00F5es", "dismiss": "Fechar" }};
const DISH_I18N={"sushi":{"de":{"name":"Aurel Sushi Auswahl","summary":"Nigiri mit Lachs, Thunfisch und Garnele, Maki und hausgemachtes Pickles"},"es":{"name":"Selección de sushi Aurel","summary":"Nigiris de salmón, atún y langostino, makis y encurtidos"}},"garlic-shrimp":{"de":{"name":"Knoblauchgarnelen","summary":"Garnelen in Knoblauchöl mit Chili, Petersilie und geröstetem Brot"},"es":{"name":"Gambas al ajillo","summary":"Gambas con ajo, guindilla, perejil y pan tostado"}},"caesar-salad":{"de":{"name":"Caesar-Salat","summary":"Romanasalat mit Hähnchen, Parmesan und knusprigen Croutons"},"es":{"name":"Ensalada César","summary":"Lechuga romana con pollo, parmesano y picatostes"}},"taco-trio":{"de":{"name":"Taco-Trio","summary":"Drei weiche Tacos mit würziger Füllung, Salsa und Limette"},"es":{"name":"Trío de tacos","summary":"Tres tacos suaves con relleno, salsa y lima"}},"carbonara":{"de":{"name":"Carbonara","summary":"Spaghetti mit gepökeltem Schweinefleisch, Eigelb und Pecorino"},"es":{"name":"Carbonara","summary":"Espaguetis con cerdo curado, yema de huevo y pecorino"}},"margherita-pizza":{"de":{"name":"Pizza Margherita","summary":"San-Marzano-Tomaten, Mozzarella, Basilikum und Olivenöl"},"es":{"name":"Pizza margarita","summary":"Tomate San Marzano, mozzarella, albahaca y aceite de oliva"}},"truffle-risotto":{"de":{"name":"Trüffelrisotto","summary":"Cremiges Risotto mit Waldpilzen, Parmesan und Trüffel"},"es":{"name":"Risotto de trufa","summary":"Risotto cremoso con setas, parmesano y trufa"}},"house-burger":{"de":{"name":"Aurel Hausburger","summary":"Rindfleisch, gereifter Cheddar, Haussauce und Pommes"},"es":{"name":"Hamburguesa Aurel","summary":"Ternera, cheddar curado, salsa de la casa y patatas fritas"}},"aurel-steak":{"de":{"name":"Aurel Steak","summary":"Gebratenes Rindfleisch, Kartoffelpüree, Gemüse und Rotweinjus"},"es":{"name":"Filete Aurel","summary":"Ternera sellada, puré de patatas, verduras y jugo al vino tinto"}},"roasted-salmon":{"de":{"name":"Gebratener Lachs","summary":"Lachs mit Kräuterkruste, Babykartoffeln, Spargel und Zitronenbutter"},"es":{"name":"Salmón asado","summary":"Salmón con hierbas, patatas pequeñas, espárragos y mantequilla al limón"}},"tonkotsu-ramen":{"de":{"name":"Tonkotsu-Ramen","summary":"Kräftige Schweinebrühe, Nudeln, Schweinefleisch, Ei und Nori"},"es":{"name":"Ramen tonkotsu","summary":"Caldo de cerdo, fideos, cerdo, huevo y nori"}},"green-curry":{"de":{"name":"Thailändisches grünes Curry","summary":"Duftendes grünes Curry mit Gemüse, Kräutern und Jasminreis"},"es":{"name":"Curry verde tailandés","summary":"Curry verde aromático con verduras, hierbas y arroz jazmín"}},"classic-tiramisu":{"de":{"name":"Klassisches Tiramisu","summary":"Mascarpone, in Espresso getränkter Biskuit und Kakao"},"es":{"name":"Tiramisú clásico","summary":"Mascarpone, bizcocho con espresso y cacao"}},"chocolate-lava":{"de":{"name":"Schokoküchlein mit flüssigem Kern","summary":"Warmes Schokofondant mit Vanilleeis und Beeren"},"es":{"name":"Coulant de chocolate","summary":"Coulant caliente con helado de vainilla y frutos rojos"}},"yuzu-spritz":{"de":{"name":"Yuzu Sunset Spritz","summary":"Yuzu, Orangenbitter, Prosecco und Zitrusfrüchte"},"es":{"name":"Yuzu Sunset Spritz","summary":"Yuzu, bíter de naranja, prosecco y cítricos"}},"espresso-martini":{"de":{"name":"Velvet Espresso Martini","summary":"Espresso, Wodka und Kaffeelikör mit cremiger Haube"},"es":{"name":"Velvet Espresso Martini","summary":"Espresso, vodka y licor de café con crema aterciopelada"}},"lychee-highball":{"de":{"name":"Lychee Basil Highball","summary":"Litschi, Basilikum, Gin und prickelnde Limette"},"es":{"name":"Lychee Basil Highball","summary":"Lichi, albahaca, ginebra y lima con gas"}}};
const DEMO_DIETARY={"sushi":{"glutenFree":false,"lactoseFree":true,"spice":0},"garlic-shrimp":{"lactoseFree":true,"spice":1},"caesar-salad":{"spice":0},"taco-trio":{"spice":2},"carbonara":{"spice":0},"margherita-pizza":{"vegetarian":true,"spice":0},"truffle-risotto":{"vegetarian":true,"glutenFree":true,"spice":0},"house-burger":{"spice":0},"aurel-steak":{"glutenFree":true,"spice":0},"roasted-salmon":{"glutenFree":true,"spice":0},"tonkotsu-ramen":{"spice":1},"green-curry":{"vegetarian":true,"vegan":true,"glutenFree":true,"lactoseFree":true,"halal":true,"spice":2},"classic-tiramisu":{"vegetarian":true,"spice":0},"chocolate-lava":{"vegetarian":true,"spice":0},"yuzu-spritz":{"vegetarian":true,"vegan":true,"lactoseFree":true,"spice":0},"espresso-martini":{"vegetarian":true,"vegan":true,"lactoseFree":true,"spice":0},"lychee-highball":{"vegetarian":true,"vegan":true,"lactoseFree":true,"spice":0}};
const DIET_KEYS=['vegetarian','vegan','glutenFree','lactoseFree','halal','kosher'];
const FILTER_ALLERGENS=['Gluten','Milk','Eggs','Fish','Crustaceans','Molluscs','Peanuts','Tree nuts','Soy','Sesame','Celery','Mustard','Sulphites'];
const NUTRITION_I18N = {
  "en": {
    "nutrition": "Nutrition",
    "noPhoto": "No photo yet",
    "noTable": "No active table",
    "kcal": "Energy",
    "protein": "Protein",
    "carbs": "Carbohydrates",
    "fat": "Fat",
    "serving": "Serving",
    "unavailable": "Not available",
    "sampleNutrition": "Fictional sample estimates",
    "enteredNutrition": "Restaurant-entered estimates",
    "nutritionNote": "Approximate values per listed serving or menu portion. Values are unverified.",
    "calorieLimit": "Estimated calories",
    "anyCalories": "Any amount",
    "underCalories": "Under {limit} kcal",
    "calorieNote": "Only items with a calorie estimate are included when a limit is selected. Use this as a guide.",
    "portionSample": "1 plate"
  },
  "de": {
    "nutrition": "Nährwerte",
    "noPhoto": "Kein Foto verfügbar",
    "noTable": "Kein aktiver Tisch",
    "kcal": "Energie",
    "protein": "Eiweiß",
    "carbs": "Kohlenhydrate",
    "fat": "Fett",
    "serving": "Portion",
    "unavailable": "Nicht verfügbar",
    "sampleNutrition": "Fiktive Beispielschätzungen",
    "enteredNutrition": "Schätzwerte des Restaurants",
    "nutritionNote": "Ungeprüfte Richtwerte pro angegebener Portion oder Menüportion.",
    "calorieLimit": "Geschätzte Kalorien",
    "anyCalories": "Beliebig",
    "underCalories": "Unter {limit} kcal",
    "calorieNote": "Bei einer Obergrenze erscheinen nur Gerichte mit geschätztem Kalorienwert. Die Angaben dienen zur Orientierung.",
    "portionSample": "1 Teller"
  },
  "es": {
    "nutrition": "Información nutricional",
    "noPhoto": "Sin foto disponible",
    "noTable": "No hay mesas activas",
    "kcal": "Energía",
    "protein": "Proteínas",
    "carbs": "Carbohidratos",
    "fat": "Grasas",
    "serving": "Ración",
    "unavailable": "No disponible",
    "sampleNutrition": "Estimaciones ficticias de ejemplo",
    "enteredNutrition": "Estimaciones introducidas por el restaurante",
    "nutritionNote": "Valores aproximados y sin verificar por ración indicada o porción del menú.",
    "calorieLimit": "Calorías estimadas",
    "anyCalories": "Sin límite",
    "underCalories": "Menos de {limit} kcal",
    "calorieNote": "Con un límite, solo se muestran platos con una estimación de calorías. Úsala como referencia.",
    "portionSample": "1 plato"
  }
,"ru":{
    "nutrition": "\u041F\u0438\u0449\u0435\u0432\u0430\u044F \u0446\u0435\u043D\u043D\u043E\u0441\u0442\u044C",
    "noPhoto": "\u0424\u043E\u0442\u043E \u043F\u043E\u043A\u0430 \u043D\u0435\u0442",
    "noTable": "\u041D\u0435\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0433\u043E \u0441\u0442\u043E\u043B\u0430",
    "kcal": "\u042D\u043D\u0435\u0440\u0433\u0438\u044F",
    "protein": "\u0411\u0435\u043B\u043A\u0438",
    "carbs": "\u0423\u0433\u043B\u0435\u0432\u043E\u0434\u044B",
    "fat": "\u0416\u0438\u0440\u044B",
    "serving": "\u041F\u043E\u0440\u0446\u0438\u044F",
    "unavailable": "\u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445",
    "sampleNutrition": "\u0423\u0441\u043B\u043E\u0432\u043D\u044B\u0435 \u043F\u0440\u0438\u043C\u0435\u0440\u043D\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F",
    "enteredNutrition": "\u041E\u0446\u0435\u043D\u043A\u0438, \u0432\u0432\u0435\u0434\u0451\u043D\u043D\u044B\u0435 \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u043E\u043C",
    "nutritionNote": "\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u044B\u0435 \u043D\u0435\u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043D\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u043D\u0430 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u0443\u044E \u043F\u043E\u0440\u0446\u0438\u044E.",
    "calorieLimit": "\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u0430\u044F \u043A\u0430\u043B\u043E\u0440\u0438\u0439\u043D\u043E\u0441\u0442\u044C",
    "anyCalories": "\u0411\u0435\u0437 \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u0439",
    "underCalories": "\u0414\u043E {limit} \u043A\u043A\u0430\u043B",
    "calorieNote": "\u041F\u0440\u0438 \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u0438 \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u0442\u043E\u043B\u044C\u043A\u043E \u0431\u043B\u044E\u0434\u0430 \u0441 \u043E\u0446\u0435\u043D\u043A\u043E\u0439 \u043A\u0430\u043B\u043E\u0440\u0438\u0439. \u042D\u0442\u043E \u043E\u0440\u0438\u0435\u043D\u0442\u0438\u0440.",
    "portionSample": "1 \u0442\u0430\u0440\u0435\u043B\u043A\u0430"
},"fr":{
    "nutrition": "Valeurs nutritionnelles",
    "noPhoto": "Photo indisponible",
    "noTable": "Aucune table active",
    "kcal": "\u00C9nergie",
    "protein": "Prot\u00E9ines",
    "carbs": "Glucides",
    "fat": "Lipides",
    "serving": "Portion",
    "unavailable": "Non disponible",
    "sampleNutrition": "Estimations fictives d\u2019exemple",
    "enteredNutrition": "Estimations saisies par le restaurant",
    "nutritionNote": "Valeurs approximatives non v\u00E9rifi\u00E9es par portion indiqu\u00E9e.",
    "calorieLimit": "Calories estim\u00E9es",
    "anyCalories": "Sans limite",
    "underCalories": "Moins de {limit} kcal",
    "calorieNote": "Avec une limite, seuls les plats avec une estimation calorique sont affich\u00E9s. \u00C0 titre indicatif.",
    "portionSample": "1 assiette"
},"pt-BR":{
    "nutrition": "Informa\u00E7\u00E3o nutricional",
    "noPhoto": "Foto indispon\u00EDvel",
    "noTable": "Nenhuma mesa ativa",
    "kcal": "Energia",
    "protein": "Prote\u00EDnas",
    "carbs": "Carboidratos",
    "fat": "Gorduras",
    "serving": "Por\u00E7\u00E3o",
    "unavailable": "N\u00E3o dispon\u00EDvel",
    "sampleNutrition": "Estimativas fict\u00EDcias de exemplo",
    "enteredNutrition": "Estimativas inseridas pelo restaurante",
    "nutritionNote": "Valores aproximados n\u00E3o verificados por por\u00E7\u00E3o indicada.",
    "calorieLimit": "Calorias estimadas",
    "anyCalories": "Sem limite",
    "underCalories": "Menos de {limit} kcal",
    "calorieNote": "Com um limite, aparecem apenas pratos com estimativa cal\u00F3rica. Use como orienta\u00E7\u00E3o.",
    "portionSample": "1 prato"
}};
const MIZORA_I18N = {"en":{"sampleNutrition":"Estimated from menu ingredients","nutritionNote":"Estimate per menu portion. Portions and recipes are assumed; values may vary substantially.","allergenNotVerified":"Possible allergens estimated from the menu. Other allergens and cross-contact may be present. Please confirm with your server.","demoWarning":"Guidance based on menu ingredients and estimated portions. Confirm dietary needs and allergies with your server.","demoMenu":"Prices in USD. * Consuming raw or undercooked fish, shellfish or meat may increase your risk of foodborne illness. Please inform your server of any allergies.","calorieNote":"Approximate kcal per menu portion.","allergyExclude":"Possible allergens to avoid","preferences":"Your preferences","noSpiceLimit":"Any heat"},"de":{"sampleNutrition":"Aus den Menüzutaten geschätzt","nutritionNote":"Schätzung pro Menüportion. Portionsgrößen und Rezepturen sind angenommen; tatsächliche Werte können deutlich abweichen.","allergenNotVerified":"Mögliche Allergene aus der Menübeschreibung geschätzt. Weitere Allergene und Kreuzkontakt sind möglich. Bitte beim Service bestätigen.","demoWarning":"Orientierung aus Menüzutaten und geschätzten Portionen. Ernährungswünsche und Allergien beim Service bestätigen.","demoMenu":"Preise in USD. * Roher oder nicht durchgegarter Fisch, Meeresfrüchte und Fleisch können lebensmittelbedingte Erkrankungen verursachen. Bitte informiere den Service über Allergien.","calorieNote":"Ungefähre kcal pro Menüportion.","allergyExclude":"Mögliche Allergene vermeiden","preferences":"Deine Wünsche","noSpiceLimit":"Beliebig"},"es":{"sampleNutrition":"Estimación según los ingredientes","nutritionNote":"Estimación por ración del menú. Porciones y recetas supuestas; los valores reales pueden variar considerablemente.","allergenNotVerified":"Posibles alérgenos estimados según el menú. Puede haber otros alérgenos y contacto cruzado. Confirma con el personal.","demoWarning":"Orientación basada en ingredientes y raciones estimadas. Confirma tus necesidades y alergias con el personal.","demoMenu":"Precios en USD. * El pescado, marisco o carne crudos o poco cocinados pueden aumentar el riesgo de enfermedades alimentarias. Informa al personal de tus alergias.","calorieNote":"Kcal aproximadas por ración.","allergyExclude":"Posibles alérgenos a evitar","preferences":"Tus preferencias","noSpiceLimit":"Cualquiera"},"ru":{ "sampleNutrition": "\u041E\u0446\u0435\u043D\u043A\u0430 \u043F\u043E \u0438\u043D\u0433\u0440\u0435\u0434\u0438\u0435\u043D\u0442\u0430\u043C \u043C\u0435\u043D\u044E", "nutritionNote": "\u041E\u0446\u0435\u043D\u043A\u0430 \u043D\u0430 \u0443\u0441\u043B\u043E\u0432\u043D\u0443\u044E \u043F\u043E\u0440\u0446\u0438\u044E \u0438 \u0440\u0435\u0446\u0435\u043F\u0442\u0443\u0440\u0443; \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u043C\u043E\u0433\u0443\u0442 \u0441\u0438\u043B\u044C\u043D\u043E \u043E\u0442\u043B\u0438\u0447\u0430\u0442\u044C\u0441\u044F.", "allergenNotVerified": "\u0412\u043E\u0437\u043C\u043E\u0436\u043D\u044B\u0435 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u044B \u043E\u0446\u0435\u043D\u0435\u043D\u044B \u043F\u043E \u043C\u0435\u043D\u044E. \u0412\u043E\u0437\u043C\u043E\u0436\u043D\u044B \u0434\u0440\u0443\u0433\u0438\u0435 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u044B \u0438 \u043F\u0435\u0440\u0435\u043A\u0440\u0451\u0441\u0442\u043D\u044B\u0439 \u043A\u043E\u043D\u0442\u0430\u043A\u0442. \u0423\u0442\u043E\u0447\u043D\u0438\u0442\u0435 \u0443 \u043E\u0444\u0438\u0446\u0438\u0430\u043D\u0442\u0430.", "demoWarning": "\u041E\u0440\u0438\u0435\u043D\u0442\u0438\u0440 \u043F\u043E \u0438\u043D\u0433\u0440\u0435\u0434\u0438\u0435\u043D\u0442\u0430\u043C \u0438 \u0443\u0441\u043B\u043E\u0432\u043D\u044B\u043C \u043F\u043E\u0440\u0446\u0438\u044F\u043C. \u041E\u0431\u0441\u0443\u0434\u0438\u0442\u0435 \u043F\u0438\u0442\u0430\u043D\u0438\u0435 \u0438 \u0430\u043B\u043B\u0435\u0440\u0433\u0438\u0438 \u0441 \u043E\u0444\u0438\u0446\u0438\u0430\u043D\u0442\u043E\u043C.", "demoMenu": "\u0426\u0435\u043D\u044B \u0432 USD. * \u0421\u044B\u0440\u0430\u044F \u0438\u043B\u0438 \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043F\u0440\u0438\u0433\u043E\u0442\u043E\u0432\u043B\u0435\u043D\u043D\u0430\u044F \u0440\u044B\u0431\u0430, \u043C\u043E\u0440\u0435\u043F\u0440\u043E\u0434\u0443\u043A\u0442\u044B \u0438 \u043C\u044F\u0441\u043E \u043C\u043E\u0433\u0443\u0442 \u0432\u044B\u0437\u0432\u0430\u0442\u044C \u043F\u0438\u0449\u0435\u0432\u044B\u0435 \u0437\u0430\u0431\u043E\u043B\u0435\u0432\u0430\u043D\u0438\u044F. \u0421\u043E\u043E\u0431\u0449\u0438\u0442\u0435 \u043E\u0444\u0438\u0446\u0438\u0430\u043D\u0442\u0443 \u043E\u0431 \u0430\u043B\u043B\u0435\u0440\u0433\u0438\u044F\u0445.", "calorieNote": "\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u044B\u0435 \u043A\u043A\u0430\u043B \u043D\u0430 \u043F\u043E\u0440\u0446\u0438\u044E.", "allergyExclude": "\u0418\u0441\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0432\u043E\u0437\u043C\u043E\u0436\u043D\u044B\u0435 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u044B", "preferences": "\u0412\u0430\u0448\u0438 \u043F\u0440\u0435\u0434\u043F\u043E\u0447\u0442\u0435\u043D\u0438\u044F", "noSpiceLimit": "\u041B\u044E\u0431\u0430\u044F \u043E\u0441\u0442\u0440\u043E\u0442\u0430" },"fr":{ "sampleNutrition": "Estimation selon les ingr\u00E9dients", "nutritionNote": "Estimation par portion suppos\u00E9e. Recettes et portions peuvent varier consid\u00E9rablement.", "allergenNotVerified": "Allerg\u00E8nes possibles estim\u00E9s selon la carte. D\u2019autres allerg\u00E8nes et contacts crois\u00E9s sont possibles. Confirmez avec votre serveur.", "demoWarning": "Indications selon les ingr\u00E9dients et portions estim\u00E9es. Confirmez vos besoins et allergies avec votre serveur.", "demoMenu": "Prix en USD. * Le poisson, les fruits de mer ou la viande crus ou peu cuits peuvent augmenter le risque d\u2019intoxication alimentaire. Signalez vos allergies au serveur.", "calorieNote": "Kcal approximatives par portion.", "allergyExclude": "Allerg\u00E8nes possibles \u00E0 \u00E9viter", "preferences": "Vos pr\u00E9f\u00E9rences", "noSpiceLimit": "Sans limite de piquant" },"pt-BR":{ "sampleNutrition": "Estimativa pelos ingredientes", "nutritionNote": "Estimativa por por\u00E7\u00E3o suposta. Receitas e por\u00E7\u00F5es podem variar bastante.", "allergenNotVerified": "Poss\u00EDveis al\u00E9rgenos estimados pelo card\u00E1pio. Pode haver outros al\u00E9rgenos e contato cruzado. Confirme com o atendente.", "demoWarning": "Orienta\u00E7\u00E3o por ingredientes e por\u00E7\u00F5es estimadas. Confirme necessidades e alergias com o atendente.", "demoMenu": "Pre\u00E7os em USD. * Peixes, frutos do mar ou carnes crus ou malpassados podem aumentar o risco de doen\u00E7as alimentares. Informe suas alergias ao atendente.", "calorieNote": "Kcal aproximadas por por\u00E7\u00E3o.", "allergyExclude": "Poss\u00EDveis al\u00E9rgenos a evitar", "preferences": "Suas prefer\u00EAncias", "noSpiceLimit": "Qualquer pic\u00E2ncia" }};
const ICON_COPY={
 en:{priceHint:'Max price per dish',declarationWarning:'Allergen filters use listed information, including unconfirmed estimates. Results do not confirm a dish is allergen-free. Dietary preferences require restaurant-confirmed information.',lactoseNote:'Lactose-free does not mean milk-allergen-free. Halal is a restaurant declaration, not certification.'},
 de:{priceHint:'Höchstpreis pro Gericht',declarationWarning:'Allergenfilter nutzen die hinterlegten Angaben, auch unbestätigte Schätzungen. Ergebnisse bestätigen keine Allergenfreiheit. Ernährungswünsche benötigen bestätigte Restaurantangaben.',lactoseNote:'Laktosefrei bedeutet nicht milchallergenfrei. Halal ist eine Restaurantangabe, keine Zertifizierung.'},
 es:{priceHint:'Precio máximo por plato',declarationWarning:'Los filtros de alérgenos usan los datos indicados, incluidas estimaciones sin confirmar. Los resultados no confirman la ausencia de alérgenos. Las preferencias dietéticas requieren datos confirmados por el restaurante.',lactoseNote:'Sin lactosa no significa libre de alérgenos de la leche. Halal es una declaración del restaurante, no una certificación.'}
,"ru":{ priceHint: "\u041C\u0430\u043A\u0441\u0438\u043C\u0430\u043B\u044C\u043D\u0430\u044F \u0446\u0435\u043D\u0430 \u0431\u043B\u044E\u0434\u0430", declarationWarning: "\u0424\u0438\u043B\u044C\u0442\u0440\u044B \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u044B\u0435 \u0441\u0432\u0435\u0434\u0435\u043D\u0438\u044F, \u0432\u043A\u043B\u044E\u0447\u0430\u044F \u043D\u0435\u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0451\u043D\u043D\u044B\u0435 \u043E\u0446\u0435\u043D\u043A\u0438. \u041E\u043D\u0438 \u043D\u0435 \u0433\u0430\u0440\u0430\u043D\u0442\u0438\u0440\u0443\u044E\u0442 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0438\u0435 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u043E\u0432. \u041F\u0438\u0449\u0435\u0432\u044B\u0435 \u043F\u0440\u0435\u0434\u043F\u043E\u0447\u0442\u0435\u043D\u0438\u044F \u0442\u0440\u0435\u0431\u0443\u044E\u0442 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u0430.", lactoseNote: "\u0411\u0435\u0437 \u043B\u0430\u043A\u0442\u043E\u0437\u044B \u043D\u0435 \u0437\u043D\u0430\u0447\u0438\u0442 \u0431\u0435\u0437 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u043E\u0432 \u043C\u043E\u043B\u043E\u043A\u0430. \u0425\u0430\u043B\u044F\u043B\u044C \u2014 \u0437\u0430\u044F\u0432\u043B\u0435\u043D\u0438\u0435 \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u0430, \u0430 \u043D\u0435 \u0441\u0435\u0440\u0442\u0438\u0444\u0438\u043A\u0430\u0446\u0438\u044F." },"fr":{ priceHint: "Prix maximal par plat", declarationWarning: "Les filtres utilisent les donn\u00E9es indiqu\u00E9es, y compris les estimations non confirm\u00E9es. Ils ne garantissent pas l\u2019absence d\u2019allerg\u00E8nes. Les pr\u00E9f\u00E9rences n\u00E9cessitent une confirmation du restaurant.", lactoseNote: "Sans lactose ne signifie pas sans allerg\u00E8nes du lait. Halal est une d\u00E9claration du restaurant, pas une certification." },"pt-BR":{ priceHint: "Pre\u00E7o m\u00E1ximo por prato", declarationWarning: "Filtros usam dados indicados, inclusive estimativas n\u00E3o confirmadas. N\u00E3o garantem aus\u00EAncia de al\u00E9rgenos. Prefer\u00EAncias exigem confirma\u00E7\u00E3o do restaurante.", lactoseNote: "Sem lactose n\u00E3o significa sem al\u00E9rgenos do leite. Halal \u00E9 uma declara\u00E7\u00E3o do restaurante, n\u00E3o uma certifica\u00E7\u00E3o." }};
const WISHLIST_I18N={
 en:{wishlist:'Wishlist',saveDish:'Add to wishlist',removeDish:'Remove from wishlist',savedDish:'Saved to wishlist',removedDish:'Removed from wishlist',wishlistEmpty:'Your next favourites',wishlistHint:'Save the dishes you would love to try.',menuReturn:'Menu',shareDish:'Share dish',linkCopied:'Link copied',shareFailed:'Unable to share or copy this link',unavailable:'Currently unavailable'},
 de:{wishlist:'Merkliste',saveDish:'Auf die Merkliste',removeDish:'Von der Merkliste entfernen',savedDish:'Auf der Merkliste gespeichert',removedDish:'Von der Merkliste entfernt',wishlistEmpty:'Deine nächsten Lieblingsgerichte',wishlistHint:'Merke dir die Gerichte, die du probieren möchtest.',menuReturn:'Menü',shareDish:'Gericht teilen',linkCopied:'Link kopiert',shareFailed:'Link konnte nicht geteilt oder kopiert werden',unavailable:'Zurzeit nicht verfügbar'},
 es:{wishlist:'Favoritos',saveDish:'Guardar en favoritos',removeDish:'Quitar de favoritos',savedDish:'Guardado en favoritos',removedDish:'Eliminado de favoritos',wishlistEmpty:'Tus próximos favoritos',wishlistHint:'Guarda los platos que te gustaría probar.',menuReturn:'Menú',shareDish:'Compartir plato',linkCopied:'Enlace copiado',shareFailed:'No se pudo compartir ni copiar el enlace',unavailable:'No disponible actualmente'}
,"ru":{ wishlist: "\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435", saveDish: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0432 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435", removeDish: "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E", savedDish: "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \u0432 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435", removedDish: "\u0423\u0434\u0430\u043B\u0435\u043D\u043E \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E", wishlistEmpty: "\u0412\u0430\u0448\u0438 \u0431\u0443\u0434\u0443\u0449\u0438\u0435 \u043B\u044E\u0431\u0438\u043C\u044B\u0435 \u0431\u043B\u044E\u0434\u0430", wishlistHint: "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0435 \u0431\u043B\u044E\u0434\u0430, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u0445\u043E\u0442\u0438\u0442\u0435 \u043F\u043E\u043F\u0440\u043E\u0431\u043E\u0432\u0430\u0442\u044C.", menuReturn: "\u041C\u0435\u043D\u044E", shareDish: "\u041F\u043E\u0434\u0435\u043B\u0438\u0442\u044C\u0441\u044F \u0431\u043B\u044E\u0434\u043E\u043C", linkCopied: "\u0421\u0441\u044B\u043B\u043A\u0430 \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u0430", shareFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u0438\u043B\u0438 \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443", unavailable: "\u0421\u0435\u0439\u0447\u0430\u0441 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E" },"fr":{ wishlist: "Envies", saveDish: "Ajouter aux envies", removeDish: "Retirer des envies", savedDish: "Ajout\u00E9 aux envies", removedDish: "Retir\u00E9 des envies", wishlistEmpty: "Vos prochains coups de c\u0153ur", wishlistHint: "Gardez les plats que vous aimeriez go\u00FBter.", menuReturn: "Carte", shareDish: "Partager ce plat", linkCopied: "Lien copi\u00E9", shareFailed: "Impossible de partager ou copier ce lien", unavailable: "Actuellement indisponible" },"pt-BR":{ wishlist: "Favoritos", saveDish: "Adicionar aos favoritos", removeDish: "Remover dos favoritos", savedDish: "Adicionado aos favoritos", removedDish: "Removido dos favoritos", wishlistEmpty: "Seus pr\u00F3ximos favoritos", wishlistHint: "Salve os pratos que gostaria de provar.", menuReturn: "Card\u00E1pio", shareDish: "Compartilhar prato", linkCopied: "Link copiado", shareFailed: "N\u00E3o foi poss\u00EDvel compartilhar ou copiar o link", unavailable: "Indispon\u00EDvel no momento" }};
const EXPLORE_I18N={en:{swipe:'Swipe up / down',previousDish:'Previous dish',nextDish:'Next dish'},de:{swipe:'Nach oben / unten wischen',previousDish:'Vorheriges Gericht',nextDish:'Nächstes Gericht'},es:{swipe:'Desliza arriba / abajo',previousDish:'Plato anterior',nextDish:'Siguiente plato'},"ru":{ swipe: "\u041B\u0438\u0441\u0442\u0430\u0439\u0442\u0435 \u0432\u0432\u0435\u0440\u0445 / \u0432\u043D\u0438\u0437", previousDish: "\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0435\u0435 \u0431\u043B\u044E\u0434\u043E", nextDish: "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0435 \u0431\u043B\u044E\u0434\u043E" },"fr":{ swipe: "Balayez vers le haut / le bas", previousDish: "Plat pr\u00E9c\u00E9dent", nextDish: "Plat suivant" },"pt-BR":{ swipe: "Deslize para cima / baixo", previousDish: "Prato anterior", nextDish: "Pr\u00F3ximo prato" }};
function tr(key){if(club&&key==='demoMenu')return MIZORA_I18N[ui.lang].demoMenu.replace('USD','EUR');if(reactions&&key==='saveDish')return reactions.labels[ui.lang][1];if(key==='kosher')return guestIconEntry('kosher')?.short[ui.lang]||'Kosher';if(key==='backTo')return {en:'Back to',de:'Zurück zu',es:'Volver a',"ru":"\u041D\u0430\u0437\u0430\u0434:","fr":"Retour :","pt-BR":"Voltar para"}[ui.lang];return ICON_COPY[ui.lang]?.[key] || WISHLIST_I18N[ui.lang]?.[key] || EXPLORE_I18N[ui.lang]?.[key] || (restaurantProfile && MIZORA_I18N[ui.lang]?.[key]) || NUTRITION_I18N[ui.lang]?.[key]||UI_I18N[ui.lang]?.[key]||ICON_COPY.en?.[key]||WISHLIST_I18N.en?.[key]||EXPLORE_I18N.en?.[key]||(restaurantProfile&&MIZORA_I18N.en?.[key])||NUTRITION_I18N.en?.[key]||UI_I18N.en[key]||key;}
function dishText(d,key){const saved=d?.translations?.[ui.lang]?.[key]||DISH_I18N[d?.id]?.[ui.lang]?.[key];if(saved)return saved;const seed=SEED.find(item=>item.id===d?.id);return (seed&&d?.[key]===seed[key]?seed.translations?.[ui.lang]?.[key]:null)||d?.[key]||'';}
function catCollectionLabel(id){const c=restaurantProfile.mainMenu.collections.find(c=>c.id===id);return c?.[ui.lang]||c?.name||'';}
function catLabel(id){const category=CATS.find(c=>c.id===id);return restaurantProfile ? category?.[ui.lang] || category?.name || id : tr(id)||catsName(id);}
function seedDietary(d){return {vegetarian:false,vegan:false,glutenFree:false,lactoseFree:false,halal:false,spice:0,...(DEMO_DIETARY[d.id]||{}),...(d.dietary||{})};}
const CALORIE_LIMITS = [300, 500, 700];
const emptyFilters = () => ({vegetarian:false,vegan:false,glutenFree:false,lactoseFree:false,halal:false,kosher:false,spice:null,exclude:[],calorie:null,price:null});
function activeFilterCount(){return DIET_KEYS.filter(k=>ui.guestFilters[k]).length+ui.guestFilters.exclude.length+(ui.guestFilters.spice!==null?1:0)+(ui.guestFilters.calorie!==null?1:0)+(restaurantProfile&&ui.category!=='all'?1:0)+(ui.guestFilters.price!==null?1:0);}
function canShow(d){const f=ui.guestFilters;if(restaurantProfile)return matchesMenuSearch(d,{preferences:DIET_KEYS.filter(k=>f[k]),exclude:f.exclude,spice:f.spice,calorie:f.calorie,price:f.price});if(f.kosher&&(d.kosherVerified!==true||d.dietary?.kosher!==true))return false;const profile=seedDietary(d);if(DIET_KEYS.some(k=>f[k]&&!profile[k]))return false;if(restaurantProfile&&f.spice!==null&&typeof d.dietary?.spice!=='number')return false;if(f.exclude.some(a=>(d.allergens||[]).includes(a)))return false;if(f.spice!==null&&Number(profile.spice)>f.spice)return false;return matchesCalorieLimit(d.nutrition,f.calorie);}
function ensureGuestSelected(){const l=listed();if(!l.some(x=>x.id===ui.selected))ui.selected=l[0]?.id||null;}
function reviewLink(){return typeof db.reviewUrl==='string'&&db.reviewEnabled!==false?db.reviewUrl:'';}
function validReviewUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&(/^(?:[a-z0-9-]+\.)?google\.(?:com|es|de|fr|it|co\.uk)$/.test(u.hostname)||['g.page','g.co','maps.app.goo.gl'].includes(u.hostname));}catch{return false;}}

const pad=n=>String(n).padStart(2,'0');
function dishPhoto(d, ratio, { className = '', alt = '', position = '', lazy = false } = {}) {
  const url = d.customPhoto || d.media?.[ratio] || (!studio&&SEED.some(item => item.id === d.id) ? `assets/${ratio}/${d.id}.webp` : '');
  if (!url) return `<span class="photo-unavailable">${e(ui.surface === 'guest' ? tr('noPhoto') : 'No photo yet')}</span>`;
  if(ratio==='explore'&&(d.media?.exploreFrame||d.kind==='drink'&&d.media?.backdrop)&&!d.customPhoto){
    const frame=d.media.exploreFrame;
    return `<img class="${e(className)} explore-full-image" src="${e(frame?.image||d.media.backdrop)}" alt="${e(alt)}" style="--explore-position:${e(frame?.position||d.media.exploreObjectPosition||'50% 50%')};--explore-scale:${Number(frame?.scale)||1}" draggable="false">`;
  }
    if(d.kind==='drink'&&d.media?.backdrop&&!d.customPhoto){
    const subjectPosition=ratio==='explore'?d.media.exploreObjectPosition:d.media.overviewObjectPosition;
    return `<span class="drink-photo ${e(className)} ${ratio==='explore'?'drink-explore':'drink-overview'}" style="--drink-backdrop:url('${e(d.media.backdrop)}');--drink-position:${e(subjectPosition||'50% 50%')};--drink-x:${e(subjectPosition?.split(' ')[0]||'50%')}"><img class="drink-subject" src="${e(url)}" alt="${e(alt)}" ${lazy?'loading="lazy"':''} draggable="false"></span>`;
  }
  const framing = restaurantProfile?.dishes.find(item=>item.id===d.id)?.presentation;
  let photoStyle = position ? 'object-position:'+position+';' : '';
  if (framing && ratio==='explore') {
    photoStyle += '--photo-scale:'+framing.scale+';--photo-x:'+framing.x+'%;--photo-y:'+framing.y+'%;--photo-light:'+framing.brightness+';';
  }
  return `<img src="${e(url)}" alt="${e(alt)}"${className ? ` class="${className}"` : ''}${photoStyle ? ` style="${e(photoStyle)}"` : ''}${lazy ? ' loading="lazy"' : ''} draggable="false">`;
}
function exploreVisual(d){
 const still=dishPhoto(d,'explore',{className:'hero-image',alt:dishText(d,'name'),position:EXPLORE_FOCUS[d.id]||'center center'});
 const video=d.customPhoto?null:d.media?.exploreVideo;
 if(!video)return still;
 const loadingPoster=video.loadingPoster||video.poster;
 return `<div class="explore-media" style="--explore-position:${e(video.position)};--explore-scale:${Number(video.scale)||1}"><img class="explore-poster" src="${e(loadingPoster)}" alt="${e(dishText(d,'name'))}" draggable="false"><video class="explore-video" data-explore-video="${e(d.id)}" data-src="${e(video.src)}" data-fallback-poster="${e(video.poster)}" poster="${e(loadingPoster)}" muted loop playsinline webkit-playsinline preload="none" aria-hidden="true" disablepictureinpicture disableremoteplayback></video></div>`;
}
const DEFAULT_DB = {
  restaurant: restaurantProfile?.name || 'Aurel House', tagline: restaurantProfile?.tagline || 'Restaurant & Bar', theme: defaultTheme,
  fm04ImportRevision:1,
  dishes: applyDemoFoodProfile(SEED.map(d => ({ ...d, nutrition: d.nutrition || SAMPLE_NUTRITION[d.id] || null })),SEED,demoFoodProfile),
  menuRevision: restaurantProfile?.menuRevision || 0,
  drinkImportVersion:drinkCatalog?.importVersion||0,
  drinkPresentationRevision:1,
  charges:restaurantChargeDefaults(restaurantId),chargeSeedRevision:4,chargeOwnerEdited:false,
  tables: Array.from({ length: 12 }, (_, i) => ({ number: i + 1, active: true })),
  carts: {}, mediaRequests: {}, mediaRequestLog: [], guestLang: 'en', reviewUrl: '', reviewEnabled: true, instagramUrl:'', websiteUrl:'', tiktokUrl:'', facebookUrl:'', restaurantEvents:[],
  events: { byLanguage:{}, byDay:{}, views: 0, opens: 0, adds: 0, cartViews: 0, qrPreviews: 0, byDish: {}, byTable: {}, measuredViews: 0, viewsWithAdd: 0, dishViews: {} },
};
function loadDB() {
  const baseline = clone(DEFAULT_DB);
  if(studio){
    const {moments:_,...saved}=studio.settings;
    return {...baseline,...saved,restaurant:restaurantProfile.name,tagline:restaurantProfile.tagline,
      dishes:clone(restaurantProfile.dishes),guestLang:localStorage.getItem(DB_KEY+':lang')||'en'};
  }
  try {
    const current = localStorage.getItem(DB_KEY);
    const stored = JSON.parse(current ?? (restaurantProfile ? null : localStorage.getItem(M0_DB_KEY)) ?? 'null');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return baseline;
    if (restaurantProfile && stored.menuRevision !== restaurantProfile.menuRevision) {
      const backupKey = DB_KEY + ':before-menu-revision-2';
      if (!localStorage.getItem(backupKey)) localStorage.setItem(backupKey,JSON.stringify(stored));
      const oldDishes = Array.isArray(stored.dishes) ? stored.dishes : [];
      stored.dishes = baseline.dishes.map(d => {
        const previous=oldDishes.find(item=>item.id===d.id);
        return {...d,...(previous?.customPhoto ? {customPhoto:previous.customPhoto} : {}),live:previous?.live ?? d.live};
      }).concat(oldDishes.filter(d=>(!club||!d.id.startsWith('luma-'))&&!baseline.dishes.some(seed=>seed.id===d.id)));
      stored.menuRevision=restaurantProfile.menuRevision;
    }
    const { studioLooks, ...content } = stored;
    const chargeDefaults=resolveRestaurantCharges(restaurantId,stored.charges,stored.chargeSeedRevision,stored.chargeOwnerEdited===true);
    if(restaurantProfile&&stored.chargeSeedRevision!==chargeDefaults.chargeSeedRevision){
      try{localStorage.setItem(DB_KEY,JSON.stringify({...stored,...chargeDefaults}));}catch{/* Preserve the migrated settings without resetting other local records. */}
    }
    if(drinkCatalog&&stored.drinkImportVersion!==drinkCatalog.importVersion){
      const existing=Array.isArray(stored.dishes)?stored.dishes:baseline.dishes;
      content.dishes=[...existing,...drinkCatalog.dishes.filter(d=>!existing.some(item=>item.id===d.id))];
      content.drinkImportVersion=drinkCatalog.importVersion;
    }
    if(restaurantProfile){
      content.dishes=mergeMenuExpansion(content.dishes??baseline.dishes,baseline.dishes,restaurantProfile.expansionFm04Ids??[],stored.fm04ImportRevision);
      content.fm04ImportRevision=1;
      if(stored.fm04ImportRevision!==1)try{localStorage.setItem(DB_KEY,JSON.stringify({...stored,dishes:content.dishes,fm04ImportRevision:1}));}catch{}
    }
    return {
      ...baseline, ...content,
      theme: normalizeTheme(stored.theme),
      restaurantEvents:Array.isArray(stored.restaurantEvents)?stored.restaurantEvents:[],
      mediaRequestLog:Array.isArray(stored.mediaRequestLog)?stored.mediaRequestLog:[],
      events: { ...baseline.events, ...stored.events },
      dishes: Array.isArray(content.dishes) ? (restaurantProfile ? applyDemoFoodProfile(applyMenuEstimates(refreshMenuOrganization(refreshDefaultDishNames(refreshMenuPresentation(content.dishes,baseline.dishes,stored.drinkPresentationRevision!==1),baseline.dishes),baseline.dishes),baseline.dishes),SEED,demoFoodProfile) : content.dishes) : baseline.dishes,
      ...chargeDefaults,
      drinkPresentationRevision:1,
      tables: Array.isArray(stored.tables) ? stored.tables : baseline.tables,
    };
  } catch { return baseline; }
}
let db=loadDB();
const presentation=!studio&&(club||restaurantId==='mizora');
const reportPreview=studio?.previewData??(presentation?previewReport(restaurantId):null);
const reactions=studio?.engagement??(presentation?previewReactions(restaurantId,()=>db.dishes):null);
if(presentation)await reactions.refresh();
const entryParams=new URLSearchParams(location.search);
const entryDish=restaurantProfile&&db.dishes.find(d=>d.id===entryParams.get('dish')&&d.live);
const entryLanguage=['en','de','es','ru','fr','pt-BR'].includes(entryParams.get('lang'))?entryParams.get('lang'):null;
const queryTable=(()=>{try{return new URLSearchParams(location.search).get('table')}catch{return null}})();
const embedMode=studio?.mode||(()=>{try{const x=new URLSearchParams(location.search).get('embed');return x==='guest'||x==='owner'?x:location.pathname==='/guest'?'guest':location.pathname==='/owner'?'owner':''}catch{return ''}})();
document.body.dataset.embed=embedMode;
document.body.dataset.restaurant=studio||club?'mizora':restaurantId;
if(club){document.body.dataset.club='cala-luma';document.title='CALA LUMA · '+(embedMode==='owner'?'Owner Control':'Beach Club Marbella');}
const simpleVenue=studio&&!restaurantProfile.mainMenu.collections.length;
if(simpleVenue) document.body.dataset.simple='true';
const backgroundPreview=entryParams.get('background');
document.body.dataset.background=['original','refresh'].includes(backgroundPreview)?backgroundPreview:'warm';
const typePreview=entryParams.get('type');
if(typePreview!=='current')document.body.dataset.typePreview=typePreview==='georgia-bold'?'georgia-bold':'georgia-regular';
document.title='Foodie by Atticoo · '+(restaurantProfile?.name || 'Aurel House');
let ui = {
  lang: entryLanguage || (['en','de','es','ru','fr','pt-BR'].includes(db.guestLang) ? db.guestLang : 'en'), guestFilters: emptyFilters(),
  surface: 'guest', mode: restaurantProfile&&!entryDish?(entryParams.get('view')==='overview'?'overview':'main-menu'):'explore', category: 'all', selected: entryDish?.id || (restaurantProfile ? (club?SEED[0].id:'mizora-03') : 'roasted-salmon'), table: Number(queryTable) || 7,
  ownerTab: 'menu', filter: 'all', search: '', editor: null, modal: null,
  overviewScroll: 0, categoryScroll: 0, toast: '', filterScroll: 0, filterResetOverview: false,
  appearanceDraft: null, appearanceStatus: '', mediaDish: null, detailTab: 'allergens', viewAdded: false,
  mainMenuCollection:null,mainMenuScroll:0,detailReturn:null,
};
if (!db.tables.some(t => t.active && t.number === ui.table)) ui.table = db.tables.find(t => t.active)?.number ?? null;
if(embedMode)ui.surface=embedMode;
ui.welcome=!!restaurantProfile&&!simpleVenue&&!salesContext&&ui.surface==='guest';
const root=document.getElementById('app');
const exploreMedia=new ExploreMediaController(root);
const mainMenuMedia=new MainMenuVideoController(root);
const guestNavigation=restaurantProfile?new GuestNavigationController(restaurantId,snapshot=>{if(ui.surface!=='guest')return;Object.assign(ui,snapshot);ui.pairingVisited=null;ui.welcome=false;ui.modal=null;ui.filterResetOverview=false;render({historyRestore:true});}):null;
if(restaurantProfile){
 const restored=guestNavigation.initial();
 if(restored&&ui.surface==='guest'){Object.assign(ui,restored);ui.welcome=false;}
 else {
  if(restaurantProfile.mainMenu.collections.some(c=>c.id===entryParams.get('collection')))ui.mainMenuCollection=entryParams.get('collection');
  if(CATS.some(c=>c.id===entryParams.get('category')))ui.category=entryParams.get('category');
 }
}
if(simpleVenue&&ui.mode==='main-menu')ui.mode='overview';
if(presentation){
 ui.analyticsSource='example';
 const days=Number(entryParams.get('days'));
 ui.analyticsDays=[7,14,30].includes(days)?days:7;
 if(ui.surface==='owner'&&entryParams.get('tab')==='analytics')ui.ownerTab='analytics';
}
if(studio&&ui.surface==='owner'){
 ui.analyticsSource=studio.source;ui.analyticsDays=studio.days;
 if(entryParams.get('tab')==='analytics')ui.ownerTab='analytics';
}
let storageEnabled=true,toastTimer=null;
const analyticsStorage={
 getItem:key=>localStorage.getItem(key),
 setItem:(key,value)=>{
  if(studio?.preview)return;
  if(studio){
   const event=JSON.parse(value);
   studio.track(event);
   if(event.event_type==='filters_applied'||attribution(event))return;
  }
  localStorage.setItem(key,value);
 },
 removeItem:key=>localStorage.removeItem(key),key:index=>localStorage.key(index),get length(){return localStorage.length;}
};
const analyticsSessionStorage=studio?.preview?{getItem:()=>null,setItem:()=>{}}:{getItem:key=>sessionStorage.getItem(key),setItem:(key,value)=>sessionStorage.setItem(key,value)};
const analyticsRepository=new LocalAnalyticsRepository(analyticsStorage,restaurantId);
const analyticsRecorder=new AnalyticsRecorder(analyticsRepository,analyticsSessionStorage,restaurantId);
const analyticsImpressions=new QualifiedImpressions((id,mode)=>{
  if(syncAnalyticsContext())analyticsRecorder.impression(id,mode);
});
function syncAnalyticsContext(){
  if(ui.surface!=='guest'||ui.welcome)return false;
  if(restaurantProfile&&ui.table!==null&&(!currentTableVisit||currentTableVisit.table!==ui.table||!tableVisitIsActive(currentTableVisit,Date.now())))return false;
  const prior=analyticsRecorder.session?.id;
  const visit=ui.table!==null?currentTableVisit:null;
  const changed=analyticsRecorder.context(visit?String(visit.table):null,visit?.id??null);
  if(prior&&changed)analyticsRecorder.record('menu_open',null,{language:ui.lang});
  return true;
}
function recordGuestAnalytics(type,id,metadata){
  if(ui.surface!=='guest'||ui.welcome)return;
  if(syncAnalyticsContext())analyticsRecorder.record(type,id,metadata);
  else {
    const table=ui.table;
    void reconcileTableVisit().then(()=>{if(ui.table===table&&syncAnalyticsContext())analyticsRecorder.record(type,id,metadata);}).catch(()=>{});
  }
}
let pairObserver;
const pairTimers=new Map(), seenPairs=new Set();
function stopPairObserver(){
 pairObserver?.disconnect();
 pairObserver=null;
 pairTimers.forEach(timer=>clearTimeout(timer));
 pairTimers.clear();
}
function observePairings(){
 stopPairObserver();
 if(!filterReportsEnabled||studio?.preview||ui.surface!=='guest'||ui.mode!=='explore'||ui.welcome||document.hidden||
    (ui.modal&&ui.modal!=='pairings')||!window.IntersectionObserver)return;
 const nodes=root.querySelectorAll(ui.modal?'.pair-option':'.pair-lead');
 if(!nodes.length||!syncAnalyticsContext())return;
 const session=analyticsRecorder.session.id,source=ui.selected;
 const observer=new IntersectionObserver(entries=>{
  if(pairObserver!==observer)return;
  for(const entry of entries){
   const node=entry.target;
   clearTimeout(pairTimers.get(node));
   pairTimers.delete(node);
   if(!entry.isIntersecting||entry.intersectionRatio<.5)continue;
   const pairing=guestPairings(source).find(p=>p.id===node.dataset.id);
   if(!pairing)continue;
   const ref={source,scope:pairing.scope},key=session+pairKey(ref,pairing.targetId);
   if(seenPairs.has(key))continue;
   pairTimers.set(node,setTimeout(()=>{
    pairTimers.delete(node);
    if(node.isConnected&&!document.hidden&&ui.selected===source&&syncAnalyticsContext()&&analyticsRecorder.session.id===session&&
       analyticsRecorder.record('pairing_seen',pairing.targetId,ref))seenPairs.add(key);
   },1000));
  }
 },{threshold:.5});
 pairObserver=observer;
 nodes.forEach(node=>observer.observe(node));
}
function observeAnalyticsImpressions(){
  observePairings();
  if(ui.surface!=='guest'||ui.mode==='main-menu'||ui.welcome||ui.modal||document.hidden){studio?.engagement?.focus();analyticsImpressions.stop();momentObserver.disconnect();return;}
  if(!syncAnalyticsContext()){studio?.engagement?.focus();analyticsImpressions.stop();momentObserver.disconnect();return;}
  studio?.engagement?.focus(ui.mode==='explore'?ui.selected||'':'',analyticsRecorder.session.id);
  analyticsImpressions.observe(root,ui.mode,analyticsRecorder.session.id,()=>ui.surface==='guest'&&!ui.modal);observeMoments();
}
function save(){
 if(studio){
  if(ui.surface==='owner')studio.save(db,moments);
  else localStorage.setItem(DB_KEY+':lang',ui.lang);
  return;
 }
 try{localStorage.setItem(DB_KEY,JSON.stringify(db));storageEnabled=true}catch(ex){storageEnabled=false;console.warn('Local storage not available',ex);return;}
 if(localImpact&&ui.surface==='owner'){
  if(ui.ownerTab==='menu')recordChanges(()=>checkCoverage(impactMenu));
  impactMenu=db.dishes.map(d=>({...d}));
 }
}
function dish(id){return db.dishes.find(d=>d.id===id)}
function allLive(){return db.dishes.filter(d=>restaurantProfile?itemAvailable(d,moments,Date.now()):d.live)}
function filterPool(category,collection,moment){
 const offer=moment&&moments.campaigns.find(c=>c.id===moment);
 return allLive().filter(d=>(!category||d.category===category)&&(!restaurantProfile||belongsToCollection(d,collection))&&(!moment||offer?.items.some(item=>item.itemId===d.id)));
}
function listed(){const items=filterPool(ui.category==='all'?null:ui.category,ui.mainMenuCollection,ui.momentFilter).filter(canShow);return restaurantProfile?sortMenuItems(items,restaurantProfile.mainMenu.sectionOrder):items;}
function describeFilterSearch(criteria,category=null,collection=null,moment=null){
 return searchSnapshot(filterPool(category,collection,moment),criteria,
   {category,collection,special:!!moment,currency:restaurantProfile.currency||'EUR'},matchesMenuSearch);
}
function matchesMenuSearch(d,f){
 return matchesDeclaredGuestFilters({...d,price:f.price===null?d.price:guestPrice(d)},f,MIZORA_ALLERGENS,true);
}
function recordFilterSearch(){
 if(!restaurantProfile||studio?.preview||ui.surface!=='guest'||ui.modal!=='filters'||!filterReportsEnabled)return;
 const {exclude,price,calorie,spice}=ui.guestFilters,preferences=DIET_KEYS.filter(k=>ui.guestFilters[k]);
 if(!preferences.length&&!exclude.length&&[price,calorie,spice].every(v=>v===null))return;
 if(syncAnalyticsContext())analyticsRecorder.search(describeFilterSearch({preferences,exclude,price,calorie,spice},ui.category==='all'?null:ui.category,ui.mainMenuCollection,ui.momentFilter));
}
function guestPrice(d){if(!restaurantProfile)return d.price;const active=currentMomentOffers(),key=d.id+':'+d.price+':'+d.pricing?.priceCents;if(!momentPrices.has(key))momentPrices.set(key,itemPrice(d,moments,Date.now(),active).priceCents/100);return momentPrices.get(key);}
function setBasePrice(d,price){d.price=price;if(d.kind==='drink'||d.pricing)d.pricing={currency:restaurantProfile.currency,priceCents:Math.round(price*100),source:'proposed_demo',verified:false};}
function drinkReady(d){return !!d&&(d.kind!=='drink'||(d.serving?.format&&Number.isSafeInteger(d.pricing?.priceCents)&&d.pricing.priceCents>=0));}
function chosen(){return listed().find(d=>d.id===ui.selected)||listed()[0]||null}
function currentCart(){const key=pad(ui.table);return db.carts[key]||{}}
function cartCount(){return Object.values(currentCart()).reduce((s,n)=>s+Number(n||0),0)}
function cartAmount(cart){return Object.entries(cart).reduce((cents,[id,qty])=>cents+Math.round((dish(id)?guestPrice(dish(id)):0)*100)*qty,0)/100;}
function cartTotal(){return cartAmount(currentCart());}
function event(key,dishId) {
  const type={views:'menu_open',language:'language_selected',opens:'dish_interaction'}[key];
  if(type)recordGuestAnalytics(type,dishId||null,key==='opens'?{kind:'open'}:{language:ui.lang});
  db.events[key] = (db.events[key] || 0) + 1;
  if (key === 'views' || key === 'language') {
    db.events.byLanguage ??= {};
    db.events.byLanguage[ui.lang]=(Number(db.events.byLanguage[ui.lang])||0)+1;
  }
  if (key === 'views') {
    const now=new Date();const day=[now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
    db.events.byDay ??= {};db.events.byDay[day]=(Number(db.events.byDay[day])||0)+1;
    db.events.measuredViews++;
    ui.viewAdded = false;
  }
  if (key === 'adds' && !ui.viewAdded) {
    db.events.viewsWithAdd++;
    ui.viewAdded = true;
  }
  if (key === 'opens' && dishId) db.events.dishViews[dishId] = (db.events.dishViews[dishId] || 0) + 1;
  if (ui.table !== null) {
    const table = pad(ui.table);
    db.events.byTable[table] = (db.events.byTable[table] || 0) + 1;
  }
  save();
}
function setToast(s){ui.toast=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{ui.toast='';document.querySelector('.floating-toast')?.remove()},2800)}
const tableWishlistKey=DB_KEY+':table-visits:v1';
const WISHLIST_VISIT_COPY={
 en:{title:'Our Wishlist',shared:'Shared table selection',items:'Selected items',total:'Estimated total',explore:'Continue exploring',newVisit:'New visit',confirm:'Start a new visit and clear this table’s current selection?',local:'Shared between tabs in this browser',empty:'Nothing selected yet',plus:'Add one',minus:'Remove one',remove:'Remove item',error:'Could not save the selection.'},
 de:{title:'Unsere Merkliste',shared:'Gemeinsame Tischauswahl',items:'Ausgewählte Gerichte',total:'Geschätzte Summe',explore:'Weiter entdecken',newVisit:'Neuer Besuch',confirm:'Einen neuen Besuch starten und die aktuelle Tischauswahl leeren?',local:'In diesem Browser zwischen Tabs geteilt',empty:'Noch keine Gerichte ausgewählt',plus:'Einmal hinzufügen',minus:'Einmal abziehen',remove:'Gericht entfernen',error:'Die Auswahl konnte nicht gespeichert werden.'},
 es:{title:'Nuestros favoritos',shared:'Selección compartida de la mesa',items:'Platos seleccionados',total:'Total estimado',explore:'Seguir explorando',newVisit:'Nueva visita',confirm:'¿Iniciar una nueva visita y borrar la selección actual de esta mesa?',local:'Compartida entre pestañas de este navegador',empty:'Todavía no hay platos seleccionados',plus:'Añadir uno',minus:'Quitar uno',remove:'Eliminar plato',error:'No se pudo guardar la selección.'},
"ru":{ title: "\u041D\u0430\u0448\u0435 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435", shared: "\u041E\u0431\u0449\u0438\u0439 \u0432\u044B\u0431\u043E\u0440 \u0441\u0442\u043E\u043B\u0430", items: "\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0435 \u043F\u043E\u0437\u0438\u0446\u0438\u0438", total: "\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430", explore: "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440", newVisit: "\u041D\u043E\u0432\u044B\u0439 \u0432\u0438\u0437\u0438\u0442", confirm: "\u041D\u0430\u0447\u0430\u0442\u044C \u043D\u043E\u0432\u044B\u0439 \u0432\u0438\u0437\u0438\u0442 \u0438 \u043E\u0447\u0438\u0441\u0442\u0438\u0442\u044C \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u0432\u044B\u0431\u043E\u0440 \u0441\u0442\u043E\u043B\u0430?", local: "\u041E\u0431\u0449\u0435\u0435 \u0434\u043B\u044F \u0432\u043A\u043B\u0430\u0434\u043E\u043A \u044D\u0442\u043E\u0433\u043E \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430", empty: "\u041F\u043E\u043A\u0430 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u043E", plus: "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043E\u0434\u043D\u0443 \u043F\u043E\u0440\u0446\u0438\u044E", minus: "\u0423\u0431\u0440\u0430\u0442\u044C \u043E\u0434\u043D\u0443 \u043F\u043E\u0440\u0446\u0438\u044E", remove: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u043E\u0437\u0438\u0446\u0438\u044E", error: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432\u044B\u0431\u043E\u0440." },"fr":{ title: "Nos envies", shared: "S\u00E9lection partag\u00E9e de la table", items: "Articles s\u00E9lectionn\u00E9s", total: "Total estim\u00E9", explore: "Continuer la d\u00E9couverte", newVisit: "Nouvelle visite", confirm: "Commencer une nouvelle visite et vider la s\u00E9lection de cette table ?", local: "Partag\u00E9 entre les onglets de ce navigateur", empty: "Aucun article s\u00E9lectionn\u00E9", plus: "Ajouter une unit\u00E9", minus: "Retirer une unit\u00E9", remove: "Retirer l\u2019article", error: "Impossible d\u2019enregistrer la s\u00E9lection." },"pt-BR":{ title: "Nossos favoritos", shared: "Sele\u00E7\u00E3o compartilhada da mesa", items: "Itens selecionados", total: "Total estimado", explore: "Continuar explorando", newVisit: "Nova visita", confirm: "Iniciar nova visita e limpar a sele\u00E7\u00E3o atual da mesa?", local: "Compartilhado entre abas deste navegador", empty: "Nada selecionado ainda", plus: "Adicionar uma unidade", minus: "Remover uma unidade", remove: "Remover item", error: "N\u00E3o foi poss\u00EDvel salvar a sele\u00E7\u00E3o." }};
if(reactions)for(const [lang,copy] of Object.entries(WISHLIST_VISIT_COPY))copy.title=reactions.labels[lang][0];
let currentTableVisit=null;
let visitTimer=null, expiredWishlistId=null;
const wishlistExpiredCopy={
 en:'This wishlist expired after 30 minutes of inactivity. You can start a fresh selection.',
 de:'Die Merkliste ist nach 30 Minuten Inaktivität abgelaufen. Du kannst eine neue Auswahl beginnen.',
 es:'La lista caducó tras 30 minutos de inactividad. Puedes empezar una nueva selección.',
"ru":"\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0435 \u0438\u0441\u0442\u0435\u043A\u043B\u043E \u043F\u043E\u0441\u043B\u0435 30 \u043C\u0438\u043D\u0443\u0442 \u0431\u0435\u0437\u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F. \u041C\u043E\u0436\u043D\u043E \u043D\u0430\u0447\u0430\u0442\u044C \u043D\u043E\u0432\u044B\u0439 \u0432\u044B\u0431\u043E\u0440.","fr":"Cette s\u00E9lection a expir\u00E9 apr\u00E8s 30 minutes d\u2019inactivit\u00E9. Vous pouvez en commencer une nouvelle.","pt-BR":"Os favoritos expiraram ap\u00F3s 30 minutos de inatividade. Voc\u00EA pode iniciar nova sele\u00E7\u00E3o."};
if(reactions)Object.assign(wishlistExpiredCopy,{
 en:'Your selection expired after 30 minutes of inactivity.',de:'Deine Auswahl ist nach 30 Minuten Inaktivität abgelaufen.',
 es:'Tu selección caducó tras 30 minutos de inactividad.',ru:'Выбор сброшен после 30 минут бездействия.',
 fr:'Votre sélection a expiré après 30 minutes d’inactivité.','pt-BR':'Sua seleção expirou após 30 minutos de inatividade.'
});
function readTableVisits(){
 const stored=JSON.parse(localStorage.getItem(tableWishlistKey));
 return stored?.visits?stored:{visits:{},personalMigrated:false};
}
function visitMatchesTable(visit,table){
 return visit?.restaurantId===restaurantId&&visit.table===table;
}
function newTableVisit(table,now,items={}){
 return {id:crypto.randomUUID?.()||uid(),restaurantId,table,currency:restaurantProfile.currency,updatedAt:now,lastActivityAt:now,items};
}
function acceptTableVisit(visit,expired,reason='initial'){
 if(ui.surface!=='guest'||ui.table!==visit.table)return;
 if(currentTableVisit?.id!==visit.id){
  ui.feedbackSaved=false;
  expiredWishlistId=expired?visit.id:null;
 }
 currentTableVisit=visit;
 syncAnalyticsContext();
 analyticsRecorder.record('visit_started',null,{reason:expired?'inactivity':reason},'visit:'+visit.id);
 clearTimeout(visitTimer);
 if(Object.keys(visit.items).length){
  const remaining=tableVisitLastActivity(visit)+tableVisitLifetime-Date.now();
  visitTimer=setTimeout(refreshGuestVisit,Math.max(1,remaining));
 }
}
async function reconcileTableVisit({activity=false,mutate,onCommitted,reason='initial'}={}){
 if(ui.welcome)return false;
 const table=ui.table,expectedId=currentTableVisit?.id;
 if(!restaurantProfile||ui.surface!=='guest'||table===null)return;
 const reconcile=()=>{
  if(ui.surface!=='guest'||ui.table!==table)return;
  const state=readTableVisits(),stored=state.visits[table],now=Date.now();
  const belongs=visitMatchesTable(stored,table);
  const active=belongs&&tableVisitIsActive(stored,now);
  const shouldUpdate=active&&stored.id===expectedId&&(mutate||activity);
  let visit=stored;
  if(!active){
   // A legacy selection can be imported once, before this table has a visit record.
   const items=stored?{}:legacyTableItems(db.carts?.[pad(table)],state.personalMigrated?[]:db.wishlist??[],db.dishes.map(item=>item.id));
   visit=newTableVisit(table,now,items);
   state.personalMigrated=true;
  }else if(shouldUpdate){
   if(mutate)visit=mutate(visit,now);
   visit.updatedAt=visit.lastActivityAt=now;
  }
  if(!active||shouldUpdate){
   state.visits[table]=visit;
   localStorage.setItem(tableWishlistKey,JSON.stringify(state));
  }
  const earlier=currentTableVisit?.table===table?currentTableVisit:null;
  const expired=(belongs&&!active&&Object.keys(stored.items).length>0)||
   (earlier&&earlier.id!==visit.id&&!tableVisitIsActive(earlier,now)&&Object.keys(earlier.items).length>0);
  const changed=currentTableVisit?.id!==visit.id||JSON.stringify(currentTableVisit?.items)!==JSON.stringify(visit.items);
  acceptTableVisit(visit,expired,!active&&belongs?'inactivity':reason);
  if(shouldUpdate&&mutate&&onCommitted)onCommitted(visit);
  return changed;
 };
 const lockKey=salesContext?salesContext.sessionId+':'+tableWishlistKey:tableWishlistKey;
 return navigator.locks?navigator.locks.request(lockKey,reconcile):reconcile();
}
async function refreshGuestVisit(){
 try{
  const changed=await reconcileTableVisit();
  // Keep an in-progress feedback form, language picker or filter sheet in place.
  if(changed&&ui.surface==='guest'&&(!ui.modal||ui.modal==='wishlist'))render();
  else if(ui.surface==='guest')observeAnalyticsImpressions();
 }catch{/* Keep the last usable view if browser storage is unavailable. */}
}
function trackGuestActivity(){
 if(syncAnalyticsContext()&&analyticsRecorder.session){analyticsRecorder.session.activity=Date.now();analyticsRecorder.saveSession();}
 void reconcileTableVisit({activity:true}).then(changed=>{
  if(changed&&ui.surface==='guest'&&(!ui.modal||ui.modal==='wishlist'))render();
 }).catch(()=>{});
}
async function updateTableWishlist(action,id){
 if(ui.surface!=='guest'||!restaurantProfile||ui.table===null)return;
 const recommendation=ui.mode==='explore'&&!ui.modal&&ui.selected===id&&ui.pairingVisited?.targetId===id&&
   ui.pairingOrigin?.id===ui.pairingVisited.sourceId?ui.pairingVisited:null;
 const d=dish(id);
 if(action!=='reset'&&(!d||(!itemAvailable(d,moments,Date.now())&&action==='increase')))return;
 const copy=WISHLIST_VISIT_COPY[ui.lang];
 if(action==='reset'&&!confirm(copy.confirm))return;
 try{
  let change=null;
  await reconcileTableVisit({reason:action==='reset'?'reset':'initial',mutate:(visit,now)=>{
   if(action==='reset')return newTableVisit(visit.table,now);
   const quantity=Object.hasOwn(visit.items,id)?visit.items[id]:0;
   if(action!=='increase'&&quantity===0)return visit;
   if(action==='remove'||(action==='decrease'&&quantity<=1))delete visit.items[id];
   else visit.items[id]=quantity+(action==='increase'?1:-1);
   const after=visit.items[id]||0;
   change={type:after===0?'wishlist_remove':quantity===0?'wishlist_add':after>quantity?'wishlist_increase':'wishlist_decrease',
     metadata:{quantity_before:quantity,quantity_after:after,unit_price:guestPrice(d),currency:visit.currency}};
   expiredWishlistId=null;
   return visit;
  },onCommitted:visit=>{
    if(change?.type==='wishlist_add'&&recommendation?.session&&syncAnalyticsContext()&&recommendation.session===analyticsRecorder.session.id&&
       guestPairings(recommendation.sourceId).some(p=>p.id===recommendation.id&&p.targetId===id&&p.scope===recommendation.scope)){
     change.metadata.pairing={source:recommendation.sourceId,scope:recommendation.scope};
    }
    if(change){recordGuestAnalytics(change.type,id,change.metadata);recordMomentWishlist(d,visit,change);}
  }});
  if(expiredWishlistId&&ui.modal!=='wishlist')setToast(wishlistExpiredCopy[ui.lang]);
 }
 catch{setToast(copy.error);}
 render();
}
async function openWishlist(){
 try{
  const stored=readTableVisits().visits[ui.table];
  if(visitMatchesTable(stored,ui.table)&&tableVisitIsActive(stored,Date.now())){
   acceptTableVisit(stored,false);
   trackGuestActivity();
  }else await reconcileTableVisit();
 }catch{/* The sheet remains available when storage is unavailable. */}
 ui.modal='wishlist';render();
}
function wishlistButton(d,className){
 const quantity=currentTableVisit?.items[d.id]||0;
 return `<button type="button" class="${className} wishlist-toggle" data-act="wishlist-toggle" data-id="${e(d.id)}" data-has-items="${quantity>0}" aria-label="${e(tr('saveDish')+' · '+dishText(d,'name'))}" ${ui.table===null?'disabled':''}>${icon('heart')}<span class="wishlist-plus" aria-hidden="true">+</span></button>`;
}
async function shareDish(){
 if(ui.sharePending||!chosen())return;
 const d=chosen(),data={title:db.restaurant,text:dishText(d,'name'),url:guestLink(studio?.guestOrigin||location.origin,restaurantId,{dish:d.id,lang:ui.lang})};
 ui.sharePending=true;render();
 try{
  if(navigator.share){try{await navigator.share(data);return;}catch(error){if(error.name==='AbortError')return;}}
  const copied=await copyText(data.url);renderToastOnly(tr(copied===false?'shareFailed':'linkCopied'));
 }catch{renderToastOnly(tr('shareFailed'));}finally{ui.sharePending=false;render();}
}
function addToCart(id,n){if(ui.table===null || !dish(id))return;const k=pad(ui.table);const c=db.carts[k]||(db.carts[k]={});c[id]=Math.max(0,(Number(c[id])||0)+n);if(c[id]===0)delete c[id];if(n>0)event('adds',id);else save();setToast(n>0?tr('add'):tr('selection'));render()}

function icon(name){
 if(ui.surface==='owner'){
  const illustration=ownerGlyph(name);
  if(illustration)return illustration;
 }
 const paths={
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>',
 user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
 share:'<path d="M12 15V2m-4 4 4-4 4 4M5 10H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-1"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2"/>',
 crop:'<path d="M6 2v16h16M2 6h16v16"/>',send:'<path d="m3 10 18-7-7 18-4-7-7-4Zm7 4L21 3"/>',
 drop:'<path d="M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13Z"/>',
 cake:'<path d="M3 10h18v11H3zM3 15c3-4 5 4 9 0s6 0 9 0M6 10V6h12v4M12 2v4"/>',
 dish:'<path d="M2 19h20M4 16a8 8 0 0 1 16 0H4ZM12 4v4M10 4h4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 11h18"/>',
 globe:'<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20M4 6h16M4 18h16"/>',
 pause:'<circle cx="12" cy="12" r="9"/><path d="M9 8v8M15 8v8"/>',percent:'<path d="m5 19 14-14"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/>',

 book:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15"/>',
 wine:'<path d="M7 3h10v5a5 5 0 0 1-10 0V3Zm5 10v8m-4 0h8M7 7h10"/>',chef:'<path d="M7 14a5 5 0 1 1 1-9 5 5 0 0 1 8 0 5 5 0 1 1 1 9v7H7v-7Zm0 3h10"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',qr:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM21 15h-2v4M15 21h3M21 21h-1"/>',
 chart:'<path d="M4 20V11M10 20V7M16 20V13M22 20V3"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a2 2 0 0 0 .4 2.2l-2 2a2 2 0 0 0-2.2-.4 2 2 0 0 0-1.6 2H11a2 2 0 0 0-1.6-2 2 2 0 0 0-2.2.4l-2-2A2 2 0 0 0 5.6 15 2 2 0 0 0 3.6 13v-2a2 2 0 0 0 2-1.6 2 2 0 0 0-.4-2.2l2-2A2 2 0 0 0 9.4 5 2 2 0 0 0 11 3h3a2 2 0 0 0 1.6 2 2 2 0 0 0 2.2.4l2 2a2 2 0 0 0-.4 2.2A2 2 0 0 0 21.4 11v2A2 2 0 0 0 19.4 15Z"/>',
 eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 cart:'<path d="M3 4h2l2.2 11.2h12.5l2.2-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="19" cy="20" r="1"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',close:'<path d="M5 5l14 14M19 5 5 19"/>',chevron:'<path d="m9 18 6-6-6-6"/>',back:'<path d="m15 18-6-6 6-6"/>',
 spark:'<path d="m12 2 1.8 7.2L21 11l-7.2 1.8L12 20l-1.8-7.2L3 11l7.2-1.8L12 2ZM20 17l.7 2.3L23 20l-2.3.7L20 23l-.7-2.3L17 20l2.3-.7L20 17Z"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 16-6-6-9 11"/>',video:'<rect x="3" y="5" width="14" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3"/>',
 download:'<path d="M12 3v13m-4-4 4 4 4-4M5 18v3h14v-3"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
 star:'<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3-6.2 3.3 1.2-6.8-5-4.9 6.9-1L12 2Z"/>', search:'<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 5 5"/>', wheat:'<path d="M12 3v18M9 6c0 1.5-1.1 2.4-2.5 3.4M9 10c0 1.5-1.1 2.4-2.5 3.4M15 6c0 1.5 1.1 2.4 2.5 3.4M15 10c0 1.5 1.1 2.4 2.5 3.4"/>', milk:'<path d="M9 3h6v3l2 3v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9l2-3V3Z"/><path d="M9 6h6"/>', egg:'<path d="M12 4c-3 3.2-5 6.3-5 9a5 5 0 0 0 10 0c0-2.7-2-5.8-5-9Z"/>', fish:'<path d="M3 12s3-4 8-4 8 4 8 4-3 4-8 4-8-4-8-4Z"/><circle cx="15.5" cy="11" r=".8"/><path d="M3 12 1.5 9.5v5L3 12Z"/>', nut:'<path d="M12 4c3 0 5 2.4 5 5.3 0 4.3-2.5 7.8-5 10.7-2.5-2.9-5-6.4-5-10.7C7 6.4 9 4 12 4Z"/>', shell:'<path d="M12 20c-4.2 0-7.5-3.5-7.5-7.9C4.5 8.2 7.8 5 12 5s7.5 3.2 7.5 7.1C19.5 16.5 16.2 20 12 20Z"/><path d="M12 7v11M8 10h8M6.5 13h11M8.5 16h7"/>', leaf:'<path d="M19 5c-7 0-12 4.5-12 11 4-2 6.8-3 12-3-2.5 2-4.7 4-6 6 6-.7 8-5.3 8-9.5C21 7.3 20.4 6 19 5Z"/>', seed:'<path d="M12 5c2 2 3.5 4.2 3.5 6.7A3.5 3.5 0 0 1 12 15.2a3.5 3.5 0 0 1-3.5-3.5C8.5 9.2 10 7 12 5Z"/><path d="M6 19c1.1-1.2 2.7-2 4.5-2.2M18 19c-1.1-1.2-2.7-2-4.5-2.2"/>',pencil:'<path d="m4 20 5-1 12-12-4-4L5 15l-1 5ZM14 6l4 4"/>',
 check:'<path d="m4 12 5 5L20 6"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',table:'<path d="M4 9h16M6 9v11M18 9v11M5 5h14v4H5z"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 filter:'<path d="M4 7h16M7 12h10M10 17h4"/>',heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>'};return `<svg class="ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.spark}</svg>`}

function platformLogo(){return '<img class="platform-logo" src="assets/brand/foodie-logo-final-transparent.png" width="2022" height="778" alt="Foodie by Atticoo">';}
function topbar(){return `<header class="topbar"><div class="topbar-mark">${platformLogo()}</div><a class="restaurant-link" href="?restaurant=${restaurantProfile ? 'aurel-house' : 'mizora'}">${restaurantProfile ? 'Aurel House demo' : 'MIZORA demo'}</a><nav class="workspace-switch" aria-label="Preview workspace"><button class="${ui.surface==='guest'?'is-on':''}" data-act="surface" data-value="guest">Guest View</button><button class="${ui.surface==='owner'?'is-on':''}" data-act="surface" data-value="owner">Owner Control</button></nav><div class="topbar-status"><span class="status-dot"></span> Local preview <span class="desktop-only">· no live service</span></div></header>`}

const MIZORA_ALLERGENS = ['Gluten','Crustaceans','Eggs','Fish','Peanuts','Soy','Milk','Tree nuts','Celery','Mustard','Sesame','Sulphites','Lupin','Molluscs'];

function foodIcon(name) {
 if(name==='kosher')return guestIconImage('kosher','food-icon');
  const shapes = {
    Gluten:'<path d="M12 3v18M12 8C8 8 7 5 8 3c3 0 4 2 4 5Zm0 5c-4 0-6-3-5-5 3 0 5 2 5 5Zm0 5c-4 0-6-3-5-5 3 0 5 2 5 5Zm0-8c4 0 6-3 5-5-3 0-5 2-5 5Zm0 6c4 0 6-3 5-5-3 0-5 2-5 5Z"/>',
    Crustaceans:'<path d="M20 6c-5-3-10-1-11 3-3-1-6 0-6 3 0 2 2 3 4 2 0 5 5 7 9 4 2-2 1-5-2-5H9m1-4 2 2m2-5 1 3m4-3 1 3M4 8 2 6m5 1L6 4"/><circle cx="16" cy="12" r=".6"/>',
    Eggs:'<path d="M12 3c-4 0-7 8-7 12a7 7 0 0 0 14 0c0-4-3-12-7-12Z"/>',
    Fish:'<path d="M17 9C12 4 5 6 2 12c3 6 10 8 15 3l5 4V5l-5 4ZM8 7c3 3 3 7 0 10m3-10 2-3 3 4m-5 9 2 3 2-4"/><circle cx="5.5" cy="11" r=".8" fill="currentColor" stroke="none"/>',
    Peanuts:'<path d="M13 3c-3-2-7 0-7 3 0 2 1 3 0 5-1 2-4 3-3 6 1 4 6 5 9 2 2-2 1-4 2-6s4-2 5-5c1-3-2-6-6-5Z"/><path d="m10 5 2 2m-3 2 2 2m-5 4 2 2m2-4 2 2m2-9 2 2"/>',
    Soy:'<path d="M4 21C2 13 10 5 20 3c1 10-5 18-16 18Zm0 0L20 3"/><ellipse cx="10" cy="14" rx="2" ry="2.5" transform="rotate(40 10 14)"/><ellipse cx="16" cy="8" rx="1.6" ry="2" transform="rotate(40 16 8)"/>',
    Milk:'<path d="M9 3h6v4l3 4v10H6V11l3-4V3Zm0 4h6M6 14h12"/>',
    'Tree nuts':'<path d="M5 10h14c0 7-4 11-7 12-3-1-7-5-7-12ZM4 10c0-5 16-5 16 0H4Zm8-5V2"/>',
    Celery:'<path d="M10 21 7 4m5 17V4m2 17 3-17M7 7C2 8 2 4 5 3m7 4c-4-1-4-4-1-5m6 5c5 0 5-4 2-5"/>',
    Mustard:'<path d="M10 2h4v4h-4zM8 6h8v4H8zM7 10h10v12H7zM7 15h10"/>',
    Sesame:'<ellipse cx="7" cy="6" rx="2" ry="3" transform="rotate(-25 7 6)"/><ellipse cx="16" cy="7" rx="2" ry="3" transform="rotate(35 16 7)"/><ellipse cx="6" cy="16" rx="2" ry="3" transform="rotate(-30 6 16)"/><ellipse cx="16" cy="17" rx="2" ry="3" transform="rotate(30 16 17)"/>',
    Sulphites:'<path d="M8 3h8v6c0 6-8 6-8 0V3Zm0 5h8m-4 5v8m-4 0h8"/>',
    Lupin:'<path d="M12 21V3m0 14c-5 0-7-3-7-5 5 0 7 2 7 5Zm0-4c5 0 7-3 7-5-5 0-7 2-7 5Z"/><circle cx="10" cy="4" r="1.8"/><circle cx="14" cy="7" r="1.8"/><circle cx="9" cy="9" r="1.8"/>',
    Molluscs:'<path d="M12 21 3 12C-1 2 25 2 21 12l-9 9Zm0 0V6m0 15L7 7m5 14 5-14M7 21h10"/>',
    vegetarian:'<path d="M5 20C3 8 11 4 21 3c0 10-4 17-13 15M5 20l11-11"/>',
    vegan:'<path d="M12 22V9m0 5C3 14 2 9 3 5c7 0 9 4 9 9Zm0-4c0-6 4-8 9-8 0 7-3 9-9 8Z"/>',
    halal:'<path d="M17 3a9 9 0 1 0 4 14A8 8 0 0 1 17 3Z"/><path d="m16 10 2 2 4-4"/>',
    chili:'<path d="M16 6c-2-4 0-5 3-5m-6 6 5 2m-5-4c-3 1-3 5-5 8-2 3-5 4-7 4 4 6 11 4 14-1 3-4 6-8 3-10-2-2-3-2-5-1Z"/>',
    anyHeat:'<path d="M12 8c-4-6-10-2-10 2s6 8 10 2c4-6 10-2 10 2s-6 8-10 2"/>',
    unknown:'<circle cx="12" cy="12" r="9"/><path d="M12 6v7m0 4h.01"/>',
    energy:'<path d="m13 2-8 12h6l-1 8 9-12h-6l1-8Z"/>',
    explore:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',
    overview:'<rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><rect x="14" y="14" width="7" height="7" rx="1.2"/>',
    cart:'<path d="M5 7h14l1 14H4L5 7Zm4 0V5a3 3 0 0 1 6 0v2"/>',
  };
  let shape=shapes[name];
  if(name==='glutenFree')shape=shapes.Gluten+'<path d="M2 2 22 22"/>';
  if(name==='lactoseFree')shape=shapes.Milk+'<path d="M2 2 22 22"/>';
  if(!shape)return icon(name);
  return `<svg class="food-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
}

const GUEST_LANGUAGES = [
  {id:'en',name:'English',flag:'us'},
  {id:'de',name:'Deutsch',flag:'de'},
  {id:'es',name:'Español',flag:'es'},
 {id:'ru',name:'Русский',flag:'ru'},{id:'fr',name:'Français',flag:'fr'},{id:'pt-BR',name:'Português (Brasil)',flag:'br'},
];

function languageFlag(language) {
  const option=GUEST_LANGUAGES.find(item=>item.id===language)||GUEST_LANGUAGES[0];
  return `<img class="language-flag" src="assets/flags/${option.flag}.svg" width="24" height="18" alt="" aria-hidden="true">`;
}

function venueLogo(){
 const logo=studio||club?restaurantProfile.logo:'assets/mizora/logo-transparent.png';
 return logo?'<img src="'+e(logo)+'" alt="'+e(db.restaurant)+'">':'<b class="studio-wordmark">'+e(db.restaurant)+'</b>';
}
function mizoraHeader() {
  const explore=ui.mode==='explore';
  const language=GUEST_LANGUAGES.find(item=>item.id===ui.lang);
  const header=`<header class="restaurant-header compact-guest-header">
    ${!explore?'<div class="mizora-logo">'+venueLogo()+'</div>':`<button class="guest-menu-return" data-act="${ui.pairingOrigin?'pairing-return':'menu-return'}">${icon('back')}${e(ui.pairingOrigin?momentCopy().back:tr('menuReturn'))}</button>`}

    <div class="guest-header-tools"><button class="guest-information-trigger" data-act="guest-information" aria-label="${e(({en:'Restaurant menu',de:'Restaurantmenü',es:'Menú del restaurante',"ru":"\u041C\u0435\u043D\u044E \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u0430","fr":"Carte du restaurant","pt-BR":"Card\u00E1pio do restaurante"})[ui.lang])}" aria-haspopup="dialog" aria-expanded="${ui.modal==='guest-information'}">${icon('menu')}</button><button class="lang-pill language-flag-control" data-act="language" aria-label="${e(tr('language')+' · '+language.name)}" aria-haspopup="dialog" aria-expanded="${ui.modal==='language'}">${languageFlag(ui.lang)}</button></div>
  </header>`;
  const categories=`<nav class="quick-tabs" id="quick-tabs" aria-label="${e(tr('category'))}">${CATS.filter(c=>c.id==='all'||(!simpleVenue&&!ui.mainMenuCollection)||allLive().some(d=>d.category===c.id&&belongsToCollection(d,ui.mainMenuCollection))).map(c=>`<button class="quick-tab ${ui.category===c.id?'is-active':''}" data-act="category" data-value="${c.id}" aria-pressed="${ui.category===c.id}">${e(catLabel(c.id))}</button>`).join('')}</nav>`;
  return `<div class="guest-status" aria-hidden="true"><div class="island"></div></div>${ui.mode==='main-menu'?header:explore?categories+header:header+categories}`;
}

function mizoraDock() {
  const cartLabel=WISHLIST_VISIT_COPY[ui.lang].title;
  return `<nav class="guest-cartbar mizora-dock" aria-label="${e(tr('selection'))}">
    ${[['main-menu',mainMenuCopy[ui.lang].title,'mode'],['overview',tr('overview'),'mode'],['filters',tr('filters'),'filters'],['wishlist',cartLabel,'wishlist']].filter(([id])=>!simpleVenue||id!=='main-menu').map(([id,label,action])=>{
      const selected=ui.modal ? ui.modal===id : ui.mode===id||(ui.mode==='explore'&&id==='overview');
      const badge=id==='wishlist'?Object.values(currentTableVisit?.items||{}).reduce((sum,count)=>sum+count,0):id==='filters'?activeFilterCount():0;
      return `<button data-act="${action}" ${action==='mode'?`data-value="${id}"`:''} class="${selected?'is-active':''}" aria-label="${e(label)}${badge?' ('+badge+')':''}" aria-pressed="${selected}"><span class="dock-icon">${id==='main-menu'?icon('book'):id==='filters'?icon('filter'):id==='wishlist'?icon('heart'):foodIcon(id)}${badge?`<b class="dock-badge">${badge}</b>`:''}</span><span>${e(label)}</span></button>`;
    }).join('')}</nav>`;
}

function mizoraDishInformation(d) {
 const kcal=d.nutrition?.kcal,label=Number.isFinite(kcal)?'≈ '+new Intl.NumberFormat(ui.lang,{maximumFractionDigits:0}).format(kcal)+' kcal':tr('nutrition');
 const allergens=d.allergens||[],badges=[...allergens.map(key=>({key,allergen:true})),...confirmedPreferences(d).map(key=>({key,allergen:false}))];
 const full=badges.map(({key,allergen})=>allergen?guestAllergenName(key):guestIconEntry(key)?.full[ui.lang]||tr(key));
 const visibleCount=4;
 const hiddenCount=badges.length-visibleCount;
 const more=hiddenCount>0?`<button class="badge-overflow" data-act="details" data-value="more" aria-label="${e(tr('details')+': '+full.slice(visibleCount).join(', '))}">+${hiddenCount}</button>`:'';
 const groupLabel=hasVerifiedAllergenDeclaration(d,MIZORA_ALLERGENS)?tr('allergens'):tr('allergenNotVerified');
 return `<div class="dish-information">${renderNutritionTrigger(d.id,label,ui.lang,foodIcon('energy'),e)}
 <div class="allergen-peek icon-badges-v2" role="group" aria-label="${e(groupLabel)}"><div class="badge-strip">${d.allergens==null?`<button class="badge-overflow" data-act="details">${e({en:'Ask staff',de:'Service fragen',es:'Consultar',"ru":"\u0421\u043F\u0440\u043E\u0441\u0438\u0442\u0435 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u043B","fr":"Demandez \u00E0 l\u2019\u00E9quipe","pt-BR":"Consulte a equipe"}[ui.lang])}</button>`:''}${badges.slice(0,visibleCount).map(({key,allergen},index)=>{const entry=guestIconEntry(key);return `<span class="foodie-micro-badge" role="img" ${allergen?`data-allergen="${e(key)}"`:''} aria-label="${e(full[index])}" title="${e(full[index])}">${guestIconImage(key,'foodie-micro-icon')}<span>${e(entry?.short?.[ui.lang]||full[index])}</span></span>`;}).join('')}${more}</div></div>${wishlistButton(d,'dish-add')}</div>`;
}

function headerGuest(){if(restaurantProfile)return mizoraHeader();return `<div class="guest-status"><span>9:41</span><div class="island"></div><span>▥  ◕  ▰</span></div><div class="restaurant-header"><button class="glass-icon" data-act="guest-back" title="${e(tr('overview'))}" aria-label="${e(tr('overview'))}">${icon('menu')}</button><div class="rest-brand">${restaurantProfile ? '<div class="mizora-logo"><img src="assets/mizora/logo-transparent.png" alt="MIZORA · Mediterranean · Japanese"></div>' : '<span class="rest-symbol">∿</span><strong>'+e(db.restaurant)+'</strong><small>'+e(db.tagline)+'</small>'}</div><div class="guest-header-tools">${db.reviewEnabled!==false?`<button class="glass-icon review-top-icon" data-act="review" title="${e(tr('reviewEntry'))}" aria-label="${e(tr('reviewEntry'))}">${icon('star')}</button>`:''}<button class="lang-pill" data-act="language" aria-label="${e(tr('language'))}">${ui.lang.toUpperCase()} ⌄</button></div></div><div class="quick-tabs" id="quick-tabs" aria-label="${e(tr('category'))}">${CATS.map(c=>`<button class="quick-tab ${ui.category===c.id?'is-active':''}" data-act="category" data-value="${c.id}">${e(catLabel(c.id))}</button>`).join('')}</div><div class="guest-toggle"><button class="${ui.mode==='explore'?'active':''}" data-act="mode" data-value="explore">${icon('spark')} ${e(tr('explore'))}</button><button class="${ui.mode==='overview'?'active':''}" data-act="mode" data-value="overview">${icon('menu')} ${e(tr('overview'))}</button><button class="filter-launch ${activeFilterCount()?'filter-on':''}" data-act="filters" aria-label="${e(tr('filters'))}">${icon('filter')}<span>${e(tr('filters'))}</span>${activeFilterCount()?`<b>${activeFilterCount()}</b>`:''}</button></div>`}

function guestCartBar(){if(restaurantProfile)return mizoraDock();return `<div class="guest-cartbar"><button class="table-cart" data-act="tables" aria-label="${e(tr('changeTable'))}">${icon('cart')}<span><b>${ui.table === null ? e(tr('noTable')) : e(tr('changeTable')) + ' ' + pad(ui.table)}</b><small>${cartCount()} ${e(tr('items'))} · ${moneyText(cartTotal())}</small></span></button><button class="cart-action" data-act="cart">${e(tr('viewCart'))} ${icon('arrow')}</button></div>`}

function heroExplore(){
 const d=chosen();
 if(!d) return `<div class="guest-hero-empty"><h2>${e(tr('noMatches'))}</h2><button class="outline-pill" data-act="clear-filters">${e(tr('resetFilters'))}</button></div>`;
 const qty=Number(currentCart()[d.id]||0);
 const pairing=restaurantProfile?compactPairing(d):'';
 return `<div class="explore-hero ${!d.customPhoto&&(d.kind==='drink'||d.media?.exploreVideo||d.media?.exploreFrame)?'has-full-media':''} ${pairing?'has-pairing':''}" data-impression-dish="${e(d.id)}">
   ${exploreVisual(d)}
   <div class="hero-shade"></div>
   ${restaurantProfile?'':`<div class="hero-fab-stack"><button class="fab-cart-add" ${ui.table === null ? 'disabled' : ''} data-act="add" data-id="${e(d.id)}" aria-label="${e(tr('add'))} ${e(dishText(d,'name'))}">${icon('cart')}<span class="fab-plus">+</span>${qty?`<b>${qty}</b>`:''}</button></div>`}
   <div class="hero-content hero-content-minimal">
     <div class="hero-kicker"><span>${e(catLabel(d.category))}</span>${restaurantProfile?`<div class="dish-actions">${reactions?.button(d.id,ui.lang)||''}<button class="dish-share" data-act="share-dish" aria-label="${e(tr('shareDish'))}" ${ui.sharePending?'disabled':''}>${icon('share')}</button></div>`:`<span class="swipe-indicator">↕ ${e(tr('swipe'))}</span>`}</div>
     <div class="hero-title-row"><h1>${e(dishText(d,'name'))}${d.raw?'<sup class="raw-mark">*</sup>':''}</h1><span class="hero-price">${fmt(guestPrice(d))}</span></div>
     <p class="hero-summary">${e(dishText(d,'summary'))}</p>
     ${restaurantProfile?mizoraDishInformation(d)+pairing+renderChargeDisclosure(normalizeChargeSettings(db.charges),ui.lang,e):`<div class="hero-subline"><button class="outline-pill details-pill" data-act="details" aria-label="${e(tr('details'))} ${e(dishText(d,'name'))}">${icon('eye')} ${e(tr('details'))}</button></div>`}
   </div>
 </div>`;
}
function dishCard(d){const qty=currentCart()[d.id]||0;return `<article class="dish-card"><button class="dish-card-main" data-act="open" data-id="${e(d.id)}" aria-label="${e(tr('explore'))} ${e(dishText(d,'name'))}">${dishPhoto(d,'overview',{lazy:true})}<span class="dish-card-copy"><strong>${e(dishText(d,'name'))}</strong><small>${e(dishText(d,'summary'))}</small><em>${fmt(guestPrice(d))}</em></span></button><span class="dish-card-actions">${qty?`<button class="tiny-round" aria-label="− ${e(dishText(d,'name'))}" data-act="decrease" data-id="${e(d.id)}">${icon('minus')}</button><b>${qty}</b>`:''}<button class="tiny-round emphasis" ${ui.table === null ? 'disabled' : ''} aria-label="${e(tr('add') + ' ' + dishText(d,'name'))}" data-act="add" data-id="${e(d.id)}">${icon('plus')}</button></span></article>`}


function mizoraCard(d) {
  const kcal=d.nutrition?.kcal;
  return `<article class="dish-card menu-photo-card">
    <button class="dish-card-main" data-act="open" data-id="${e(d.id)}" data-impression-dish="${e(d.id)}" aria-label="${e(tr('explore')+' '+dishText(d,'name'))}">
      <span class="menu-card-photo">${dishPhoto(d,'overview',{lazy:true})}${featuredBadge(d)}<em>${fmt(guestPrice(d))}</em></span>
      <span class="dish-card-copy"><strong>${e(dishText(d,'name'))}${d.raw?'<sup class="raw-mark">*</sup>':''}</strong>${Number.isFinite(kcal)?`<small>≈ ${e(kcal)} kcal</small>`:''}</span>
    </button>${wishlistButton(d,'card-quick-add')}
  </article>`;
}

function drinksShortcut(){if(ui.mode!=='overview'||ui.modal||!ui.collectionFromMain||ui.category!=='all'||ui.momentFilter||!['lunch','dinner','sushi','desserts'].includes(ui.mainMenuCollection))return '';return '<aside class="drinks-shortcut-zone"><button class="drinks-shortcut" data-act="drinks-shortcut">'+icon('wine')+'<span>'+e(tr('drinks'))+'</span></button></aside>';}
function featuredInformation(d){
 const kcal=d.nutrition?.kcal;
 const energy=Number.isFinite(kcal)?renderNutritionTrigger(d.id,'≈ '+new Intl.NumberFormat(ui.lang).format(kcal)+' kcal',ui.lang,foodIcon('energy'),e,true):'';
 const allergens=(d.allergens||[]).map(key=>'<span class="featured-allergen" role="img" aria-label="'+e(guestAllergenName(key))+'">'+guestIconImage(key)+'<span>'+e(guestIconEntry(key)?.short?.[ui.lang]||guestAllergenName(key))+'</span></span>').join('');
 return '<div class="featured-information">'+energy+(allergens?'<div class="featured-allergens" role="group" aria-label="'+e(hasVerifiedAllergenDeclaration(d,MIZORA_ALLERGENS)?tr('allergens'):tr('allergenNotVerified'))+'">'+allergens+'</div>':'')+'</div>';
}
function mizoraOverview() {
  const dishes=listed();
  const featured=moments.campaigns.find(c=>c.id===ui.momentFilter&&c.kind==='featured');
  if(featured)return renderFeaturedView({language:ui.lang,title:momentCopy().pick,fullMenu:mainMenuCopy[ui.lang].full,icon,escape:e,charges:renderChargeDisclosure(normalizeChargeSettings(db.charges),ui.lang,e),disclosure:tr('demoMenu'),items:dishes.map(d=>({id:d.id,name:dishText(d,'name'),summary:dishText(d,'summary'),photo:dishPhoto(d,'overview',{alt:dishText(d,'name')}),price:fmt(guestPrice(d)),raw:!!d.raw,wishlist:wishlistButton(d,'featured-save'),information:featuredInformation(d)}))});
  const live=allLive();
  const matches=dishes.length;
  const sections=ui.category==='all'&&!ui.momentFilter?menuSections(dishes,restaurantProfile.mainMenu.sectionOrder):null;
  const collection=restaurantProfile.mainMenu.collections.find(c=>c.id===ui.mainMenuCollection);
  const labels={
    en:{count:'matching dishes'},
    de:{count:'passende Gerichte'},
    es:{count:'platos coincidentes'},
  "ru":{ count: "\u043F\u043E\u0434\u0445\u043E\u0434\u044F\u0449\u0438\u0445 \u0431\u043B\u044E\u0434" },"fr":{ count: "plats correspondants" },"pt-BR":{ count: "pratos encontrados" }}[ui.lang];
  return `<div class="overview-scroll venue-menu compact-menu" id="overview-scroll">
    ${ui.drinksReturn?`<button class="drinks-context-return" data-act="drinks-return">${icon('back')}${e(tr('backTo'))} ${e(catCollectionLabel(ui.drinksReturn.mainMenuCollection))}</button>`:''}${collection?`<div class="main-collection-context"><h1>${e(catCollectionLabel(collection.id))}</h1>${renderFullMenuButton(mainMenuCopy[ui.lang].full,icon('arrow'),e)}</div>`:''}
    ${foodieMoments()}<div class="compact-menu-status" role="status">${activeFilterCount()?`<span>${matches} / ${live.length} ${e(labels.count)}</span><button data-act="clear-filters">${e(tr('clear'))}</button>`:`<span>${dishes.length} ${e(tr('selections'))}</span>`}</div>
    ${DIET_KEYS.some(key=>ui.guestFilters[key])&&dishes.some(d=>d.demoRecipe)?`<p class="overview-disclaimer demo-filter-results">${e(demoFoodCopy().notice)}</p>`:''}
    ${!matches&&activeFilterCount()?`<p class="no-match-note">${e(tr('noMatches'))}</p>`:''}
    ${renderChargeDisclosure(normalizeChargeSettings(db.charges),ui.lang,e)}${sections?sections.map(section=>`<section class="overview-menu-section" aria-labelledby="section-${e(section.id)}"><h2 id="section-${e(section.id)}">${e(catLabel(section.id))}</h2><div class="menu-photo-grid">${section.items.map(mizoraCard).join('')}</div></section>`).join(''):`<div class="menu-photo-grid">${dishes.map(mizoraCard).join('')}</div>`}
    <p class="overview-disclaimer">${e(tr('demoMenu'))}</p></div>`;
}
function guestOverview(){if(restaurantProfile)return mizoraOverview();const l=listed();return `<div class="overview-scroll" id="overview-scroll"><div class="overview-title"><div><div class="micro-overline">${e(db.restaurant)} / MENU</div><h1>${e(tr('onMenu'))}<span>.</span></h1></div><span class="overview-count">${l.length} ${e(tr('selections'))}</span></div>${activeFilterCount()?`<div class="results-warning">${icon('filter')} ${e(tr('demoWarning'))}</div>`:''}${l.length?l.map(d=>dishCard(d)).join(''):`<div class="no-results"><p>${e(tr('noMatches'))}</p><button class="outline-btn" data-act="clear-filters">${e(tr('resetFilters'))}</button></div>`}<p class="overview-disclaimer">${e(tr('demoMenu'))}</p></div>`}

function calorieFilter() {
  return `<fieldset class="filter-group calorie-filter"><legend>${e(tr('calorieLimit'))}</legend>
    <div class="filter-chip-grid">${[null,...CALORIE_LIMITS].map(limit => `<button type="button" class="filter-chip ${ui.guestFilters.calorie === limit ? 'chosen' : ''}" data-act="set-calorie" data-value="${limit ?? 'any'}" aria-pressed="${ui.guestFilters.calorie === limit}">${e(limit === null ? tr('anyCalories') : tr('underCalories').replace('{limit}',limit))}</button>`).join('')}</div>
    <p>${e(tr('calorieNote'))}</p></fieldset>`;
}

// Bars compare the displayed gram amounts, not daily targets or nutritional adequacy.
function macroRows(data) {
  const format=new Intl.NumberFormat(ui.lang,{maximumFractionDigits:1});
  const keys=['protein','carbs','fat'];
  const known=value=>Number.isFinite(value)&&value>=0;
  const scale=Math.max(0,...keys.map(key=>known(data?.[key])?data[key]:0));
  return keys.map(key=>{
    const value=data?.[key],available=known(value);
    const width=available&&scale>0?value/scale*100:0;
    return `<div class="macro-row ${available?'':'is-unavailable'}"><dt>${e(tr(key))}</dt><dd><span class="macro-track" aria-hidden="true"><i style="width:${width.toFixed(2)}%"></i></span><span>${available?e(format.format(value))+' g':e(tr('unavailable'))}</span></dd></div>`;
  }).join('');
}
function macroNote(){return {en:'Bars compare grams, not daily targets.',de:'Balken vergleichen Gramm, keine Tagesziele.',es:'Las barras comparan gramos, no metas diarias.',"ru":"\u0428\u043A\u0430\u043B\u044B \u0441\u0440\u0430\u0432\u043D\u0438\u0432\u0430\u044E\u0442 \u0433\u0440\u0430\u043C\u043C\u044B, \u0430 \u043D\u0435 \u0441\u0443\u0442\u043E\u0447\u043D\u0443\u044E \u043D\u043E\u0440\u043C\u0443.","fr":"Les barres comparent les grammes, pas les apports journaliers.","pt-BR":"As barras comparam gramas, n\u00E3o metas di\u00E1rias."}[ui.lang];}
function nutritionPanel(d) {
  const data = d.nutrition;
  const format = new Intl.NumberFormat(ui.lang, { maximumFractionDigits: 1 });
  const rows = nutritionFields.filter(({key})=>key==='kcal').map(({key,unit}) => {
    const value = data?.[key];
    return `<div><dt>${e(tr(key))}</dt><dd>${Number.isFinite(value) ? e(format.format(value) + ' ' + unit) : e(tr('unavailable'))}</dd></div>`;
  });
  const serving = restaurantProfile && data?.source === 'sample'
    ? (d.id === 'mizora-14' ? ({en:'Whole fish · for sharing',de:'Ganzer Fisch · zum Teilen',es:'Pescado entero · para compartir',"ru":"\u0426\u0435\u043B\u0430\u044F \u0440\u044B\u0431\u0430 \u00B7 \u043D\u0430 \u043A\u043E\u043C\u043F\u0430\u043D\u0438\u044E","fr":"Poisson entier \u00B7 \u00E0 partager","pt-BR":"Peixe inteiro \u00B7 para compartilhar"}[ui.lang])
      : ({en:'1 assumed menu portion',de:'1 angenommene Menüportion',es:'1 ración supuesta del menú',"ru":"1 \u0443\u0441\u043B\u043E\u0432\u043D\u0430\u044F \u043F\u043E\u0440\u0446\u0438\u044F","fr":"1 portion suppos\u00E9e","pt-BR":"1 por\u00E7\u00E3o suposta"}[ui.lang]))
    : data?.serving;
  return `${data ? `<p class="nutrition-source">${e(tr(data.source === 'sample' ? 'sampleNutrition' : 'enteredNutrition'))}</p>` : ''}
    <dl class="nutrition-values macro-values">${rows.join('')}${macroRows(data)}<div><dt>${e(tr('serving'))}</dt><dd>${e(serving || tr('unavailable'))}</dd></div></dl>
    <p class="allergen-card-note">${e(tr('nutritionNote'))} ${e(macroNote())}</p>`;
}




function mizoraFilterPressed(action,value) {
  const filters=ui.guestFilters;
  switch(action){
    case 'toggle-diet':return !!filters[value];
    case 'toggle-allergen':return filters.exclude.includes(value);
    case 'set-price':return String(filters.price??'any')===String(value);
    case 'set-calorie':return String(filters.calorie??'any')===String(value);
    case 'set-spice':return String(filters.spice??'any')===String(value);
    default:return false;
  }
}

function filterClearLabel(){
  const count=activeFilterCount();
  return tr('clear')+(count?` (${count})`:'');
}

function refreshFilterControls({resetOverview=false}={}){
  const sheet=restaurantProfile&&ui.modal==='filters'?root.querySelector('.icon-filter-sheet'):null;
  if(!sheet){render({resetOverview});return;}
  if(resetOverview)ui.filterResetOverview=true;
  for(const button of sheet.querySelectorAll('button[aria-pressed]')){
    const pressed=mizoraFilterPressed(button.dataset.act,button.dataset.value);
    if(button.getAttribute('aria-pressed')!==String(pressed))button.setAttribute('aria-pressed',String(pressed));
    if(button.classList.contains('icon-filter'))button.classList.toggle('is-selected',pressed);
  }
  const clear=sheet.querySelector('.filter-reset'),label=filterClearLabel();
  if(clear.textContent!==label)clear.textContent=label;
  const count=sheet.querySelector('[data-act="apply-filters"] span'),matches=String(listed().length);
  if(count.textContent!==matches)count.textContent=matches;
}

function mizoraFilters() {
  const option=(action,value,label,glyph,fullLabel=label)=>{
    const selected=mizoraFilterPressed(action,value);
    return `<button type="button" class="icon-filter ${selected?'is-selected':''}" data-act="${action}" data-value="${e(value)}" aria-pressed="${selected}" aria-label="${e(fullLabel===label?label:`${label} · ${fullLabel}`)}" title="${e(fullLabel)}">${glyph}<span>${e(label)}</span></button>`;
  };
  return `<div class="guest-modal-backdrop" data-act="close-modal"><section class="guest-sheet filters-sheet icon-filter-sheet mizora-sheet" role="dialog" aria-modal="true" aria-label="${e(tr('filters'))}">
    <div class="sheet-handle"></div><header class="sheet-head"><h2>${e(tr('filters'))}</h2><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></header>
    <div class="filter-scroll">
      <fieldset class="icon-filter-group"><legend>${e(tr('preferences'))}</legend><div class="diet-icon-grid">${DIET_KEYS.map(key=>option('toggle-diet',key,guestIconEntry(key)[key==='kosher'?'short':'full'][ui.lang],guestIconImage(key),guestIconEntry(key).full[ui.lang])).join('')}</div><p class="filter-warning demo-food-note">${e(demoFoodCopy().notice)}</p></fieldset>
      <fieldset class="icon-filter-group budget-filter"><legend>${guestIconImage('budget')}<span>${e(guestIconEntry('budget').full[ui.lang])}</span></legend><p class="budget-note">${e(tr('priceHint'))}</p><div class="budget-options">${iconManifest.budget_thresholds_major.map(value=>{const label=formatGuestPriceLimit(value,restaurantProfile.currency||'EUR',ui.lang,tr('any'));return `<button type="button" data-act="set-price" data-value="${value??'any'}" aria-pressed="${mizoraFilterPressed('set-price',value??'any')}" aria-label="${e(tr('priceHint')+': '+label)}">${e(label)}</button>`;}).join('')}</div></fieldset>
      <div class="energy-heat-grid"><fieldset class="icon-filter-group"><legend>${e(tr('calorieLimit'))}</legend><div class="energy-options">${[null,...CALORIE_LIMITS].map(value=>`<button data-act="set-calorie" data-value="${value??'any'}" aria-pressed="${mizoraFilterPressed('set-calorie',value??'any')}" aria-label="${e(value===null?tr('anyCalories'):tr('underCalories').replace('{limit}',value))}">${value===null?'∞':'< '+value}</button>`).join('')}</div></fieldset>
      <fieldset class="icon-filter-group"><legend>${e(demoFoodCopy().heat)}</legend><div class="chili-options">${[[null,'noSpiceLimit'],[0,'mild'],[1,'medium'],[2,'hot']].map(([value,key])=>`<button data-act="set-spice" data-value="${value??'any'}" aria-pressed="${mizoraFilterPressed('set-spice',value??'any')}" aria-label="${e(tr(key))}" title="${e(tr(key))}"><span class="spice-icon-row">${value===null?'':Array.from({length:value+1},()=>guestIconImage('spice')).join('')}</span><span>${e(tr(value===null?'any':key))}</span></button>`).join('')}</div></fieldset></div>
      <fieldset class="icon-filter-group"><legend>${e(tr('allergyExclude'))}</legend><div class="allergen-icon-grid">${MIZORA_ALLERGENS.map(a=>option('toggle-allergen',a,filterAllergenLabel(a),guestIconImage(a),guestAllergenName(a))).join('')}</div></fieldset>
      <p class="filter-warning">${e(DEMO_ALLERGEN_FILTER_COPY[ui.lang])} ${e(tr('lactoseNote'))}</p>
    </div><footer class="filter-sheet-actions"><button class="filter-reset" data-act="clear-filters">${e(filterClearLabel())}</button><button class="primary-btn" data-act="apply-filters">${e(tr('apply'))}<span aria-live="polite">${listed().length}</span>${icon('arrow')}</button></footer>
  </section></div>`;
}
function mizoraNutrition(d) {
  const data=d.nutrition;
  const format=new Intl.NumberFormat(ui.lang,{maximumFractionDigits:1});
  const estimated={en:'Estimate',de:'Geschätzt',es:'Estimación',"ru":"\u041E\u0446\u0435\u043D\u043A\u0430","fr":"Estimation","pt-BR":"Estimativa"}[ui.lang];
  const note=d.fm04EstimateRevision===1&&data?.source==='sample'?{en:'Unverified estimate · assumed serving: '+data.serving+'. Recipe and portion may vary.',de:'Ungeprüfte Schätzung · angenommene Portion: '+data.serving+'. Rezeptur und Portion können abweichen.',es:'Estimación sin verificar · ración supuesta: '+data.serving+'. La receta y la porción pueden variar.',"ru":"\u041D\u0435\u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043D\u0430\u044F \u043E\u0446\u0435\u043D\u043A\u0430 \u00B7 \u0443\u0441\u043B\u043E\u0432\u043D\u0430\u044F \u043F\u043E\u0440\u0446\u0438\u044F: " + data.serving + ". \u0420\u0435\u0446\u0435\u043F\u0442\u0443\u0440\u0430 \u0438 \u043F\u043E\u0440\u0446\u0438\u044F \u043C\u043E\u0433\u0443\u0442 \u043E\u0442\u043B\u0438\u0447\u0430\u0442\u044C\u0441\u044F.","fr":"Estimation non v\u00E9rifi\u00E9e \u00B7 portion suppos\u00E9e : " + data.serving + ". La recette et la portion peuvent varier.","pt-BR":"Estimativa n\u00E3o verificada \u00B7 por\u00E7\u00E3o suposta: " + data.serving + ". A receita e a por\u00E7\u00E3o podem variar."}[ui.lang]:d.kind==='drink'&&data?.serving?{en:'Approximate values · assumed serving '+data.serving+'. Recipe and pour size may vary.',de:'Ungefähre Werte · angenommene Portion '+data.serving+'. Rezeptur und Ausschank können abweichen.',es:'Valores aproximados · ración supuesta de '+data.serving+'. La receta y la cantidad pueden variar.',"ru":"\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u00B7 \u0443\u0441\u043B\u043E\u0432\u043D\u0430\u044F \u043F\u043E\u0440\u0446\u0438\u044F " + data.serving + ". \u0420\u0435\u0446\u0435\u043F\u0442\u0443\u0440\u0430 \u0438 \u043E\u0431\u044A\u0451\u043C \u043C\u043E\u0433\u0443\u0442 \u043E\u0442\u043B\u0438\u0447\u0430\u0442\u044C\u0441\u044F.","fr":"Valeurs approximatives \u00B7 portion suppos\u00E9e " + data.serving + ". La recette et la quantit\u00E9 servie peuvent varier.","pt-BR":"Valores aproximados \u00B7 por\u00E7\u00E3o suposta " + data.serving + ". A receita e a quantidade servida podem variar."}[ui.lang]:d.id==='mizora-14'?{en:'Approximate values · whole fish, for sharing',de:'Ungefähre Werte · ganzer Fisch zum Teilen',es:'Valores aproximados · pescado entero para compartir',"ru":"\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u00B7 \u0446\u0435\u043B\u0430\u044F \u0440\u044B\u0431\u0430 \u043D\u0430 \u043A\u043E\u043C\u043F\u0430\u043D\u0438\u044E","fr":"Valeurs approximatives \u00B7 poisson entier \u00E0 partager","pt-BR":"Valores aproximados \u00B7 peixe inteiro para compartilhar"}[ui.lang]:{en:'Approximate values per portion',de:'Ungefähre Werte pro Portion',es:'Valores aproximados por ración',"ru":"\u041F\u0440\u0438\u043C\u0435\u0440\u043D\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u043D\u0430 \u043F\u043E\u0440\u0446\u0438\u044E","fr":"Valeurs approximatives par portion","pt-BR":"Valores aproximados por por\u00E7\u00E3o"}[ui.lang];
  return `<div class="guest-modal-backdrop nutrition-backdrop" data-act="close-modal"><section class="nutrition-card" role="dialog" aria-modal="true" aria-label="${e(tr('nutrition')+' · '+dishText(d,'name'))}">
    <header><strong class="nutrition-total">${foodIcon('energy')}${Number.isFinite(data?.kcal)?'≈ '+e(format.format(data.kcal))+' kcal':e(tr('unavailable'))}</strong><span class="nutrition-source">${e(estimated)}</span><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></header>
    <dl class="nutrition-values macro-values">${macroRows(data)}</dl><p>${e(note)}<br>${e(macroNote())}</p>
  </section></div>`;
}

const MIZORA_CART_COPY = {
  en:{subtotal:'Subtotal',item:'item',items:'items',empty:'Your selection starts here',remove:'Remove one',reviewLabel:'Your experience',reviewTitle:'Review on Google',reviewHeading:'How was your visit?',reviewCopy:'Share your experience at MIZORA.',reviewUnavailable:'Reviews are currently unavailable.',reviewOpen:'Continue to Google',back:'Back to selection'},
  de:{subtotal:'Zwischensumme',item:'Artikel',items:'Artikel',empty:'Hier beginnt deine Auswahl',remove:'Einmal entfernen',reviewLabel:'Dein Erlebnis',reviewTitle:'Bei Google bewerten',reviewHeading:'Wie war dein Besuch?',reviewCopy:'Teile dein Erlebnis bei MIZORA.',reviewUnavailable:'Bewertungen sind derzeit nicht verfügbar.',reviewOpen:'Weiter zu Google',back:'Zurück zur Auswahl'},
  es:{subtotal:'Subtotal',item:'artículo',items:'artículos',empty:'Tu selección empieza aquí',remove:'Quitar uno',reviewLabel:'Tu experiencia',reviewTitle:'Valorar en Google',reviewHeading:'¿Qué tal tu visita?',reviewCopy:'Comparte tu experiencia en MIZORA.',reviewUnavailable:'Las reseñas no están disponibles en este momento.',reviewOpen:'Continuar a Google',back:'Volver a la selección'},
"ru":{ subtotal: "\u041F\u0440\u043E\u043C\u0435\u0436\u0443\u0442\u043E\u0447\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430", item: "\u043F\u043E\u0437\u0438\u0446\u0438\u044F", items: "\u043F\u043E\u0437\u0438\u0446\u0438\u0439", empty: "\u041D\u0430\u0447\u043D\u0438\u0442\u0435 \u0441\u0432\u043E\u0439 \u0432\u044B\u0431\u043E\u0440", remove: "\u0423\u0431\u0440\u0430\u0442\u044C \u043E\u0434\u043D\u0443 \u043F\u043E\u0440\u0446\u0438\u044E", reviewLabel: "\u0412\u0430\u0448\u0438 \u0432\u043F\u0435\u0447\u0430\u0442\u043B\u0435\u043D\u0438\u044F", reviewTitle: "\u041E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043E\u0442\u0437\u044B\u0432 \u0432 Google", reviewHeading: "\u041A\u0430\u043A \u043F\u0440\u043E\u0448\u0451\u043B \u0432\u0430\u0448 \u0432\u0438\u0437\u0438\u0442?", reviewCopy: "\u041F\u043E\u0434\u0435\u043B\u0438\u0442\u0435\u0441\u044C \u0432\u043F\u0435\u0447\u0430\u0442\u043B\u0435\u043D\u0438\u044F\u043C\u0438 \u043E MIZORA.", reviewUnavailable: "\u041E\u0442\u0437\u044B\u0432\u044B \u0441\u0435\u0439\u0447\u0430\u0441 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B.", reviewOpen: "\u041F\u0435\u0440\u0435\u0439\u0442\u0438 \u0432 Google", back: "\u0412\u0435\u0440\u043D\u0443\u0442\u044C\u0441\u044F \u043A \u0432\u044B\u0431\u043E\u0440\u0443" },"fr":{ subtotal: "Sous-total", item: "article", items: "articles", empty: "Votre s\u00E9lection commence ici", remove: "Retirer une unit\u00E9", reviewLabel: "Votre exp\u00E9rience", reviewTitle: "Donner un avis sur Google", reviewHeading: "Comment s\u2019est pass\u00E9e votre visite ?", reviewCopy: "Partagez votre exp\u00E9rience chez MIZORA.", reviewUnavailable: "Les avis sont actuellement indisponibles.", reviewOpen: "Continuer vers Google", back: "Retour \u00E0 la s\u00E9lection" },"pt-BR":{ subtotal: "Subtotal", item: "item", items: "itens", empty: "Sua sele\u00E7\u00E3o come\u00E7a aqui", remove: "Remover uma unidade", reviewLabel: "Sua experi\u00EAncia", reviewTitle: "Avaliar no Google", reviewHeading: "Como foi sua visita?", reviewCopy: "Compartilhe sua experi\u00EAncia no MIZORA.", reviewUnavailable: "Avalia\u00E7\u00F5es indispon\u00EDveis no momento.", reviewOpen: "Continuar para o Google", back: "Voltar \u00E0 sele\u00E7\u00E3o" }};

function googleBrandMark() {
  return '<img class="google-brand-mark" src="assets/brands/google-g.png" width="72" height="72" alt="Google">';
}

const MIZORA_SHEET_COPY = {
  en:{information:'Restaurant information',tablePreview:'Local preview · switch between tables',backLanguages:'Back to languages'},
  de:{information:'Restaurantinformationen',tablePreview:'Lokale Vorschau · zwischen Tischen wechseln',backLanguages:'Zurück zur Sprachauswahl'},
  es:{information:'Información del restaurante',tablePreview:'Vista previa local · cambiar de mesa',backLanguages:'Volver a los idiomas'},
"ru":{ information: "\u041E \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u0435", tablePreview: "\u041B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0439 \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u00B7 \u0432\u044B\u0431\u043E\u0440 \u0441\u0442\u043E\u043B\u0430", backLanguages: "\u041A \u0432\u044B\u0431\u043E\u0440\u0443 \u044F\u0437\u044B\u043A\u0430" },"fr":{ information: "Informations du restaurant", tablePreview: "Aper\u00E7u local \u00B7 changer de table", backLanguages: "Retour aux langues" },"pt-BR":{ information: "Informa\u00E7\u00F5es do restaurante", tablePreview: "Pr\u00E9via local \u00B7 trocar de mesa", backLanguages: "Voltar aos idiomas" }};

const INFORMATION_COPY={
 en:{title:'Your experience',website:'Website',reviews:'Google Reviews',events:'Events',empty:'No upcoming events announced',back:'Back to your experience',prompt:'How was your visit?',invite:'Share your experience privately with the MIZORA management team.',topic:'What would you like to tell us?',topics:['Service','Food','Waiting time','Bill','Other'],message:'Anything else? (optional)',placeholder:'Share your experience in a few words…',private:'Private to the restaurant',local:'Preview feedback stays on this device.',send:'Send private feedback',saved:'Saved for this preview. It has not been sent.',error:'Could not save feedback. Please try again.',stars:'stars'},
 de:{title:'Dein Erlebnis',website:'Website',reviews:'Google-Bewertungen',events:'Events',empty:'Keine bevorstehenden Events angekündigt',back:'Zurück zu deinem Erlebnis',prompt:'Wie war dein Besuch?',invite:'Teile dein Erlebnis vertraulich mit dem MIZORA-Management.',topic:'Was möchtest du uns mitteilen?',topics:['Service','Essen','Wartezeit','Rechnung','Sonstiges'],message:'Noch etwas? (optional)',placeholder:'Beschreibe dein Erlebnis in wenigen Worten…',private:'Vertraulich für das Restaurant',local:'Vorschau-Feedback bleibt auf diesem Gerät.',send:'Privates Feedback senden',saved:'Für diese Vorschau gespeichert. Es wurde nicht versendet.',error:'Feedback konnte nicht gespeichert werden. Bitte erneut versuchen.',stars:'Sterne'},
 es:{title:'Tu experiencia',website:'Sitio web',reviews:'Reseñas en Google',events:'Eventos',empty:'No hay próximos eventos anunciados',back:'Volver a tu experiencia',prompt:'¿Qué tal tu visita?',invite:'Comparte tu experiencia en privado con el equipo de MIZORA.',topic:'¿Qué te gustaría contarnos?',topics:['Servicio','Comida','Espera','Cuenta','Otro'],message:'¿Algo más? (opcional)',placeholder:'Comparte tu experiencia en pocas palabras…',private:'Privado para el restaurante',local:'Los comentarios de vista previa se guardan en este dispositivo.',send:'Enviar comentarios privados',saved:'Guardado para esta vista previa. No se ha enviado.',error:'No se pudieron guardar los comentarios. Inténtalo de nuevo.',stars:'estrellas'},
"ru":{ title: "\u0412\u0430\u0448\u0438 \u0432\u043F\u0435\u0447\u0430\u0442\u043B\u0435\u043D\u0438\u044F", website: "\u0421\u0430\u0439\u0442", reviews: "\u041E\u0442\u0437\u044B\u0432\u044B Google", events: "\u0421\u043E\u0431\u044B\u0442\u0438\u044F", empty: "\u041F\u0440\u0435\u0434\u0441\u0442\u043E\u044F\u0449\u0438\u0435 \u0441\u043E\u0431\u044B\u0442\u0438\u044F \u043F\u043E\u043A\u0430 \u043D\u0435 \u043E\u0431\u044A\u044F\u0432\u043B\u0435\u043D\u044B", back: "\u041A \u0432\u0430\u0448\u0438\u043C \u0432\u043F\u0435\u0447\u0430\u0442\u043B\u0435\u043D\u0438\u044F\u043C", prompt: "\u041A\u0430\u043A \u043F\u0440\u043E\u0448\u0451\u043B \u0432\u0430\u0448 \u0432\u0438\u0437\u0438\u0442?", invite: "\u041F\u043E\u0434\u0435\u043B\u0438\u0442\u0435\u0441\u044C \u0432\u043F\u0435\u0447\u0430\u0442\u043B\u0435\u043D\u0438\u044F\u043C\u0438 \u043B\u0438\u0447\u043D\u043E \u0441 \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0441\u0442\u0432\u043E\u043C MIZORA.", topic: "\u041E \u0447\u0451\u043C \u0432\u044B \u0445\u043E\u0442\u0438\u0442\u0435 \u0440\u0430\u0441\u0441\u043A\u0430\u0437\u0430\u0442\u044C?", topics: ["\u041E\u0431\u0441\u043B\u0443\u0436\u0438\u0432\u0430\u043D\u0438\u0435", "\u0415\u0434\u0430", "\u0412\u0440\u0435\u043C\u044F \u043E\u0436\u0438\u0434\u0430\u043D\u0438\u044F", "\u0421\u0447\u0451\u0442", "\u0414\u0440\u0443\u0433\u043E\u0435"], message: "\u0427\u0442\u043E-\u043D\u0438\u0431\u0443\u0434\u044C \u0435\u0449\u0451? (\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E)", placeholder: "\u0420\u0430\u0441\u0441\u043A\u0430\u0436\u0438\u0442\u0435 \u043E \u0432\u043F\u0435\u0447\u0430\u0442\u043B\u0435\u043D\u0438\u044F\u0445 \u0432 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u0438\u0445 \u0441\u043B\u043E\u0432\u0430\u0445\u2026", private: "\u0422\u043E\u043B\u044C\u043A\u043E \u0434\u043B\u044F \u0440\u0435\u0441\u0442\u043E\u0440\u0430\u043D\u0430", local: "\u041E\u0442\u0437\u044B\u0432 \u0432 \u0440\u0435\u0436\u0438\u043C\u0435 \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u043E\u0441\u0442\u0430\u0451\u0442\u0441\u044F \u043D\u0430 \u044D\u0442\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435.", send: "\u041E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u043B\u0438\u0447\u043D\u044B\u0439 \u043E\u0442\u0437\u044B\u0432", saved: "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \u0434\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430. \u041D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E.", error: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043E\u0442\u0437\u044B\u0432. \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043F\u043E\u043F\u044B\u0442\u043A\u0443.", stars: "\u0437\u0432\u0451\u0437\u0434" },"fr":{ title: "Votre exp\u00E9rience", website: "Site web", reviews: "Avis Google", events: "\u00C9v\u00E9nements", empty: "Aucun \u00E9v\u00E9nement annonc\u00E9", back: "Retour \u00E0 votre exp\u00E9rience", prompt: "Comment s\u2019est pass\u00E9e votre visite ?", invite: "Partagez votre exp\u00E9rience en priv\u00E9 avec la direction de MIZORA.", topic: "Que souhaitez-vous nous dire ?", topics: ["Service", "Cuisine", "Temps d\u2019attente", "Addition", "Autre"], message: "Autre chose ? (facultatif)", placeholder: "D\u00E9crivez votre exp\u00E9rience en quelques mots\u2026", private: "R\u00E9serv\u00E9 au restaurant", local: "Le retour de cet aper\u00E7u reste sur cet appareil.", send: "Envoyer un retour priv\u00E9", saved: "Enregistr\u00E9 pour cet aper\u00E7u. Non envoy\u00E9.", error: "Impossible d\u2019enregistrer le retour. R\u00E9essayez.", stars: "\u00E9toiles" },"pt-BR":{ title: "Sua experi\u00EAncia", website: "Site", reviews: "Avalia\u00E7\u00F5es Google", events: "Eventos", empty: "Nenhum evento anunciado", back: "Voltar \u00E0 sua experi\u00EAncia", prompt: "Como foi sua visita?", invite: "Compartilhe sua experi\u00EAncia em particular com a gest\u00E3o do MIZORA.", topic: "O que gostaria de nos contar?", topics: ["Atendimento", "Comida", "Tempo de espera", "Conta", "Outro"], message: "Algo mais? (opcional)", placeholder: "Conte sua experi\u00EAncia em poucas palavras\u2026", private: "Privado para o restaurante", local: "O coment\u00E1rio da pr\u00E9via fica neste dispositivo.", send: "Enviar coment\u00E1rio privado", saved: "Salvo nesta pr\u00E9via. N\u00E3o foi enviado.", error: "N\u00E3o foi poss\u00EDvel salvar o coment\u00E1rio. Tente novamente.", stars: "estrelas" }};
const feedbackKey=DB_KEY+':guest-feedback:v1';
function readFeedback(){
 if(studio)return studio.feedback;
 try {const records=JSON.parse(localStorage.getItem(feedbackKey));return Array.isArray(records)?records.filter(record=>record?.restaurantId===restaurantId&&Number.isInteger(record.rating)&&record.rating>=1&&record.rating<=5):[];}
 catch{return [];}
}
function validWebsiteUrl(value){
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;}
 catch{return false;}
}
function guestExperienceSheet(title,eyebrow,body,variant,subtitle=''){
 return `<div class="guest-modal-backdrop nutrition-backdrop gx-backdrop" data-act="close-modal"><section class="nutrition-card gx-sheet ${variant}" role="dialog" aria-modal="true" aria-labelledby="gx-title"><header class="gx-heading"><div><p class="gx-eyebrow">${e(eyebrow)}</p><h2 id="gx-title">${e(title)}</h2>${subtitle?`<p class="gx-subtitle">${e(subtitle)}</p>`:''}</div><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></header>${body}</section></div>`;
}
function validSocialUrl(value,domain) {
  try {
    const url=new URL(value);
    return validWebsiteUrl(value)&&!url.port&&[domain,'www.'+domain].includes(url.hostname);
  }catch{return false;}
}
const guestLinkSettings={
 websiteUrl:['Website URL','https://…',validWebsiteUrl],
 instagramUrl:['Instagram profile','https://www.instagram.com/…/',value=>validSocialUrl(value,'instagram.com')],
 tiktokUrl:['TikTok profile','https://www.tiktok.com/@…',value=>validSocialUrl(value,'tiktok.com')],
 facebookUrl:['Facebook page','https://www.facebook.com/…',value=>validSocialUrl(value,'facebook.com')],
 reviewUrl:['Google review link','Paste your official Google review URL',validReviewUrl],
};
function linkSettingField(name){
 const [label,placeholder]=guestLinkSettings[name];
 return `<label class="form-field">${e(label)}<input name="${name}" type="url" placeholder="${e(placeholder)}" value="${e(db[name]||'')}" ${name==='reviewUrl'?'aria-describedby="review-link-hint"':''}></label>`;
}
function eventDateLabel(item) {
  const date=new Date(item.date+'T12:00:00');
  return Number.isNaN(date.getTime())?item.date:new Intl.DateTimeFormat(ui.lang,{day:'numeric',month:'short',year:'numeric'}).format(date)+(item.time?' · '+item.time:'');
}
function mizoraInformation() {
 const copy={...INFORMATION_COPY[ui.lang]};
 if(studio||club){
  copy.invite=copy.invite.replaceAll('MIZORA',()=>db.restaurant);
  [copy.local,copy.saved]={
   en:['Private feedback is saved in this local workspace.','Your feedback has been saved.'],
   de:['Feedback wird in dieser lokalen Umgebung gespeichert.','Dein Feedback wurde gespeichert.'],
   es:['Los comentarios se guardan en este entorno local.','Tu comentario se ha guardado.'],
   fr:['Les avis sont enregistrés dans cet espace local.','Votre avis a été enregistré.'],
   ru:['Отзыв сохраняется в локальной системе.','Ваш отзыв сохранён.'],
   'pt-BR':['O comentário é salvo neste ambiente local.','Seu comentário foi salvo.']
  }[ui.lang];
 }
 const events=db.restaurantEvents.filter(item=>item.published&&['today','upcoming'].includes(eventTiming(item))).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
 const unavailable={en:'Unavailable',de:'Nicht verfügbar',es:'No disponible',"ru":"\u041D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E","fr":"Indisponible","pt-BR":"Indispon\u00EDvel"}[ui.lang];
 const instagram='<img src="assets/brands/instagram-round.webp" width="36" height="36" alt="">';
 const tiktok='<img src="assets/brands/tiktok-round.webp" width="36" height="36" alt="">';
 const facebook='<img class="facebook-brand-mark" src="assets/brands/facebook-logo-primary.png" width="40" height="40" alt="">';
 const review=reviewLink();
 const destination=key=>guestLinkSettings[key][2](db[key])?db[key]:'';
 const links=[
  [destination('websiteUrl'),copy.website,icon('globe')],
  [destination('instagramUrl'),'Instagram',instagram],
  [destination('tiktokUrl'),'TikTok',tiktok],
  [destination('facebookUrl'),'Facebook',facebook],
  [validReviewUrl(review)?review:'',copy.reviews,`<span class="gx-google-inset">${googleBrandMark()}</span>`],
 ];
 const linkRow=links.map(([url,name,mark])=>{
  const label=`<span class="gx-link-icon" aria-hidden="true">${mark}</span><span>${e(name)}</span>`;
  return url?`<a class="gx-link" href="${e(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`:
   `<button class="gx-link" type="button" disabled>${label}<small>${e(unavailable)}</small></button>`;
 }).join('');
 const form=ui.feedbackSaved?`<p class="gx-confirmation" role="status" tabindex="-1">${icon('check')} ${e(copy.saved)}</p>`:`<form id="gx-feedback-form">
  <fieldset><legend><h3>${e(copy.prompt)}</h3></legend><p class="gx-copy">${e(copy.invite)}</p><div class="gx-stars">${[1,2,3,4,5].map(rating=>`<label><input type="radio" name="rating" value="${rating}" required aria-label="${rating} / 5 ${e(copy.stars)}">${icon('star')}</label>`).join('')}</div></fieldset>
  <fieldset><legend>${e(copy.topic)}</legend><input type="hidden" name="category" value=""><div class="gx-categories">${guestFeedbackCategories.map((key,i)=>`<button type="button" data-act="feedback-category" data-value="${key}" aria-pressed="false">${icon(['user','dish','clock','layers','more'][i])}<span>${e(copy.topics[i])}</span></button>`).join('')}</div></fieldset>
  <label class="gx-label" for="gx-feedback-message">${e(copy.message)}</label><textarea id="gx-feedback-message" name="message" maxlength="500" rows="3" placeholder="${e(copy.placeholder)}" aria-describedby="gx-feedback-count"></textarea><div class="gx-message-meta"><span>${icon('lock')} ${e(copy.private)}</span><output id="gx-feedback-count" for="gx-feedback-message">0 / 500</output></div>
  ${studio?.online?'':'<p class="gx-local-note">'+e(copy.local)+'</p>'}<p class="gx-feedback-error" role="alert" hidden></p><button type="submit" class="gx-primary" disabled>${e(copy.send)} ${icon('arrow')}</button>
 </form>`;
 const body=`<div class="gx-scroll restaurant-information-scroll"><nav class="gx-links" aria-label="${e(copy.title)}">${linkRow}</nav>
  <section class="gx-feedback">${studio?.preview?'Feedback is off in this preview.':form}</section><section class="guest-events"><h3>${e(copy.events)}</h3>${events.length?events.map(item=>`<article class="guest-event"><time datetime="${e(item.date)}">${e(eventDateLabel(item))}</time><h4>${e(item.title)}</h4>${item.description?`<p>${e(item.description)}</p>`:''}</article>`).join(''):`<p class="guest-events-empty">${e(copy.empty)}</p>`}</section><footer class="guest-platform-brand">${platformLogo()}<small class="product-version">Version __FOODIE_VERSION__</small></footer></div>`;
 return guestExperienceSheet(copy.title,db.restaurant,body,'restaurant-information-sheet');
}
async function submitGuestFeedback(form){
 if(ui.feedbackSending||ui.feedbackSaved||form!==root.querySelector('#gx-feedback-form'))return;
 const data=new FormData(form),error=form.querySelector('.gx-feedback-error');
 try{
  const feedback=createGuestFeedback(Number(data.get('rating')),String(data.get('category')||''),String(data.get('message')||''),{
   id:crypto.randomUUID?.()||uid(), restaurantId, table:ui.table, visitId:currentTableVisit?.id??null, createdAt:new Date().toISOString(),
  });
  if(studio){ui.feedbackSending=true;try{await studio.submitFeedback(feedback);}finally{ui.feedbackSending=false;}}
   else localStorage.setItem(feedbackKey,JSON.stringify([feedback,...readFeedback()]));
  ui.feedbackSaved=true;
  render();
  root.querySelector('.gx-confirmation')?.focus();
 }catch{error.hidden=false;error.textContent=INFORMATION_COPY[ui.lang].error;}
}

function localToday(){const now=new Date();return [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');}
function eventTiming(item){try{return eventPhase(item.date,localToday());}catch{return 'review';}}
function ownerEvents() {
  const current=ui.eventDraft||db.restaurantEvents.find(item=>item.id===ui.eventEditor)||{title:'',date:'',time:'',description:'',published:true};
  const filter=ui.eventFilter||'all';
  const items=db.restaurantEvents.slice().sort((a,b)=>a.date.localeCompare(b.date)).filter(item=>filter==='all'||eventTiming(item)===filter);
  const preview=db.restaurantEvents.find(item=>item.id===ui.eventEditor);
  return `${ownerToolbar('Events','Create and manage special events and announcements in your guest menu.')}
    <div class="owner-events-layout"><section class="panel events-library"><div class="panel-top"><h2>Restaurant events <small class="data-tag">${db.restaurantEvents.length} events</small></h2><button class="primary-btn copper-btn" data-act="new-event">${icon('plus')} New event</button></div>
    <nav class="status-tabs event-filters" aria-label="Event timing">${[['all','All'],['upcoming','Upcoming'],['today','Today'],['past','Past']].map(([key,label])=>`<button data-act="event-filter" data-value="${key}" aria-pressed="${filter===key}">${label}</button>`).join('')}</nav>
    <div class="event-list">${items.length?items.map(item=>`<article class="owner-event-row ${ui.eventEditor===item.id?'is-selected':''}"><button class="event-open" data-act="edit-event" data-id="${e(item.id)}"><time class="event-date-tile" datetime="${e(item.date)}"><b>${e(item.date.slice(8))}</b><span>${e(new Date(item.date+'T12:00:00').toLocaleDateString('en',{month:'short'}))}</span></time><span class="event-row-copy"><strong>${e(item.title)}</strong><small>${icon('calendar')} ${e(eventDateLabel(item))}</small><span class="event-publication">${item.published?'Visible in guest menu':'Hidden from guest menu'}</span></span></button><span class="event-timing ${eventTiming(item)}">${({upcoming:'Upcoming',today:'Today',past:'Past',review:'Check date'})[eventTiming(item)]}</span><button class="availability-switch" role="switch" aria-checked="${item.published}" aria-label="Publish · ${e(item.title)}" data-act="toggle-event" data-id="${e(item.id)}"><span></span></button><button class="icon-close" data-act="delete-event" data-id="${e(item.id)}" aria-label="Delete ${e(item.title)}">${icon('close')}</button></article>`).join(''):`<div class="events-empty">${icon('calendar')}<h3>${db.restaurantEvents.length?'No events in this view':'No events yet'}</h3><p>${db.restaurantEvents.length?'Choose another timing filter to see your saved events.':'Add a title and date, then choose whether guests can see it.'}</p></div>`}</div></section>
    <form class="panel owner-event-form" id="event-form"><h2 class="illustrated-heading">${icon('calendar')}${current.id?'Edit event':'New event'}</h2><p class="form-intro">Guests see the title, date and description.</p><label class="form-field">Event title<input name="title" required maxlength="80" placeholder="Name your event" value="${e(current.title)}"></label><div class="editor-two"><label class="form-field">Date<input type="date" name="date" required min="1900-01-01" max="9999-12-31" value="${e(current.date)}"></label><label class="form-field">Time (optional)<input type="time" name="time" value="${e(current.time)}"></label></div><label class="form-field">Description<textarea name="description" maxlength="600" rows="5" placeholder="Tell guests what to expect…">${e(current.description)}</textarea></label><label class="review-enabled"><input name="published" type="checkbox" ${current.published?'checked':''}> Show in guest menu</label><p class="settings-hint">Show an upcoming event now, or leave this unchecked to keep it private.</p><div class="event-form-actions"><button class="primary-btn" type="submit">${icon('check')} Save event</button><button class="secondary-btn" type="button" data-act="new-event">Cancel</button></div><p class="settings-hint">${studio?'Changes apply to this restaurant’s guest menu.':salesContext?'Changes appear in the live demo preview.':'These changes stay on this device.'}</p>
    <section class="event-guest-preview" aria-label="Saved guest preview"><div class="panel-top"><h3>Guest preview</h3><span class="data-tag">Saved content</span></div>${preview?`<article class="guest-event"><time datetime="${e(preview.date)}">${e(eventDateLabel(preview))}</time><h4>${e(preview.title)}</h4>${preview.description?`<p>${e(preview.description)}</p>`:''}</article><small>${preview.published?'This event is visible in the guest menu.':'Hidden from guests. Enable visibility and save to show it.'}</small>`:'<p>Save your event to preview the exact title, date and description shown to guests.</p>'}</section></form></div>`;
}

function mizoraLanguage() {
  return `<div class="guest-modal-backdrop" data-act="close-modal"><section class="guest-sheet filters-sheet icon-filter-sheet mizora-sheet language-sheet" role="dialog" aria-modal="true" aria-labelledby="guest-language-title">
    <div class="sheet-handle" aria-hidden="true"></div><header class="sheet-head"><h2 id="guest-language-title">${e(tr('switchLanguage'))}</h2><button type="button" class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></header>
    <div class="language-choices" role="group" aria-label="${e(tr('language'))}">${GUEST_LANGUAGES.map(({id,name})=>`<button type="button" data-act="set-language" data-value="${id}" lang="${id}" aria-label="${e(name)}" aria-pressed="${ui.lang===id}">${languageFlag(id)}<span class="language-label">${e(name)}</span>${ui.lang===id?icon('check'):''}</button>`).join('')}</div>
  </section></div>`;
}

function mizoraTables() {
  const copy=MIZORA_SHEET_COPY[ui.lang];
  return `<div class="guest-modal-backdrop" data-act="close-modal"><section class="guest-sheet filters-sheet icon-filter-sheet mizora-sheet mizora-table-sheet" role="dialog" aria-modal="true" aria-label="${e(tr('changeTableTitle'))}" aria-describedby="table-preview-note">
    <div class="sheet-handle"></div><header class="sheet-head"><h2>${e(tr('changeTableTitle'))}</h2><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></header>
    <p class="table-preview-note" id="table-preview-note">${e(copy.tablePreview)}</p><div class="table-pick-grid" role="group" aria-label="${e(tr('changeTableTitle'))}">${db.tables.map(t=>`<button class="${t.number===ui.table?'active':''}" data-act="set-table" data-value="${t.number}" aria-pressed="${t.number===ui.table}" ${t.active?'':'disabled'}>${e(tr('changeTable'))}<strong>${pad(t.number)}</strong></button>`).join('')}</div>
    <footer class="filter-sheet-actions"><button class="table-return" data-act="cart">${icon('back')}${e(MIZORA_CART_COPY[ui.lang].back)}</button></footer>
  </section></div>`;
}

function mizoraWishlist(){
 const copy=WISHLIST_VISIT_COPY[ui.lang],visit=currentTableVisit;
 const items=Object.entries(visit?.items||{}).map(([id,quantity])=>({d:dish(id),quantity})).filter(item=>item.d);
 const prices=new Map(items.map(({d})=>[d.id,guestPrice(d)]));
 const charges=normalizeChargeSettings(db.charges),estimate=selectionEstimate(Object.fromEntries(items.map(({d,quantity})=>[d.id,quantity])),prices,visit?.currency||restaurantProfile.currency,charges);
 const count=items.reduce((sum,item)=>sum+item.quantity,0);
 const table=ui.table===null?'':club?' · '+positionLabel(ui.table):` · ${tr('changeTable')} ${pad(ui.table)}`;
 const quantityButton=(action,description,d,mark,disabled=false)=>`<button type="button" data-act="${action}" data-id="${e(d.id)}" aria-label="${e(description+' · '+dishText(d,'name'))}" ${disabled?'disabled':''}>${icon(mark)}</button>`;
 const selected=items.length?`<ul class="gx-wishlist-items">${items.map(({d,quantity})=>`<li class="wishlist-item gx-wishlist-item">
  <button class="wishlist-item-open" data-act="open" data-id="${e(d.id)}" ${itemAvailable(d,moments,Date.now())?'':'disabled'}>${dishPhoto(d,'overview',{alt:''})}<span><strong>${e(dishText(d,'name'))}</strong><small><span class="money">${e(fmt(guestPrice(d)))}</span> · ${e(tr('each'))}</small></span></button><strong class="gx-line-total">${e(fmt(selectionTotal({[d.id]:quantity},prices,visit.currency)))}</strong>
  <div class="gx-line-actions"><div class="gx-quantity" role="group" aria-label="${e(dishText(d,'name'))}">${quantityButton('wishlist-decrease',copy.minus,d,'minus')}<output>${quantity}</output>${quantityButton('wishlist-increase',copy.plus,d,'plus',!itemAvailable(d,moments,Date.now()))}</div>${quantityButton('wishlist-remove',copy.remove,d,'trash')}</div>
 </li>`).join('')}</ul>`:`<div class="empty-wishlist gx-wishlist-empty">${icon('heart')}<p>${e(copy.empty)}</p></div>`;
 const expiry=visit&&expiredWishlistId===visit.id?`<p class="gx-wishlist-expired" role="status">${e(wishlistExpiredCopy[ui.lang])}</p>`:'';
 const body=`<div class="gx-scroll gx-wishlist-scroll">${expiry}${offerPriceNotice(items,visit)}${selected}${visit?`<button class="gx-new-visit" data-act="wishlist-reset">${e(copy.newVisit)}</button>`:''}</div>
 <footer class="gx-wishlist-footer"><div class="gx-wishlist-totals" role="status"><span class="wishlist-item-count">${e(copy.items)} <strong>${count}</strong></span>${renderChargeBreakdown(estimate,charges,ui.lang,visit?.currency||restaurantProfile.currency,e)}</div><button class="gx-primary" data-act="close-modal">${e(copy.explore)}</button></footer>`;
 return guestExperienceSheet(copy.title,db.restaurant+table,body,'wishlist-sheet',copy.shared);
}

function mizoraReview() {
  const copy=MIZORA_CART_COPY[ui.lang];
  const available=validReviewUrl(reviewLink());
  return `<div class="guest-modal-backdrop mizora-review-backdrop" data-act="close-modal"><section class="mizora-review-card" role="dialog" aria-modal="true" aria-label="${e(copy.reviewTitle)}"><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button>
    ${googleBrandMark()}<p class="review-eyebrow">${e(copy.reviewLabel)}</p><h2>${e(copy.reviewHeading)}</h2><p class="review-copy">${e(studio||club?copy.reviewCopy.replaceAll('MIZORA',()=>db.restaurant):copy.reviewCopy)}</p>
    ${available?`<button class="review-open" data-act="open-review">${e(copy.reviewOpen)}${icon('arrow')}</button>`:`<p class="review-availability" role="status">${e(copy.reviewUnavailable)}</p>`}
    <button class="review-back" data-act="guest-information">${icon('back')}${e(INFORMATION_COPY[ui.lang].back)}</button>
  </section></div>`;
}

function guestModal(){if(ui.modal==='pairings')return pairingSheet();if(!ui.modal)return '';if(restaurantProfile && ui.modal==='guest-information')return mizoraInformation();if(restaurantProfile && ui.modal==='filters')return mizoraFilters();if(restaurantProfile && ui.modal==='details' && ui.detailTab==='nutrition')return chosen()?mizoraNutrition(chosen()):'';if(restaurantProfile && ui.modal==='wishlist')return mizoraWishlist();if(restaurantProfile && ui.modal==='review')return mizoraReview();if(restaurantProfile && ui.modal==='language')return mizoraLanguage();if(restaurantProfile && ui.modal==='tables')return mizoraTables();
 if(ui.modal==='filters'){
  const matches=listed().length;
  return `<div class="guest-modal-backdrop" data-act="close-modal"><div class="guest-sheet filters-sheet" role="dialog" aria-modal="true" aria-label="${e(tr('filters'))}"><div class="sheet-handle"></div><div class="sheet-head"><div><span class="micro-overline">${e(db.restaurant)} / DISCOVER</span><h2>${e(tr('filters'))}</h2></div><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></div><div class="filter-scroll"><div class="filter-group"><h3>${e(tr('preferences'))}</h3><div class="filter-chip-grid">${DIET_KEYS.map(k=>`<button class="filter-chip ${ui.guestFilters[k]?'chosen':''}" data-act="toggle-diet" data-value="${k}" aria-pressed="${!!ui.guestFilters[k]}">${ui.guestFilters[k]?icon('check'):''}${e(tr(k))}</button>`).join('')}</div></div><div class="filter-group"><h3>${e(tr('spiceLevel'))}</h3><div class="spice-chips">${[[null,'noSpiceLimit'],[0,'mild'],[1,'medium'],[2,'hot']].map(([v,k])=>`<button class="filter-chip ${ui.guestFilters.spice===v?'chosen':''}" data-act="set-spice" data-value="${v===null?'any':v}">${e(tr(k))}</button>`).join('')}</div></div><div class="filter-group"><h3>${e(tr('allergyExclude'))}</h3><div class="filter-chip-grid allergen-filter-grid">${FILTER_ALLERGENS.map(a=>`<button class="filter-chip ${ui.guestFilters.exclude.includes(a)?'chosen':''}" data-act="toggle-allergen" data-value="${e(a)}">${ui.guestFilters.exclude.includes(a)?icon('check'):''}${e(allergenName(a))}</button>`).join('')}</div></div>${calorieFilter()}<p class="filter-warning">${icon('lock')} ${e(tr('demoWarning'))}</p></div><div class="filter-sheet-actions"><button class="filter-reset" data-act="clear-filters">${e(tr('clear'))}</button><button class="primary-btn" data-act="apply-filters">${e(tr('apply'))} · ${matches}</button></div></div></div>`;
 }
 if(ui.modal==='language')return `<div class="guest-modal-backdrop lang-backdrop" data-act="close-modal"><section class="language-card" role="dialog" aria-modal="true" aria-label="${e(tr('switchLanguage'))}"><div class="sheet-head"><div><span class="micro-overline">${e(db.restaurant)}</span><h2>${e(tr('switchLanguage'))}</h2></div><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></div><div class="language-choices">${[['en','English'],['es','Español'],['de','Deutsch']].map(([lang,label])=>`<button class="${ui.lang===lang?'selected':''}" data-act="set-language" data-value="${lang}"><span>${label}</span><b>${lang.toUpperCase()}</b>${ui.lang===lang?icon('check'):''}</button>`).join('')}</div></section></div>`;
 if(ui.modal==='review')return `<div class="guest-modal-backdrop lang-backdrop" data-act="close-modal"><section class="language-card review-card" role="dialog" aria-modal="true" aria-label="${e(tr('reviewTitle'))}"><div class="sheet-head"><div><span class="micro-overline">${e(db.restaurant)}</span><h2>${e(tr('reviewTitle'))}</h2></div><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></div><p>${e(tr('reviewCopy'))}</p>${validReviewUrl(reviewLink())?`<button class="primary-btn full" data-act="open-review">${icon('star')} ${e(tr('reviewAction'))} ${icon('arrow')}</button>`:`<p class="review-demo-note">${e(tr('reviewNotSetup'))}</p>`}<button class="outline-btn full" data-act="close-modal">${e(tr('notNow'))}</button><small>${e(tr('reviewFooter'))}</small></section></div>`;
 if(ui.modal==='cart'){
  const items=Object.entries(currentCart()).filter(([id,q])=>q>0&&dish(id));
  return `<div class="guest-modal-backdrop" data-act="close-modal"><div class="guest-sheet" role="dialog" aria-modal="true" aria-label="${e(tr('selection'))}"><div class="sheet-handle"></div><div class="sheet-head"><div>${restaurantProfile?`<button class="cart-table-link" data-act="tables">${e(tr('changeTable'))} ${pad(ui.table)} ${icon('chevron')}</button>`:`<span class="micro-overline">${e(tr('changeTable'))} ${pad(ui.table)} / DEMO</span>`}<h2>${e(tr('selection'))}</h2></div><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></div><div class="cart-items">${items.length?items.map(([id,q])=>{const d=dish(id);if(!d)return '';return `<div class="cart-item">${dishPhoto(d,'overview')}<div><strong>${e(dishText(d,'name'))}</strong><span>${fmt(guestPrice(d))} ${e(tr('each'))}</span><div class="quantity"><button data-act="decrease" data-id="${id}" aria-label="−">${icon('minus')}</button><b>${q}</b><button data-act="add" data-id="${id}" aria-label="+">${icon('plus')}</button></div></div><b>${moneyText(q*d.price)}</b></div>`}).join(''):`<p class="empty-cart">${e(tr('emptyCart'))}</p>`}</div><div class="sheet-total"><span>${e(tr('subtotal'))}</span><strong>${moneyText(cartTotal())}</strong></div><div class="sheet-disclaimer">${e(tr('cartNotice'))}</div><button class="primary-btn full" data-act="close-modal">${e(tr('continue'))} ${icon('arrow')}</button>${db.reviewEnabled!==false?`<button class="cart-review-entry" data-act="review">${icon('star')} ${e(tr('googleReview'))}</button>`:''}</div></div>`;
 }
 if(ui.modal==='details'){
  const d=chosen();if(!d)return '';
  const allergenNote=d.allergens==null?{en:'Allergen information is not available. Please ask restaurant staff about ingredients and cross-contact.',de:'Keine Allergenangaben vorhanden. Bitte Zutaten und Kreuzkontakt beim Service erfragen.',es:'Información de alérgenos no disponible. Consulta los ingredientes y el contacto cruzado con el personal.',"ru":"\u0418\u043D\u0444\u043E\u0440\u043C\u0430\u0446\u0438\u044F \u043E\u0431 \u0430\u043B\u043B\u0435\u0440\u0433\u0435\u043D\u0430\u0445 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430. \u0423\u0442\u043E\u0447\u043D\u0438\u0442\u0435 \u0438\u043D\u0433\u0440\u0435\u0434\u0438\u0435\u043D\u0442\u044B \u0438 \u043F\u0435\u0440\u0435\u043A\u0440\u0451\u0441\u0442\u043D\u044B\u0439 \u043A\u043E\u043D\u0442\u0430\u043A\u0442 \u0443 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u043B\u0430.","fr":"Informations sur les allerg\u00E8nes indisponibles. Consultez l\u2019\u00E9quipe pour les ingr\u00E9dients et contacts crois\u00E9s.","pt-BR":"Informa\u00E7\u00F5es de al\u00E9rgenos indispon\u00EDveis. Consulte ingredientes e contato cruzado com a equipe."}[ui.lang]:(restaurantProfile?hasVerifiedAllergenDeclaration(d,MIZORA_ALLERGENS):d.allergensVerified)?tr('verifiedInfo'):tr('allergenNotVerified');
  const nutrition = ui.detailTab === 'nutrition';
  return `<div class="guest-modal-backdrop allergen-backdrop" data-act="close-modal">
    <section class="allergen-card" role="dialog" aria-modal="true" aria-label="${e(tr('details'))}">
      <div class="allergen-card-head"><h2>${e(tr(nutrition ? 'nutrition' : 'allergens'))}</h2><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></div>
      <div class="detail-switch" role="group" aria-label="${e(tr('details'))}">${['allergens','nutrition'].map(tab => `<button data-act="detail-tab" data-value="${tab}" aria-pressed="${tab === ui.detailTab}">${e(tr(tab))}</button>`).join('')}</div>
 ${nutrition ? nutritionPanel(d) : `${d.allergens?.length ? renderAllergenChips(d.allergens,true) : `<p class="allergen-empty">${e(restaurantProfile&&d.allergens==null?demoFoodCopy().allergens:tr('noAllergens'))}</p>`}${restaurantProfile?demoPreferenceDetails(d):''}<p class="allergen-card-note">${e(restaurantProfile&&d.allergens==null?demoFoodCopy().notice:allergenNote)}</p>${restaurantProfile?`<p class="allergen-card-note">${e(tr('lactoseNote'))}</p>`:''}`}
    </section></div>`;
 }
 if(ui.modal==='tables')return `<div class="guest-modal-backdrop" data-act="close-modal"><div class="guest-sheet ${restaurantProfile?'mizora-table-sheet':''}" role="dialog" aria-modal="true" aria-label="${e(tr('changeTableTitle'))}"><div class="sheet-handle"></div><div class="sheet-head"><div><span class="micro-overline">${e(db.restaurant)}${restaurantProfile?'':' / DEMO'}</span><h2>${e(tr('changeTableTitle'))}</h2></div><button class="icon-close" data-act="close-modal" aria-label="${e(tr('dismiss'))}">${icon('close')}</button></div><div class="table-pick-grid">${db.tables.map(t=>`<button class="${t.number===ui.table?'active':''}" data-act="set-table" data-value="${t.number}" ${t.active ? '' : 'disabled'}>${e(tr('changeTable'))} ${pad(t.number)}</button>`).join('')}</div>${restaurantProfile?'':`<p class="sheet-disclaimer">${e(tr('tableNote'))}</p>`}</div></div>`;
 return '';
}
function guestThemeAttributes(theme) {
  const {accent,surface,button} = normalizeTheme(theme);
  if (accent === defaultTheme.accent && surface === defaultTheme.surface && button === defaultTheme.button) return '';
  return `data-guest-theme="${button}" style="--guest-accent:${accent};--guest-surface:${surface};--guest-accent-ink:${readableInk(accent)};--guest-surface-ink:${readableInk(surface)}"`;
}
function guest(){return `<main class="guest-stage" lang="${ui.lang}"><div class="device-frame"><div class="phone-screen ${ui.welcome?'welcome':ui.mode}" ${guestThemeAttributes(db.theme)}>${ui.welcome?mizoraWelcome(ui.lang,studio||club?venueLogo():undefined,studio||club?e(db.restaurant):undefined,club?'assets/cala-luma/marbella.webp':undefined):`${ui.mode==='explore'?heroExplore():''}${headerGuest()}${ui.mode==='main-menu'?renderMainMenu(restaurantProfile.mainMenu,ui.lang,e,club?db.tagline:undefined):ui.mode==='overview'?guestOverview():''}${guestCartBar()}${drinksShortcut()}${guestModal()}${ui.toast?`<div class="floating-toast" role="status">${e(ui.toast)}</div>`:''}`}</div></div></main>`}

const MOMENT_COPY={
 en:{heading:'Foodie Moments',happy:'Happy Hour',pick:"Chef’s Pick",active:'Active',scheduled:'Scheduled',demo:'Demo preview',demoPrice:'Proposed demo price',pair:'Pairs beautifully with',suggestion:'Curated suggestion · unverified',back:'Back to dish',view:'View selection',regular:'Current menu prices apply. Offers are not locked.',expired:'An offer has ended or changed. Your estimated total uses current prices.',clear:'Full menu',glass:'Glass',bottle:'Bottle',can:'Can',pour:'Pour'},
 de:{heading:'Foodie Moments',happy:'Happy Hour',pick:'Empfehlung des Küchenchefs',active:'Aktiv',scheduled:'Geplant',demo:'Demo-Vorschau',demoPrice:'Preisvorschlag für die Demo',pair:'Passt wunderbar dazu',suggestion:'Kuratierter Vorschlag · unbestätigt',back:'Zurück zum Gericht',view:'Auswahl ansehen',regular:'Es gelten die aktuellen Menüpreise. Angebote sind nicht reserviert.',expired:'Ein Angebot ist abgelaufen oder geändert. Die Summe nutzt aktuelle Preise.',clear:'Gesamtes Menü',glass:'Glas',bottle:'Flasche',can:'Dose',pour:'Ausschank'},
 es:{heading:'Foodie Moments',happy:'Happy Hour',pick:'Selección del chef',active:'Activo',scheduled:'Programado',demo:'Vista de demo',demoPrice:'Precio propuesto de demo',pair:'Combina muy bien con',suggestion:'Sugerencia seleccionada · sin verificar',back:'Volver al plato',view:'Ver selección',regular:'Se aplican los precios actuales. Las ofertas no quedan reservadas.',expired:'Una oferta terminó o cambió. El total usa los precios actuales.',clear:'Menú completo',glass:'Copa',bottle:'Botella',can:'Lata',pour:'Medida'},
"ru":{ heading: "\u041C\u043E\u043C\u0435\u043D\u0442\u044B Foodie", happy: "\u0421\u0447\u0430\u0441\u0442\u043B\u0438\u0432\u044B\u0435 \u0447\u0430\u0441\u044B", pick: "\u0412\u044B\u0431\u043E\u0440 \u0448\u0435\u0444\u0430", active: "\u0414\u0435\u0439\u0441\u0442\u0432\u0443\u0435\u0442", scheduled: "\u0417\u0430\u043F\u043B\u0430\u043D\u0438\u0440\u043E\u0432\u0430\u043D\u043E", demo: "\u0414\u0435\u043C\u043E\u043D\u0441\u0442\u0440\u0430\u0446\u0438\u043E\u043D\u043D\u044B\u0439 \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440", demoPrice: "\u041F\u0440\u0435\u0434\u043B\u0430\u0433\u0430\u0435\u043C\u0430\u044F \u0446\u0435\u043D\u0430 \u043F\u0440\u0438\u043C\u0435\u0440\u0430", pair: "\u0420\u0435\u043A\u043E\u043C\u0435\u043D\u0434\u0443\u0435\u043C \u043A \u0431\u043B\u044E\u0434\u0443", suggestion: "\u0420\u0435\u043A\u043E\u043C\u0435\u043D\u0434\u0430\u0446\u0438\u044F \u00B7 \u043D\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0430", back: "\u0412\u0435\u0440\u043D\u0443\u0442\u044C\u0441\u044F \u043A \u0431\u043B\u044E\u0434\u0443", view: "\u041F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C \u0432\u044B\u0431\u043E\u0440", regular: "\u0414\u0435\u0439\u0441\u0442\u0432\u0443\u044E\u0442 \u0442\u0435\u043A\u0443\u0449\u0438\u0435 \u0446\u0435\u043D\u044B. \u0410\u043A\u0446\u0438\u0438 \u043D\u0435 \u0444\u0438\u043A\u0441\u0438\u0440\u0443\u044E\u0442\u0441\u044F.", expired: "\u0410\u043A\u0446\u0438\u044F \u0437\u0430\u043A\u043E\u043D\u0447\u0438\u043B\u0430\u0441\u044C \u0438\u043B\u0438 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u0421\u0443\u043C\u043C\u0430 \u0440\u0430\u0441\u0441\u0447\u0438\u0442\u0430\u043D\u0430 \u043F\u043E \u0442\u0435\u043A\u0443\u0449\u0438\u043C \u0446\u0435\u043D\u0430\u043C.", clear: "\u0412\u0441\u0451 \u043C\u0435\u043D\u044E", glass: "\u0411\u043E\u043A\u0430\u043B", bottle: "\u0411\u0443\u0442\u044B\u043B\u043A\u0430", can: "\u0411\u0430\u043D\u043A\u0430", pour: "\u041F\u043E\u0440\u0446\u0438\u044F" },"fr":{ heading: "Moments Foodie", happy: "Happy Hour", pick: "Choix du chef", active: "Actif", scheduled: "Pr\u00E9vu", demo: "Aper\u00E7u de d\u00E9monstration", demoPrice: "Prix propos\u00E9 pour la d\u00E9monstration", pair: "\u00C0 accompagner de", suggestion: "Suggestion \u00B7 non v\u00E9rifi\u00E9e", back: "Retour au plat", view: "Voir la s\u00E9lection", regular: "Les prix actuels s\u2019appliquent. Les offres ne sont pas garanties.", expired: "Une offre a pris fin ou chang\u00E9. Le total utilise les prix actuels.", clear: "Toute la carte", glass: "Verre", bottle: "Bouteille", can: "Canette", pour: "Dose" },"pt-BR":{ heading: "Momentos Foodie", happy: "Happy Hour", pick: "Escolha do chef", active: "Ativo", scheduled: "Agendado", demo: "Pr\u00E9via de demonstra\u00E7\u00E3o", demoPrice: "Pre\u00E7o proposto para demonstra\u00E7\u00E3o", pair: "Combina com", suggestion: "Sugest\u00E3o \u00B7 n\u00E3o verificada", back: "Voltar ao prato", view: "Ver sele\u00E7\u00E3o", regular: "Valem os pre\u00E7os atuais. Ofertas n\u00E3o s\u00E3o garantidas.", expired: "Uma oferta terminou ou mudou. O total usa os pre\u00E7os atuais.", clear: "Card\u00E1pio completo", glass: "Ta\u00E7a", bottle: "Garrafa", can: "Lata", pour: "Dose" }};
function momentCopy(){return MOMENT_COPY[ui.lang];}
function persistMoments(){if(studio){if(ui.surface==='owner')queueMicrotask(save);}else momentsRepository.save(moments);momentGeneration++;}
function handleMomentAction(act,node){
 const id=node.dataset.id;
 if(act==='moment-mode'){moments.previewDemo=node.dataset.value==='demo';ui.momentEditor=null;ui.momentFilter=null;persistMoments();render();return;}
 if(act==='moment-new'){ui.momentEditor=null;ui.momentKind=node.dataset.value;render();return;}
 if(act==='moment-edit'){ui.momentEditor=id;render();return;}
 trackGuestActivity();
 if(act==='moment-clear'){ui.momentFilter=null;ui.category='all';render({resetOverview:true});return;}
 if(act==='moment-open'){ui.mainMenuCollection=null;const campaign=moments.campaigns.find(c=>c.id===id);if(!campaign)return;ui.momentFilter=id;ui.category='all';ui.mode='overview';recordMoment('moment_opened',{campaignId:id,scope:campaign.scope});render({resetOverview:true});return;}
 if(act==='moment-feature'){ui.detailReturn=overviewContext();ui.mainMenuCollection=null;const d=dish(id);if(!d?.live||!canShow(d))return;ui.momentFilter=null;ui.category='all';ui.selected=id;ui.mode='explore';recordMoment('featured_dish_opened',{itemId:id,campaignId:node.dataset.campaign});event('opens',id);render();return;}
 if(act==='pairing-list'){ui.modal='pairings';render();return;}
 if(act==='pairing-open'){
  const pairing=guestPairings(ui.selected).find(p=>p.id===id);
  if(!pairing){ui.modal=null;render();return;}
  const tracked=filterReportsEnabled&&!studio?.preview&&syncAnalyticsContext()&&analyticsRecorder.record('pairing_opened',pairing.targetId,{source:pairing.sourceId,scope:pairing.scope});
  ui.pairingOrigin={id:ui.selected,category:ui.category,mainMenuCollection:ui.mainMenuCollection,momentFilter:ui.momentFilter};
  ui.pairingVisited={...pairing,session:tracked?analyticsRecorder.session.id:null};ui.modal=null;
  ui.momentFilter=null;ui.mainMenuCollection=null;ui.category='all';ui.selected=pairing.targetId;ui.mode='explore';recordMoment('pairing_opened',{pairingId:id,itemId:pairing.targetId,scope:pairing.scope});event('opens',pairing.targetId);render();return;
 }
 if(act==='pairing-return'){
  const origin=ui.pairingOrigin;ui.pairingOrigin=null;ui.pairingVisited=null;
  if(origin){
   ui.category=origin.category;ui.mainMenuCollection=origin.mainMenuCollection;ui.momentFilter=origin.momentFilter;
   if(listed().some(d=>d.id===origin.id)){ui.selected=origin.id;ui.mode='explore';render();return;}
  }
  returnToOverview();
 }
}
function recordMoment(type,{campaignId=null,pairingId=null,itemId=null,scope=moments.previewDemo?'demo':'restaurant'}={},stable=false){
 if(studio?.preview||ui.surface!=='guest'||!syncAnalyticsContext())return;
 const session=analyticsRecorder.session;
 const id=stable?`${type}:${session.id}:${campaignId||pairingId||itemId}`:crypto.randomUUID();
 try{momentsRepository.append({event_id:id,schema_version:1,event_type:type,restaurant_id:restaurantId,guest_session_id:session.id,table_visit_id:currentTableVisit?.id??null,table_id:currentTableVisit?String(currentTableVisit.table):null,dish_id:itemId,campaign_id:campaignId,pairing_id:pairingId,scope,occurred_at:new Date().toISOString()});}catch{}
}
function featuredBadge(d){const c=currentMomentOffers().find(c=>c.kind==='featured'&&c.items.some(i=>i.itemId===d.id));return c?`<span class="moment-featured">${icon('star')}${e(momentCopy().pick)}</span>`:'';}
function foodieMoments(){
 if(!restaurantProfile)return '';
 const copy=momentCopy();
 if(ui.momentFilter)return `<div class="moment-filter-status"><span>${e(moments.campaigns.find(c=>c.id===ui.momentFilter)?.title||copy.heading)}</span>${renderFullMenuButton(mainMenuCopy[ui.lang].full,icon('arrow'),e,'moment-clear')}</div>`;
 if(ui.mainMenuCollection||activeFilterCount())return '';
 const scope=moments.previewDemo?'demo':'restaurant';
 const campaigns=moments.campaigns.filter(c=>c.scope===scope&&c.visible&&c.status==='published'&&['active','scheduled'].includes(campaignStatus(c,Date.now()))).sort((a,b)=>Number(campaignStatus(b,Date.now())==='active')-Number(campaignStatus(a,Date.now())==='active')||b.priority-a.priority||a.id.localeCompare(b.id));
 const campaign=campaigns.find(c=>c.kind==='happy_hour'&&c.items.some(i=>dish(i.itemId)?.live));
 if(!campaign)return '';
 const drinks=campaign.items.map(i=>dish(i.itemId)).filter(d=>d&&itemAvailable(d,moments,Date.now()));
 const featured=campaigns.find(c=>c.kind==='featured'&&campaignStatus(c,Date.now())==='active'&&c.items.some(i=>dish(i.itemId)?.live));
 const momentPhoto=d=>{
  const url=d.customPhoto||d.media?.backdrop||d.media?.exploreFrame?.image||d.media?.overview||(!studio&&SEED.some(item=>item.id===d.id)?`assets/overview/${d.id}.webp`:'');
  const frame=momentImagePresentation(d.customPhoto?undefined:d.media?.momentFrame);
  return `<span class="moment-product-frame" style="--moment-x:${frame.x}%;--moment-y:${frame.y}%;--moment-scale:${frame.scale};--moment-origin-y:${frame.originY}%">${url?`<img class="moment-product-photo" src="${e(url)}" alt="" loading="lazy" decoding="async" draggable="false">`:`<span class="photo-unavailable">${e(tr('noPhoto'))}</span>`}</span>`;
 };
 const pickLabel={en:'Chef’s Pick',de:'Chef-Tipp',es:'Del chef',"ru":"\u0412\u044B\u0431\u043E\u0440 \u0448\u0435\u0444\u0430","fr":"Choix du chef","pt-BR":"Escolha do chef"}[ui.lang];
 const viewAll={en:'View all',de:'Alle ansehen',es:'Ver todos',"ru":"\u041F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C \u0432\u0441\u0451","fr":"Tout voir","pt-BR":"Ver todos"}[ui.lang];
 const weekdayNames={en:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],de:['So','Mo','Di','Mi','Do','Fr','Sa'],es:['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'],"ru":["\u0412\u0441", "\u041F\u043D", "\u0412\u0442", "\u0421\u0440", "\u0427\u0442", "\u041F\u0442", "\u0421\u0431"],"fr":["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"],"pt-BR":["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "S\u00E1b"]}[ui.lang];
 const weekdays=[1,2,3,4,5,6,0].filter(day=>campaign.schedule.weekdays.includes(day));
 const dayLabel=weekdays.length===7?`${weekdayNames[1]}–${weekdayNames[0]}`:weekdays.map(day=>weekdayNames[day]).join(' · ');
 return `<section class="foodie-moments" aria-label="${e(copy.heading)}"><div class="moments-title"><h2>${e(copy.heading)}</h2>${icon('spark')}${featured?`<button class="moment-chip" data-act="chefs-pick" data-id="${e(featured.items[0].itemId)}" data-campaign="${e(featured.id)}" aria-label="${e(copy.pick)}">${icon('chef')}${e(pickLabel)}</button>`:''}</div>
 <div class="moment-hero" data-id="${e(campaign.id)}" data-moment-impression="${e(campaign.id)}"><button type="button" class="moment-hero-copy" data-act="moment-open" data-id="${e(campaign.id)}" aria-label="${e(viewAll)}"><small>${e(copy.happy)}</small><strong>${e(campaign.title)}</strong><span>${e(campaign.schedule.start+'–'+campaign.schedule.end)}</span><small class="moment-days">${e(dayLabel)}</small><span class="moment-view-all">${e(viewAll)}</span></button><div class="moment-drinks" data-campaign="${e(campaign.id)}" role="region" aria-label="${e(campaign.title+' · '+viewAll)}" tabindex="0">${drinks.map(d=>{const price=itemPrice(d,moments,Date.now()),fullName=dishText(d,'name'),sourceName=drinkCatalog?.dishes.find(item=>item.id===d.id)?.name,displayName=fullName===sourceName?d.media?.momentFrame?.label||fullName:fullName;return `<button class="moment-product" data-act="open" data-id="${e(d.id)}" aria-label="${e(fullName)}">${momentPhoto(d)}<span class="moment-product-name">${e(displayName)}</span><span class="moment-prices money">${price.priceCents<price.baseCents?`<del>${fmt(price.baseCents/100)}</del>`:''}<b>${fmt(price.priceCents/100)}</b></span></button>`;}).join('')}</div></div></section>`;
}
function guestPairings(sourceId){
 return pairingsFor(sourceId,moments,db.dishes,Date.now()).filter(p=>canShow(dish(p.targetId)));
}
function pairPhoto(d){
 return `<span class="pair-photo" aria-hidden="true">${dishPhoto(d,'overview',{lazy:true})}</span>`;
}
function compactPairing(d){
 const [first,...rest]=guestPairings(d.id);
 if(!first)return '';
 const target=dish(first.targetId),copy=momentCopy();
 const others=rest.map(p=>dishText(dish(p.targetId),'name')).join(', ');
 return `<div class="compact-pairing">
  <button type="button" class="pair-lead" data-act="pairing-open" data-id="${e(first.id)}">
   ${pairPhoto(target)}<span><small>${e(copy.pair)}</small><strong>${e(dishText(target,'name'))}</strong></span>
   ${moneyText(guestPrice(target))}${icon('chevron')}
  </button>
  ${rest.length?`<button type="button" class="pair-more" data-act="pairing-list" aria-haspopup="dialog" aria-label="${e(copy.pair+' · '+others)}">${pairPhoto(dish(rest[0].targetId))}<b>+${rest.length}</b></button>`:''}
 </div>`;
}
function pairingSheet(){
 const source=chosen(),pairs=source?guestPairings(source.id):[];
 const options=pairs.map(p=>{
  const d=dish(p.targetId);
  return `<button class="pair-option" data-act="pairing-open" data-id="${e(p.id)}">${pairPhoto(d)}
   <span><small>${e(catLabel(d.category))}</small><strong>${e(dishText(d,'name'))}</strong></span>
   ${moneyText(guestPrice(d))}${icon('chevron')}</button>`;
 }).join('');
 return guestExperienceSheet(momentCopy().pair,source?dishText(source,'name'):'',`<div class="gx-scroll">${options||e(tr('noMatches'))}</div>`,'pair-sheet');
}
function offerPriceNotice(items,visit){
 const expired=moments.quotes.some(q=>q.visitId===visit?.id&&items.some(i=>i.d.id===q.itemId)&&itemPrice(dish(q.itemId),moments,Date.now()).campaign?.id!==q.campaignId);
 return expired?`<p class="moment-price-note" role="status">${e(momentCopy().expired)}</p>`:'';
}
function recordMomentWishlist(d,visit,change){
 if(!change||change.metadata.quantity_after<=change.metadata.quantity_before)return;
 const price=itemPrice(d,moments,Date.now());
 if(price.campaign){recordMoment('promotion_item_wishlisted',{itemId:d.id,campaignId:price.campaign.id,scope:price.campaign.scope});moments.quotes=moments.quotes.filter(q=>q.visitId!==visit.id||q.itemId!==d.id).concat({visitId:visit.id,itemId:d.id,campaignId:price.campaign.id,scope:price.campaign.scope,priceCents:price.priceCents});try{persistMoments();}catch{}}
 if(ui.pairingVisited?.targetId===d.id)recordMoment('pairing_item_added',{itemId:d.id,pairingId:ui.pairingVisited.id,scope:ui.pairingVisited.scope});
}
function pairingGroup(sourceId){
 const scope=moments.previewDemo?'demo':'restaurant';
 return moments.pairings.filter(p=>p.scope===scope&&p.sourceId===sourceId&&dish(p.targetId));
}
function pairingOptions(items,selected='',taken=[]){
 return CATS.filter(c=>c.id!=='all').map(c=>{
  const group=items.filter(d=>d.category===c.id);
  if(!group.length)return '';
  return `<optgroup label="${e(c.name)}">${group.map(d=>`<option value="${e(d.id)}" ${selected===d.id?'selected':taken.includes(d.id)?'disabled':''}>${e(d.name)}${d.live?'':' · Draft'}</option>`).join('')}</optgroup>`;
 }).join('');
}
function pairingLibrary(){
 if(!restaurantProfile)return '';
 const sources=db.dishes.filter(d=>pairingGroup(d.id).length);
 const available=db.dishes.filter(d=>d.live&&!sources.includes(d));
 const rows=sources.map(d=>{
  const targets=pairingGroup(d.id).map(p=>dish(p.targetId));
  return `<button type="button" class="pair-row" data-act="pairing-edit" data-id="${e(d.id)}">
   ${pairPhoto(d)}<span><strong>${e(d.name)}${d.live?'':' · Draft'}</strong>
    <small>${targets.map(t=>e(t.name)+(t.live?'':' (draft)')).join(' · ')}</small></span>${icon('pencil')}
   </button>`;
 }).join('');
 return `<section class="panel pair-library"><h2 class="illustrated-heading">${ownerGlyph('dish')}Dish pairings</h2>
  <p>Recommend up to ${pairingLimit} dishes or drinks alongside a menu item in Explore.</p>
  ${available.length?`<label class="form-field">New pairing<select id="pairing-source"><option value="">Choose a dish or drink…</option>${pairingOptions(available)}</select></label>`:''}
  <div class="pair-groups">${rows}</div>
 </section>`;
}
const targetName=i=>i?'pairing_target_'+i:'pairing_target';
function pairingEditor(d){
 if(!restaurantProfile)return '';
 const current=pairingGroup(d.id),targets=current.map(p=>p.targetId);
 const items=db.dishes.filter(item=>item.id!==d.id&&(item.live||targets.includes(item.id)));
 return `<fieldset class="pair-editor"><legend>Recommended with</legend>
  <p>The first available match appears on the dish. Guests can open the other suggestions. Clear a choice to remove it.</p>
  ${Array.from({length:pairingLimit},(_,i)=>{
   const target=dish(targets[i]);
   return `<label class="pair-slot form-field"><span class="pair-preview">${target?pairPhoto(target):icon('plus')}</span>
    <span>${i?'Pairing '+(i+1):'First choice'}<select name="${targetName(i)}" data-pair-choice>
     <option value="">None</option>${pairingOptions(items,targets[i],targets)}
    </select></span></label>`;
  }).join('')}
  <label class="review-enabled"><input type="checkbox" name="pairing_verified" ${current.length&&current.every(p=>p.verified)?'checked':''}> Restaurant has approved these pairings</label>
 </fieldset>`;
}
function editPairings(id){
 const d=dish(id),library=root.querySelector('.pair-library');
 if(!d||!library)return;
 library.innerHTML=`<form id="pairing-form" data-id="${e(id)}">
  <div class="pair-row">${pairPhoto(d)}<h2>${e(d.name)}</h2></div>
  ${pairingEditor(d)}
  <p class="form-error" role="alert" hidden></p>
  <div class="offer-save"><button type="submit" class="primary-btn">${icon('check')} Save pairings</button><button type="button" class="secondary-btn" data-act="pairing-cancel">Cancel</button></div>
 </form>`;
 library.querySelector('select').focus();
}
function showPairings(){
 const library=root.querySelector('.pair-library');
 const id=library.querySelector('form')?.dataset.id;
 library.outerHTML=pairingLibrary();
 (root.querySelector(`.pair-row[data-id="${CSS.escape(id)}"]`)||root.querySelector('#pairing-source'))?.focus({preventScroll:true});
}
function removeDishPairings(id){
 const filtered=moments.pairings.filter(p=>p.sourceId!==id&&p.targetId!==id);
 if(filtered.length!==moments.pairings.length){moments.pairings=filtered;persistMoments();}
}
function savePairings(d,fd,fail){
 const targets=Array.from({length:pairingLimit},(_,i)=>fd.get(targetName(i))).filter(Boolean);
 const menu=db.dishes.some(item=>item.id===d.id)?db.dishes:[...db.dishes,d];
 const previous=moments.pairings;
 const next=replacePairings(moments,menu,d.id,targets,fd.has('pairing_verified'));
 if(!next)return fail('Choose different dishes or drinks from this menu.');
 moments.pairings=next;
 try{persistMoments();}catch{moments.pairings=previous;return fail('Could not save your pairings. Please try again.');}
 recordChanges(()=>{
  const active=rows=>rows.filter(p=>p.sourceId===d.id&&p.scope===impactScope()&&p.published&&dish(p.targetId)?.live).map(p=>p.targetId);
  return d.live?[replacement(d.id,active(previous),active(next))]:[];
 });
 return true;
}
root.addEventListener('change',ev=>{
 const field=ev.target;
 if(field.id==='impact-history'){impactIndex=Number(field.value);render();root.querySelector('#impact-history')?.focus({preventScroll:true});return;}
 if(field.id==='pairing-source'&&field.value)editPairings(field.value);
 if(!field.matches('[data-pair-choice]'))return;
 const editor=field.closest('.pair-editor'),target=dish(field.value);
 field.closest('.pair-slot').querySelector('.pair-preview').innerHTML=target?pairPhoto(target):icon('plus');
 editor.querySelector('[name="pairing_verified"]').checked=false;
 const choices=[...editor.querySelectorAll('select')];
 const selected=choices.map(el=>el.value).filter(Boolean);
 for(const choice of choices)for(const opt of choice.options)opt.disabled=!opt.selected&&selected.includes(opt.value);
});
root.addEventListener('submit',ev=>{
 const form=ev.target;
 if(form.id!=='pairing-form')return;
 ev.preventDefault();
 const fail=message=>{const error=form.querySelector('.form-error');error.textContent=message;error.hidden=false;return false;};
 if(savePairings(dish(form.dataset.id),new FormData(form),fail))showPairings();
});
function foodPricingEditor(d){if(d.kind==='drink'||!d.pricing)return '';return '<fieldset class="nutrition-editor"><legend>Food pricing provenance</legend><p>Proposed pricing requires restaurant approval. Reference menus provide comparison only.</p><label class="form-field">Price status<select name="food_price_source">'+['proposed_demo','externally_benchmarked','restaurant_verified'].map(source=>'<option value="'+source+'" '+(d.pricing.source===source?'selected':'')+'>'+e(source.replaceAll('_',' '))+'</option>').join('')+'</select></label></fieldset>';}
function drinkEditor(d){return d.kind==='drink'?`<fieldset class="nutrition-editor"><legend>Drink pricing & service</legend><p>${e(d.importSource?.issues?.join(' ')||'Source filename preserved. Confirm the service format and proposed price with the restaurant.')}</p><label class="form-field">Service format<select name="drink_format"><option value="">Needs review</option>${['glass','bottle','can','pour'].map(format=>`<option value="${format}" ${d.serving?.format===format?'selected':''}>${format}</option>`).join('')}</select></label><label class="form-field">Price status<select name="price_source"><option value="proposed_demo">Proposed demo price</option><option value="restaurant_verified" ${d.pricing?.source==='restaurant_verified'?'selected':''}>Restaurant verified — confirm only after approval</option></select></label>${d.proposedFormats?.length?`<p>Proposals for review: ${d.proposedFormats.map(p=>e(p.format)+' '+moneyText(p.priceCents/100)).join(' · ')}</p>`:''}</fieldset>`:'';}
function saveDishMoments(record,fd){
 if(!restaurantProfile)return true;
 const fail=message=>{const form=root.querySelector('#dish-form');let error=form.querySelector('#dish-moment-error');if(!error){error=document.createElement('p');error.id='dish-moment-error';error.className='form-error';error.setAttribute('role','alert');form.querySelector('.editor-actions').before(error);}error.textContent=message;error.scrollIntoView({block:'nearest'});return false;};
 if(record.kind!=='drink'&&record.pricing){record.pricing={...record.pricing,currency:restaurantProfile.currency,priceCents:Math.round(record.price*100),source:['restaurant_verified','externally_benchmarked'].includes(fd.get('food_price_source'))?fd.get('food_price_source'):'proposed_demo',verified:fd.get('food_price_source')==='restaurant_verified'};}
 if(record.kind==='drink'){
  const format=String(fd.get('drink_format')||'');
  record.serving={...record.serving,format:['glass','bottle','can','pour'].includes(format)?format:null,status:'owner_entered'};
  record.pricing={currency:restaurantProfile.currency,priceCents:Math.round(record.price*100),source:fd.get('price_source')==='restaurant_verified'?'restaurant_verified':'proposed_demo'};
  if(record.live&&!drinkReady(record))return fail('Confirm a service format and price before publishing this drink.');
 }
 return savePairings(record,fd,fail);
}
function offerDays(weekdays){
 const days=[1,2,3,4,5,6,0].filter(day=>weekdays.includes(day));
 if(days.length===7)return 'Daily';
 if(days.join()==='1,2,3,4,5')return 'Mon–Fri';
 return days.map(day=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][day]).join(', ')||'No days selected';
}
function ownerOffers(){
 const scope=moments.previewDemo?'demo':'restaurant';
 const campaign=moments.campaigns.find(c=>c.id===ui.momentEditor&&c.scope===scope);
 const c=campaign||{id:'',title:'',kind:ui.momentKind||'happy_hour',status:'draft',visible:true,priority:10,schedule:{timeZone:scope==='demo'?(club?'Europe/Madrid':'America/New_York'):moments.timeZone||studio?.profile.zone,weekdays:[1,2,3,4,5],start:'17:00',end:'19:00',startDate:null,endDate:null},items:[]};
 const selected=moments.campaigns.filter(item=>item.scope===scope);
 return `${ownerToolbar('Offers & Specials','Schedule specials, feature a dish or suggest a pairing.')}
 <div class="offers-mode"><div><strong>${scope==='demo'?'Example offers':'Restaurant workspace'}</strong><p>${scope==='demo'?'Switch to the restaurant workspace to manage your own offers and pairings.':'Set the time zone, schedule and visibility before publishing an offer.'}</p></div><button class="secondary-btn" data-act="moment-mode" data-value="${scope==='demo'?'restaurant':'demo'}">${scope==='demo'?'Use restaurant workspace':'Preview demo moments'}</button></div>
 <div class="offers-layout"><div class="offers-collections"><section class="panel offers-library"><h2>Offers & schedules</h2><div class="offer-templates">${[['happy_hour','Happy Hour'],['featured',"Chef’s Pick"],['lunch','Service menu']].map(([kind,title])=>`<button class="secondary-btn" data-act="moment-new" data-value="${kind}">${offerGlyph(kind)}${e(title)}</button>`).join('')}</div><div class="offer-list">${selected.length?selected.map(item=>`<button class="offer-list-item ${item.id===c.id?'is-selected':''}" data-act="moment-edit" data-id="${e(item.id)}">${offerGlyph(item.kind)}<span><strong>${e(item.title)}</strong><small>${e(({featured:'Chef’s Pick',happy_hour:'Happy Hour',brunch:'Brunch',lunch:'Lunch',dinner:'Dinner'})[item.kind]||item.kind)} · ${item.items.length} ${item.items.length===1?'item':'items'} · Priority ${item.priority}</small><small>${e(offerDays(item.schedule.weekdays)+' · '+item.schedule.start+'–'+item.schedule.end+' · '+(item.schedule.timeZone||'Timezone required'))}</small></span><b>${e(campaignStatus(item,Date.now()).replace('_',' '))}</b></button>`).join(''):'<p class="helper-copy">No offers configured. Choose a template to begin.</p>'}</div></section>${pairingLibrary()}</div>
 <form class="panel offer-form" id="offer-form"><div class="panel-top"><h2 class="illustrated-heading">${offerGlyph(c.kind)}${campaign?'Edit moment':'New moment'}</h2><span class="data-tag">${scope==='demo'?'Sample offers':'Restaurant data'}</span></div><label class="form-field">Title<input name="title" maxlength="80" required value="${e(c.title)}"></label><div class="editor-two"><label class="form-field">Type<select name="kind">${[['happy_hour','Happy Hour'],['featured',"Dish of the Day / Chef’s Pick"],['brunch','Brunch'],['lunch','Lunch'],['dinner','Dinner']].map(([key,title])=>`<option value="${key}" ${key===c.kind?'selected':''}>${e(title)}</option>`).join('')}</select></label><label class="form-field">Priority (highest first)<input type="number" name="priority" min="0" max="100" step="1" required value="${c.priority}"></label></div>
 <label class="form-field">Restaurant time zone<input name="timeZone" placeholder="e.g. America/New_York" value="${e(c.schedule.timeZone||'')}"></label><div class="editor-two"><label class="form-field">Start time<input type="time" name="start" required value="${c.schedule.start}"></label><label class="form-field">End time<input type="time" name="end" required value="${c.schedule.end}"></label></div><div class="offer-weekdays">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((day,index)=>`<label><input type="checkbox" name="weekday" value="${index}" ${c.schedule.weekdays.includes(index)?'checked':''}><span>${day}</span></label>`).join('')}</div><div class="editor-two"><label class="form-field">From (optional)<input type="date" name="startDate" value="${e(c.schedule.startDate||'')}"></label><label class="form-field">Until (optional)<input type="date" name="endDate" value="${e(c.schedule.endDate||'')}"></label></div>
 <fieldset class="offer-items"><legend>Existing menu items <small>Optional special price in ${e(restaurantProfile.currency)}</small></legend><div>${db.dishes.slice().sort((a,b)=>Number(c.items.some(i=>i.itemId===b.id))-Number(c.items.some(i=>i.itemId===a.id))).map(d=>{const item=c.items.find(i=>i.itemId===d.id);return `<label><input type="checkbox" name="item" value="${e(d.id)}" ${item?'checked':''}><span>${e(d.name)}<small>${e(catsName(d.category))} · ${moneyText(d.price)}${d.live?'':' · draft'}</small></span><input type="number" name="promo_${e(d.id)}" min="0" max="${d.price}" step=".01" value="${item?.promotionalCents==null?'':item.promotionalCents/100}" placeholder="Regular" aria-label="Promotional price · ${e(d.name)}"></label>`;}).join('')}</div></fieldset>
 <div class="editor-two"><label class="form-field">Status<select name="status">${['draft','published','paused'].map(status=>`<option ${status===c.status?'selected':''}>${status}</option>`).join('')}</select></label><label class="review-enabled"><input type="checkbox" name="visible" ${c.visible?'checked':''}> Visible to guests</label></div><label class="review-enabled"><input type="checkbox" name="ack_overlap"> Apply the higher priority price when offers overlap</label><p class="form-error" id="offer-error" role="alert" hidden></p><div class="offer-save"><button class="primary-btn" type="submit">${icon('check')} Save moment</button><button class="secondary-btn" type="button" data-act="moment-new" data-value="happy_hour">New</button></div><p class="settings-hint">An overnight offer uses the day it starts. Only the highest priority offer applies. Items in service menus are available only during their scheduled hours.</p></form></div>`;
}

const ownerNav = [
  ['menu','Menu editing','menuBook','Menu'],
  ['offers','Offers & Specials','offers','Offers'],
  ['media','Media requests','camera','Media'], ['events','Events','calendar','Events'], ['qr',club?'QR & sunbeds':'QR & tables','qr',club?'Locations':'Tables'],
  ['analytics','Analytics','chart','Insights'], ['settings','Settings','settings','Settings'],
];

function ownerNavigation(mobile = false) {
  return `<nav class="${mobile ? 'owner-mobile-bar' : 'owner-nav'}" aria-label="Owner navigation">${ownerNav.filter(([id])=>id!=='offers'||restaurantProfile).map(([id,label,ic,short]) =>
    `<button class="${ui.ownerTab === id ? 'active' : ''}" aria-current="${ui.ownerTab === id ? 'page' : 'false'}" data-act="owner-tab" data-value="${id}" aria-label="${label}">${icon(ic)}<span>${mobile ? short : label}</span></button>`).join('')}</nav>`;
}

function ownerSide() {
  return `<aside class="owner-sidebar"><div class="owner-logo">${platformLogo()}</div>
    ${ownerNavigation()}
    <div class="sidebar-bottom"><div class="restaurant-tile">${restaurantProfile?venueLogo():`<b>${e(db.restaurant)}</b>`}<small>${e(db.tagline)}</small></div>${ownerGuestPreview('Guest menu','sidebar-preview')}</div>
  </aside>`;
}

function ownerGuestPreview(label='Preview menu',className='secondary-btn') {
  const content=icon('eye')+' '+e(label);
  if(studio||club)return '<a class="'+className+'" href="'+(club&&studio?.online?studio.guestOrigin:'')+'/guest?restaurant='+restaurantId+'&source='+ui.analyticsSource+'&table='+(ui.table||'')+'" target="_blank" rel="noopener">'+content+'</a>';
  if(salesContext)return `<button class="${className}" data-act="sales-guest-preview">${content}</button>`;
  return embedMode==='owner'
    ? `<a class="${className}" href="?restaurant=${restaurantId}&embed=guest&table=${ui.table===null?'':pad(ui.table)}" target="_blank" rel="noopener noreferrer">${content}</a>`
    : `<button class="${className}" data-act="surface" data-value="guest">${content}</button>`;
}

function ownerToolbar(name, description, actions = '') {
  return `<header class="owner-page-head"><div><p class="owner-breadcrumb">${studio?.connected?'<button type="button" id="foodie-logout" style="border:0;background:none;color:inherit;padding:0;text-decoration:underline;font:inherit;cursor:pointer">Sign out</button> · ':''}${presentation&&!salesContext?'<a href="/atticoo?days='+ui.analyticsDays+'">Atticoo</a> / ':studio?.connected&&!studio.platform?'':studio?'<a href="/atticoo?source='+ui.analyticsSource+'&days='+ui.analyticsDays+'">Atticoo</a> / ':''}${e(db.restaurant)} <span>/ Owner Control</span></p><h1>${name}</h1><p>${description}</p></div><div class="head-buttons"><span class="owner-workspace-status"><i></i>Workspace ready</span>${actions}${ownerGuestPreview()}</div></header>`;
}

function ownerDishTiles(dishes) {
  return `<div class="menu-table-wrap"><table class="owner-menu-table"><thead><tr><th>Dish</th><th>Category</th><th>Price</th><th class="publish-label">On menu</th><th><span class="sr-only">Edit</span></th></tr></thead><tbody>${dishes.map(d=>`<tr><td><button class="dish-row-name" data-act="edit" data-id="${e(d.id)}">${dishPhoto(d,'overview',{lazy:true})}<span><strong>${e(d.name)}</strong><small>${e(d.summary||(d.kind==='drink'?'Description not supplied · '+(d.pricing?.source||'proposed_demo'):''))}</small></span></button></td><td class="dish-row-category"><select class="row-category" data-dish-category="${e(d.id)}" aria-label="Category · ${e(d.name)}">${CATS.slice(1).map(c=>`<option value="${c.id}" ${c.id===d.category?'selected':''}>${e(c.name)}</option>`).join('')}</select></td><td class="dish-row-price"><label><span aria-hidden="true">${restaurantProfile?.currency==='USD'?'$':'€'}</span><input type="number" min="0" max="999" step=".01" required value="${d.price}" data-dish-price="${e(d.id)}" aria-label="Price · ${e(d.name)}"></label></td><td><button class="availability-switch" type="button" role="switch" aria-checked="${d.live}" aria-label="On menu · ${e(d.name)}" title="${d.live?'Move to drafts':'Publish on the guest menu'}" data-act="toggle-dish" data-id="${e(d.id)}"><span></span></button></td><td><button class="row-edit" data-act="edit" data-id="${e(d.id)}" aria-label="Edit ${e(d.name)}">${icon('pencil')}</button></td></tr>`).join('')}</tbody></table></div>`;
}

function guestPreview(profile) {
  const d = allLive().find(item => item.id === (restaurantProfile ? (club?SEED[0].id:'mizora-03') : 'roasted-salmon')) || allLive()[0];
  if (!d) return '<p class="owner-empty">Publish a dish to preview its appearance here.</p>';
  return `<div class="preview-phone" ${guestThemeAttributes(profile.theme)}>
    <div class="preview-photo">${dishPhoto(d,'explore',{position:EXPLORE_FOCUS[d.id] || 'center'})}
      <div class="preview-brand"><strong data-preview-name>${e(profile.restaurant)}</strong><small data-preview-tagline>${e(profile.tagline)}</small></div>
      <div class="preview-dish"><strong>${e(d.name)}</strong><b>${fmt(guestPrice(d))}</b></div>
    </div><div class="preview-actions"><span class="preview-selected">Explore</span><span>Overview</span></div>
  </div>`;
}

function ownerMetric(label,value,symbol){return `<div class="owner-metric">${icon(symbol)}<span>${e(label)}</span><b>${value}</b></div>`;}
function categorySymbol(id){return categoryGlyph(id);}
function ownerMenu() {
  const filtered=db.dishes.filter(d=>(ui.filter==='all'||d.category===ui.filter)&&(!ui.search||`${d.name} ${d.summary}`.toLowerCase().includes(ui.search.toLowerCase())));
  const published=db.dishes.filter(d=>d.live).length;
  return `${ownerToolbar('Menu Editing','Edit prices and categories here. Select a dish or drink to update its details.',`<button class="primary-btn" data-act="new-dish">${icon('plus')} Add dish</button>`)}
    <div class="menu-summary" aria-label="Menu summary">${ownerMetric('Menu items',db.dishes.length,'dish')}${ownerMetric('Published',published,'published')}${ownerMetric('Drafts',db.dishes.length-published,'drafts')}${ownerMetric('Categories',CATS.length-1,'layers')}</div>
    <div class="menu-layout"><aside class="menu-structure"><div class="panel-top"><h2>Menu structure</h2></div><nav class="owner-filter-tabs" aria-label="Menu category">${CATS.map(c=>`<button class="${ui.filter===c.id?'active':''}" aria-pressed="${ui.filter===c.id}" data-act="filter" data-value="${c.id}">${categorySymbol(c.id)}<span>${c.id==='all'?'All dishes':e(c.name)}</span><small>${c.id==='all'?db.dishes.length:db.dishes.filter(d=>d.category===c.id).length}</small></button>`).join('')}</nav></aside>
    <section class="menu-main"><div class="panel-top"><h2>Dishes & drinks <span>(${filtered.length})</span></h2><div class="search-wrap">${icon('search')}<input id="owner-search" type="search" placeholder="Search dishes…" value="${e(ui.search)}" aria-label="Search dishes"></div></div>${filtered.length?ownerDishTiles(filtered):'<p class="owner-empty">No dishes match this search.</p>'}</section></div>`;
}

function appearanceDraft() {
  return ui.appearanceDraft ??= {restaurant:db.restaurant,tagline:db.tagline,theme:normalizeTheme(db.theme)};
}

const appearanceSwatches = {
  accent: [['Bronze','#d6a46f'],['Sage','#53694e'],['Blue','#426479'],['Berry','#78546c']],
  surface: [['Cream','#fcf2e3'],['Olive mist','#f0f2e7'],['Sea mist','#edf4f7'],['Porcelain','#fffafa']],
};

function appearance() {
  const draft = appearanceDraft();
  return `${ownerToolbar('Guest appearance','Set the visual style of your restaurant’s guest menu.')}
    <div class="appearance-layout"><form id="appearance-form" class="panel appearance-form">
      <fieldset><legend>Theme presets</legend><div class="preset-grid">${themePresets.map(({name,theme},index) =>
        `<button type="button" class="preset" data-act="theme-preset" data-value="${index}" aria-pressed="${theme.accent === draft.theme.accent && theme.surface === draft.theme.surface && theme.button === draft.theme.button}">
          <span class="preset-colors" style="--preset-accent:${theme.accent};--preset-surface:${theme.surface}"></span><span>${name}</span></button>`).join('')}</div></fieldset>
      ${Object.entries(appearanceSwatches).map(([key,choices]) => `<fieldset><legend>${key === 'accent' ? 'Accent colour' : 'Surface colour'}</legend>
        <div class="swatches">${choices.map(([label,value]) => `<button type="button" class="swatch" style="--swatch:${value};--swatch-ink:${readableInk(value)}" data-act="theme-swatch" data-id="${key}" data-value="${value}" aria-label="${label}" title="${label}" aria-pressed="${draft.theme[key] === value}">${draft.theme[key] === value ? icon('check') : ''}</button>`).join('')}
          <label class="custom-color"><input type="color" name="${key}" value="${draft.theme[key]}" aria-label="Custom ${key} colour"><span>Custom</span></label>
        </div></fieldset>`).join('')}
      <fieldset><legend>Button style</legend><div class="button-options">${[['pill','Pill'],['rounded','Rounded'],['outline','Outline']].map(([key,label]) =>
        `<button type="button" data-act="theme-button" data-value="${key}" aria-pressed="${draft.theme.button === key}">${label}</button>`).join('')}</div></fieldset>
      <div class="profile-fields"><label class="form-field">Restaurant name<input name="restaurant" maxlength="55" required value="${e(draft.restaurant)}"></label>
        <label class="form-field">Tagline<input name="tagline" maxlength="55" value="${e(draft.tagline)}"></label></div>
      <div class="appearance-actions"><button class="primary-btn" type="submit">${icon('check')} Save appearance</button><button type="button" class="secondary-btn" data-act="theme-reset">Restore defaults</button></div>
      <p class="form-status" role="status">${e(ui.appearanceStatus)}</p>
    </form><aside class="panel appearance-preview"><h2>Live preview</h2><div id="appearance-preview">${guestPreview(draft)}</div></aside></div>`;
}

const mediaLabels = {ready:'Ready',requested:'Update requested',production:'In production',approved:'Approved'};
const mediaActions = {ready:'Request an update',requested:'Mark in production',production:'Mark approved',approved:'Request another update'};

const mediaChangeOptions=[['lighting','Lighting','Improve light, contrast and depth','sun'],['crop','Crop & framing','Refine composition and focus','crop'],['background','Background & styling','Adjust the surface or table setting','image'],['presentation','Garnish & presentation','Keep the served dish and ingredients accurate','leaf'],['color','Color grading','Balance colors and the overall look','palette'],['retouching','Retouching','Remove distractions and minor imperfections','wand'],['motion','Motion / video','Request a professionally produced clip','video']];
function mediaRequests() {
  const current=dish(ui.mediaDish)||dish(restaurantProfile?(club?SEED[0].id:'mizora-03'):'roasted-salmon')||db.dishes[0];
  const log=db.mediaRequestLog||[];
  const mode=ui.mediaFilter||'all';
  const requests=log.filter(r=>mode==='all'||(mode==='open'?r.status==='requested':mode==='production'?r.status==='production':r.status==='approved'));
  const draft=ui.mediaDraft||{requestedChanges:[],note:'',priority:'normal'};
  return `${ownerToolbar('Media requests','Choose a dish, describe the photo or video you need and track the request here.')}
    <div class="owner-section-tools"><nav class="status-tabs" aria-label="Media request status">${[['all','Overview',log.length],['open','Open requests',log.filter(r=>r.status==='requested').length],['production','In production',log.filter(r=>r.status==='production').length],['approved','Completed',log.filter(r=>r.status==='approved').length]].map(([key,label,count])=>`<button data-act="media-filter" data-value="${key}" aria-pressed="${mode===key}">${icon(key==='all'?'layers':key==='approved'?'check':key==='production'?'production':'clock')}${label}<small>${count}</small></button>`).join('')}</nav><button class="primary-btn" data-act="new-media-request">${icon('plus')} New media request</button></div>
    ${current?`<div class="media-layout"><section class="panel media-detail"><div class="media-image-wrap">${dishPhoto(current,'overview',{className:'media-cover',alt:current.name})}<span class="image-caption">${icon('image')} Current image</span><label class="media-dish-picker"><span class="sr-only">Choose a dish</span><select id="media-dish-select" aria-label="Dish photograph">${db.dishes.map(d=>`<option value="${e(d.id)}" ${d.id===current.id?'selected':''}>${e(d.name)}</option>`).join('')}</select></label></div><div class="media-copy"><div class="panel-top"><h2>${e(current.name)}</h2><span class="media-state" role="status">${mediaLabels[mediaStatus(db.mediaRequests[current.id])]}</span></div><p>${e(CATS.find(c=>c.id===current.category)?.name||'')} · ${moneyText(current.price)}</p><p>${e(current.summary)}</p><div class="media-thumbnails" aria-label="Other dishes">${db.dishes.slice(0,4).map(d=>`<button data-act="media-dish" data-id="${e(d.id)}" aria-pressed="${d.id===current.id}" aria-label="Select ${e(d.name)}">${dishPhoto(d,'overview')}<span>${e(d.name)}</span></button>`).join('')}</div></div></section>
    <form class="panel media-request-form" id="media-request-form" data-dish="${e(current.id)}"><div class="request-form-heading">${icon('camera')}<div><h2>Request media update</h2><p>Select what should be improved for this dish.</p></div></div><fieldset class="media-change-options"><legend class="sr-only">Requested changes</legend>${mediaChangeOptions.map(([key,title,copy,symbol])=>`<label>${icon(symbol)}<span><b>${title}</b><small>${copy}</small></span><input name="change" type="checkbox" value="${key}" ${draft.requestedChanges.includes(key)?'checked':''}></label>`).join('')}</fieldset><div class="request-priority"><label for="request-priority">Priority</label><select id="request-priority" name="priority"><option value="normal">Normal</option><option value="high" ${draft.priority==='high'?'selected':''}>High</option></select></div><label class="form-field">Notes for the media team (optional)<textarea name="note" maxlength="600" rows="3" placeholder="Describe the change. Keep the actual dish and ingredients accurate.">${e(draft.note)}</textarea></label><p class="form-error" role="alert" id="media-request-error" ${ui.mediaError?'':'hidden'}>${e(ui.mediaError||'')}</p><div class="media-submit"><button class="primary-btn copper-btn" type="submit">${icon('check')} Save request</button><p>${studio?'Saved in this workspace.':'Saved on this device.'}<br>No request is sent to Atticoo.</p></div></form></div>
    <section class="panel request-history"><div class="panel-top"><h2 class="illustrated-heading">${icon('clock')}Request history</h2><span class="data-tag">${requests.length} ${requests.length===1?'request':'requests'}</span></div>${requests.length?requests.map(r=>`<article class="media-request-row"><div><b>${e(dish(r.dishId)?.name||'Removed dish')}</b><small>${e(r.requestedChanges.map(c=>mediaChangeOptions.find(o=>o[0]===c)?.[1]||c).join(' · '))} · ${e(new Date(r.createdAt).toLocaleDateString('en-GB'))}</small>${r.note?`<p>${e(r.note)}</p>`:''}</div><span class="data-tag">${mediaLabels[r.status]}</span>${r.status!=='approved'?`<button class="secondary-btn" data-act="media-progress" data-id="${e(r.id)}">${r.status==='requested'?'Mark in production':'Mark approved'}</button>`:''}</article>`).join(''):'<p class="owner-empty">No saved requests in this view. Select a dish and describe the update you need.</p>'}</section>`:'<p class="owner-empty">Add a menu item to start a media request.</p>'}`;
}

function tableQrAsset(number) {
  if(club&&!studio)return '/club-qr?table='+number;
  if(studio)return '/local/qr?restaurant='+restaurantId+'&table='+number;
  return restaurantProfile ? 'assets/qr-mizora/table-'+pad(number)+'.svg' : 'assets/qr/table-'+pad(number)+'.png';
}
async function downloadQr(number) {
  try {
    const image=new Image();image.src=tableQrAsset(number);await image.decode();
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024;
    const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,1024,1024);context.drawImage(image,0,0,1024,1024);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('PNG unavailable');
    const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=restaurantId+'_Table_'+pad(number)+'_DEMO.png';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  } catch {renderToastOnly('Unable to download this QR image');}
}
function qrPage() {
  const qrDestination=restaurantProfile?new URL(studio?studio.guestOrigin||location.origin:club?location.origin:publicGuestOrigin).host:'';
  const active=db.tables.filter(t=>t.active).length,filter=ui.qrFilter||'all';
  const tables=db.tables.filter(t=>(filter==='all'||(filter==='active'?t.active:!t.active))&&(!ui.qrSearch||((club?positionLabel(t.number)+' ':'')+'table '+pad(t.number)).toLowerCase().includes(ui.qrSearch.toLowerCase())));
  return `${ownerToolbar(club?'Sunbed & cabana QR codes':'Table QR codes',club?'Preview a location or copy its local menu link.':'Preview each table’s menu, copy its link or download its QR code for printing.',`<button class="primary-btn" data-act="new-table" ${db.tables.length>=24?'disabled':''}>${icon('plus')} ${club?'Add location':'Add table'}</button>`)}
    <div class="qr-intro panel"><div class="qr-intro-title">${icon('qr')}<div><h2>${db.tables.length} ${club?'locations':'tables'} · ${e(db.restaurant)}</h2><p>${studio?.online?(club?'Scan a location code to open the beach club menu.':'Guests can scan these codes from any network. Table links open the current menu.'):studio?.connected&&studio.guestOrigin!==location.origin?'Scan on the same Wi-Fi network. Keep the local server running.':studio||club?'Local preview · links work only on this computer.':restaurantProfile?'Codes open the public demo menu for each table. Local edits stay on this device.':'Local previews · QR destinations are placeholders, not live restaurant links.'}</p></div></div><div class="qr-summary">${ownerMetric(club?'Locations':'Total tables',db.tables.length,'table')}${ownerMetric('Active',active,'check')}${ownerMetric('Paused',db.tables.length-active,'pause')}</div></div>
    <div class="owner-section-tools qr-tools"><nav class="status-tabs" aria-label="Table status">${[['all',club?'All locations':'All tables',db.tables.length],['active','Active',active],['paused','Paused',db.tables.length-active]].map(([key,label,count])=>`<button data-act="qr-filter" data-value="${key}" aria-pressed="${filter===key}">${label}<small>${count}</small></button>`).join('')}</nav><div class="qr-search-tools"><div class="search-wrap">${icon('search')}<input id="table-search" type="search" placeholder="${club?'Search locations…':'Search tables…'}" aria-label="Search tables" value="${e(ui.qrSearch||'')}"></div><div class="layout-switch" aria-label="Table layout"><button data-act="qr-layout" data-value="grid" aria-pressed="${ui.qrLayout!=='list'}" aria-label="Table grid">${icon('grid')}</button><button data-act="qr-layout" data-value="list" aria-pressed="${ui.qrLayout==='list'}" aria-label="Table list">${icon('menu')}</button></div></div></div>
    <div class="qr-grid ${ui.qrLayout==='list'?'qr-list-layout':''}">${tables.map(t=>{const cart=restaurantProfile?null:db.carts[pad(t.number)]||{};return `<article class="table-qr panel"><div class="table-qr-head"><span class="table-number">${club?positionLabel(t.number):"Table "+pad(t.number)}</span><span class="status-pill ${t.active?'':'paused'}"><i></i>${t.active?'Active':'Paused'}</span></div><img class="qr-image" src="${tableQrAsset(t.number)}" alt="${e(db.restaurant)} · Table ${pad(t.number)} · ${restaurantProfile?'menu QR':'placeholder QR'}">${restaurantProfile?`<div class="qr-stats qr-destination">${icon('globe')}<span>${e(qrDestination)}</span></div>`:`<div class="qr-stats"><span>${icon('dish')}<span>Menu items <b>${Object.values(cart).reduce((sum,quantity)=>sum+quantity,0)}</b></span></span><span>${icon('receipt')}<span>Subtotal <b>${moneyText(cartAmount(cart))}</b></span></span></div>`}<div class="qr-actions"><button class="tiny-action" data-act="test-table" data-value="${t.number}" ${t.active?'':'disabled'}>${icon('eye')} Preview</button><button class="tiny-action" data-act="download-qr" data-value="${t.number}" aria-label="Download table ${pad(t.number)} QR as PNG">${icon('download')} PNG</button><a class="tiny-action" href="${tableQrAsset(t.number)}" download="${restaurantId}_Table_${pad(t.number)}_DEMO.${restaurantProfile?'svg':'png'}" aria-label="Download original table QR">${icon('download')} ${restaurantProfile?'SVG':'File'}</a><button class="tiny-action" data-act="copy-qr" data-value="${t.number}" aria-label="${restaurantProfile?'Copy guest menu link':'Copy placeholder destination'}">${icon('copy')} Copy</button><button class="qr-pause" data-act="toggle-table" data-value="${t.number}">${icon(t.active?'pause':'check')} ${t.active?'Pause table':'Activate table'}</button></div></article>`;}).join('')}</div>${!tables.length?'<p class="owner-empty">No tables match your selection.</p>':''}`;
}
// The hosted event schema currently accepts only the existing event types.
const filterReportsEnabled=!!restaurantProfile&&(document.documentElement.dataset.online!=='true'||!!studio?.supportsReports||!!studio?.reports);
const filterReportState={metric:'visits',dimension:'All',page:0};
const inFilterReport=()=>filterReportsEnabled&&ui.analyticsPage==='filters';
const inPairReport=()=>filterReportsEnabled&&ui.analyticsPage==='pairings';
const inOpportunities=()=>filterReportsEnabled&&ui.analyticsPage==='opportunities';
const inSelection=()=>filterReportsEnabled&&ui.analyticsPage==='selection';
const inVisibility=()=>filterReportsEnabled&&ui.analyticsPage==='visibility';
const inService=()=>filterReportsEnabled&&ui.analyticsPage==='service';
const reportPages=['filters','pairings','selection','opportunities','visibility','service',...(club?['beach']:[])];
let beachArea='all';
let serviceArea='all';
function selectAnalyticsPage(value){
  ui.analyticsPage=reportPages.includes(value)?value:'overview';
  if(presentation&&(ui.analyticsPage==='overview'||ui.analyticsPage==='beach'))ui.analyticsSource='example';
}
const visibilityState={categoryId:restaurantId==='mizora'?'desserts':'',audience:'all',sort:'most'};
const selectionState={selected:'',sort:'removed',expanded:false,showPOS:true,preview:!!studio?.selectionPreview};
const pairReportState={source:'',sort:'added'};
if(ui.surface==='owner'){
 if(club&&entryParams.get('tab')==='analytics')ui.ownerTab='analytics';
 if(entryParams.get('tab')==='offers'&&restaurantProfile)ui.ownerTab='offers';
 if(ui.ownerTab==='analytics'&&reportPages.includes(entryParams.get('report'))){
  ui.analyticsPage=entryParams.get('report');
  if(presentation&&!salesContext&&entryParams.get('source')==='local')ui.analyticsSource='local';
 }
}
// A local comparison uses raw, venue-scoped activity, never the demo totals or hosted rollups.
const localImpact=!studio&&!!restaurantProfile;
const impactScope=()=>moments.previewDemo?'demo':'restaurant';
const impactLog=()=>changeLog(localStorage,restaurantId,impactScope());
let impactIndex=0,impactError=false,showExampleImpact=null;
let impactMenu=localImpact?db.dishes.map(d=>({...d})):[];

// Never let analytics storage failures interfere with a successful owner edit.
function recordChanges(changes,feature=null){
 if(!localImpact||ui.surface!=='owner')return;
 try{
  const log=impactLog(),day=analyticsPeriod(7,Date.now(),restaurantProfile?.zone||mizoraZone).end;
  if(feature)log.stopFeature(feature.id,day);
  for(const change of changes()){
   if(!change)continue;
   const start=feature?firstFeatureDay(feature,Date.now(),restaurantProfile?.zone||mizoraZone):day;
   if(!start)continue;
   log.record(change,start,feature?.id);impactIndex=0;
   setToast((start>day?'Comparison scheduled':'Comparison started')+' · Analytics → Opportunities');
  }
 }catch{impactError=true;setToast('Edit saved. Local comparison unavailable.');}
}
function checkCoverage(previous){
 const now=Date.now(),edits=new Map();
 const filters=analyticsRepository.list().filter(event=>event.event_type==='filters_applied');
 if(!filters.length)return [];
 const labels={category:id=>CATS.find(c=>c.id===id)?.name||id,collection:id=>id};
 for(const days of [7,14,30]){
  const interval=analyticsPeriod(days,now,restaurantProfile?.zone||mizoraZone);
  for(const row of summarizeFilters(eventsInPeriod(filters,restaurantId,interval)).combinations){
   const f=row.criteria;
   if(f.special||row.visits<5||f.currency!==restaurantProfile.currency)continue;
   const match=menu=>searchSnapshot(menu.filter(d=>itemAvailable(d,moments,now)&&
      (!f.category||f.category===d.category)&&belongsToCollection(d,f.collection)),f,f,matchesMenuSearch);
   const desc=describeFilters(row,labels);
   const edit=coverageEdit(row,desc.scope+' · '+desc.name,match(previous),match(db.dishes));
   if(edit)edits.set(edit.id,edit);
  }
 }
 return [...edits.values()];
}
function changePanel(snapshot){
 const {period,source}=snapshot,remote=studio?.connected?snapshot.reports?.impact:null;
 if(!localImpact&&!remote)return '';
 const preview=remote?remote.preview.length>0&&(showExampleImpact??!remote.recorded.length):source==='example'&&restaurantId==='mizora';
 if(!preview&&source!=='local')return '';
 let recorded=[];
 if(remote)recorded=remote.recorded.map(r=>r.change);
 else try{recorded=impactLog().read();}catch{impactError=true;}
 const examples=preview?(remote?.preview??illustrativeResults(period.end)):[];
 const history=preview?examples.map(r=>r.change):recorded;
 const index=history[impactIndex]?impactIndex:0;
 const result=preview?examples[index]:remote?remote.recorded[index]:history[index]&&measureChange(history[index],history,snapshot.impactEvents,
  restaurantId,impactScope(),period,{eventsInPeriod,aggregateAnalytics,summarizePairings,summarizeFilters});
 return impactView(history,result,{preview,index,error:impactError,recorded:recorded.length,today:period.end,
  hosted:!!remote,hasExamples:!!remote?.preview.length,
  dates:comparisonDays,escape:e,icon,name:id=>dish(id)?.name||'Removed dish',photo:id=>dish(id)?pairPhoto(dish(id)):icon('dish')});
}
function focusComparison(){
 const panel=root.querySelector('.impact');
 panel?.focus({preventScroll:true});panel?.scrollIntoView({block:'nearest'});
}
function analyticsSnapshot(){
 const now=Date.now(),timeZone=studio?.profile.zone||restaurantProfile?.zone||(presentation?mizoraZone:Intl.DateTimeFormat().resolvedOptions().timeZone);
 const period=analyticsPeriod(ui.analyticsDays||30,now,timeZone),source=ui.analyticsSource||'local';
 const preview=reportPreview&&source!=='local'?reportPreview(db.dishes,period,source==='empty'):null;
 let events=[],unavailable=source==='local'&&!analyticsRecorder.available,value=null;
 try{events=preview?preview.events:source==='example'?exampleAnalytics(db.dishes,restaurantId,now,timeZone):studio?.events??analyticsRepository.list();}
 catch{unavailable=true;}
 if(source==='local')try{
  const visits=restaurantProfile?Object.values(readTableVisits().visits):[];
  value=currentWishlistValue(visits,db.dishes.map(d=>({...d,price:guestPrice(d)})),restaurantId,restaurantProfile?.currency||'EUR',now);
 }catch{value=null;}
 const impactEvents=localImpact&&inOpportunities()&&source==='local'?events:[];
 let filters,pairings,includesPreview=false;
 if(filterReportsEnabled){
   const saved=source==='local'&&studio?.reports?.days===period.days?studio.reports:null;
   includesPreview=!!saved?.includesPreview;
   const illustrative=source==='example'&&(club||restaurantId==='mizora');
   const scope=moments.previewDemo?'demo':'restaurant';
   const pairs=moments.pairings.filter(p=>p.scope===scope&&p.published&&dish(p.sourceId)?.live&&dish(p.targetId)?.live);
   filters=saved?.filters??summarizeFilters(eventsInPeriod(illustrative?previewFilters(events,club?(criteria,category)=>describeFilterSearch(criteria,category==='starters'?'bites':category):describeFilterSearch):events.filter(event=>event.event_type==='filters_applied'),restaurantId,period));
   pairings=withMenu(saved?.pairings??(illustrative?previewPairings(events,pairs):summarizePairings(eventsInPeriod(events.filter(attribution),restaurantId,period))),pairs);
   if(club&&studio?.online&&saved&&!saved.includesPreview){
     // Only the venue's seeded sessions contribute to illustrative search and pairing activity.
     const seeded=events.filter(ev=>ev.guest_session_id.startsWith('luma-initial-'));
     if(seeded.length){
       const searches=previewFilters(seeded,(criteria,category)=>describeFilterSearch(criteria,category==='starters'?'bites':category));
       filters=combineFilters(summarizeFilters(searches),saved.filters);
       pairings=withMenu(combinePairings(previewPairings(seeded,pairs),saved.pairings),pairs);
       includesPreview=true;
     }
   }
   events=events.filter(event=>!['filters_applied','pairing_opened','pairing_seen'].includes(event.event_type));
 }
 return {impactEvents,reports:studio?.reports,events,period,source,filters,pairings,includesPreview,unavailable,engagement:preview?.insights??studio?.insights,summary:aggregateAnalytics(events,preview?db.dishes.filter(d=>d.live):db.dishes,restaurantId,period,inOpportunities()?'all':ui.analyticsCategory||'all'),value};
}
function selectionsFor(snapshot){
 const blocked=moments.pairings.filter(p=>p.scope===impactScope()).map(p=>({source:p.sourceId,target:p.targetId}));
 for(const p of snapshot.pairings)if(p.seen||p.added)blocked.push({source:p.source,target:p.target});
 if(restaurantId==='mizora'&&(snapshot.source==='example'||(studio?.connected&&inSelection()&&selectionState.preview))){
  return previewSelections(snapshot.period.days,db.dishes,blocked,studio?.selectionPreview);
 }
 const rows=club?snapshot.events:studio?.recordedEvents??snapshot.events;
 return recordedSelections(eventsInPeriod(rows,restaurantId,snapshot.period),db.dishes,blocked,Date.now());
}
function analytics() {
 const snapshot=analyticsSnapshot();
 const service=inService()?serviceIntelligence(
   eventsInPeriod(!club&&studio?.recordedEvents&&snapshot.source==='local'?studio.recordedEvents:snapshot.events,restaurantId,snapshot.period),
   db.dishes,restaurantId,snapshot.period.timeZone,snapshot.source==='example'||!!(club&&studio?.online),club?clubAreas:undefined
 ):null;
 const selections=inSelection()||inOpportunities()?selectionsFor(snapshot):null;
 const combo=selections?.organic[0];
 const selectionPanel=inSelection()?selectionView(selections,{
  ...selectionState,simulated:club&&(studio?.online||snapshot.source==="example"),connectedDemo:!!studio?.connected&&restaurantId==='mizora',
  escape:e,money:fmt,name:id=>dish(id)?.name||'Removed item',photo:id=>pairPhoto(dish(id)),
  canDraft:id=>pairingGroup(id).length<pairingLimit
 }):'';
 const pairPanel=inPairReport()?pairingView(snapshot.pairings,{...pairReportState,escape:e,scope:moments.previewDemo?'demo':'restaurant',
   preview:snapshot.source==='example',name:id=>dish(id)?.name||'Removed item',exists:id=>!!dish(id),photo:id=>dish(id)?pairPhoto(dish(id)):''}):'';
 const labels={category:k=>CATS.find(c=>c.id===k)?.name||k,
   collection:k=>({drinks:'Drinks',desserts:'Desserts',lunch:'Lunch',dinner:'Dinner',sushi:'Sushi'})[k]||k};
 const filterPanel=inFilterReport()?filterView(snapshot.filters,{...filterReportState,...labels,escape:e,icon,
   foodIcon:k=>k==='energy'?foodIcon('energy'):guestIconImage(k,'fi-symbol')}):'';
 let opportunityPanel='',visibilityPanel='';
 if(inOpportunities()||inVisibility()){
   const scope=moments.previewDemo?'demo':'restaurant';
   const featured=new Set(moments.campaigns.filter(c=>c.scope===scope&&c.kind==='featured'&&c.status==='published')
     .flatMap(c=>c.items.map(i=>i.itemId)));
   if(inVisibility()){
    const report=menuVisibility(eventsInPeriod(snapshot.events,restaurantId,snapshot.period),db.dishes,visibilityState.audience);
    const available=new Set(allLive().filter(item=>item.kind!=='drink').map(item=>item.id));
    visibilityPanel=menuVisibilityView(report,{...visibilityState,escape:e,minimumViews:minimumQualifiedViews,
      category:labels.category,glyph:categoryGlyph,name:id=>dish(id)?.name||'Removed item',photo:id=>pairPhoto(dish(id)),
      canFeature:id=>available.has(id)&&!featured.has(id)});
   }else{
   const ideas=menuOpportunities(snapshot.summary.dishes,featured,snapshot.pairings,snapshot.filters);
   opportunityPanel=studio?.reports&&snapshot.source==='local'&&studio.reports.days!==snapshot.period.days
     ?'<section class="panel fi-empty" role="status">Updating this period…</section>'
     :opportunitiesView(ideas,{...labels,escape:e,icon,minimumViews:minimumQualifiedViews,
       selection:combo&&{...combo,count:combo.together,total:combo.withSource},
       preview:snapshot.source==='example'||snapshot.includesPreview||!!(studio?.connected&&restaurantId==='mizora'),
       showChanges:localImpact||!!studio?.reports?.impact,days:snapshot.period.days,describe:r=>describeFilters(r,labels),
       name:id=>dish(id)?.name||'Removed item',photo:id=>pairPhoto(dish(id))})+changePanel(snapshot);
   }
 }
 const detailReport=inFilterReport()||inPairReport()||inOpportunities()||inSelection()||inVisibility()||inService();
 return ownerToolbar('Analytics','See what guests view, like and add to their selection.','<button class="secondary-btn" data-act="analytics-export">'+icon('download')+' Export analytics</button>')+renderAnalyticsView({
  club,positionLabel:club?positionLabel:undefined,beachPanel:club&&ui.analyticsPage==='beach'?beachPanel(snapshot.period,beachArea,!!studio?.online||snapshot.source==='example',studio?.online?(studio.sunbedPreview??null):undefined):'',
  filterEnabled:filterReportsEnabled,visibilityPanel,filterPanel,pairPanel,opportunityPanel,showBrowserSource:presentation&&!salesContext&&detailReport,
  servicePanel:service?serviceView(service,{area:serviceArea,escape:e,icon}):'',
  serviceLabel:service?(service.preview?db.restaurant+' Preview · Illustrative service data':snapshot.source==='empty'?'Empty preview':'Recorded activity'):'',
  selectionPanel,selectionLabel:inSelection()?(club&&studio?.online?'CALA LUMA Preview · Initial activity + new visits':snapshot.source==='example'?db.restaurant+' Preview · Illustrative activity':snapshot.source==='empty'?'Empty preview':'Recorded selections'):'',
  ...snapshot,includesPreview:snapshot.includesPreview&&detailReport,insights:snapshot.engagement?ownerSignals(snapshot.engagement,snapshot.source,ownerGlyph,restaurantProfile?.currency):'',connected:!!studio?.connected,shared:!!reportPreview,presentation,mizora:restaurantId==='mizora',categories:CATS.map(c=>({id:c.id,name:c.name})),category:ui.analyticsCategory||'all',sort:ui.analyticsSort||'views',selected:ui.analyticsDish||null,
  feedback:studio&&snapshot.source!=='local'?[]:readFeedback(),tables:db.tables,legacy:Number(db.events.views)>0,
  escape:e,icon,money:fmt,photo:dishPhoto,
 });
}
function settings(){return `${ownerToolbar('Settings','Set taxes, manage review links and check your guest menu settings.')}<div class="settings-layout">${restaurantProfile?renderChargeSettings(normalizeChargeSettings(db.charges),e,icon('percent'),icon('check')):''}
 <section class="panel feedback-settings"><div class="settings-card-heading">${icon('star')}<div><h2>Guest feedback & review links</h2><p>Optional ways for guests to connect with your restaurant.</p></div></div><form id="profile-form">${(restaurantProfile?['websiteUrl','instagramUrl','tiktokUrl','facebookUrl','reviewUrl']:['instagramUrl','reviewUrl']).map(linkSettingField).join('')}<label class="review-enabled"><input type="checkbox" name="reviewEnabled" ${db.reviewEnabled!==false?'checked':''}> Show review link in guest menu</label><p class="settings-hint" id="review-link-hint">Use a secure Google review link (https). All guests can choose whether to leave a review.</p><button class="primary-btn" type="submit">${icon('check')} Save feedback settings</button></form></section>
 <section class="panel language-settings"><div class="settings-card-heading">${icon('globe')}<div><h2>Guest languages</h2><p>Six languages, included in your guest menu.</p></div></div><div class="language-summary" aria-label="Included guest languages">${GUEST_LANGUAGES.map(l=>`<span>${languageFlag(l.id)}${l.id.toUpperCase()}</span>`).join('')}</div><p class="helper-copy">Guests can choose English, Deutsch, Español, Русский, Français or Português (Brasil). Check each dish’s translated name and description in Menu Editing.</p><div class="translation-entry"><div>${icon('globe')}<span><b>Dish translations in Menu Editing</b><small>Edit names and descriptions for each language.</small></span></div><button class="secondary-btn" data-act="owner-translations">${icon('pencil')} Open translations</button></div></section>
 <section class="panel data-settings"><div class="settings-card-heading">${icon('data')}<div><h2>Restaurant data</h2><p>Menu and settings for ${e(db.restaurant)}.</p></div></div><div class="settings-action-row">${icon('layers')}<span><b>Selected restaurant</b><small>${e(db.restaurant)} · ${db.dishes.length} dishes · ${db.tables.length} ${club?'sunbeds & cabanas':'tables'}</small></span><span class="data-tag">${studio?.online?'Online':studio?'Local workspace':salesContext?'Sales demo':'On this device'}</span></div>${studio?'':`<div class="settings-action-row">${icon('clock')}<span><b>Restore original menu</b><small>Restore the supplied menu and settings.</small></span><button class="secondary-btn" data-act="reset">Restore menu</button></div>`}<div class="settings-action-row">${icon('download')}<span><b>Export restaurant data</b><small>Download menu, tables, events, requests and settings.</small></span><button class="secondary-btn" data-act="export">${icon('download')} Export</button></div><p class="workspace-note">${studio?.online?'Saved menu changes appear on the guest menu linked to your QR codes.':studio?'Saved changes update the local guest menu.':salesContext?'Changes stay in this demo session.':'Changes are saved on this device.'}</p></section>
 <section class="panel preferences-settings"><div class="settings-card-heading">${icon('settings')}<div><h2>Restaurant preferences</h2><p>Check what guests see when they open your menu.</p></div></div><dl class="preferences-list"><div><dt>${icon('dish')} Menu profile</dt><dd>${e(db.restaurant)}</dd></div><div><dt>${icon('image')} Photography</dt><dd>9:16 Explore · 4:3 Overview</dd></div><div><dt>${icon('qr')} QR destinations</dt><dd>${studio?.online?'Online guest menu':studio?'Local guest menu':restaurantProfile?'Public demo menu':'Placeholder links'}</dd></div><div><dt>${icon('leaf')} Dietary information</dt><dd>${db.dishes.every(d=>d.dietaryVerified)?'Restaurant checked':'Confirmation required'}</dd></div></dl><p class="settings-hint">Dietary and allergen estimates require restaurant confirmation. Cross-contact cannot be checked here.</p>${ownerGuestPreview('Open guest menu')}</section></div>`;}

function nutritionEditor(d) {
  const values = d.nutrition;
  return `<fieldset class="nutrition-editor" aria-describedby="nutrition-editor-hint">
    <legend>Estimated nutrition <small>Optional</small></legend>
    <p id="nutrition-editor-hint">Enter approximate values for the listed serving or menu portion. Leave unknown values blank.</p>
    <div class="nutrition-editor-grid">${nutritionFields.map(({key,label,unit,max,step}) =>
      `<label class="form-field">${label} (${unit})<input name="nutrition_${key}" type="number" min="0" max="${max}" step="${step}" value="${e(values?.[key] ?? '')}"></label>`).join('')}</div>
    <div class="nutrition-editor-grid">
      <label class="form-field">Serving size<input name="nutrition_serving" maxlength="48" value="${e(values?.serving || '')}" placeholder="e.g. 250 g"></label>
      <label class="form-field">Estimate source<select name="nutrition_source"><option value="entered">Restaurant-entered estimate</option><option value="sample" ${values?.source === 'sample' ? 'selected' : ''}>Fictional sample estimate</option></select></label>
    </div><p class="form-error" id="nutrition-error" role="alert" hidden>Check the highlighted value and its unit.</p></fieldset>`;
}

function readNutritionForm(form, data) {
  const fields = [...nutritionFields.map(item => item.key),'serving','source'];
  try {
    return parseNutrition(Object.fromEntries(fields.map(key => [key,String(data.get('nutrition_'+key) || '')])));
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    const input = form.elements.namedItem('nutrition_' + error.message);
    input.setAttribute('aria-invalid','true');
    input.setAttribute('aria-describedby','nutrition-error');
    form.querySelector('#nutrition-error').hidden = false;
    input.focus();
    return undefined;
  }
}

function saveAppearance(form) {
  const draft = appearanceDraft();
  const name = draft.restaurant.trim();
  if (!name) {
    form.elements.restaurant.setCustomValidity('Enter a restaurant name.');
    form.reportValidity();
    return;
  }
  db.restaurant = draft.restaurant = name;
  db.tagline = draft.tagline = draft.tagline.trim();
  db.theme = normalizeTheme(draft.theme);
  save();
  ui.appearanceStatus = storageEnabled ? 'Appearance saved to this browser.' : 'Appearance applied for this visit. Browser storage is unavailable.';
  render();
}

function updateAppearancePreview(input) {
  const draft = appearanceDraft();
  if (input.name === 'accent' || input.name === 'surface') {
    draft.theme = normalizeTheme({...draft.theme,[input.name]:input.value});
    for (const swatch of input.form.querySelectorAll('[data-act="theme-swatch"]')) {
      const selected = draft.theme[swatch.dataset.id] === swatch.dataset.value;
      swatch.setAttribute('aria-pressed',String(selected));
      swatch.innerHTML = selected ? icon('check') : '';
    }
    input.form.querySelectorAll('[data-act="theme-preset"]').forEach((button,index) => {
      const preset = themePresets[index].theme;
      button.setAttribute('aria-pressed',String(preset.accent === draft.theme.accent && preset.surface === draft.theme.surface && preset.button === draft.theme.button));
    });
  } else {
    input.setCustomValidity('');
    draft[input.name] = input.value;
  }
  ui.appearanceStatus = '';
  input.form.querySelector('.form-status').textContent = '';
  document.getElementById('appearance-preview').innerHTML = guestPreview(draft);
}

function menuOrganizationEditor(d){
 if(!restaurantProfile)return '';
 return '<fieldset class="menu-organization-editor"><legend>Main Menu collections</legend><p>Curated selections can overlap. Membership does not set service hours.</p><div class="menu-collection-options">'+restaurantProfile.mainMenu.collections.map(c=>'<label><input type="checkbox" name="main_collection" value="'+e(c.id)+'" '+(d.mainMenuCollections?.includes(c.id)?'checked':'')+'>'+e(c.name)+'</label>').join('')+'</div><label class="form-field">Editorial position<input name="editorial_order" type="number" min="0" max="9999" step="1" required value="'+(d.editorialOrder??0)+'"></label></fieldset>';
}
function editor(){if(!ui.editor)return '';const d=ui.editor==='new'?{id:'',name:'',category:restaurantProfile?'salads':'starters',price:0,summary:'',components:[],live:false,featured:false,allergens:[],allergensVerified:false}:dish(ui.editor);if(!d)return '';const common=MIZORA_ALLERGENS;return `<div class="editor-backdrop" data-act="close-editor"><aside class="editor-drawer" role="dialog" aria-modal="true" aria-label="Edit dish"><div class="editor-head"><div><span class="micro-overline">Foodie by Atticoo / EDITOR</span><h2>${ui.editor==='new'?'New dish':'Edit dish'}</h2></div><button class="icon-close" data-act="close-editor" aria-label="Close editor">${icon('close')}</button></div><form id="dish-form"><div class="editor-photo">${dishPhoto(d,'overview',{alt:'Current dish photo'})}</div><div class="editor-two"><label class="form-field">Dish name<input name="name" required maxlength="90" value="${e(d.name)}"></label><label class="form-field">Price (${restaurantProfile?.currency === 'USD' ? '$' : '€'})<input name="price" type="number" min="0" max="999" step="0.01" required value="${e(d.price)}"></label></div><label class="form-field">Menu category<select name="category">${CATS.slice(1).map(c=>`<option value="${c.id}" ${c.id===d.category?'selected':''}>${e(c.name)}</option>`).join('')}</select></label><label class="form-field">Short menu description<textarea name="summary" maxlength="210" ${d.kind==='drink'?'':'required'} rows="2">${e(d.summary)}</textarea></label><label class="form-field">What's on the plate <small>Separate key components with commas</small><textarea name="components" maxlength="250" rows="2">${e((d.components||[]).join(', '))}</textarea></label><div class="editor-switches"><label><input name="live" type="checkbox" ${d.live?'checked':''}> Published in guest menu</label><label><input name="featured" type="checkbox" ${d.featured?'checked':''}> Featured dish</label></div><div class="allergen-editor dietary-editor"><div class="panel-top"><div><h3>Dietary & spice labels</h3><p>Illustrative until independently verified by the restaurant. Check production ingredients and cross-contact.</p></div></div>${d.demoRecipe?`<p class="helper-copy"><strong>Demo recipe.</strong> ${e(d.demoRecipe.note)}${d.demoRecipe.preferences.length?` · ${e(d.demoRecipe.preferences.map(key=>guestIconEntry(key).full.en).join(', '))}`:''}</p>`:''}<div class="allergen-grid owner-allergen-options">${DIET_KEYS.map(k=>`<label data-value="${k}"><input name="diet_${k}" type="checkbox" ${seedDietary(d)[k]?'checked':''}>${foodIcon(k)}<span>${e(UI_I18N.en[k]||(k==='kosher'?'Kosher':k))}</span></label>`).join('')}</div><label class="form-field spice-editor">Spice level<select name="spice">${d.kind==='drink'||!Number.isFinite(d.dietary?.spice)?`<option value="" ${d.dietary?.spice===undefined?'selected':''}>Not supplied</option>`:''}<option value="0" ${(restaurantProfile ? d.dietary?.spice : seedDietary(d).spice)===0?'selected':''}>Mild / no heat</option><option value="1" ${seedDietary(d).spice===1?'selected':''}>Medium</option><option value="2" ${seedDietary(d).spice===2?'selected':''}>Hot</option></select></label><label class="allergen-verified"><input name="dietaryVerified" type="checkbox" ${d.dietaryVerified?'checked':''}> I confirm these dietary / halal / spice labels have been checked for this dish</label></div><label class="allergen-verified"><input name="kosherVerified" type="checkbox" ${d.kosherVerified?'checked':''}> Restaurant confirms kosher sourcing and preparation; this symbol is not a certification mark.</label><div class="allergen-editor"><div class="panel-top"><div><h3>Allergen information</h3><p>Select only information the restaurant has verified.</p></div></div><div class="allergen-grid owner-allergen-options">${common.map(a=>`<label data-value="${e(a)}"><input name="allergen" type="checkbox" value="${e(a)}" ${(d.allergens||[]).includes(a)?'checked':''}>${foodIcon(a)}<span>${e(a)}</span></label>`).join('')}</div><label class="allergen-verified"><input name="verified" type="checkbox" ${d.allergensVerified?'checked':''}> I confirm these allergen details have been checked by the restaurant</label></div>${menuOrganizationEditor(d)}${foodPricingEditor(d)}${drinkEditor(d)}${pairingEditor(d)}${nutritionEditor(d)}<div class="editor-language-group"><h3>Guest translations</h3><p>Optional translated names and descriptions. Leave blank to use the available translation or original text.</p>${[['de','Deutsch'],['es','Español'],['ru','Русский'],['fr','Français'],['pt-BR','Português (Brasil)']].map(([lang,label])=>`<div class="editor-language-panel"><strong>${label}</strong><label class="form-field">Name<input name="${lang}_name" maxlength="90" value="${e(d.translations?.[lang]?.name||DISH_I18N[d.id]?.[lang]?.name||'')}"></label><label class="form-field">Short description<textarea name="${lang}_summary" maxlength="210" rows="2">${e(d.translations?.[lang]?.summary||DISH_I18N[d.id]?.[lang]?.summary||'')}</textarea></label></div>`).join('')}</div><div class="editor-actions"><button type="button" class="secondary-btn" data-act="close-editor">Cancel</button>${ui.editor!=='new'?`<button type="button" class="text-danger" data-act="delete-dish" data-id="${e(d.id)}">Delete</button>`:''}<button type="submit" class="primary-btn">${icon('check')} Save dish</button></div></form></aside></div>`}
function owner() {
  const sections = {menu:ownerMenu, offers:ownerOffers, media:mediaRequests, events:ownerEvents, qr:qrPage, analytics, settings};
  if(!sections[ui.ownerTab])ui.ownerTab='menu';
  return `<div class="owner-shell">${ownerIconDefs}${ownerSide()}<main class="owner-main" data-owner-page="${ui.ownerTab}"><div class="owner-mobile-brand">${platformLogo()}${restaurantProfile?venueLogo():`<b>${e(db.restaurant)}</b>`}</div>${sections[ui.ownerTab]()}<small class="product-version">Version __FOODIE_VERSION__</small></main>${ownerNavigation(true)}${editor()}</div>`;
}

let dialogTrigger = null;

function describeAction(node) {
  return node?.dataset.act ? {
    act:node.dataset.act, value:node.dataset.value, id:node.dataset.id,
    inSidebar:!!node.closest('.owner-sidebar'), inMobileNav:!!node.closest('.owner-mobile-bar'),
  } : null;
}

function findAction(description, scope = root) {
  if (!description) return null;
  return [...scope.querySelectorAll('[data-act]')].find(node => node.getClientRects().length &&
    node.dataset.act === description.act && node.dataset.value === description.value && node.dataset.id === description.id &&
    !!node.closest('.owner-sidebar') === description.inSidebar &&
    !!node.closest('.owner-mobile-bar') === description.inMobileNav);
}

function render({resetOverview=false,historyRestore=false}={}) {
  if (ui.surface === 'guest') ensureGuestSelected();
  const previousMain=root.querySelector('#main-menu-scroll');
  if(previousMain&&!historyRestore)ui.mainMenuScroll=previousMain.scrollTop;
  const previousDialog = root.querySelector('[role="dialog"]');
  const active = describeAction(document.activeElement);
  const overview = root.querySelector('#overview-scroll');
  const categories = root.querySelector('#quick-tabs');
  const filters = root.querySelector('.filter-scroll');
  const previousScroll={...(overview?{overviewScroll:overview.scrollTop}:{}),...(previousMain?{mainMenuScroll:previousMain.scrollTop}:{}),...(categories?{categoryScroll:categories.scrollLeft}:{})};
  const momentRail=root.querySelector('.moment-drinks'),momentRailPosition=momentRail?.scrollLeft,momentRailCampaign=momentRail?.dataset.campaign;
  const mediaScroll = root.querySelector('.media-list')?.scrollTop;
  const sheetScroll = previousDialog?.querySelector('.gx-scroll')?.scrollTop;
  if (resetOverview || (ui.filterResetOverview && ui.modal!=='filters')) {
    ui.overviewScroll=0;
    ui.filterResetOverview=false;
  }
  else if (overview&&!historyRestore) ui.overviewScroll = overview.scrollTop;
  if (categories&&!historyRestore) ui.categoryScroll = categories.scrollLeft;
  if (filters) ui.filterScroll = filters.scrollTop;
  document.body.dataset.surface = ui.surface;
  document.documentElement.lang = ui.surface === 'guest' && embedMode === 'guest' ? ui.lang : 'en';
  exploreMedia.prepareRender();mainMenuMedia.prepareRender();
  root.innerHTML = `<div class="app-wrap">${topbar()}${ui.surface === 'guest' ? guest() : owner()}</div>`;
  exploreMedia.update(ui.surface==='guest'&&ui.mode==='explore'&&!ui.modal&&!ui.welcome);
  const nextMain=root.querySelector('#main-menu-scroll');if(nextMain)nextMain.scrollTop=ui.mainMenuScroll;
  mainMenuMedia.update(ui.surface==='guest'&&ui.mode==='main-menu'&&!ui.modal&&!ui.welcome);
  const newOverview = root.querySelector('#overview-scroll');
  const newCategories = root.querySelector('#quick-tabs');
  const newFilters = root.querySelector('.filter-scroll');
  const mediaList = root.querySelector('.media-list');
  if (mediaList && mediaScroll !== undefined) mediaList.scrollTop = mediaScroll;
  if (newOverview) newOverview.scrollTop = ui.overviewScroll;
  if (newCategories) newCategories.scrollLeft = ui.categoryScroll;
  if (newFilters) newFilters.scrollTop = ui.filterScroll;
  const nextRail=root.querySelector('.moment-drinks');if(nextRail&&nextRail.dataset.campaign===momentRailCampaign)nextRail.scrollLeft=momentRailPosition||0;
  const dialog = root.querySelector('[role="dialog"]');
  if (dialog) {
    if(previousDialog?.className===dialog.className&&sheetScroll!==undefined){const body=dialog.querySelector('.gx-scroll');if(body)body.scrollTop=sheetScroll;}
    for (let branch = dialog.parentElement; branch && branch !== root; branch = branch.parentElement) {
      const content = [...branch.children].find(child => child.contains(dialog));
      for (const sibling of branch.children) if (sibling !== content) sibling.inert = true;
    }
    dialog.tabIndex = -1;
    (previousDialog && findAction(active,dialog) || dialog.querySelector('.icon-close') || dialog).focus({preventScroll:true});
  } else {
    const following = findAction(previousDialog ? dialogTrigger : active);
    if (previousDialog) dialogTrigger = null;
    following?.focus({preventScroll:true});
  }
  observeAnalyticsImpressions();
  if(guestNavigation&&ui.surface==='guest'&&!ui.welcome)guestNavigation.sync({mode:ui.mode,category:ui.category,mainMenuCollection:ui.mainMenuCollection,selected:ui.selected,guestFilters:clone(ui.guestFilters),momentFilter:ui.momentFilter||null,overviewScroll:ui.overviewScroll,mainMenuScroll:ui.mainMenuScroll,categoryScroll:ui.categoryScroll,detailReturn:ui.detailReturn,overviewReturn:ui.overviewReturn||null,pairingOrigin:ui.pairingOrigin||null,collectionFromMain:!!ui.collectionFromMain,drinksReturn:ui.drinksReturn||null},historyRestore?{}:previousScroll);
}

function renderToastOnly(message) {
  setToast(message);
  const container = root.querySelector('.phone-screen, .owner-shell');
  const existing = container.querySelector('.floating-toast');
  if(existing) existing.textContent=message;
  else container.insertAdjacentHTML('beforeend',`<div class="floating-toast" role="status">${e(message)}</div>`);
}
async function flipSurface(name){
 window.scrollTo({top:0,behavior:'instant'});ui.surface=name;ui.modal=null;ui.editor=null;
 if(name==='guest'&&!ui.welcome){await reconcileTableVisit().catch(()=>{});event('views');}
 else clearTimeout(visitTimer);
 render();
}
function overviewContext(){return {collectionFromMain:!!ui.collectionFromMain,category:ui.category,mainMenuCollection:ui.mainMenuCollection,momentFilter:ui.momentFilter||null,guestFilters:clone(ui.guestFilters),overviewScroll:root.querySelector('#overview-scroll')?.scrollTop??ui.overviewScroll,categoryScroll:root.querySelector('#quick-tabs')?.scrollLeft??ui.categoryScroll};}
function returnToOverview(){const selected=ui.selected;restoreOverviewFilters();if(ui.detailReturn){Object.assign(ui,ui.detailReturn);ui.detailReturn=null;}ui.mode='overview';ui.modal=null;ui.pairingOrigin=null;ui.pairingVisited=null;render();root.querySelector('[data-act="open"][data-id="'+CSS.escape(selected)+'"]')?.focus({preventScroll:true});}
function restoreOverviewFilters(){if(ui.overviewReturn){Object.assign(ui,ui.overviewReturn);ui.overviewReturn=null;}}
function turnDish(dir){const l=listed();if(l.length<2)return;trackGuestActivity();ui.pairingVisited=null;let i=l.findIndex(x=>x.id===ui.selected);ui.selected=l[((i===-1?0:i)+dir+l.length)%l.length].id;event('opens',ui.selected);render();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)root.querySelector('.explore-hero')?.animate([{transform:`translate3d(0,${dir*14}px,0)`,opacity:.94},{transform:'translate3d(0,0,0)',opacity:1}],{duration:200,easing:'cubic-bezier(.2,.7,.3,1)'})}
function showCategory(id){ui.momentFilter=null;ui.pairingOrigin=null;ui.pairingVisited=null;ui.overviewReturn=null;ui.category=id;const first=listed()[0];if(first)ui.selected=first.id;render({resetOverview:true});const t=document.querySelector(`.quick-tab[data-value="${id}"]`);t?.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'})}
function downloadJSON(){downloadPayload(db,'Foodie_Atticoo_'+restaurantId+'_LocalDemo.json');}
function downloadPayload(payload,filename){const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function copyText(s){if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(s);const input=document.createElement('textarea');input.value=s;input.style.position='fixed';input.style.opacity=0;document.body.appendChild(input);input.select();const ok=document.execCommand('copy');input.remove();return Promise.resolve(ok)}

const guestActivityActions=new Set(['main-collection','full-menu','drinks-shortcut','drinks-return','chefs-pick','guest-information','guest-back','menu-return','open','mode','category','language','set-language','filters','toggle-diet','set-spice','toggle-allergen','clear-filters','apply-filters','set-calorie','set-price','nutrition','details','share-dish','feedback-category']);
const handleActions=async(act,node)=>{
const val=node.dataset.value, id=node.dataset.id;
if(act==='dish-like'&&reactions){try{await reactions.toggle(id);}catch{renderToastOnly(WISHLIST_VISIT_COPY[ui.lang].error);}return;}
if(act==='pairing-edit'){editPairings(id);return;}
if(act==='pairing-cancel'){showPairings();return;}
if(act.startsWith('moment-')||act==='pairing-list'||act==='pairing-open'||act==='pairing-return'){handleMomentAction(act,node);return;}
if(ui.surface==='guest'&&guestActivityActions.has(act))trackGuestActivity();
if(['toggle-diet','set-spice','toggle-allergen','clear-filters','apply-filters','set-calorie','set-price'].includes(act))ui.overviewReturn=null;

switch(act){
 case 'welcome-enter':{
  if(!ui.welcome||ui.welcomeEntering)return;
  ui.welcomeEntering=true;
  const layer=root.querySelector('.mizora-welcome');
  ui.welcome=false;
  render();
  const transition=fadeWelcome(layer,root.querySelector('.phone-screen'));
  await reconcileTableVisit().catch(()=>{});
  event('views');observeAnalyticsImpressions();
  await transition;
  const target=root.querySelector('#main-menu-scroll,#overview-scroll,.hero-title-row h1');
  if(target){target.tabIndex=-1;target.focus({preventScroll:true});}
  break;
 }
 case 'sales-guest-preview':salesContext?.openGuestPreview();break;
 case 'surface':flipSurface(val);break;
 case 'guest-back':ui.mode='overview';ui.modal=null;render();break;
 case 'guest-information':db=loadDB();ui.modal='guest-information';render();break;
 case 'feedback-category':{
  const form=node.form,input=form.elements.category;
  input.value=input.value===val?'':val;
  for(const button of form.querySelectorAll('[data-act=feedback-category]'))button.setAttribute('aria-pressed',String(button.dataset.value===input.value));
  break;
 }
 case 'new-event':ui.eventEditor=null;ui.eventDraft=null;render();document.querySelector('#event-form input')?.focus();break;
 case 'event-filter':ui.eventFilter=val;render();break;
 case 'qr-filter':ui.qrFilter=val;render();break;
 case 'qr-layout':ui.qrLayout=val==='list'?'list':'grid';render();break;
 case 'edit-event':ui.eventEditor=id;ui.eventDraft=null;render();break;
 case 'toggle-event':{const item=db.restaurantEvents.find(item=>item.id===id);if(item){item.published=!item.published;save();render();}break;}
 case 'delete-event':if(confirm('Delete this event?')){db.restaurantEvents=db.restaurantEvents.filter(item=>item.id!==id);if(ui.eventEditor===id){ui.eventEditor=null;ui.eventDraft=null;}save();render();}break;
 case 'language':ui.modal='language';render();break;
 case 'set-language':ui.lang=['en','de','es','ru','fr','pt-BR'].includes(val)?val:'en';db.guestLang=ui.lang;ui.modal=null;event('language');render();break;

 case 'filters':ui.modal='filters';ui.filterScroll=0;render();break;
 case 'toggle-diet':if(DIET_KEYS.includes(val))ui.guestFilters[val]=!ui.guestFilters[val];refreshFilterControls();break;
 case 'set-spice':ui.guestFilters.spice=val==='any'?null:Math.max(0,Math.min(2,Number(val)));refreshFilterControls();break;
 case 'toggle-allergen':if((restaurantProfile?MIZORA_ALLERGENS:FILTER_ALLERGENS).includes(val)){const a=ui.guestFilters.exclude;ui.guestFilters.exclude=a.includes(val)?a.filter(x=>x!==val):[...a,val]}refreshFilterControls();break;
 case 'clear-filters':ui.guestFilters=emptyFilters();ui.category='all';ui.momentFilter=null;refreshFilterControls();break;
 case 'apply-filters':recordFilterSearch();ui.modal=null;if(ui.mode==='main-menu')ui.mode='overview';ensureGuestSelected();render({resetOverview:true});break;
 case 'review':ui.modal='review';render();break;
 case 'open-review':if(validReviewUrl(reviewLink()))window.open(reviewLink(),'_blank','noopener,noreferrer');break;
 case 'category':showCategory(val);break;
 case 'menu-return':returnToOverview();break;
 case 'main-collection':if(restaurantProfile.mainMenu.collections.some(c=>c.id===val)){ui.mainMenuCollection=val;ui.collectionFromMain=true;ui.drinksReturn=null;ui.category='all';ui.momentFilter=null;ui.detailReturn=null;ui.mode='overview';render({resetOverview:true});}break;
 case 'full-menu':ui.mainMenuCollection=null;ui.collectionFromMain=false;ui.drinksReturn=null;showCategory('all');break;
 case 'drinks-shortcut':ui.drinksReturn=overviewContext();ui.mainMenuCollection='drinks';ui.category='all';ui.guestFilters=emptyFilters();ui.momentFilter=null;ui.collectionFromMain=false;render({resetOverview:true});break;
 case 'drinks-return':{const origin=ui.drinksReturn;if(origin){Object.assign(ui,origin);ui.drinksReturn=null;ui.mode='overview';render({historyRestore:true});}break;}
 case 'chefs-pick':{const scope=moments.previewDemo?'demo':'restaurant';const pick=currentMomentOffers().find(c=>c.kind==='featured'&&c.scope===scope&&c.items.some(i=>dish(i.itemId)?.live));if(pick){ui.mainMenuCollection=null;ui.collectionFromMain=false;ui.drinksReturn=null;ui.category='all';ui.guestFilters=emptyFilters();ui.momentFilter=pick.id;render({resetOverview:true});}break;}
 case 'wishlist-toggle':
 case 'wishlist-increase':await updateTableWishlist('increase',id);break;
 case 'wishlist-decrease':await updateTableWishlist('decrease',id);break;
 case 'wishlist-remove':await updateTableWishlist('remove',id);break;
 case 'wishlist-reset':await updateTableWishlist('reset');break;
 case 'wishlist':await openWishlist();break;
 case 'share-dish':await shareDish();break;
 case 'mode':if(!['main-menu','overview','explore'].includes(val))break;if(val==='overview'&&ui.mode==='explore'){returnToOverview();break;}if(val==='overview')restoreOverviewFilters();ui.pairingOrigin=null;ui.pairingVisited=null;ui.mode=val;ui.modal=null;render();break;
 case 'open':
  if(ui.mode!=='explore')ui.detailReturn=overviewContext();
  if(ui.modal==='wishlist'&&!listed().some(d=>d.id===id)){
    ui.overviewReturn={category:ui.category,mainMenuCollection:ui.mainMenuCollection,momentFilter:ui.momentFilter,guestFilters:clone(ui.guestFilters)};
    ui.category='all';ui.mainMenuCollection=null;ui.momentFilter=null;ui.guestFilters=emptyFilters();
  }
  ui.pairingOrigin=null;ui.pairingVisited=null;ui.selected=id;ui.modal=null;ui.mode='explore';event('opens',id);render();break;
 case 'add':addToCart(id,1);break;
 case 'decrease':addToCart(id,-1);break;
 case 'cart':ui.modal='cart';event('cartViews');render();break;
 case 'nutrition':if(id&&listed().some(d=>d.id===id))ui.selected=id;if(chosen())recordGuestAnalytics('dish_interaction',chosen().id,{kind:'nutrition'});ui.detailTab='nutrition';ui.modal='details';render();break;
 case 'details':if(chosen())recordGuestAnalytics('dish_interaction',chosen().id,{kind:'allergens'});ui.detailTab='allergens';ui.modal='details';render();break;
 case 'tables':ui.modal='tables';render();break;
 case 'set-table':
  if (db.tables.some(t => t.active && t.number === Number(val)) && ui.table !== Number(val)) {
    ui.table=Number(val);currentTableVisit=null;expiredWishlistId=null;ui.feedbackSaved=false;
    await reconcileTableVisit().catch(()=>{});event('views');
  }
  ui.modal=null;render();break;
 case 'close-modal':ui.modal=null;render();break;

 case 'owner-tab':
  if(!ownerNav.some(([key])=>key===val))break;
  if (ui.ownerTab !== val) window.scrollTo({top:0,behavior:'instant'});
  ui.ownerTab=val;ui.editor=null;render();break;
 case 'set-price':ui.guestFilters.price=iconManifest.budget_thresholds_major.includes(Number(val))&&val!=='any'?Number(val):null;refreshFilterControls();break;
 case 'set-calorie':
  ui.guestFilters.calorie=CALORIE_LIMITS.includes(Number(val)) ? Number(val) : null;
  refreshFilterControls();break;
 case 'detail-tab':ui.detailTab=val;render();break;
 case 'theme-preset':
  appearanceDraft().theme=normalizeTheme(themePresets[Number(val)].theme);
  ui.appearanceStatus='';render();break;
 case 'theme-swatch':
  appearanceDraft().theme=normalizeTheme({...appearanceDraft().theme,[id]:val});
  ui.appearanceStatus='';render();break;
 case 'theme-button':
  appearanceDraft().theme=normalizeTheme({...appearanceDraft().theme,button:val});
  ui.appearanceStatus='';render();break;
 case 'theme-reset':
  ui.appearanceDraft={restaurant:DEFAULT_DB.restaurant,tagline:DEFAULT_DB.tagline,theme:normalizeTheme(defaultTheme)};
  ui.appearanceStatus='Defaults restored in the preview. Save to apply them.';render();break;
 case 'media-dish':ui.mediaDish=id;ui.mediaDraft=null;ui.mediaError='';render();break;
 case 'media-filter':ui.mediaFilter=val;render();break;
 case 'new-media-request':ui.mediaDraft=null;ui.mediaError='';render();document.getElementById('media-dish-select')?.focus();break;
 case 'media-progress':{const request=db.mediaRequestLog.find(r=>r.id===id);if(request){request.status=nextMediaStatus(request.status);db.mediaRequests[request.dishId]=request.status;save();render();}break;}
 case 'media-advance':
  if (dish(id)) {
    db.mediaRequests[id]=nextMediaStatus(mediaStatus(db.mediaRequests[id]));
    save();render();
  }
  break;
 case 'analytics-retry':analyticsRecorder.available=true;render();break;
 case 'analytics-page':
  selectAnalyticsPage(val);
  render();root.querySelector('[data-act="analytics-page"][aria-pressed="true"]')?.focus({preventScroll:true});break;
 case 'service-area':{
  if(ui.surface!=='owner'||!inService())break;
  serviceArea=val;
  const expanded=root.querySelector('.sr-pos')?.open;
  render();
  const pos=root.querySelector('.sr-pos');
  if(pos&&expanded!==undefined)pos.open=expanded;
  const detail=root.querySelector('#sr-detail');
  if(detail&&detail.offsetTop>=detail.previousElementSibling.offsetTop+detail.previousElementSibling.offsetHeight){
   detail.focus({preventScroll:true});
   detail.scrollIntoView({block:'start',behavior:'instant'});
  }else root.querySelector('.sr-line[aria-pressed=true]')?.focus({preventScroll:true});
  break;
 }
 case 'mv-category':{
  if(ui.surface!=='owner'||!inVisibility())break;
  visibilityState.categoryId=id;
  render();
  const detail=root.querySelector('#mv-focus');
  if(detail&&getComputedStyle(detail).position==='static'){
   detail.focus({preventScroll:true});
   detail.scrollIntoView({block:'start',behavior:'instant'});
  }else root.querySelector('.mv-row[aria-pressed=true]')?.focus({preventScroll:true});
  break;
 }
 case 'mv-back':{
  const active=root.querySelector('.mv-row[aria-pressed=true]');
  active?.focus({preventScroll:true});
  active?.scrollIntoView({block:'center',behavior:'instant'});
  break;
 }
 case 'si-item':
 case 'si-more':
 case 'si-pos':
 case 'si-source':{
  if(ui.surface!=='owner'||!inSelection())break;
  if(act==='si-item')selectionState.selected=id;
  if(act==='si-more'){selectionState.expanded=!selectionState.expanded;if(!selectionState.expanded)selectionState.selected='';}
  if(act==='si-pos')selectionState.showPOS=!selectionState.showPOS;
  if(act==='si-source'){selectionState.preview=!selectionState.preview;selectionState.selected='';}
  render();
  const detail=root.querySelector('#si-detail');
  if(act==='si-item'&&detail){
   detail.focus({preventScroll:true});
   detail.scrollIntoView({block:getComputedStyle(detail).position==='static'?'start':'nearest',behavior:'instant'});
  }else root.querySelector('[data-act="'+act+'"]')?.focus({preventScroll:true});
  break;
 }
 case 'si-review':
  if(ui.surface==='owner'&&inSelection()&&dish(id)?.live){ui.ownerTab='menu';ui.editor=id;render();}
  break;
 case 'si-draft':{
  if(ui.surface!=='owner'||!inSelection()||!dish(id)?.live||!dish(val)?.live||id===val)break;
  ui.ownerTab='offers';ui.editor=null;render();editPairings(id);
  const choices=Array.from(root.querySelectorAll('#pairing-form [data-pair-choice]'));
  const empty=choices.find(field=>!field.value);
  if(empty&&!choices.some(field=>field.value===val)){
   empty.value=val;
   empty.dispatchEvent(new Event('change',{bubbles:true}));
   empty.focus({preventScroll:true});
  }
  root.querySelector('.pair-library')?.scrollIntoView({block:'center'});
  break;
 }
 case 'op-results':focusComparison();break;
 case 'op-examples':
 case 'op-recorded':
  if(studio?.connected&&inOpportunities()){
   showExampleImpact=act==='op-examples';impactIndex=0;render();focusComparison();
  }else if(localImpact&&inOpportunities()){ui.analyticsSource='local';impactIndex=0;render();focusComparison();}
  break;
 case 'op-impact':
  if(inOpportunities()&&(localImpact||studio?.reports?.impact)){
   impactIndex=Number(val);render();
   root.querySelector('.im-options [aria-pressed=true]')?.focus({preventScroll:true});
  }
  break;
 case 'op-feature':{
  if(ui.surface!=='owner'||(!inOpportunities()&&!inVisibility())||!dish(id)?.live)break;
  ui.ownerTab='offers';ui.editor=null;ui.momentEditor=null;ui.momentKind='featured';render();
  const form=root.querySelector('#offer-form');
  const item=Array.from(form.querySelectorAll('[name=item]')).find(el=>el.value===id);
  if(item){
   item.checked=true;
   item.closest('fieldset').querySelector('div').prepend(item.closest('label'));
   const title=form.querySelector('[name=title]');
   title.value=dish(id).name.slice(0,title.maxLength);
   title.focus({preventScroll:true});form.scrollIntoView({block:'start'});
  }
  break;
 }
 case 'op-copy':{
  if(ui.surface!=='owner'||!inOpportunities())break;
  const panel=root.querySelector('.op-review'),msg=panel.querySelector('.op-message');
  const lines=Array.from(panel.querySelectorAll('.op-line'),row=>
    [row.querySelector('h3'),row.querySelector('.op-copy p'),row.querySelector('.op-action p')].map(el=>el.textContent).join(' · '));
  const brief=[panel.querySelector('header small').textContent,root.querySelector('.ai-toolbar p span').textContent,
    panel.querySelector('header p').textContent,...lines].join('\n\n');
  try{if(await copyText(brief)===false)throw Error('Clipboard unavailable');msg.textContent='Brief copied.';}
  catch{const field=document.createElement('textarea');field.readOnly=true;field.value=brief;field.setAttribute('aria-label','Menu brief');msg.replaceChildren(field);field.select();}
  break;
 }
 case 'op-filters':
  if(ui.surface==='owner'&&inOpportunities()&&['limited','empty','beverages'].includes(val)){
   Object.assign(filterReportState,{metric:val,dimension:'All',page:0});
   ui.analyticsPage='filters';render();root.querySelector('[data-act="fi-metric"][aria-pressed=true]')?.focus();
  }
  break;
 case 'pair-report-edit':
  if(ui.surface==='owner'&&(inPairReport()||inOpportunities())){
   ui.ownerTab='offers';ui.editor=null;render();
   if(id)editPairings(id);
   root.querySelector('.pair-library')?.scrollIntoView({block:'center'});
  }
  break;
 case 'fi-metric':
  if(['visits','limited','empty','beverages'].includes(val)){filterReportState.metric=val;filterReportState.page=0;}
  render();root.querySelector('[data-act="fi-metric"][aria-pressed="true"]')?.focus({preventScroll:true});break;
 case 'fi-page':
  filterReportState.page=Number(val)||0;render();
  root.querySelector('.fi-results footer button:not(:disabled)')?.focus({preventScroll:true});break;
 case 'fi-review':
  if(ui.surface==='owner'&&(inFilterReport()||inOpportunities()||inVisibility())){
   ui.filter=CATS.some(c=>c.id===val)?val:'all';ui.search='';ui.ownerTab='menu';render();
   root.querySelector('.owner-page-head')?.scrollIntoView({block:'start'});
  }
  break;
 case 'analytics-source':impactIndex=0;filterReportState.page=0;ui.analyticsSource=val==='example'?'example':studio&&val==='empty'?'empty':'local';
 ui.analyticsDish=null;studio?.sourceChanged(ui.analyticsSource,ui.analyticsDays);render();break;
 case 'engineering-dish':ui.analyticsDish=id;render();root.querySelector('.ai-dish-insight')?.focus({preventScroll:true});root.querySelector('.ai-dish-insight')?.scrollIntoView({block:'nearest',behavior:'instant'});break;
 case 'engineering-close':ui.analyticsDish=null;render();break;
 case 'toggle-dish':if(!dish(id)?.live&&!drinkReady(dish(id))){renderToastOnly('Confirm serving format and price in Edit dish first.');break;}{const item=dish(id);if(item){item.live=!item.live;save();render();}break;}
 case 'download-qr':downloadQr(val);break;
 case 'filter':ui.filter=val;ui.search='';render();break;
 case 'edit':ui.editor=id;render();break;
 case 'new-dish':ui.editor='new';render();break;
 case 'close-editor':ui.editor=null;render();break;
 case 'delete-dish':if(confirm('Delete this dish from the menu?')){removeDishPairings(id);delete db.mediaRequests[id];delete db.events.dishViews[id];db.dishes=db.dishes.filter(x=>x.id!==id);Object.values(db.carts).forEach(c=>delete c[id]);if(ui.selected===id)ui.selected=db.dishes[0]?.id;ui.editor=null;save();render()}break;






 case 'new-table':{const next=Math.max(...db.tables.map(t=>t.number),0)+1;if(next>24){alert('The offline demo contains QR assets for up to 24 tables.');break;}db.tables.push({number:next,active:true});save();render();break}
 case 'toggle-table': {
  const table = db.tables.find(t => t.number === Number(val));
  if (!table) break;
  table.active = !table.active;
  if (ui.table === table.number && !table.active) ui.table = db.tables.find(t => t.active)?.number ?? null;
  if (ui.table === null && table.active) ui.table = table.number;
  save();render();break;
 }
 case 'test-table':{const table=db.tables.find(t=>t.number===Number(val));if(!table?.active){alert('This table is paused. Activate it to open the guest preview.');break;}if(studio||club){window.open(guestLink(studio?.guestOrigin||location.origin,restaurantId,{table:Number(val)}),'_blank','noopener');return;}ui.table=Number(val);ui.mode=restaurantProfile?'overview':ui.mode;ui.modal=null;db.events.qrPreviews++;save();flipSurface('guest');break}
 case 'copy-qr':{const link=restaurantProfile?guestLink(studio?studio.guestOrigin||location.origin:club?location.origin:publicGuestOrigin,restaurantId,{table:Number(val)}):`https://example.com/${restaurantId}?table=${pad(val)}`;try{const copied=await copyText(link);renderToastOnly(copied===false?'Unable to copy the link':restaurantProfile?'Copied guest menu link':'Copied placeholder link');}catch{renderToastOnly('Unable to copy the link');}break}
 case 'analytics-export':{const snapshot=analyticsSnapshot();downloadPayload({schema_version:1,restaurant_id:restaurantId,exported_at:new Date().toISOString(),...snapshot},'Foodie_Atticoo_'+restaurantId+'_'+snapshot.source+'_Analytics.json');break;}
 case 'owner-translations':ui.editor=db.dishes[0]?.id||'new';render();root.querySelector('.editor-language-group')?.scrollIntoView({block:'start'});break;
 case 'export':downloadJSON();break;
 case 'reset':if(studio)return;if(confirm('Reset all saved menu edits, feedback, selections, events and requests for '+db.restaurant+' in this browser? Versioned analytics history and other restaurant profiles will remain unchanged.')){db=clone(DEFAULT_DB);if(localImpact)impactMenu=db.dishes.map(d=>({...d}));moments=initialMoments(restaurantId,defaultMomentsPreview);persistMoments();if(restaurantProfile){localStorage.removeItem(feedbackKey);localStorage.removeItem(tableWishlistKey);ui.feedbackSaved=false;}ui.overviewReturn=null;ui.detailReturn=null;ui.mainMenuCollection=null;ui.category='all';ui.selected=restaurantProfile ? (club?SEED[0].id:'mizora-03') : 'roasted-salmon';ui.table=7;ui.filter='all';ui.search='';ui.guestFilters=emptyFilters();ui.appearanceDraft=null;ui.appearanceStatus='';ui.mediaDish=null;ui.mediaDraft=null;ui.mediaError='';ui.mediaFilter='all';ui.eventEditor=null;ui.eventDraft=null;ui.eventFilter='all';ui.qrFilter='all';ui.qrSearch='';ui.viewAdded=false;ui.lang='en';save();render()}break;
 default:break;
}}
root.addEventListener('change',ev=>{
  const input=ev.target;
  if(input.dataset.analyticsControl&&ui.surface==='owner'&&ui.ownerTab==='analytics'){
   const control=input.dataset.analyticsControl;
   if(control==='club-area'&&club)beachArea=input.value;
   if(control==='report')selectAnalyticsPage(input.value);
   if(control==='mv-audience')visibilityState.audience=input.value;
   if(control==='mv-sort')visibilityState.sort=input.value;
   if(control==='si-sort'){selectionState.sort=input.value;selectionState.selected='';}
   if(control==='pr-source')pairReportState.source=input.value;
   if(control==='pr-sort'&&['added','opened','seen'].includes(input.value))pairReportState.sort=input.value;
   if(control==='fi-group'&&['All',...dimensions].includes(input.value))filterReportState.dimension=input.value;
   if(control==='days')filterReportState.page=0;
   if(control==='days'&&[7,14,30].includes(Number(input.value))){ui.analyticsDays=Number(input.value);if(studio){studio.sourceChanged(ui.analyticsSource,ui.analyticsDays);studio.insights=null;void studio.reload(ui.analyticsDays);}}
   if(control==='category'&&CATS.some(c=>c.id===input.value)){ui.analyticsCategory=input.value;ui.analyticsDish=null;}
   if(control==='sort'&&['views','interactions','uniqueAdds','addRate'].includes(input.value))ui.analyticsSort=input.value;
   render();root.querySelector('[data-analytics-control="'+control+'"]')?.focus({preventScroll:true});return;
  }
  if(input.dataset.feedbackStatus&&ui.surface==='owner'&&ui.ownerTab==='analytics'){
    const records=readFeedback(),record=records.find(item=>item.id===input.dataset.feedbackStatus);
    if(record&&guestFeedbackStatuses.includes(input.value)){
      const prior=record.status;
      try{record.status=input.value;if(studio)void studio.review(record);else localStorage.setItem(feedbackKey,JSON.stringify(records));root.querySelectorAll('[data-feedback-status]').forEach(select=>{if(select.dataset.feedbackStatus===record.id)select.value=record.status;});}
      catch{input.value=prior;root.querySelector('.gx-feedback-status-error').hidden=false;}
    }
    return;
  }
  if(input.id==='media-dish-select'){ui.mediaDish=input.value;ui.mediaDraft=null;ui.mediaError='';render();return;}
  if(input.dataset.dishCategory){const item=dish(input.dataset.dishCategory);if(item&&CATS.slice(1).some(c=>c.id===input.value)){item.category=input.value;item.organizationRevision=1;save();render();}return;}
  if(input.dataset.dishPrice){const item=dish(input.dataset.dishPrice),price=Number(input.value);if(item&&input.value!==''&&input.checkValidity()&&Number.isFinite(price)&&price>=0&&price<=999){setBasePrice(item,price);if(restaurantProfile)item.menuMatched=false;save();render();}else input.reportValidity();}
});
root.addEventListener('submit',ev=>{
 if(ev.target.id!=='offer-form')return;
 ev.preventDefault();
 const form=ev.target,fd=new FormData(form),scope=moments.previewDemo?'demo':'restaurant';
 const fail=message=>{const error=form.querySelector('#offer-error');error.textContent=message;error.hidden=false;error.focus();};
 const itemIds=fd.getAll('item');
 const items=[];
 for(const itemId of itemIds){const raw=String(fd.get('promo_'+itemId)||'').trim();if(raw&&!/^\d+(?:\.\d{1,2})?$/.test(raw)){fail('Use a price with no more than two decimal places.');return;}items.push({itemId,promotionalCents:raw?Math.round(Number(raw)*100):null});}
 const campaign={id:ui.momentEditor||restaurantId+':'+scope+':offer:'+crypto.randomUUID(),restaurantId,scope,title:String(fd.get('title')||'').trim(),kind:String(fd.get('kind')),status:String(fd.get('status')),visible:fd.has('visible'),priority:Number(fd.get('priority')),schedule:{timeZone:String(fd.get('timeZone')||'').trim()||null,weekdays:fd.getAll('weekday').map(Number),start:String(fd.get('start')),end:String(fd.get('end')),startDate:String(fd.get('startDate')||'')||null,endDate:String(fd.get('endDate')||'')||null},items};
 const error=validateCampaign(campaign,db.dishes,moments.campaigns,restaurantId);
 if(error){fail(error);return;}
 const conflicts=campaignConflicts(campaign,moments.campaigns);
 if(conflicts.length&&!fd.has('ack_overlap')){fail('Overlaps with '+conflicts.map(c=>c.title+' (priority '+c.priority+')').join(', ')+'. Confirm the explicit priority rule before saving.');return;}
 const prior= moments.campaigns.find(c=>c.id===campaign.id);
 const changedFeature=(prior?.kind==='featured'||campaign.kind==='featured')&&
   (!prior||prior.kind!==campaign.kind||prior.visible!==campaign.visible||prior.status!==campaign.status||
    prior.items[0]?.itemId!==campaign.items[0]?.itemId||JSON.stringify(prior.schedule)!==JSON.stringify(campaign.schedule));
 try{moments.campaigns=moments.campaigns.filter(c=>c.id!==campaign.id).concat(campaign);if(scope==='restaurant'&&validTimeZone(campaign.schedule.timeZone))moments.timeZone=campaign.schedule.timeZone;persistMoments();ui.momentEditor=campaign.id;
  if(changedFeature)recordChanges(()=>items.filter(i=>dish(i.itemId)?.live).map(i=>({kind:'feature',id:i.itemId})),campaign);
  render();}
 catch{fail('Could not save this moment in the local workspace.');}
});
root.addEventListener('input',ev=>{
  if(ev.target.form?.id==='event-form'){const data=new FormData(ev.target.form);ui.eventDraft={id:ui.eventEditor,title:String(data.get('title')||''),date:String(data.get('date')||''),time:String(data.get('time')||''),description:String(data.get('description')||''),published:data.has('published')};}
  if(ev.target.form?.id==='media-request-form'){const data=new FormData(ev.target.form);ui.mediaDraft={requestedChanges:data.getAll('change'),note:String(data.get('note')||''),priority:String(data.get('priority')||'normal')};}
});
root.addEventListener('submit',ev=>{
  if(ev.target.id!=='media-request-form')return;
  ev.preventDefault();const form=ev.target,data=new FormData(form),item=dish(form.dataset.dish);
  if(!item)return;
  const mediaId=item.customPhoto||item.media?.overview||(!studio&&SEED.some(d=>d.id===item.id)?'assets/overview/'+item.id+'.webp':'');
  if(!mediaId){ui.mediaError='This dish needs a photograph before requesting an update.';render();return;}
  try{const request=createMediaRequest({restaurantId,dishId:item.id,mediaId,requestedChanges:data.getAll('change'),note:String(data.get('note')||''),priority:String(data.get('priority')||'normal'),createdAt:new Date().toISOString()});
    db.mediaRequestLog.push({...request,id:uid()});db.mediaRequests[item.id]='requested';ui.mediaDraft=null;ui.mediaError='';ui.mediaFilter='all';save();render();root.querySelector('#media-request-form .primary-btn')?.focus({preventScroll:true});renderToastOnly('Update request saved locally');
  }catch{ui.mediaError='Select at least one change for this photograph.';render();document.getElementById('media-request-error')?.scrollIntoView({block:'nearest'});}
});
root.addEventListener('submit',ev=>{
  if(ev.target.id!=='event-form')return;
  ev.preventDefault();const form=ev.target,data=new FormData(form);
  const title=String(data.get('title')||'').trim(),date=String(data.get('date')||''),time=String(data.get('time')||''),description=String(data.get('description')||'').trim();
  const parsed=new Date(date+'T12:00:00');
  if(!title||title.length>80){form.elements.title.setCustomValidity('Enter an event title of up to 80 characters.');form.reportValidity();return;}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(parsed.getTime())||[parsed.getFullYear(),pad(parsed.getMonth()+1),pad(parsed.getDate())].join('-')!==date){form.elements.date.setCustomValidity('Choose a valid date.');form.reportValidity();return;}
  if(time&&!/^\d{2}:\d{2}$/.test(time)){form.elements.time.setCustomValidity('Choose a valid time.');form.reportValidity();return;}
  if(description.length>600){form.elements.description.setCustomValidity('Use up to 600 characters.');form.reportValidity();return;}
  const current=db.restaurantEvents.find(item=>item.id===ui.eventEditor);
  const item={id:current?.id||uid(),title,date,time,description,published:data.has('published')};
  if(current)Object.assign(current,item);else db.restaurantEvents.push(item);
  ui.eventEditor=item.id;ui.eventDraft=null;save();render();root.querySelector('#event-form .primary-btn')?.focus({preventScroll:true});
});
root.addEventListener('input',ev=>{
 const input=ev.target,form=input.form;
 if(form?.id!=='gx-feedback-form')return;
 if(input.name==='rating')form.querySelector('[type=submit]').disabled=false;
 if(input.name==='message')form.querySelector('output').textContent=input.value.length+' / 500';
});
root.addEventListener('submit',ev=>{if(ev.target.id==='gx-feedback-form'){ev.preventDefault();submitGuestFeedback(ev.target);}});
root.addEventListener('input',ev=>{if(['event-form','profile-form'].includes(ev.target.form?.id))ev.target.setCustomValidity('');});
root.addEventListener('click',async ev=>{const node=ev.target.closest('[data-act]');if(!node)return;const act=node.dataset.act;if(['close-modal','close-editor'].includes(act)&&ev.target!==node && (node.classList.contains('guest-modal-backdrop')||node.classList.contains('editor-backdrop')))return;ev.preventDefault();if(!root.querySelector('[role="dialog"]'))dialogTrigger=describeAction(node);await handleActions(act,node)});
root.addEventListener('input',ev=>{if(ev.target.form?.id==='appearance-form'){updateAppearancePreview(ev.target);return}if(ev.target.getAttribute('aria-invalid')){ev.target.removeAttribute('aria-invalid');ev.target.removeAttribute('aria-describedby');document.getElementById('nutrition-error').hidden=true}if(ev.target.id==='table-search'){const input=ev.target,a=input.selectionStart,b=input.selectionEnd;ui.qrSearch=input.value;render();const next=document.getElementById('table-search');next?.focus();try{next?.setSelectionRange(a,b)}catch{}}if(ev.target.id==='owner-search'){const input=ev.target;const a=input.selectionStart,b=input.selectionEnd;ui.search=input.value;render();const next=document.getElementById('owner-search');next?.focus();try{next?.setSelectionRange(a,b)}catch{}}});

root.addEventListener('submit',ev=>{if(ev.target.id==='appearance-form'){ev.preventDefault();saveAppearance(ev.target);return}if(ev.target.id==='dish-form'){ev.preventDefault();const fd=new FormData(ev.target),name=String(fd.get('name')||'').trim(),summary=String(fd.get('summary')||'').trim(),price=Number(fd.get('price')),components=String(fd.get('components')||'').split(',').map(s=>s.trim()).filter(Boolean);if(!name||(!summary&&dish(ui.editor)?.kind!=='drink')||!Number.isFinite(price)||price<0)return;const existing=ui.editor==='new'?null:dish(ui.editor),id=existing?.id||uid();const nutrition=readNutritionForm(ev.target,fd);if(nutrition===undefined)return;const record={...(existing||{}),nutrition,nutritionOwnerEdited:true,allergenOwnerEdited:true,...(restaurantProfile ? {menuMatched:!!existing?.menuMatched && existing.name===name && existing.summary===summary && existing.price===price} : {}),id,name,summary,price,components,category:fd.get('category'),live:fd.has('live'),featured:fd.has('featured'),allergens:fd.getAll('allergen'),allergensVerified:fd.has('verified'),dietaryVerified:fd.has('dietaryVerified'),kosherVerified:fd.has('kosherVerified'),dietary:{...Object.fromEntries(DIET_KEYS.map(k=>[k,fd.has('diet_'+k)])),...(fd.get('spice')!=='' ? {spice:Number(fd.get('spice')||0)} : {})},translations:Object.fromEntries(['de','es','ru','fr','pt-BR'].map(lang=>[lang,{name:String(fd.get(lang+'_name')||'').trim(),summary:String(fd.get(lang+'_summary')||'').trim()}])),customPhoto:existing?.customPhoto||null,source:existing?.source||'Local menu entry'};if(restaurantProfile){try{Object.assign(record,parseMenuOrganization(fd.getAll('main_collection'),fd.get('editorial_order'),restaurantProfile.mainMenu.collections.map(c=>c.id)));}catch(error){const field=ev.target.elements.editorial_order;field.setCustomValidity(error.message);field.reportValidity();return;}}if(existing?.allergens==null&&!fd.has('verified')&&!fd.getAll('allergen').length)record.allergens=null;if(!saveDishMoments(record,fd))return;if(existing?.demoRecipe&&dishRecipeChanged(existing,record))record.demoRecipe=undefined;if(existing)Object.assign(existing,record);else db.dishes.push(record);ui.selected=id;ui.editor=null;save();render();return}});
root.addEventListener('submit',ev=>{
 if(ev.target.id!=='charge-settings-form')return;
 ev.preventDefault();const form=ev.target,fd=new FormData(form),error=form.querySelector('#charge-settings-error'),status=form.querySelector('#charge-settings-status');
 try{
  const defaults=defaultChargeSettings(),settings=validateChargeSettings({...defaults,salesTax:{enabled:fd.has('taxEnabled'),ratePpm:percentagePartsPerMillion(String(fd.get('taxRate'))),inclusive:fd.get('taxMode')==='inclusive'},serviceCharge:{...defaults.serviceCharge,enabled:fd.has('serviceEnabled'),ratePpm:percentagePartsPerMillion(String(fd.get('serviceRate'))),label:String(fd.get('serviceLabel')||'').trim(),taxTreatment:['taxable','exempt'].includes(fd.get('serviceTax'))?fd.get('serviceTax'):null,approved:fd.has('serviceApproved')}});
  db.charges=settings;db.chargeSeedRevision=4;db.chargeOwnerEdited=true;save();error.hidden=true;status.textContent=storageEnabled?'Tax and charge settings saved.':'Settings could not be saved in this browser.';
 }catch(problem){error.textContent=problem.message;error.hidden=false;status.textContent='';}
});
root.addEventListener('submit',ev=>{
 if(ev.target.id!=='profile-form')return;
 ev.preventDefault();
 const form=ev.target,values={};
 for(const [name,[label,,valid]] of Object.entries(guestLinkSettings)){
  const input=form.elements.namedItem(name);
  if(!input)continue;
  const value=input.value.trim();
  if(value&&!valid(value)){
   input.setCustomValidity('Enter a valid HTTPS URL for '+label.toLowerCase()+'.');
   input.reportValidity();
   return;
  }
  values[name]=value;
 }
 Object.assign(db,values,{reviewEnabled:form.elements.reviewEnabled.checked});
 save();render();renderToastOnly('Feedback settings saved locally');
});
root.addEventListener('scroll',ev=>{if(ev.target.id==='main-menu-scroll')ui.mainMenuScroll=ev.target.scrollTop;if(ev.target.id==='overview-scroll')ui.overviewScroll=ev.target.scrollTop;if(ev.target.id==='quick-tabs')ui.categoryScroll=ev.target.scrollLeft},true);
let exploreTouch=null,lastWheel=0;
const isExploreGestureTarget=target=>ui.surface==='guest'&&ui.mode==='explore'&&!ui.modal&&target.closest('.explore-hero')&&!target.closest('button,a,input,select,textarea,[contenteditable]');
root.addEventListener('touchstart',ev=>{
  exploreTouch=null;
  if(ev.touches.length!==1||!isExploreGestureTarget(ev.target))return;
  const touch=ev.touches[0];
  // Keep browser back/forward gestures at the physical screen edges.
  if(touch.clientX<24||touch.clientX>window.innerWidth-24)return;
  exploreTouch={id:touch.identifier,x:touch.clientX,y:touch.clientY,dish:ui.selected,time:performance.now(),axis:null};
},{passive:true});
root.addEventListener('touchmove',ev=>{
  if(!exploreTouch)return;
  if(ev.touches.length!==1||!isExploreGestureTarget(ev.target)){exploreTouch=null;return;}
  const touch=ev.touches[0],dx=Math.abs(touch.clientX-exploreTouch.x),dy=Math.abs(touch.clientY-exploreTouch.y);
  if(!exploreTouch.axis&&Math.max(dx,dy)>12)exploreTouch.axis=dy>dx*1.3?'y':'x';
  // Scope Safari's fallback to a single finger on the dish, preserving pinch zoom and inner scrollers.
  if(ev.cancelable)ev.preventDefault();
},{passive:false});
root.addEventListener('touchcancel',()=>{exploreTouch=null;},{passive:true});
root.addEventListener('touchend',ev=>{
  const start=exploreTouch;exploreTouch=null;
  if(!start||ev.touches.length||!isExploreGestureTarget(ev.target)||start.dish!==ui.selected||performance.now()-start.time>1200)return;
  const touch=[...ev.changedTouches].find(t=>t.identifier===start.id);if(!touch)return;
  const dx=start.x-touch.clientX,dy=start.y-touch.clientY;
  if(start.axis!=='x'&&Math.abs(dy)>55&&Math.abs(dy)>Math.abs(dx)*1.3)turnDish(dy>0?1:-1);
},{passive:true});
root.addEventListener('wheel',ev=>{
  if(ev.ctrlKey||!isExploreGestureTarget(ev.target)||Math.abs(ev.deltaY)<=Math.abs(ev.deltaX))return;
  if(ev.cancelable)ev.preventDefault();
  const now=performance.now();if(Math.abs(ev.deltaY)>12&&now-lastWheel>650){lastWheel=now;turnDish(ev.deltaY>0?1:-1);}
},{passive:false});
document.addEventListener('keydown',ev=>{
  const dialog=root.querySelector('[role="dialog"]');
  if(dialog && ev.key==='Tab'){
    const controls=[...dialog.querySelectorAll('button, a[href], input, select, textarea')].filter(el=>!el.disabled && el.getClientRects().length);
    const boundary=ev.shiftKey ? controls[0] : controls.at(-1);
    if(document.activeElement===boundary || !controls.includes(document.activeElement)){
      ev.preventDefault();(ev.shiftKey ? controls.at(-1) : controls[0])?.focus();
    }
    return;
  }
  if(ev.key==='Escape'){if(ui.modal){ui.modal=null;render()}else if(ui.editor){ui.editor=null;render()}return}if(ui.surface==='guest'&&!ui.welcome&&ui.mode==='explore'&&!ui.modal&&['ArrowUp','ArrowDown'].includes(ev.key)&&!document.activeElement?.closest('input,select,textarea,[contenteditable],#quick-tabs')){ev.preventDefault();turnDish(ev.key==='ArrowDown'?1:-1)}});
window.addEventListener('storage',ev=>{
 if(salesContext)return;
 if(ev.key===DB_KEY&&ui.surface==='guest'){db=loadDB();ensureGuestSelected();render();}
 if(ev.key===tableWishlistKey)void refreshGuestVisit();
 if(ev.key===feedbackKey&&ui.surface==='owner'&&ui.ownerTab==='analytics')render();
});
window.addEventListener('focus',()=>{if(ui.surface==='owner'&&ui.ownerTab==='analytics')render();else void refreshGuestVisit();});
const momentStateSignature=state=>JSON.stringify([state.previewDemo,state.timeZone,state.campaigns,state.pairings]);
function refreshMoments(){const before=momentStateSignature(moments);moments=momentsRepository.load(defaultMomentsPreview);momentGeneration++;if(before!==momentStateSignature(moments)){ensureGuestSelected();render();}}
window.addEventListener('storage',ev=>{if(!salesContext&&ev.key===momentsRepository.key)refreshMoments();});
const momentObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&entry.intersectionRatio>=.5){const id=entry.target.dataset.momentImpression,c=moments.campaigns.find(c=>c.id===id);if(c&&!ui.modal)recordMoment('moment_impression',{campaignId:id,scope:c.scope},true);}},{threshold:.5});
function observeMoments(){momentObserver.disconnect();if(ui.surface==='guest'&&!ui.modal&&!document.hidden)root.querySelectorAll('[data-moment-impression]').forEach(node=>momentObserver.observe(node));}
let momentClock=setTimeout(tickMoments,60000-Date.now()%60000+20);
function tickMoments(){
 const previous=momentActive.map(c=>c.id).sort().join(',');momentStamp='';const next=currentMomentOffers().map(c=>c.id).sort().join(',');
 if(previous!==next&&!document.hidden){if(ui.surface==='guest'&&(!ui.modal||ui.modal==='wishlist')){ensureGuestSelected();render();}else if(ui.surface==='owner'&&ui.ownerTab==='offers'){root.querySelectorAll('.offer-list-item').forEach(node=>{const c=moments.campaigns.find(c=>c.id===node.dataset.id);if(c)node.querySelector('b').textContent=campaignStatus(c,Date.now()).replace('_',' ');});}}
 momentClock=setTimeout(tickMoments,60000-Date.now()%60000+20);
}
window.addEventListener('pagehide',()=>{clearTimeout(momentClock);momentObserver.disconnect();},{once:true});
window.addEventListener('pageshow',refreshGuestVisit);
document.addEventListener('visibilitychange',()=>{root.querySelector('.mizora-welcome')?.classList.toggle('is-suspended',document.hidden);analyticsImpressions.stop();stopPairObserver();if(!document.hidden)void refreshGuestVisit().then(observeAnalyticsImpressions);});
root.addEventListener('change',ev=>{if(ev.target.form?.id==='gx-feedback-form')trackGuestActivity();});
let lastOverviewActivity=-Infinity;
function trackOverviewScroll(ev){
 if(!ev.isTrusted||!ev.target.closest?.('#overview-scroll,#main-menu-scroll')||ev.ctrlKey||ev.touches?.length>1)return;
 const now=performance.now();
 if(now-lastOverviewActivity<1000)return;
 lastOverviewActivity=now;
 trackGuestActivity();
}
for(const gesture of ['wheel','touchmove'])root.addEventListener(gesture,trackOverviewScroll,{passive:true});
if(salesContext){
 let queuedRender=0;
 const menuSignature=({events,carts,guestLang,...content})=>JSON.stringify(content);
 const queueRender=()=>{
  if(queuedRender)return;
  queuedRender=requestAnimationFrame(()=>{
   queuedRender=0;
   const form=root.querySelector('#gx-feedback-form'),draft=form?new FormData(form):null;
   const focused=form?.contains(document.activeElement)?document.activeElement:null;
   const field=focused?{name:focused.name,value:focused.value,start:focused.selectionStart,end:focused.selectionEnd}:null;
   render();
   const next=root.querySelector('#gx-feedback-form');
   if(draft&&next){
    for(const name of ['rating','category','message'])if(draft.has(name))next.elements[name].value=draft.get(name);
    next.querySelector('[type="submit"]').disabled=!draft.get('rating');
    next.querySelector('#gx-feedback-count').value=String(draft.get('message')||'').length+' / 500';
    next.querySelectorAll('[data-act="feedback-category"]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.value===draft.get('category'))));
    if(field){const input=next.querySelector('[name="'+CSS.escape(field.name)+'"]'+(field.name==='rating'?'[value="'+CSS.escape(field.value)+'"]':''));input?.focus({preventScroll:true});if(field.start!==null)input?.setSelectionRange(field.start,field.end);}
   }
  });
 };
 const unsubscribe=salesContext.subscribe(change=>{
  if(change.kind==='reset'){cancelAnimationFrame(queuedRender);location.reload();return;}
  if(change.kind==='ended'){cancelAnimationFrame(queuedRender);analyticsImpressions.stop();exploreMedia.prepareRender();root.innerHTML='<main class="sales-unavailable"><h1>This presentation has ended</h1><p>Open a new interactive demo to continue.</p><a href="/sales-demo">Launch Interactive Demo</a></main>';exploreMedia.update(false);return;}
  if(change.key===DB_KEY){const before=menuSignature(db);db=loadDB();if(before!==menuSignature(db))queueRender();}
  if(change.key===momentsRepository.key){const before=momentStateSignature(moments);moments=momentsRepository.load(true);momentGeneration++;if(before!==momentStateSignature(moments))queueRender();}
  if(change.key===tableWishlistKey)void refreshGuestVisit();
  if(ui.surface==='owner'&&ui.ownerTab==='analytics'&&(change.key===feedbackKey||change.key===tableWishlistKey||change.key.startsWith(analyticsRepository.prefix)))queueRender();
 });
 window.addEventListener('pagehide',()=>{cancelAnimationFrame(queuedRender);unsubscribe();salesContext.release();},{once:true});
}
if(studio)studio.onchange=()=>{
 if(ui.surface==='owner'){
  if(ui.analyticsSource==='local'&&ui.ownerTab==='analytics'&&!ui.modal&&!ui.editor)render();
  return;
 }
 const openForm=root.querySelector('#gx-feedback-form');
 db=loadDB();document.title='Foodie by Atticoo · '+db.restaurant;
 moments=studio.settings.moments;momentGeneration++;
 if(!db.tables.some(t=>t.active&&t.number===ui.table)){ui.table=null;currentTableVisit=null;}
 ensureGuestSelected();
 if(!ui.selected&&ui.mode==='explore')ui.mode='overview';
 if(!openForm)render();
};
if (ui.surface === 'guest'&&!ui.welcome) {
  await reconcileTableVisit().catch(()=>{});
  event('views');
}
render();
})();
