import test from 'node:test';
import assert from 'node:assert/strict';
import {menuOpportunities} from '../src/analytics.ts';
import {opportunitiesView} from '../src/opportunities-view.ts';
import {summarizeFilters} from '../src/filter-intelligence.ts';

const menu=(id,views=100,addSessions=12)=>({id,views,addSessions,category:'sushi',addRate:addSessions/views,live:true});
const dishes=[menu('a',60,18),menu('b',80,8),menu('c',120,24)];
const pair=(target,added)=>({target,source:'a',scope:'demo',current:true,seen:30,opened:10,added});
const run=(items=dishes,pairs=[],combinations=[],featured=[])=>menuOpportunities(items,new Set(featured),pairs,{combinations});
test('placement compares other eligible dishes in the same category',()=>{
  const item=run([...dishes,{...menu('d'),category:'pasta'},menu('e',29,28)]).feature;
  assert.equal(item.dish.id,'a');
  assert.equal(item.views,100);
  assert.ok(Math.abs(item.rate-.15)<1e-10);
  assert.equal(run(dishes,[],[],['a']).feature,undefined);
  for(const change of [{kind:'drink'},{live:false},{views:29},{category:'rice'},{views:91},{addRate:.19}]){
    assert.equal(run([{...dishes[0],...change},...dishes.slice(1)]).feature,undefined);
  }
});
test('pairing comparisons require live targets, same source and scope, and enough opens',()=>{
  const pairs=[pair('b',4),pair('c',5)];
  assert.equal(run(dishes,pairs).pairing.item.target,'b');
  for(const change of [{source:'b'},{scope:'restaurant'},{seen:29},{opened:9},{added:4},{target:'removed'},{current:false}]){
    assert.equal(run(dishes,[pairs[0],{...pairs[1],...change}]).pairing,undefined);
  }
});
test('one filter visit per combination, no user linkage, no double counting partial results',()=>{
  const search=(i)=>({event_type:'filters_applied',guest_session_id:String(i),metadata:{
    preferences:[],exclude:[],special:false,price:20,currency:'USD',category:'starters',
    spice:null,calorie:null,collection:null,food:0,drinks:0,foodAvailable:2,available:2
  }});
  const events=[1,2,3,4,4].map(search);
  assert.equal(run([],[],summarizeFilters(events).combinations).gap,undefined);
  const rows=summarizeFilters([...events,search(5)]).combinations;
  const drinks={...rows[0],empty:0,beverages:8,limited:8,visits:9};
  assert.equal(run([],[],[drinks,...rows]).gap.metric,'empty');
  assert.equal(run([],[],[drinks]).gap.metric,'beverages');
  assert.equal(run([],[],[{...drinks,visits:17}]).gap,undefined);
});
test('no recommendations for empty reports, safe copy for merchant-provided names',()=>{
  const ctx={escape:s=>s.replaceAll('<','&lt;'),icon:()=>'',photo:()=>'',name:()=>'<img>',category:()=>'<script>',days:7,minimumViews:30};
  assert.match(opportunitiesView(run([]),ctx),/No clear opportunities/);
  const html=opportunitiesView(run(),ctx);
  assert.doesNotMatch(html,/<script>|<img>/);
  assert.match(html,/&lt;img>/);
});
