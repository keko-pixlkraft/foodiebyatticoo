// Original owner illustrations on a 32-unit grid. Paint servers live once in the
// owner shell, including when both desktop and mobile navigations are mounted.
const finishes = {
  ivory: ['#fffcf0','#f9e5be','#d5a276'],
  gold: ['#fff0af','#ecb958','#bb652d'],
  copper: ['#ffcd91','#de8852','#a64729'],
  salmon: ['#ffb886','#ee7650','#c4422c'],
  wine: ['#dc7962','#ae4141','#762637'],
  olive: ['#d3dd83','#93ae56','#536d38'],
  jade: ['#afdbb1','#62ad85','#277263'],
  slate: ['#9dc8c2','#628987','#36555a'],
  ink: ['#936449','#70442e','#442418'],
} as const;
type Finish=keyof typeof finishes;
const edge='#532c1d';
const light='#fff9dc';
const fill=(tone:Finish)=>'url(#oc-'+tone+')';
const path=(tone:Finish,d:string)=>`<path fill="${fill(tone)}" d="${d}"/>`;
const line=(d:string,color=edge,width=1.5)=>`<path fill="none" stroke="${color}" stroke-width="${width}" d="${d}"/>`;
const shape=(d:string,color=light)=>`<path stroke="none" fill="${color}" d="${d}"/>`;
const oval=(tone:Finish,x:number,y:number,rx:number,ry=rx)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill(tone)}"/>`;
const box=(tone:Finish,x:number,y:number,w:number,h:number,r:number)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill(tone)}"/>`;
const dot=(x:number,y:number,r:number,color=edge)=>`<circle cx="${x}" cy="${y}" r="${r}" stroke="none" fill="${color}"/>`;
const glint=(x:number,y:number,size:number)=>`<g transform="translate(${x} ${y}) scale(${size/10})" stroke-width="1.25">${path('gold','M0-5Q.7-.7 5 0Q.7.7 0 5Q-.7.7-5 0Q-.7-.7 0-5Z')}</g>`;
const tick=line('m9.5 16 4.3 4.2L23 10.8',light,3);
const plate=oval('ivory',16,22,14,5.6)+oval('copper',16,21.5,10,3.2);
const cloche=path('gold','M5 21a11 11 0 0 1 22 0Z')+line('M8.5 17.5Q10 13.8 14 13',light,1.8)+
  path('ivory','M2 21h28l-3.5 4H5.5Z')+line('M10 28h12M16 10V7')+box('gold',13,4,6,3,1.5);
const pencil=path('gold','M6 20 21 5l6 6-15 15-8 2Z')+path('ivory','m6 20 6 6-8 2Z')+
  path('salmon','m21 5 2-2q2-2 4 0l2 2q2 2 0 4l-2 2Z')+line('m18.5 7.5 6 6M6 24l2 2')+line('M10 19 18 11',light);
const star=path('gold','m16 2.5 4.3 8.7 9.5 1.4-7 6.7 1.6 9.4-8.4-4.4-8.4 4.4 1.6-9.4-7-6.7 9.5-1.4Z')+
  shape('M16 6v10l-9-2.7 5.9-.8Z')+shape('m16 16 10-2.2-5.3 5.1 1.6 6.5Z','#b55d32');
const camera=path('copper','M3 11q0-3 3-3h4l2-4h8l2 4h4q3 0 3 3v13q0 3-3 3H6q-3 0-3-3Z')+
  path('ivory','M3 13v-2q0-3 3-3h4l2-4h8l2 4h4q3 0 3 3v2Z')+oval('ivory',16,17,7.8)+oval('slate',16,17,5.1)+dot(14.5,15,1.5,light)+dot(25.5,10.6,1.25);
const layers=path('copper','m2 20 14-7 14 7-14 8Z')+path('gold','m2 15 14-7 14 7-14 8Z')+
  path('ivory','m2 10 14-7 14 7-14 8Z')+line('m10.5 10 5.5-3 5.5 3','#ad6638');
const book=path('copper','M3 6q7-3 13 1 6-4 13-1v21q-7-2-13 1-6-3-13-1Z')+
  path('ivory','M3 5q7-3 13 1 6-4 13-1v19q-7-2-13 1-6-3-13-1Z')+line('M16 6v19M6.5 10q3-1 6 0M6.5 14q3-1 6 0M6.5 18h4')+
  path('salmon','M20 5V15l3-2.5 3 2.5V4Z');
