import {readFile,writeFile} from 'node:fs/promises';
const titles={
 'mizora-17':'8 oz Wagyu Skirt Steak','mizora-23':'14 oz Prime Ribeye',
 'mizora-drink-01':'Amber Mirage Cocktail','mizora-drink-02':'Bordeaux Wine','mizora-drink-05':'Clase Azul Alta Bottle Service',
 'mizora-drink-06':'Coca-Cola','mizora-drink-07':'COEDO Beer','mizora-drink-08':'Cranberry Juice','mizora-drink-09':'Don Julio Bottle Service',
 'mizora-drink-10':'Fever-Tree Soda','mizora-drink-13':'Ginger Ale','mizora-drink-14':'Grapefruit Juice','mizora-drink-16':'Green Margarita Cocktail',
 'mizora-drink-18':'Orange Juice','mizora-drink-19':'Paloma Cocktail','mizora-drink-21':'Pineapple Juice','mizora-drink-22':'Provence Rosé Wine',
 'mizora-drink-23':'Red Bull','mizora-drink-24':'Saint-Émilion Red Wine','mizora-drink-26':'Sancerre White Wine',
};
const sentence=text=>text?text[0].toUpperCase()+text.slice(1).replace(/(?<![.!?])$/u,'.'):text;
export function editorialItem(item){
 const previous=item.editorialPrevious??{name:item.name,summary:item.summary,translations:structuredClone(item.translations??{})};
 const name=titles[item.id]||item.name;
 return {...item,name,summary:sentence(item.summary).replace(/\bCoedo\b/g,'COEDO'),translations:Object.fromEntries(Object.entries(item.translations??{}).map(([lang,t])=>[lang,{...t,...(t.name?{name:t.name.replace(/(\d+)oz\b/,'$1 oz')}:{}),summary:sentence(t.summary)}])),editorialPrevious:previous};
}
if(process.argv[1]&&new URL(import.meta.url).pathname.endsWith(process.argv[1].replaceAll('\\','/').split('/').pop())){
 for(const name of ['mizora.json','mizora-drinks.json']){const file=new URL('../public/'+name,import.meta.url),catalog=JSON.parse(await readFile(file));catalog.dishes=catalog.dishes.map(editorialItem);await writeFile(file,JSON.stringify(catalog,null,2)+'\n');}
 console.log('Standardized existing menu copy; stable IDs, ingredients, prices and media preserved.');
}
