import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as rules from '../src/prototype.ts';

test('refresh default translations without overwriting restaurant edits or mutating saved data', () => {
  assert.equal(typeof rules.refreshDefaultDishNames,'function');
  const defaults=[{id:'salad',name:'House Salad',translations:{de:{name:'Haussalat',summary:'Neue Beschreibung'},es:{name:'Ensalada de la casa'}}}];
  const stored=[{id:'salad',name:'House Salad',price:44,translations:{de:{name:'House Salad',summary:'Eigene Beschreibung'},es:{name:'Mi ensalada'}}}];
  const before=structuredClone(stored);
  const result=rules.refreshDefaultDishNames(stored,defaults);
  assert.equal(result[0].translations.de.name,'Haussalat');
  assert.equal(result[0].translations.de.summary,'Eigene Beschreibung');
  assert.equal(result[0].translations.es.name,'Mi ensalada');
  assert.equal(result[0].price,44);
  assert.deepEqual(stored,before);
  const renamed=[{...stored[0],name:'Seasonal House Salad'}];
  assert.deepEqual(rules.refreshDefaultDishNames(renamed,defaults),renamed);
  const custom=[{id:'custom',name:'Chef’s special'}];
  assert.deepEqual(rules.refreshDefaultDishNames(custom,defaults),custom);
});

import fs from 'node:fs';
test('new locale names migrate English placeholders and retain owner translations and records',()=>{
 const menu=JSON.parse(fs.readFileSync(new URL('../public/mizora.json',import.meta.url)));const salad=menu.dishes.find(d=>d.id==='mizora-08');
 const stored={...structuredClone(salad),price:47,translations:{ru:{name:'House Salad'},fr:{name:'House Salad',summary:'Description du propriétaire'},'pt-BR':{name:'Salada especial do chef'}}};
 const before=structuredClone(stored),[updated]=rules.refreshDefaultDishNames([stored],[salad]);
 assert.equal(updated.translations.fr.name,'Salade maison');assert.equal(updated.translations.ru.name,'Фирменный салат');assert.equal(updated.translations['pt-BR'].name,'Salada especial do chef');assert.equal(updated.translations.fr.summary,'Description du propriétaire');assert.equal(updated.price,47);assert.equal(updated.id,stored.id);assert.deepEqual(stored,before);
 for(const field of ['allergens','nutrition','media','mainMenuCollections'])assert.deepEqual(updated[field],stored[field]);
});
