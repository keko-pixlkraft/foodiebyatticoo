import type {Period} from './analytics.ts';

export const clubAreas=[
  {id:'pool',name:'Pool loungers',unit:'Pool',tables:['1','2','3','4'],minimum:85},
  {id:'beach',name:'Beach loungers',unit:'Beach',tables:['5','6','7','8'],minimum:60},
  {id:'vip',name:'VIP cabanas',unit:'Cabana',tables:['9','10','11','12'],minimum:360}
];

export function positionLabel(number:number){
  const area=clubAreas.find(a=>a.tables.includes(String(number)));
  return area?area.unit+' '+String(area.tables.indexOf(String(number))+1).padStart(2,'0'):'Table '+number;
}

type PeriodKey=Pick<Period,'start'|'days'>;
type Booking={hours:number;spend:number;minimum:number};

// One reservation per position per local date. Seed dates independently so
// changing the reporting window never rewrites an earlier day's checks.
export function clubBookings(start:string,days:number,number:number,minimum:number){
  const rows:Booking[]=[];
  for(let i=0;i<days;i++){
    let state=(Date.parse(start)/86400000+i)*2791+number*7919;
    const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    if(rand()>.74+(number%4)*.045)continue;
    const hours=2+Math.floor(rand()*11)/2;
    const spend=Math.round(minimum*(.31+hours*.12+rand()*.83));
    rows.push({hours,minimum,spend});
  }
  return rows;
}

export function totals(rows:Booking[]){
  let hours=0,spend=0,minimum=0,above=0,below=0;
  for(const row of rows){
    hours+=row.hours;
    spend+=row.spend;
    minimum+=row.minimum;
    above+=Math.max(0,row.spend-row.minimum);
    if(row.spend<row.minimum)below++;
  }
  return {hours,spend,minimum,above,below,bookings:rows.length,rate:hours?spend/hours:null};
}

export function performance(rows:Booking[],availableDays:number){
  const stats=totals(rows);
  return {...stats,availableDays,
    perDay:availableDays?stats.spend/availableDays:null,
    occupancy:availableDays?stats.bookings/availableDays:null,
    perBooking:stats.bookings?stats.spend/stats.bookings:null};
}

// One 60-day snapshot serves all three windows and their preceding periods.
// Rows run oldest to newest, columns follow QR position numbers 1–12.
export type SunbedPreview={end:string;days:([number,number]|null)[][]};
export function sunbedPreview(end:string):SunbedPreview{
  const days=Array.from({length:60},(_,i)=>{
    const date=new Date(Date.parse(end)-(59-i)*86400000).toISOString().slice(0,10);
    return clubAreas.flatMap(a=>a.tables.map(id=>{
      const [row]=clubBookings(date,1,Number(id),a.minimum);
      return row?[row.hours,row.spend] as [number,number]:null;
    }));
  });
  return {end,days};
}

export function clubReport(period:PeriodKey,area:string,fixture?:SunbedPreview){
  const previousStart=new Date(Date.parse(period.start)-period.days*86400000).toISOString().slice(0,10);
  const bookingsFor=(id:string,minimum:number,prior=false):Booking[]=>{
    if(!fixture)return clubBookings(prior?previousStart:period.start,period.days,Number(id),minimum);
    const end=fixture.days.length-(prior?period.days:0);
    return fixture.days.slice(end-period.days,end).flatMap(day=>{
      const record=day[Number(id)-1];
      return record?[{hours:record[0],spend:record[1],minimum}]:[];
    });
  };
  const groups=clubAreas.filter(a=>area==='all'||a.id===area).map(a=>{
    const units=a.tables.map(id=>{
      const bookings=bookingsFor(id,a.minimum);
      return {id,name:positionLabel(Number(id)),bookings,stats:performance(bookings,period.days)};
    });
    const bookings=units.flatMap(u=>u.bookings);
    const previous=a.tables.flatMap(id=>bookingsFor(id,a.minimum,true));
    const capacity=units.length*period.days;
    return {...a,units,bookings,stats:performance(bookings,capacity),previous:performance(previous,capacity)};
  });
  return {groups,summary:totals(groups.flatMap(g=>g.bookings))};
}

