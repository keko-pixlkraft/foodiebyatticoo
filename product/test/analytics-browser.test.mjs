import {test} from 'node:test';
import assert from 'node:assert/strict';
import {QualifiedImpressions} from '../src/analytics-browser.ts';

test('visibility requires 50% continuously for one second, cancelling scroll-outs, overlays and tab hiding',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const previous={document:globalThis.document,observer:globalThis.IntersectionObserver};
 const image={complete:true,naturalWidth:100};
 const element={dataset:{impressionDish:'dish-1'},isConnected:true,querySelector:()=>image};
 const root={querySelector:()=>null,querySelectorAll:()=>[element]};
 const records=[];let callback,enabled=true;
 globalThis.document={hidden:false};
 globalThis.IntersectionObserver=class {constructor(cb,options){callback=cb;assert.deepEqual(options.threshold,[0,.5,1]);}observe(){}unobserve(){}disconnect(){}};
 const tracker=new QualifiedImpressions((...args)=>records.push(args));
 const show=ratio=>callback([{target:element,intersectionRatio:ratio}]);
 try{
  tracker.observe(root,'overview','session-1',()=>enabled);
  show(.49);t.mock.timers.tick(1500);assert.equal(records.length,0);
  show(.5);t.mock.timers.tick(600);show(.49);t.mock.timers.tick(1000);assert.equal(records.length,0);
  show(.5);t.mock.timers.tick(999);assert.equal(records.length,0);
  t.mock.timers.tick(1);assert.deepEqual(records,[['dish-1','overview']]);
  tracker.observe(root,'explore','session-1',()=>enabled);show(1);t.mock.timers.tick(1000);assert.equal(records.length,1,'same session and dish deduplicate across modes');
  tracker.observe(root,'explore','session-2',()=>enabled);show(1);enabled=false;t.mock.timers.tick(1000);assert.equal(records.length,1,'overlay cancels');
  enabled=true;show(1);document.hidden=true;t.mock.timers.tick(1000);assert.equal(records.length,1,'background tab excluded');
  document.hidden=false;show(1);tracker.stop();t.mock.timers.tick(1000);assert.equal(records.length,1,'unmounted view cancels');
  tracker.observe(root,'explore','session-2',()=>enabled);show(1);t.mock.timers.tick(1000);assert.equal(records.length,2,'new session qualifies');
 }finally{tracker.stop();globalThis.document=previous.document;globalThis.IntersectionObserver=previous.observer;}
});

test('unloaded or broken photography does not qualify as a dish view',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const previous={document:globalThis.document,observer:globalThis.IntersectionObserver};
 let callback,loaded;const records=[];
 const image={complete:false,naturalWidth:0,addEventListener:(type,cb)=>loaded=cb,removeEventListener:()=>{}};
 const element={dataset:{impressionDish:'dish'},isConnected:true,querySelector:()=>image};
 const root={querySelector:()=>null,querySelectorAll:()=>[element]};
 globalThis.document={hidden:false};
 globalThis.IntersectionObserver=class {constructor(cb){callback=cb;}observe(){}unobserve(){}disconnect(){}};
 const tracker=new QualifiedImpressions((...args)=>records.push(args));
 try{
  tracker.observe(root,'overview','s',()=>true);callback([{target:element,intersectionRatio:1}]);t.mock.timers.tick(2000);assert.equal(records.length,0);
  image.complete=true;image.naturalWidth=200;loaded();callback([{target:element,intersectionRatio:1}]);t.mock.timers.tick(1000);assert.equal(records.length,1);
 }finally{tracker.stop();globalThis.document=previous.document;globalThis.IntersectionObserver=previous.observer;}
});
