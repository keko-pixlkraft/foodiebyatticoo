import type {Change, Counts, Result, comparisonDays} from './opportunity-impact.ts';
type Context={
  escape:(value:unknown)=>string; name:(id:string)=>string; photo:(id:string)=>string; icon:(name:string)=>string;
  preview:boolean; hosted?:boolean; hasExamples?:boolean; today:string; dates:typeof comparisonDays; error:boolean; recorded:number; index:number;
};
const types={feature:'Chef’s Pick',pair:'Pairing',coverage:'Filter results'};
const fmt=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:1});
const date=(day:string)=>new Date(day+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const ratio=(value:number,total:number)=>total?100*value/total:null;
const percent=(value:number|null)=>value===null?'—':fmt(value)+'%';
type Measure={title:string; value:(c:Counts)=>[number,number]; less?:boolean; minimum?:number};
const selections:Measure={title:'Saved after opening',value:c=>[c.saved,c.opened]};
const reach:Measure={title:'Visits that viewed the dish',value:c=>[c.opened,c.total]};
const interest:Measure={title:'Pairings opened when shown',value:c=>[c.openedPairs??0,c.seenPairs??0],minimum:30};
const problem={empty:'No results',limited:'Only one or two results',beverages:'Only drinks'};
function measures(c:Change):Measure[]{
  if(c.kind==='feature')return [reach,{...selections,title:'Saved after viewing'},interest];
  if(c.kind==='pair')return [
    {title:'Opened when shown',value:c=>[c.opened,c.total]},selections,
    {title:'Saved when shown',value:c=>[c.saved,c.total]}];
  return [{title:problem[c.issue],value:c=>[c.opened,c.total],less:true}];
}
export function ready(r:Result){
  const sufficient=(c:Counts)=>r.change.kind==='coverage'?c.total>=10:
    r.change.kind==='pair'?c.total>=30&&c.opened>=10:c.opened>=30;
  return !r.interrupted&&r.elapsed===7&&sufficient(r.before)&&sufficient(r.after);
}
function advice(r:Result){
  const {before:b,after:a,change:c}=r;
  if(c.stopped)return 'The feature changed before the week ended. No comparison is shown.';
  if(r.interrupted)return 'Another edit overlaps this comparison. Review a week with only one change.';
  if(r.elapsed<7)return 'Collecting full days. The comparison will be available after the seventh day if there are enough visits.';
  if(!ready(r))return 'Too little activity for a comparison. Try the change again during a busier week.';
  const opened=a.opened/a.total-b.opened/b.total;
  const saved=a.saved/a.opened-b.saved/b.opened;
  if(c.kind==='coverage')return opened<0?'Fewer visits ran into this problem. Keep the matching options available and check again next week.':
    'The problem was just as common or more frequent. Check availability and how dishes are labeled.';
  if(opened>0&&saved<0)return c.kind==='pair'?
    'More guests opened the pairing in proportion to how often it appeared, but fewer saved it after opening. Check the price and portion before changing it again.':
    'The dish reached a larger share of visits, but fewer viewers saved it. Review the description and price before extending the feature.';
  if(opened>0&&saved>=0)return c.kind==='feature'?
    'More visitors saw the dish, and the share who saved it held steady or rose. Try another week at the same price.':
    'The pairing was opened more often per appearance, and its save rate held or improved. Repeat during a similar service.';
  if(saved>0)return 'The save rate rose among those who opened it. Test a more visible position next.';
  return 'Neither rate improved. Try one other placement or recommendation and keep prices steady.';
}

export function impactView(history:Change[],r:Result|undefined,ctx:Context){
  const {escape:e,photo,name,preview,index}=ctx;
  const label=(c:Change)=>c.kind==='coverage'?c.label:name(c.id);
  const title=`<div><small>${preview?'Illustrative preview':'Recorded activity'} · Fixed 7-day comparison</small><h2>After the change</h2></div>`;
  const help=`<details><summary>How the comparison works</summary>
    <p>Each change has its own two weeks, independent of the menu brief above. Both include every weekday once. The day of the edit and today are excluded. Before and after use the venue’s local dates.</p>
    <p>A filter gap is tracked when a menu edit resolves an issue seen on at least 5 visits and half of searches with the same filters. Special offers are excluded.</p>
    <p>Each week needs 30 visits that viewed a featured dish, 30 appearances and 10 opens for a pairing, or 10 visits with the same filters. Pairing interest on a dish combines its recommendations and needs 30 appearances each week.</p>
    <p>Only visits that opened the menu in the week count toward dish reach. A visit can see several pairings. Changes in traffic, availability or price can affect the result. Saves do not confirm orders or sales.</p></details>`;
  const switchExamples=ctx.hasExamples&&!preview?'<button class="op-link" data-act="op-examples">View MIZORA examples</button>':'';
  const notice=ctx.error?'<p role="status">Local history is unavailable. Check storage in this browser.</p>':'';
  if(!r)return `<section class="panel op-review impact" tabindex="-1"><header>${title}</header>
    <div class="im-empty">${notice||'<p>Publish a visible Chef’s Pick, replace one pairing in its slot or fix a recurring filter gap. Drafts are excluded.</p>'}${switchExamples}</div>${help}</section>`;
  const {change:c,before,after,elapsed}=r;
  const dates=ctx.dates(c.day,ctx.today);
  const scheduled=c.day>ctx.today;
  const compare=ready(r);
  const rows=measures(c).map(m=>{
    const [n,d]=m.value(before),[v,t]=m.value(after);
    const x=ratio(n,d),y=ratio(v,t);
    const diff=compare&&x!==null&&y!==null&&Math.min(d,t)>=(m.minimum??0)?Math.round((y-x)*10)/10:null;
    const bar=(value:number|null,num:number,den:number)=>`<div class="im-cell"><b>${percent(value)}</b>
      <span>${fmt(num)} of ${fmt(den)}</span><i aria-hidden="true" style="--pct:${value??0}%"></i></div>`;
    return `<div class="im-row"><strong>${m.title}</strong>${bar(x,n,d)}${bar(y,v,t)}
      <span class="im-diff ${diff?(m.less?diff<0:diff>0)?'good':'down':''}">${diff===null?'—':diff===0?'No change':(diff>0?'+':'')+fmt(diff)+' pts'}</span></div>`;
  }).join('');
  const story=c.kind==='feature'?'Featured as Chef’s Pick':c.kind==='pair'?name(c.from)+' → '+name(c.to):'Menu updated for these filters';
  const selector=preview?`<div class="im-options">${history.map((item,i)=>`<button data-act="op-impact" data-value="${i}" aria-pressed="${i===index}">${types[item.kind]}</button>`).join('')}</div>`:
    `<select id="impact-history" aria-label="Menu change">${history.map((item,i)=>`<option value="${i}" ${i===index?'selected':''}>${date(item.day)} · ${types[item.kind]} · ${e(label(item))}</option>`).join('')}</select>`;
  return `<section class="panel op-review impact" tabindex="-1" aria-label="Results of menu changes">
    <header>${title}${selector}</header>
    <div class="im-body" aria-live="polite">
      <aside><div class="im-subject">${c.kind==='coverage'?ctx.icon('search'):photo(c.id)}
        <div><small>${date(c.day)} · ${compare?'Week complete':scheduled?'Scheduled':c.stopped?'Interrupted':r.interrupted?'Overlapping changes':elapsed<7?elapsed+' of 7 days':'Limited activity'}</small>
        <h3>${e(label(c))}</h3></div></div><strong>${e(story)}</strong><p>${scheduled?'The comparison starts on the first scheduled service date.':advice(r)}</p></aside>
      <div class="im-data">
        <div class="im-row im-labels"><span>${types[c.kind]}</span><span>Before<br>${date(dates.start)} – ${date(dates.end)}</span>
        <span>After<br>${date(dates.next)} – ${date(dates.finish)}</span><span>Change</span></div>
        ${rows}
        ${c.kind==='coverage'?`<p>${before.opened} of ${before.total} visits before the edit and ${after.opened} of ${after.total} afterward encountered this issue with the same filters. Lower is better.</p>`:''}
        <p>${elapsed<7?'After includes completed days only. ':''}${compare?'Changes are in percentage points. ':''}${preview?'Illustrative weeks, separate from recorded visits.':ctx.hosted?'Recorded visits at this venue. Changes from the last 30 days are shown.':'Activity in this browser only.'}</p>
        ${notice}${switchExamples}${preview&&(ctx.hosted||ctx.recorded)?`<button class="op-link" data-act="op-recorded">View recorded changes (${ctx.recorded})</button>`:''}
      </div>
    </div>${help}</section>`;
}