const art:Record<string,string>={
  venue:box('ivory',4,10,24,18,2)+box('slate',8,17,7,7,1)+box('copper',19,17,6,11,1)+
    path('ivory','M6 4h20l4 7q0 6-7 2-3 4-7 0-4 4-7 0-7 4-7-2Z')+
    path('copper','M6 4h5l-2 9q-7 4-7-2ZM15 4h5l1 9q-2 3-6 0ZM24 4h2l4 7q0 5-5 3Z')+
    line('M3 28h26M8 5h16',edge,1.3)+dot(21,23,1,light),
  dusk:oval('gold',16,15,8.5)+path('copper','M3 18h26l-3 5H6Z')+
    line('M2 18h28M7 25h18m-14 4h10M2 13h2m1-8 2 2m9-6v2m11 2-2 2m3 6h2','#ffdda3',1.8),
  menuBook:book+`<g transform="translate(12 11) scale(.67)" stroke-width="2">${pencil}</g>`,
  offers:path('copper','M2 9 25 3l2 6q-4 3 1 5l1 5-23 6Z')+
   path('ivory','M3 10h26v6a3 3 0 0 0 0 6v6H3v-6a3 3 0 0 0 0-6Z')+
   line('M21 11v2m0 4v3m0 4v3')+line('m9 23 8-8','#9e4724',2.2)+dot(10.4,15.7,1.9)+dot(16.1,22.4,1.9)+glint(26,6,10),
  camera,
  beach:oval('gold',24,8,5)+line('M16 4 10 26',edge,2.4)+
    path('ivory','M2 12Q8 1 17 5 27 8 28 20Z')+path('salmon','M8 14Q13 5 17 5 21 9 21 18L15 16Q17 10 17 5 13 10 13 15Z')+
    line('M2 12 28 20')+path('gold','M3 28Q10 19 25 28Z')+
    line('M17 25q3-3 6 0t6 0M19 29q3-3 6 0t5 0','#287c79',1.8),
  calendar:box('ivory',3,6,26,23,4)+path('copper','M3 13V9q0-3 4-3h18q4 0 4 3v4Z')+
   box('gold',8,2,3.5,8,1.7)+box('gold',20.5,2,3.5,8,1.7)+
   dot(9,18,1.6)+dot(15,18,1.6)+dot(9,24,1.6)+glint(22,21,13),
  qr:box('ivory',3.5,3.5,25,25,4)+line('M2 8V3q0-1 2-1h4m16 0h5q1 0 1 2v4M2 24v4q0 2 2 2h4m16 0h4q2 0 2-2v-4','#dfa151',2)+
   shape('M7 7h7v7H7ZM18 7h7v7h-7ZM7 18h7v7H7ZM17 17h4v4h-4Zm6 0h2v5h-2Zm-4 6h6v2h-6Z',edge)+shape('M9 9h3v3H9Zm11 0h3v3h-3ZM9 20h3v3H9Z'),
  chart:box('ivory',3,18,6,10,1.3)+box('gold',13,13,6,15,1.3)+box('copper',23,9,6,19,1.3)+
   line('m3 13 9-7 6 2 9-6m-5 0h5v4','#ffe0a2',2.1)+line('M5 21v4m10-9v9m10-13v13',light,1.15),
  settings:path('gold','M13 2h6l1 3 3 1 3-1 3 5-2 3 1 2 2 1-1 6-3 1-2 2v3l-5 2-2-2h-3l-2 2-5-3v-3l-2-2H3l-1-6 3-2 .5-2L4 9l4-4 3 1 2-1Z')+
   oval('ivory',16,16,8.5)+oval('ink',16,16,5.1)+line('M11 13q2-4 7-3',light),
  dish:cloche,
  published:path('jade','M16 2 20 4l5 .6 2 4.5 3 4-.9 5 .3 4-4 2.5-2.5 4H18L14 30l-4-2.3-4-.7-1.5-4L2 19l1-4-1-5 4-3 2.5-3H13Z')+
   oval('jade',16,16,10.7)+line('M8.4 12Q11 6 18 7','#d7f0bc')+tick,
  drafts:box('ivory',4,3,19,26,3)+line('M8 9h11M8 14h8M8 19h4','#a86441')+
   `<g transform="translate(9 7) scale(.74)" stroke-width="2">${pencil}</g>`,
  layers,pencil,star,
  check:oval('jade',16,16,13)+tick,
  production:box('slate',3,12,26,17,2)+path('ivory','m2 8 25-6 1 5-25 6Z')+
    line('M7 8v3m6-5v4m6-5v3m6-4v3',edge,2.4)+path('gold','M13 16v9l8-4.5Z'),
  pause:oval('gold',16,16,13)+line('M12 11v10m8-10v10',edge,3),
  table:path('ink','M7 14h4L9 28H6Zm14 0h4l1 14h-3Z')+oval('ivory',16,11,14,5)+
   path('copper','M2 11q14 10 28 0v7q-14 9-28 0Z')+line('M5 16q9 5 20 1',light,1.3),
  receipt:path('ivory','M6 3h20v26l-5-3-5 3-5-3-5 3Z')+line('M10 9h12m-12 5h5m5 0h2M10 20h12'),
  chef:path('ivory','M8 19a7 7 0 1 1 1-14 8 8 0 0 1 14 0 7 7 0 1 1 1 14v9H8Z')+
   path('gold','M8 23h16v5H8Z')+line('m11 14 2 9m8-9-2 9M9 5q-2 2-1 5M23 5q2 2 1 5'),
  book,
  // Dining categories. IDs follow the menu records even where the guest title has changed.
  all:oval('ivory',16,16,10.6)+oval('gold',16,16,7.6)+oval('ivory',16,16,5.6)+
    line('M3.3 13v15M1.5 4v7q0 3 3.6 0V4m23 24V4q-5 5-2 14h2','var(--oc-detail, #532c1d)',1.9),
  starters:plate+path('ivory','m5 17 10-5 11 5v5l-10 4-11-4Z')+path('copper','m5 17 10-5 11 5-10 4Z')+
    oval('salmon',15.5,15,7,3.8)+line('M16 15 21 3',edge,2)+oval('olive',18,9,4.6,3.4)+dot(19,8,1,light),
  tapas:oval('ivory',16,22,14,6)+oval('wine',10,20,5,4)+oval('olive',22,21,5,4)+
    path('gold','M4 13h21q0 7-10 7T4 13Z')+oval('ivory',14.5,13,10.5,4)+oval('salmon',14.5,13,7,2.4)+
    line('M17 12 27 3',edge,2)+dot(11,12,1.5,'#527437'),
  sushi:path('ink','M3 9h15v14C18 30 3 30 3 23Z')+oval('ivory',10.5,9,7.5,5.7)+oval('salmon',10.5,9,4,3)+
    line('M6 17v6','#c99d59')+path('ivory','M12 19h17v5q-1 6-14 4l-3-3Z')+
    path('salmon','M10 23q-1-11 12-10 8 0 8 7l-6-1q-9-1-14 4Z')+line('m15 15 4 3m2-4 3 4',light,1.5),
  raw:path('ivory','M3 14Q6 6 16 6t13 8Q28 27 16 28T3 14Z')+path('slate','M3 14Q5 24 16 24t13-10q0 14-13 14T3 14Z')+
    path('gold','M7 15c2-9 13-7 12-3 10-1 7 11-2 8q-8 3-10-5Z')+
    line('M11 15q1-3 5-2',light,2)+path('olive','m17 6 12 8Q34 0 17 6Z')+line('m24 7-1 2',light),
  salads:path('olive','M4 18q-5-8 3-9 4-9 11-3 12-4 10 12Z')+
    path('jade','M14 18Q14 5 30 6q-2 11-16 12Z')+line('m17 16 8-7',light)+oval('salmon',10,14,4)+
    path('ivory','M2 16h28Q28 28 16 28T2 16Z')+line('M5 20h22','#b97338',2),
  signatures:path('ivory','M2 18h28Q26 28 16 28T2 18Z')+
    path('gold','M5 18q0-9 11-9t11 9Z')+line('M9 17q1-5 6-5t7 5M14 17q1-4 4 0M4 21h24')+
    path('olive','M14 11Q12 2 4 5q1 7 10 6Z')+line('m18 10 10-8m-7 9 8-6',edge,1.9),
  water:path('slate','M8 16 2 9v14Z')+path('slate','M7 16Q17 0 30 16 17 32 7 16Z')+
    path('ivory','M22 9q-5 7 0 14 5-2 8-7-3-5-8-7Z')+line('M8 16q6 4 12 3',light)+
    path('gold','m14 11 1-6 6 3M12 16l5-3v6Z')+dot(25,15,1.6),
  earth:path('ivory','M4 14Q8 2 19 4q12 2 11 14-3 12-15 10Q-2 25 4 14Z')+
    path('wine','M6 15Q10 3 21 7q8 3 6 10-6 10-16 7-8-2-5-9Z')+
    line('m8 16 9-8m-5 12 11-10m-5 12 7-7','#ffbd7b',1.8)+oval('ivory',22,12,3,2.7),
  vegetables:path('copper','M3 28Q6 11 14 9q4-1 8 4 3 7-19 15Z')+
    line('m11 14 3 3m-7 3 2 2m4 0 2 1')+
    path('olive','M18 10Q13 1 21 2l1 5q4-6 7-3l-4 6q7-2 5 4-3 4-10-1Z'),
  desserts:path('gold','M3 15 18 5q7 1 11 8v14H3Z')+
    path('ivory','M3 15 18 5q7 1 11 8V15Z')+path('wine','M3 19h26v4H3Z')+
    oval('salmon',18,8,4)+line('M18 7q1-5 6-5')+dot(17,7,1,light),
  cocktails:path('ivory','M3 7h26L16 21Z')+path('salmon','M7 11h18l-9 10Z')+
    line('M16 21v7m-6 1h12M13 16 24 2','var(--oc-detail, #532c1d)',1.9)+oval('olive',21.5,6,4)+dot(22,5,1.4,light),
  wine:path('ivory','M9 3h14l2 9q1 8-9 9-10-1-9-9Z')+
    path('wine','M7 12q4-3 9 0t9 0q1 8-9 9-10-1-9-9Z')+
    line('M16 21v7m-6 1h12','var(--oc-detail, #532c1d)',1.9)+line('m12 6-1 6q-.6 3 2 5',light,1.9),
  spirits:box('gold',5,4,10,5,1)+path('ivory','M7 9h6v4q5 1 5 5v10H2V18q0-4 5-5Z')+
    box('copper',2,18,16,7,1)+path('ivory','M15 15h15l-2 14H17Z')+
    path('gold','M16 20h13l-1 6H17Z')+line('m19 17 3 5 3-4',light,2),
  beer:path('gold','M22 12h4q4 0 4 4v3q0 5-8 5v-4q4 0 4-3t-4-1Z')+
    box('gold',4,8,19,21,3)+line('M9 15v9m5-9v9m5-9v9',light,1.8)+
    path('ivory','M4 12q-4-1-1-6 2-3 6-1 5-6 9-1 9-1 6 7-1 3-5 1l-1 4q-2 3-4 0v-4q-6-2-10 0Z'),
  'soft-drinks':path('ivory','M5 9h19l-2 20H8Z')+path('gold','M6 14h17l-1 12H8Z')+
    line('m13 19 5-16h9','var(--oc-detail, #532c1d)',2)+oval('copper',23,12,6)+line('M23 7v10m-4-5h8',light)+dot(11,22,1.5,light),
  'house-drinks':path('ivory','M7 5h18l-2 24H9Z')+path('jade','M8 13q6 3 16 0l-1 13H9Z')+
    path('olive','M16 11Q7 11 4 2q10 0 12 9ZM16 11q0-10 10-9-1 8-10 9Z')+
    oval('olive',18,19,4.5)+line('m16 18 3 2m-7-5v7',light,1.6),
  // Workspace tools and reporting.
  image:box('ivory',3,5,26,22,3)+oval('gold',10,12,3.3)+path('jade','m4 23 7-6 4 3 6-8 7 11Z'),
  video:path('gold','m21 13 8-5v16l-8-5Z')+box('copper',2,6,20,20,4)+path('ivory','m10 11 7 5-7 5Z'),
  sun:oval('gold',16,16,8)+line('M16 2v3m0 22v3M2 16h3m22 0h3M6 6l2 2m16 16 2 2M6 26l2-2M24 8l2-2',edge,2)+line('M11 16q1-4 5-5',light,1.9),
  crop:box('ivory',8,8,16,16,1)+path('gold','M3 7h22v22h-4V11H3Z')+path('copper','M7 3h4v18h18v4H7Z'),
  palette:oval('salmon',16,10,8)+oval('gold',10,20,8)+oval('jade',22,20,8)+oval('ivory',16,17,3),
  leaf:path('olive','M5 25Q-1 6 28 3 27 30 5 25Z')+line('M3 29 22 10m-9 9 8-1m-6-2V10')+line('M8 16q2-6 12-9',light),
  spark:glint(13,17,23)+glint(24,7,10)+glint(26,23,8),
  wand:path('gold','M3 25 20 8l4 4L7 29Z')+path('ivory','m16 12 4-4 4 4-4 4Z')+glint(10,8,12)+glint(26,5,9)+glint(24,22,11),
  send:path('ivory','M2 14 29 3l-9 26-6-9-6 4v-7Z')+path('gold','M8 17 29 3 14 20l-6 4Z'),
  globe:oval('slate',16,16,13)+line('M16 3C6 10 6 22 16 29 26 22 26 10 16 3ZM4 11q12 4 24 0M4 21q12-4 24 0',light,1.6)+line('M16 3v26',light),
  data:box('copper',4,8,24,18,4)+oval('gold',16,8,12,5)+line('M4 15q12 9 24 0M4 21q12 9 24 0')+line('M8 7q4-3 10-2',light),
  clock:oval('gold',16,16,14)+oval('ivory',16,16,10.5)+line('M16 9v8l5 3',edge,2.4)+dot(16,16,1.8),
  eye:path('ivory','M1.5 16q14.5-21 29 0-14.5 21-29 0Z')+oval('slate',16,16,7)+dot(16,16,3.8)+dot(14,13,1.9,light),
  search:path('copper','m16 20 4-4 10 10-4 4Z')+oval('ivory',13,13,10.7)+oval('slate',13,13,7.6)+line('M9 13q0-4 4-4',light,2),
  percent:line('M6 27 26 5',edge,3)+oval('gold',8.5,9,5.5)+oval('copper',23.5,23,5.5)+dot(8.5,9,2,light)+dot(23.5,23,2,light),
  heart:path('salmon','M16 28 4 16C-3 7 8-1 16 8c8-9 19-1 12 8Z')+line('M6 12q0-4 4-4',light,2),
  like:path('gold','M8 13q6-3 8-11 6 0 3 10h8q4 0 2 5l-3 9q-.6 2-4 2H8Z')+box('slate',2,12,7,17,1.8)+dot(5.5,25,1.2,light),
  user:oval('gold',16,9,6.6)+path('slate','M4 28q1-10 12-10t12 10Z')+line('M10 24q2-3 5-3',light),
  grid:[5,18].flatMap(x=>[5,18].map(y=>box(x===y?'ivory':'gold',x,y,9.5,9.5,2))).join(''),
  menu:line('M11 7h17M11 16h17M11 25h17',edge,2.7)+[7,16,25].map(y=>oval('gold',5,y,2.3)).join(''),
  download:path('gold','M13 3h6v11h6l-9 9-9-9h6Z')+line('M4 22v6h24v-6',edge,2.5),
  copy:box('gold',3,3,18,20,3)+box('ivory',11,10,18,19,3)+line('M15 16h10m-10 6h7'),
  trash:box('copper',6,8,20,21,3)+box('ivory',3,6,26,5,2)+line('M12 6V3h8v3M12 15v9m8-9v9',edge,2),
  lock:line('M8 14V9a8 8 0 1 1 16 0v5',edge,3)+box('gold',4,13,24,16,3)+line('M16 20v4',edge,2)+dot(16,19,2),
  plus:path('gold','M13 4h6v9h9v6h-9v9h-6v-9H4v-6h9Z'),
};