type Area=ReturnType<typeof clubReport>['groups'][number];
const eur=(n:number)=>'€'+Math.round(n).toLocaleString('en-GB');
const rate=(v:number|null)=>v===null?'—':eur(v);
const percent=(v:number|null)=>v===null?'—':Math.round(v*100)+'%';
const daily=(v:number|null)=>v===null?'—':'€'+v.toFixed(2);
const unit=(g:Area)=>g.id==='vip'?'cabana':'sunbed';

function illustration(id:string){
  const drawing=id==='pool'
    ?'M20 50V26a7 7 0 0 1 14 0M43 50V26a7 7 0 0 1 14 0M20 32h23M20 41h23M3 52q6 -4 12 0t12 0t12 0t12 0t12 0t12 0M9 58q6 -4 12 0t12 0t12 0t12 0t12 0'
    :id==='beach'
    ?'M7 25Q21 3 45 12T67 44ZM25 31Q31 14 45 12Q51 23 48 38M45 12l1 -4M37 35l-7 20M6 57Q31 51 71 59M46 51l17 -2 9 -9'
    :'M6 25L40 7L74 25ZM11 25v32h58V25M13 26l8 17 -8 13M67 26l-8 17 8 13M23 56v-9h34v9M24 47v-5h12v5M44 47v-5h12v5M40 7L26 25M40 7l14 18';
  return `<svg aria-hidden="true" viewBox="0 0 80 66" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="57" cy="21" r="15" fill="#edb85d" opacity=".48" stroke="none"/><path d="${drawing}"/></svg>`;
}

function areaCard(g:Area){
  const {stats:s,previous:p}=g;
  const delta=p.spend?100*(s.spend-p.spend)/p.spend:null;
  const change=delta===null?'No prior revenue':Math.abs(delta)<.05?'Unchanged':(delta>0?'+':'−')+Math.abs(delta).toFixed(1)+'%';
  return `<article class="cl-area cl-${g.id}">
    <div class="cl-figure">${illustration(g.id)}
      <h3>${g.name}</h3>
      <strong>${daily(s.perDay)}</strong>
      <small>per available ${unit(g)} per day</small>
      <span class="cl-trend" data-down="${(delta??0)<-.05}">${change}</span> <small>vs ${daily(p.perDay)} previously</small>
    </div>
    <div class="cl-breakdown">
      <div><span>Booked days</span><strong>${s.bookings} / ${s.availableDays} · ${percent(s.occupancy)}</strong></div>
      <div class="cl-meter" aria-hidden="true"><i style="width:${100*(s.occupancy??0)}%"></i></div>
      <div><span>Per booking</span><strong>${rate(s.perBooking)}</strong></div>
      <div><span>Food &amp; drinks</span><strong>${eur(s.spend)}</strong></div>
    </div></article>`;
}

// Compare an area only with itself. A cabana may serve a whole group.
function nextShift(groups:Area[]){
  const loss=(g:Area)=>g.previous.spend-g.stats.spend;
  const declines=groups.filter(g=>loss(g)>0);
  const g=declines.length?declines.reduce((a,b)=>loss(a)>=loss(b)?a:b)
    :groups.reduce((a,b)=>a.stats.below>=b.stats.below?a:b);
  const {stats:s,previous:p}=g;
  const name=g.id==='vip'?'VIP cabanas':g.id==='beach'?'Beach':'Pool';
  if(s.spend<p.spend){
    const lowerSpend=s.perBooking!==null&&p.perBooking!==null&&s.perBooking<p.perBooking;
    if(s.bookings<p.bookings){
      return `${name} bookings dropped from ${p.bookings} to ${s.bookings}.${lowerSpend?' Spend per booking also fell.':''} Check availability and cancellations before changing the menu.`;
    }
    return `${name} spend per booking fell from ${daily(p.perBooking)} to ${daily(s.perBooking)}. Check the timing of second rounds in Service before changing prices.`;
  }
  if(!s.bookings)return 'Check availability and booking records before comparing revenue.';
  return s.below?`${name} had ${s.below} of ${s.bookings} bookings below the ${eur(g.minimum)} minimum. Review those checks before adjusting the minimum.`:'All bookings in this area met the minimum. Review second rounds in Service.';
}

