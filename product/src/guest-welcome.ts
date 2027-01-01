type WelcomeLanguage='en'|'de'|'es'|'ru'|'fr'|'pt-BR';
const copy:Record<WelcomeLanguage,{hint:string;enter:string}>={
 en:{hint:'Tap to enter menu',enter:'Open the MIZORA menu'},
 de:{hint:'Tippen, um die Karte zu öffnen',enter:'MIZORA-Speisekarte öffnen'},
 es:{hint:'Toca para ver la carta',enter:'Abrir la carta de MIZORA'},
"ru":{ hint: "\u041A\u043E\u0441\u043D\u0438\u0442\u0435\u0441\u044C, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u043C\u0435\u043D\u044E", enter: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043C\u0435\u043D\u044E MIZORA" },"fr":{ hint: "Touchez pour ouvrir la carte", enter: "Ouvrir la carte MIZORA" },"pt-BR":{ hint: "Toque para abrir o card\u00E1pio", enter: "Abrir o card\u00E1pio MIZORA" }};

/** A visual entry layer only: no additional persistence or navigation state. */
export function mizoraWelcome(language:WelcomeLanguage,logo?:string,venue='MIZORA',photo='assets/mizora/establishment.png'):string{
 const text=copy[language]??copy.en;
 return `<section class="mizora-welcome" aria-label="${venue}">
  <img class="welcome-photo" src="${photo}" alt="" width="1360" height="2048" fetchpriority="high" draggable="false">
  <div class="welcome-atmosphere" aria-hidden="true"></div>
  <div class="welcome-identity">
   <h1 class="welcome-restaurant">${logo??'<img src="assets/mizora/logo-transparent.png" width="1796" height="577" alt="MIZORA" draggable="false">'}</h1>
   <span class="welcome-platform"><img src="assets/brand/foodie-logo-final-transparent.png" width="2022" height="778" alt="Foodie by Atticoo" draggable="false"><img class="welcome-platform-accent" src="assets/brand/foodie-logo-final-transparent.png" width="2022" height="778" alt="" aria-hidden="true" draggable="false"></span>
  </div>
  <button type="button" class="welcome-enter" data-act="welcome-enter" aria-label="${text.enter.replace('MIZORA',()=>venue)}"><span class="welcome-guidance"><span class="welcome-hairline" aria-hidden="true"></span><span>${text.hint}</span></span></button>
 </section>`;
}

/** Preserve the actual welcome layer above the newly rendered menu during its exit. */
export async function fadeWelcome(layer:HTMLElement|null,host:HTMLElement|null):Promise<void>{
 if(!layer||!host)return;
 layer.inert=true;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){layer.remove();return;}
 host.append(layer);
 layer.classList.add('is-leaving');
 await new Promise<void>(resolve=>setTimeout(resolve,380));
 layer.remove();
}
