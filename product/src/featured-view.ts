export type FeaturedLanguage='en'|'de'|'es'|'ru'|'fr'|'pt-BR';
type FeaturedItem={id:string;name:string;summary:string;photo:string;price:string;wishlist:string;information:string;raw:boolean};
type FeaturedOptions={language:FeaturedLanguage;title:string;fullMenu:string;icon:(name:string)=>string;escape:(value:string)=>string;items:FeaturedItem[];charges:string;disclosure:string};

const copy:Record<FeaturedLanguage,{one:string;many:string;empty:string;emptyBody:string;open:string}>={
 en:{one:'1 selection',many:'{count} selections',empty:'No featured dishes to show',emptyBody:'There are no available dishes in this selection right now.',open:'Discover'},
 de:{one:'1 Empfehlung',many:'{count} Empfehlungen',empty:'Keine Empfehlungen verfügbar',emptyBody:'In dieser Auswahl sind aktuell keine Gerichte verfügbar.',open:'Entdecken'},
 es:{one:'1 selección',many:'{count} selecciones',empty:'No hay platos destacados',emptyBody:'No hay platos disponibles en esta selección en este momento.',open:'Descubrir'},
 ru:{one:'1 рекомендация',many:'Рекомендаций: {count}',empty:'Нет доступных рекомендаций',emptyBody:'Сейчас в этой подборке нет доступных блюд.',open:'Подробнее'},
 fr:{one:'1 sélection',many:'{count} sélections',empty:'Aucun plat à présenter',emptyBody:'Aucun plat de cette sélection n’est disponible pour le moment.',open:'Découvrir'},
 'pt-BR':{one:'1 seleção',many:'{count} seleções',empty:'Nenhum prato em destaque',emptyBody:'Nenhum prato desta seleção está disponível no momento.',open:'Descobrir'},
};

export function renderFullMenuButton(label:string,icon:string,escape:(value:string)=>string,action:'full-menu'|'moment-clear'='full-menu'){
 return `<button type="button" class="full-menu-cta" data-act="${action}"><span>${escape(label)}</span>${icon}</button>`;
}

/** Presentation only: canonical item identity, media, prices and declarations come from the menu. */
export function renderFeaturedView(options:FeaturedOptions):string{
 const {items,escape:e,icon}=options,c=copy[options.language]||copy.en;
 const count=items.length===1?c.one:c.many.replace('{count}',String(items.length));
 return `<div class="overview-scroll venue-menu compact-menu featured-overview" id="overview-scroll">
  <header class="featured-heading"><div class="featured-heading-title">${icon('chef')}<h1>${e(options.title)}</h1></div>${renderFullMenuButton(options.fullMenu,icon('arrow'),e,'moment-clear')}</header>
  <p class="featured-count" role="status">${e(count)}</p>${options.charges}
  ${items.length?`<div class="featured-grid ${items.length===1?'is-single':'is-multiple'}">${items.map(d=>`<article class="featured-dish" data-featured-dish="${e(d.id)}">
   <div class="featured-image"><button type="button" class="featured-open" data-act="open" data-id="${e(d.id)}" data-impression-dish="${e(d.id)}" aria-label="${e(c.open+' · '+d.name)}">${d.photo}<span class="featured-image-shade"></span><span class="featured-photo-label">${icon('chef')}${e(options.title)}</span><strong class="featured-price money">${e(d.price)}</strong></button>${d.wishlist}</div>
   <div class="featured-dish-copy"><h2><button type="button" data-act="open" data-id="${e(d.id)}">${e(d.name)}${d.raw?'<sup class="raw-mark">*</sup>':''}</button></h2>${d.summary?`<p>${e(d.summary)}</p>`:''}${d.information}</div>
  </article>`).join('')}</div>`:`<section class="featured-empty">${icon('chef')}<h2>${e(c.empty)}</h2><p>${e(c.emptyBody)}</p></section>`}
  <p class="overview-disclaimer">${e(options.disclosure)}</p>
  ${items.length?`<div class="featured-signature" aria-hidden="true"><span></span>${icon('chef')}<span></span></div>`:''}
 </div>`;
}

const nutritionHints:Record<FeaturedLanguage,string>={en:'Tap to view nutrition',de:'Nährwerte ansehen',es:'Ver información nutricional',ru:'Посмотреть пищевую ценность',fr:'Voir les valeurs nutritives','pt-BR':'Toque para ver os nutrientes'};
export function renderNutritionTrigger(id:string,label:string,language:FeaturedLanguage,energyIcon:string,escape:(value:string)=>string,featured=false):string{
 const hint=nutritionHints[language]||nutritionHints.en;
 return '<button type="button" class="'+(featured?'featured-energy':'nutrition-peek')+' nutrition-trigger" data-act="nutrition" data-id="'+escape(id)+'" aria-label="'+escape(label+' · '+hint)+'">'+energyIcon+'<span class="nutrition-trigger-copy"><b>'+escape(label)+'</b><small>'+escape(hint)+'</small></span></button>';
}