export function beachPanel(period:PeriodKey,area:string,preview:boolean,fixture?:SunbedPreview|null){
  if(!preview)return '<section class="panel cl-panel"><h2>Revenue per sunbed</h2><p>Connect reservations and POS checks to see revenue. Choose Preview to explore the example.</p></section>';
  if(fixture===null||(fixture&&(!Array.isArray(fixture.days)||fixture.days.length!==60||
    !fixture.days.every(day=>Array.isArray(day)&&day.length===12&&day.every(row=>row===null||
      (Array.isArray(row)&&row.length===2&&Number.isFinite(row[0])&&row[0]>0&&row[0]<=24&&Number.isFinite(row[1])&&row[1]>=0))))))
    return '<section class="panel cl-panel"><h2>Revenue per sunbed</h2><p role="status">POS preview unavailable. Reload to try again.</p></section>';
  const {groups,summary:s}=clubReport(period,area,fixture);
  if(!groups.length)return beachPanel(period,'all',preview,fixture);
  const max=Math.max(1,...groups.map(g=>g.stats.rate??0));
  return `<section class="cl-panel panel" aria-label="Beach club performance">
    <header><div><small>Marbella · Beach club <b>POS preview</b></small>
      <h2>Revenue per ${area==='vip'?'cabana':'sunbed'}</h2>
      <p>Food and drink sales across all available days, including unbooked days. Compared with the previous ${period.days} days.</p></div>
      <label>Service area<select data-analytics-control="club-area">${[{id:'all',name:'All areas'},...clubAreas].map(a=>`<option value="${a.id}" ${area===a.id?'selected':''}>${a.name}</option>`).join('')}</select></label>
    </header>
    <div class="cl-areas${groups.length===1?' cl-single':''}">${groups.map(areaCard).join('')}</div>
    <p class="cl-note">Simulated bookings and POS checks. Each cabana counts as one unit, regardless of group size.</p>
    <div class="cl-advice"><strong>Before the next shift</strong><p>${nextShift(groups)}</p></div>
    <h3>Sunbeds &amp; cabanas</h3><p>Open an area to compare individual positions. Hourly rates count occupied hours only.</p>
    ${groups.map(g=>`<details ${area==='all'?'':'open'}><summary>
      <span>${g.name}<small>${eur(g.minimum)} minimum per booking</small></span>
      <span class="cl-meter"><i style="width:${100*(g.stats.rate??0)/max}%"></i></span>
      <strong>${rate(g.stats.rate)}<small>per hour</small></strong>
      <span>${eur(g.stats.above)}<small>above minimum</small></span>
      <span>${g.stats.below} of ${g.stats.bookings}<small>below minimum</small></span></summary>
      <div class="cl-scroll" tabindex="0"><table aria-label="${g.name}"><thead><tr><th>Position</th><th>Per day</th><th>Booked days</th><th>Hours</th><th>Spend</th><th>Per hour</th><th>Above min.</th><th>Below min.</th></tr></thead><tbody>
      ${g.units.map(({name,stats:r})=>`<tr><th scope="row">${name}</th><td>${daily(r.perDay)}</td><td>${r.bookings} / ${r.availableDays}</td><td>${r.hours}</td><td>${eur(r.spend)}</td><td>${rate(r.rate)}</td><td>${eur(r.above)}</td><td>${r.below}</td></tr>`).join('')}
      </tbody></table></div></details>`).join('')}
    <dl>${[['Food & drinks',eur(s.spend),s.bookings+' bookings'],['Spend per hour',rate(s.rate),s.hours+' occupied hours'],['Above minimum',eur(s.above),'Across individual checks'],['Below minimum',s.below+' / '+s.bookings,'Bookings to review']].map(([label,v,hint])=>`<div><dt>${label}</dt><dd>${v}</dd><small>${hint}</small></div>`).join('')}</dl>
    <footer><small>Daily revenue = food and drink sales ÷ (${groups[0].units.length} units per area × ${period.days} days). Each unit can be booked once a day. Minimum top-ups, rental fees and tips are excluded. Live reporting requires linked POS checks and availability records.</small></footer>
  </section>`;
}
