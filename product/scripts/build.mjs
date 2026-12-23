import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

// Publish only presentation files. Raw client materials and engineering documents
// never become part of the hosted application.
import {presentationFiles} from './presentation-files.mjs';
import {stamp,salesShell} from './release.mjs';
const source = new URL('../public/', import.meta.url);
const output = new URL('../dist/', import.meta.url);
const online=process.env.FOODIE_ONLINE==='1'||process.env.VERCEL_ENV==='production';
const protectSales=online||process.env.VERCEL==='1'||process.env.VERCEL_ENV==='preview';
await mkdir(output, { recursive: true });
for (const [file,src] of Object.entries(presentationFiles)) {
  const contents=stamp(await readFile(new URL(src,import.meta.url),'utf8'));
  await writeFile(new URL(file,output),file.endsWith('.js')?stripTypeScriptTypes(contents):contents);
}
for (const name of ['app.js', 'styles.css', 'owner.css', 'mizora.css', 'analytics.css', 'mizora.json', 'mizora-drinks.json', 'moments.css', 'guest-welcome.css', 'ax06.css','fm05.css','main-menu.css', 'ax03.css', 'demo.css', 'demo.html', 'sales-demo.html', 'sales-demo.css', 'assets']) {
  if(['app.js','demo.html','sales-demo.html'].includes(name)){
    const text=stamp(await readFile(new URL(name,source),'utf8'));
    // Connected builds deliver the presentation workspace only after server authorization.
    const page=name==='sales-demo.html'&&protectSales?salesShell(text):text;
    await writeFile(new URL(name,output),page);
  }else await cp(new URL(name, source), new URL(name, output), { recursive: true });
}
if(online){
  for(const name of ['bridge','admin','online']){
    const code=await readFile(new URL('../studio/'+name+'.ts',import.meta.url),'utf8');
    await writeFile(new URL(name+'.js',output),stripTypeScriptTypes(code).replace('../src/analytics.js','./analytics.js'));
  }
  const portal=await readFile(new URL('../studio/admin.html',import.meta.url),'utf8');
  await writeFile(new URL('portfolio.html',output),portal.replace('<html lang="en"','<html lang="en" data-online="true" data-connected="true"'));
  await writeFile(new URL('sign-in.html',output),stamp(await readFile(new URL('../studio/login.html',import.meta.url),'utf8')));
  await cp(new URL('../cloud/entry.js',import.meta.url),new URL('entry.js',output));
  const page=await readFile(new URL('index.html',source),'utf8');
  await writeFile(new URL('app.html',output),page.replace('src="app.js"','src="entry.js"'));
}else await cp(new URL('index.html', source), new URL('app.html', output));
await cp(new URL('demo.html', output), new URL('index.html', output));
for (const name of ['prototype','analytics','analytics-browser','analytics-view','sales-demo','sales-session','moments','explore-media','guest-welcome','main-menu','menu-organization','guest-navigation','charges-view','featured-view']) {
  const rules = await readFile(new URL('../src/'+name+'.ts', import.meta.url), 'utf8');
  await writeFile(new URL(name+'.js', output), stripTypeScriptTypes(rules));
}
console.log('Built Foodie by Atticoo → product/dist',online?'(connected)':'(presentation)');
