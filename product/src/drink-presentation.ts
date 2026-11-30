/** Illustrative serving assumptions, requested for the local presentation.
 * No recipe, alcohol status, dietary or allergen declaration is inferred as verified.
 * Descriptions use the source name and visible service/garnish, not invented house recipes. */
type Row=[number,string,string,string,number,number,number,number,string];
const rows:Row[]=[
 [1,'Amber cocktail over ice, finished with a citrus twist','Bernsteinfarbener Cocktail auf Eis mit Zitruszeste','Cóctel ámbar con hielo y un toque de cítricos',180,0,14,0,'120 ml'],
 [2,'Bordeaux red wine, served by the glass','Bordeaux-Rotwein, im Glas serviert','Vino tinto de Burdeos, servido por copa',125,0.1,4,0,'150 ml'],
 [4,'Champagne with a fine, lively mousse','Champagner mit feiner, lebendiger Perlage','Champán con burbuja fina y viva',90,0.1,2,0,'125 ml'],
 [5,'Tequila bottle service, presented with a tasting glass','Tequila-Flaschenservice mit Verkostungsglas','Servicio de botella de tequila con copa de degustación',100,0,0,0,'45 ml'],
 [6,'Coca-Cola served chilled, with a glass of ice','Coca-Cola, gekühlt mit einem Glas Eis serviert','Coca-Cola fría con un vaso de hielo',140,0,35,0,'330 ml'],
 [7,'Coedo beer with a freshly poured glass','Coedo-Bier mit frisch eingeschenktem Glas','Cerveza Coedo con un vaso recién servido',145,1.5,12,0,'330 ml'],
 [8,'Cranberry juice, served chilled over ice','Cranberrysaft, gekühlt auf Eis serviert','Zumo de arándano rojo, frío y con hielo',115,0,28,0,'250 ml'],
 [9,'Don Julio tequila bottle service with a tasting glass','Don-Julio-Tequila als Flaschenservice mit Verkostungsglas','Servicio de botella de tequila Don Julio con copa',100,0,0,0,'45 ml'],
 [10,'Fever-Tree soda water, served over ice','Fever-Tree-Sodawasser, auf Eis serviert','Agua con gas Fever-Tree, servida con hielo',0,0,0,0,'200 ml'],
 [11,'Fever-Tree ginger beer, served chilled over ice','Fever-Tree-Ginger-Beer, gekühlt auf Eis','Ginger beer Fever-Tree, frío y con hielo',80,0,20,0,'200 ml'],
 [12,'Gin and tonic over ice, with cucumber and citrus','Gin und Tonic auf Eis mit Gurke und Zitrus','Gin-tonic con hielo, pepino y cítricos',160,0,14,0,'250 ml'],
 [13,'Ginger ale, served chilled over ice','Ginger Ale, gekühlt auf Eis serviert','Ginger ale, frío y con hielo',85,0,21,0,'250 ml'],
 [14,'Grapefruit juice, served chilled with a citrus garnish','Grapefruitsaft, gekühlt mit Zitrusgarnitur','Zumo de pomelo frío con un toque cítrico',100,1,23,0.2,'250 ml'],
 [15,'Sparkling grapefruit soda, served over ice','Prickelnde Grapefruitlimonade auf Eis','Refresco de pomelo con burbujas y hielo',100,0,25,0,'250 ml'],
 [16,'A lime-forward Margarita, served over ice','Margarita mit frischer Limettennote, auf Eis','Margarita de notas de lima, servida con hielo',190,0,18,0,'180 ml'],
 [17,'A long, chilled serve with cucumber ribbons and citrus','Gekühlter Longdrink mit Gurkenbändern und Zitrus','Bebida larga y fría con cintas de pepino y cítricos',120,0.3,29,0.1,'250 ml'],
 [18,'Orange juice, served chilled with fresh orange','Orangensaft, gekühlt mit frischer Orange','Zumo de naranja frío con naranja fresca',110,1.5,25,0.3,'250 ml'],
 [19,'Pink citrus cocktail with a fresh grapefruit garnish','Rosafarbener Zitruscocktail mit frischer Grapefruit','Cóctel cítrico rosado con pomelo fresco',170,0,18,0,'180 ml'],
 [21,'Pineapple juice, served chilled over ice','Ananassaft, gekühlt auf Eis serviert','Zumo de piña, frío y con hielo',130,0.5,31,0.2,'250 ml'],
 [22,'Provence rosé wine, served chilled by the glass','Provence-Rosé, gekühlt im Glas serviert','Vino rosado de Provenza, frío y por copa',120,0.1,4,0,'150 ml'],
 [23,'Red Bull served chilled, with a glass of ice','Red Bull, gekühlt mit einem Glas Eis serviert','Red Bull frío con un vaso de hielo',110,0,27,0,'250 ml'],
 [24,'Saint-Émilion red wine, served by the glass','Saint-Émilion-Rotwein, im Glas serviert','Vino tinto de Saint-Émilion, servido por copa',125,0.1,4,0,'150 ml'],
 [25,'Sapporo beer, served chilled with a poured glass','Sapporo-Bier, gekühlt mit eingeschenktem Glas','Cerveza Sapporo fría con un vaso servido',140,1,11,0,'330 ml'],
 [26,'Sancerre white wine, served chilled by the glass','Sancerre-Weißwein, gekühlt im Glas serviert','Vino blanco de Sancerre, frío y por copa',120,0.1,3,0,'150 ml'],
];
export const drinkPresentation=Object.fromEntries(rows.map(([index,en,de,es,kcal,protein,carbs,fat,serving])=>[
 'mizora-drink-'+String(index).padStart(2,'0'),{
  summary:en,translations:{de:{summary:de},es:{summary:es}},
  nutrition:{kcal,protein,carbs,fat,serving,source:'sample' as const},
  presentationSource:{description:'source_name_and_visible_service',nutrition:'illustrative_serving_assumption',restaurantVerified:false},
 }
]));
