import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {salesWorkspace} from '../scripts/release.mjs';
import qr from '../scripts/vendor/qrcode-generator.cjs';
const base='https://vyykiktxpggpuoawtlqr.supabase.co';
const apikey='sb_publishable_4pwyAorbS07QPp983nT6Ew_uK_wrvcf';
const site='https://foodiebyatticoo.vercel.app';
const clubSite='https://cala-luma-foodie.vercel.app';
const publicSites=new Set([site,clubSite,'https://foodiebyattico.vercel.app']);
const secret=process.env.FOODIE_GATEWAY?.trim();
const workspace=jwt=>fetch(base+'/rest/v1/rpc/foodie_workspace',{method:'POST',
 headers:{apikey,Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(8000)});
const sign=text=>createHmac('sha256',secret).update(text).digest('hex');
const cookie=(name,value,age)=>'__Host-'+name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const auth=(path,body,jwt)=>fetch(base+'/auth/v1/'+path,{method:'POST',headers:{apikey,'content-type':'application/json',...(jwt?{Authorization:'Bearer '+jwt}:{})},body:JSON.stringify(body),redirect:'error'});
function code(id,table){
 const symbol=qr(0,'M');
 symbol.addData((id==='cala-luma'?clubSite:site)+'/guest?restaurant='+id+'&table='+table);symbol.make();
 const n=symbol.getModuleCount();let path='';
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(symbol.isDark(i,j))path+='M'+(j+4)+' '+(i+4)+'h1v1h-1z';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 '+(n+8)+' '+(n+8)+'"><rect width="100%" height="100%" fill="white"/><path d="'+path+'"/></svg>';
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 const reply=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data));};
 try{
  if(!secret)return reply(503,{error:'Service not configured.'});
  const post=req.method==='POST';
  if(!post&&req.method!=='GET')return reply(405,{error:'Unsupported method.'});
  const origin='https://'+req.headers.host;
  if((post&&(!publicSites.has(origin)||req.headers.origin!==origin))||req.headers['sec-fetch-site']==='cross-site')return reply(403,{error:'Invalid origin.'});
  const url=new URL(req.url,site),q=url.searchParams;
  const path=req.query?.route||q.get('route')||url.pathname.split('/').pop();
  const id=q.get('restaurant')||(origin===clubSite?'cala-luma':'mizora'),days=Number(q.get('days')||7);
  if(!/^[a-z][a-z0-9-]{1,39}$/.test(id)||![7,14,30].includes(days))return reply(400,{error:'Invalid request.'});
  if(path==='qr'&&!post&&/^\d{1,3}$/.test(q.get('table'))){
   res.setHeader('Content-Type','image/svg+xml');return res.end(code(id,q.get('table')));
  }
  let body=null;
  if(post){
   if(Number(req.headers['content-length'])>2000000)return reply(413,{error:'Request too large.'});
   try{body=typeof req.body==='string'||Buffer.isBuffer(req.body)?JSON.parse(String(req.body)):req.body;}catch{}
   if(!body||typeof body!=='object'||Array.isArray(body))return reply(400,{error:'Invalid data.'});
  }
  const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim().split('=')));
  const jwt=cookies['__Host-foodie']||'';
  if(!post&&(path==='sales-demo'||path==='sales-access')){
   if(!jwt)return reply(401,{error:'Sign in to open the presentation.'});
   const roles=await workspace(jwt);
   if(!roles.ok)return reply([401,403].includes(roles.status)?401:503,{error:'Unable to verify your session.'});
   if(!(await roles.json()).some(row=>row.access_level==='platform'))return reply(403,{error:'Atticoo access required.'});
   if(path==='sales-access')return reply(200,{allowed:true});
   const template=await readFile(new URL('../public/sales-demo.html',import.meta.url),'utf8');
   return reply(200,{html:salesWorkspace(template)});
  }
  if(path==='logout'&&post){
   res.setHeader('Set-Cookie',cookie('foodie','',0));
   if(jwt)await auth('logout?scope=local',{},jwt).catch(()=>{});
   return reply(200,{ok:true});
  }
  if(path==='login'&&post){
   if(typeof body.email!=='string'||typeof body.password!=='string'||body.email.length>254||body.password.length>256)return reply(400,{error:'Enter your credentials.'});
   const response=await auth('token?grant_type=password',{email:body.email,password:body.password});
   if(!response.ok)return reply(401,{error:'Check your email and password.'});
   const session=await response.json();
   const roles=await workspace(session.access_token);
   if(!roles.ok)return reply(503,{error:'Unable to check access.'});
   const venues=await roles.json();
   if(!venues.length)return reply(403,{error:'No venue assigned.'});
   res.setHeader('Set-Cookie',cookie('foodie',session.access_token,Math.min(3600,session.expires_in)));
   return reply(200,{venue:venues[0].venue,platform:venues.some(v=>v.access_level==='platform')});
  }
  const guest=['menu','version','track','feedback','likes'].includes(path);
  if(!guest&&!jwt)return reply(401,{error:'Please sign in.'});
  if(!(post?['track','likes','feedback','venues','profile','owner','review']:['menu','likes','owner','activity','venues','version','versions']).includes(path))return reply(405,{error:'Unsupported operation.'});
  let voter=null;
  if(guest){
   const [key='',mac='']=(cookies['__Host-foodie-guest']||'').split('.');
   if(/^[a-f0-9-]{36}$/.test(key)&&/^[a-f0-9]{64}$/.test(mac)&&timingSafeEqual(Buffer.from(mac),Buffer.from(sign(key))))voter=key;
   else{
    if(post)return reply(401,{error:'Open the menu first.'});
    voter=randomUUID();res.setHeader('Set-Cookie',cookie('foodie-guest',voter+'.'+sign(voter),31536000));
   }
  }
  const bucket=sign(path+':'+(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'').split(',')[0]);
  const response=await fetch(base+'/functions/v1/foodie',{method:'POST',headers:{'content-type':'application/json','x-foodie-key':secret,...(!guest?{'x-foodie-user':jwt}:{})},
   body:JSON.stringify({path,id,days,body,voter,bucket,initial:q.get('initial')==='1'}),redirect:'error',signal:AbortSignal.timeout(22000)});
  res.statusCode=response.status;
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch{reply(502,{error:'Connection unavailable. Try again.'});}
}