export const ownerIconDefs=`<svg width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;pointer-events:none"><defs>${
  Object.entries(finishes).map(([name,[a,b,c]])=>`<linearGradient id="oc-${name}" x1=".2" y1="0" x2=".7" y2="1"><stop stop-color="${a}"/><stop offset=".54" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`).join('')
}</defs></svg>`;

// Only the fixed artwork registry can contribute markup.
export function ownerGlyph(name:string):string{
 if(!Object.hasOwn(art,name))return '';
 return `<svg class="ic owner-glyph" data-glyph="${name}" viewBox="0 0 32 32" width="22" height="22" aria-hidden="true" focusable="false"><g fill="none" stroke="${edge}" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${art[name]}</g></svg>`;
}

const categoryAliases:Record<string,string>={
 grill:'earth',sides:'vegetables',bites:'tapas',seafood:'water',sharing:'dish',frozen:'house-drinks',wines:'wine',bottles:'spirits',juices:'soft-drinks',
 pasta:'signatures',classics:'dish',bowls:'salads',drinks:'house-drinks'};
export function categoryGlyph(id:string){
 return ownerGlyph(categoryAliases[id]??id)||ownerGlyph('book');
}
const templates:Record<string,string>={happy_hour:'cocktails',featured:'chef',lunch:'dish'};
export function offerGlyph(kind:string){
 return ownerGlyph(templates[kind]??'offers');
}
