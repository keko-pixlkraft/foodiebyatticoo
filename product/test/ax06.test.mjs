import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderFeaturedView,renderFullMenuButton,renderNutritionTrigger} from '../src/featured-view.ts';
import {stripTypeScriptTypes} from 'node:module';
// Exercise the source renderer without requiring a pre-existing dist directory.
const viewSource=stripTypeScriptTypes(readFileSync(new URL('../src/analytics-view.ts',import.meta.url),'utf8')).replaceAll("from './analytics.js'","from '"+new URL('../src/analytics.ts',import.meta.url).href+"'").replaceAll("from './prototype.js'","from '"+new URL('../src/prototype.ts',import.meta.url).href+"'");
const {renderAnalyticsView}=await import('data:text/javascript;base64,'+Buffer.from(viewSource).toString('base64'));
import {aggregateAnalytics,analyticsPeriod,exampleAnalytics} from '../src/analytics.ts';

const e=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const icon=n=>`<svg data-icon="${n}" aria-hidden="true"></svg>`;
const restaurant=JSON.parse(readFileSync(new URL('../public/mizora.json',import.meta.url)));
const food=restaurant.dishes.find(d=>d.id==='mizora-03');
const item={id:food.id,name:food.name,summary:food.summary,photo:`<img src="${food.media.overview}" alt="Hamachi Crudo">`,price:'$32',raw:food.raw,wishlist:'<button data-act="wishlist-toggle" data-id="mizora-03">Save</button>',information:'<span>≈ 350 kcal</span>'};
const options={language:'en',title:'Chef’s Pick',fullMenu:'Full menu',icon,escape:e,items:[item],charges:'<p class="guest-charge-notice">Configured charges</p>',disclosure:'Actual menu notice'};

test('featured one, multiple and empty states retain authentic identity, actions and one disclosure',()=>{
 const before=structuredClone(options.items),single=renderFeaturedView(options);
 assert.match(single,/is-single/);assert.match(single,/data-impression-dish="mizora-03"/);assert.ok(single.includes(food.media.overview));assert.match(single,/data-act="moment-clear"/);
 assert.equal((single.match(/guest-charge-notice/g)||[]).length,1);assert.deepEqual(options.items,before);
 const multi=renderFeaturedView({...options,items:[item,{...item,id:'mizora-08',name:'House Salad'}]});assert.match(multi,/is-multiple/);assert.equal((multi.match(/data-featured-dish=/g)||[]).length,2);
 const empty=renderFeaturedView({...options,items:[]});assert.match(empty,/featured-empty/);assert.doesNotMatch(empty,/data-featured-dish=/);assert.match(empty,/data-act="moment-clear"/);
});

test('featured copy supports six languages and escapes owner-authored titles',()=>{
 for(const language of ['en','de','es','ru','fr','pt-BR']){const html=renderFeaturedView({...options,language,title:'<Featured>'});assert.ok(html.includes('&lt;Featured>'));assert.ok(!html.includes('undefined'));}
 assert.match(renderFullMenuButton('Full menu',icon('arrow'),e),/class="full-menu-cta" data-act="full-menu"/);
});

test('engineering view preserves source, medians, denominator and sparse-data guards',()=>{
 const now=Date.parse('2026-12-14T22:00:00Z'),period=analyticsPeriod(30,now,'America/New_York');
 const menu=restaurant.dishes.slice(0,4),summary=aggregateAnalytics(exampleAnalytics(menu,'mizora',now,period.timeZone),menu,'mizora',period);
 const before=structuredClone(summary);
 const view={summary,period,source:'example',categories:[{id:'all',name:'All dishes'}],category:'all',sort:'views',selected:menu[0].id,feedback:[],value:null,tables:[],unavailable:false,legacy:false,escape:e,icon,money:n=>'$'+n,photo:d=>`<img src="${d.media.overview}" alt="">`};
 const html=renderAnalyticsView(view);assert.match(html,/data-analytics-source="example"/);assert.match(html,/Median item add rate/);assert.match(html,/qualified-view sessions/);assert.match(html,/different denominator/);assert.match(html,/not evidence of poor quality or low sales/);assert.ok(html.includes(String(summary.thresholds.views)));assert.deepEqual(summary,before);
 assert.match(html,/ai-marker-photo/);assert.ok(html.includes(menu[0].media.overview));assert.doesNotMatch(html,/ai-marker-dot|deterministic sample events|This browser/);
 const local=renderAnalyticsView({...view,source:'local',selected:null,summary:aggregateAnalytics([],menu,'mizora',period)});assert.match(local,/data-analytics-source="local"/);assert.match(local,/Not enough qualified activity/);assert.doesNotMatch(local,/class="ai-dish-marker /);
});

test('nutrition hint is a visible six-language action for the correct dish',()=>{
 for(const language of ['en','de','es','ru','fr','pt-BR']){
  const html=renderNutritionTrigger('mizora-03','≈ 350 kcal',language,icon('energy'),e);
  assert.match(html,/data-act="nutrition" data-id="mizora-03"/);assert.match(html,/<small>[^<]+<\/small>/);assert.ok(html.includes('≈ 350 kcal'));assert.ok(!html.includes('undefined'));
 }
 assert.match(renderNutritionTrigger('mizora-03','≈ 350 kcal','en',icon('energy'),e),/Tap to view nutrition/);
});
