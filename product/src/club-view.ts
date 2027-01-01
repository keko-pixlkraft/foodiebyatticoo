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

export function clubReport(period:PeriodKey,area:string){
  const groups=clubAreas.filter(a=>area==='all'||a.id===area).map(a=>{
    const units=a.tables.map(id=>{
      const bookings=clubBookings(period.start,period.days,Number(id),a.minimum);
      return {id,name:positionLabel(Number(id)),bookings,stats:totals(bookings)};
    });
    const bookings=units.flatMap(u=>u.bookings);
    return {...a,units,bookings,stats:totals(bookings)};
  });
  return {groups,summary:totals(groups.flatMap(g=>g.bookings))};
}

const eur=(n:number)=>'€'+Math.round(n).toLocaleString('en-GB');
export function beachPanel(period:PeriodKey,area:string,preview:boolean){
  if(!preview)return '<section class="panel cl-panel"><h2>Beach club</h2><p>Connect reservations and POS checks to see spend per occupied hour. Choose Preview to explore the example.</p></section>';
  const {groups,summary:s}=clubReport(period,area);
  const max=Math.max(1,...groups.map(g=>g.stats.rate??0));
  const rate=(v:number|null)=>v===null?'—':eur(v);
  return `<section class="cl-panel panel" aria-label="Beach club performance">
    <header><div><small>Marbella · Simulated bookings <b>POS preview</b></small>
      <h2>What does each occupied hour bring in?</h2>
      <p>Food and drinks per occupied lounger or cabana, in local time.</p></div>
      <label>Service area<select data-analytics-control="club-area">${[{id:'all',name:'All areas'},...clubAreas].map(a=>`<option value="${a.id}" ${area===a.id?'selected':''}>${a.name}</option>`).join('')}</select></label>
    </header>
    <dl>${[['Spend per hour',rate(s.rate),s.hours+' occupied hours'],['Food & drinks',eur(s.spend),s.bookings+' bookings'],['Above minimum',eur(s.above),'Across individual checks'],['Below minimum',s.below+' / '+s.bookings,'Bookings to review']].map(([label,v,hint])=>`<div><dt>${label}</dt><dd>${v}</dd><small>${hint}</small></div>`).join('')}</dl>
    <h3>Sunbeds & cabanas</h3><p>Open an area to compare individual positions. One cabana can seat several guests.</p>
    ${groups.map(g=>`<details ${area==='all'?'':'open'}><summary>
      <span>${g.name}<small>${eur(g.minimum)} minimum per booking</small></span>
      <span class="cl-meter"><i style="width:${100*(g.stats.rate??0)/max}%"></i></span>
      <strong>${rate(g.stats.rate)}<small>per hour</small></strong>
      <span>${eur(g.stats.above)}<small>above minimum</small></span>
      <span>${g.stats.below} of ${g.stats.bookings}<small>below minimum</small></span></summary>
      <div class="cl-scroll" tabindex="0"><table aria-label="${g.name}"><thead><tr><th>Position</th><th>Bookings</th><th>Hours</th><th>Spend</th><th>Per hour</th><th>Above min.</th><th>Below min.</th></tr></thead><tbody>
      ${g.units.map(({name,stats:r})=>`<tr><th>${name}</th><td>${r.bookings}</td><td>${r.hours}</td><td>${eur(r.spend)}</td><td>${rate(r.rate)}</td><td>${eur(r.above)}</td><td>${r.below}</td></tr>`).join('')}
      </tbody></table></div></details>`).join('')}
    <footer><strong>Before the next shift</strong><p>${s.below? 'Check the '+s.below+' bookings below minimum. Compare drink returns in Service before testing an earlier check-in.':'Review drink returns in Service before adjusting check-in times.'}</p>
    <small>Spend excludes minimum top-ups, rental fees and tips. Only spend above each booking’s minimum counts toward the extra ${eur(s.above)}. Actual figures require linked POS checks and occupancy times.</small></footer>
  </section>`;
}
