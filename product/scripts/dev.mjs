import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { pathToFileURL } from 'node:url';

import {presentationFiles} from './presentation-files.mjs';
import {stamp} from './release.mjs';
const publicDirectory = new URL('../public/', import.meta.url);
const entryFiles = new Set(['index.html', 'demo.html', 'demo.css', 'app.js', 'styles.css', 'owner.css', 'prototype.js', 'analytics.js', 'analytics-browser.js', 'analytics-view.js', 'analytics.css', 'mizora.json', 'mizora-drinks.json', 'moments.css', 'moments.js', 'explore-media.js', 'guest-welcome.js','main-menu.js','menu-organization.js','guest-navigation.js', 'guest-welcome.css', 'charges-view.js', 'ax06.css','featured-view.js','fm05.css','main-menu.css', 'ax03.css', 'mizora.css', 'sales-demo.html', 'sales-demo.css', 'sales-demo.js', 'sales-session.js']);
const mediaPath = /^assets\/(?:mizora-fm04\/dish-(?:02|2[5-9]|3[0-2])-(?:explore|overview)\.jpg|mizora-main-menu\/(?:lunch|dinner(?:-v2)?|sushi|desserts|drinks)\.(?:mp4|jpg)|mizora-videos\/mizora-(?:drink-(?:01|04|19|25)|02|07|13|16|17|18|20|23|24|25|26|27|28|29|31|32)(?:\.mp4|-poster\.jpg)|mizora-drinks\/mizora-drink-[0-9]{2}-(?:(?:subject|backdrop)\.jpg|moment\.png)|brand\/(?:foodie-logo-final(?:-transparent)?\.png|foodie-dot\.svg|foodie-dot-32\.png|foodie-touch-180\.png)|background-refresh\/(?:mobile|desktop)\.webp|icons-v2\/(?:ICON_MANIFEST\.json|licenses\/MenuDesign_README_UNMODIFIED\.txt|(?:allergens|preferences|utility)\/[a-z0-9-]+\.svg)|(?:explore|overview)\/[a-z0-9-]+\.webp|mizora\/(?:dish-[0-9]{2}-(?:fm03-)?(?:explore|overview)\.jpg|logo(?:-transparent)?\.png|(?:establishment|slate-background)\.png)|qr-mizora\/table-[0-9]{2}\.svg|brands\/(?:google-g\.png|facebook-logo-primary\.png|instagram-glyph-white\.svg|(?:instagram|tiktok)-round\.webp)|flags\/(?:us|gb|de|es|ru|fr|br)\.svg|fonts\/(?:(?:geist|instrument-sans)\.woff2|libre-caslon-text\.ttf)|qr\/table-[0-9]{2}\.(?:png|svg))$/;
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.json': 'application/json; charset=utf-8',
};

export function createPreviewServer({ built = false } = {}) {
  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    const [pathname] = request.url.split('?');
    const path = pathname === '/atticoo' ? 'portfolio.html' : pathname === '/sales-demo' ? 'sales-demo.html' : (pathname === '/guest' || pathname === '/owner') ? (built?'app.html':'index.html') : pathname === '/' ? 'index.html' : pathname.slice(1);
    const presentationFile=Object.hasOwn(presentationFiles,path);
    const extraFile = presentationFile || (built && path === 'app.html')
      || ['assets/demo/guest-preview.webp', 'assets/demo/owner-preview.webp'].includes(path);
    if (!pathname.startsWith('/') || (!entryFiles.has(path) && !mediaPath.test(path) && !extraFile)) {
      response.writeHead(404).end();
      return;
    }

    try {
      // Safari and other inline players request byte ranges. Stream only the active clip.
      if(extname(path)==='.mp4'){
        const file=new URL(path,built?new URL('../dist/',import.meta.url):publicDirectory);
        const {size}=await stat(file);
        const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
        let start=0,end=size-1;
        const range=request.headers.range;
        if(range){
          const match=/^bytes=(\d*)-(\d*)$/.exec(range);
          if(!match||(!match[1]&&!match[2])){response.writeHead(416,{'Content-Range':`bytes */${size}`}).end();return;}
          if(!match[1]){start=Math.max(0,size-Number(match[2]));}
          else{start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
          if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end){response.writeHead(416,{'Content-Range':`bytes */${size}`}).end();return;}
          headers['Content-Range']=`bytes ${start}-${end}/${size}`;
        }
        headers['Content-Length']=end-start+1;
        response.writeHead(range?206:200,headers);
        if(request.method==='HEAD'){response.end();return;}
        const stream=createReadStream(file,{start,end});
        response.on('close',()=>stream.destroy());
        stream.on('error',()=>response.destroy());
        stream.pipe(response);
        return;
      }
      const typedModule = ['prototype.js','analytics.js','analytics-browser.js','analytics-view.js','sales-demo.js','sales-session.js','moments.js','explore-media.js','guest-welcome.js','main-menu.js','menu-organization.js','guest-navigation.js','charges-view.js','featured-view.js'].includes(path);
      let contents = presentationFile && !built
        ? await readFile(new URL(presentationFiles[path],import.meta.url),'utf8')
          .then(text=>Buffer.from(path.endsWith('.js')?stripTypeScriptTypes(text):text))
        : typedModule && !built
        ? await readFile(new URL('../src/'+path.replace('.js','.ts'), import.meta.url), 'utf8')
          .then((source) => Buffer.from(stripTypeScriptTypes(source)))
        : await readFile(new URL(path, built ? new URL('../dist/', import.meta.url) : publicDirectory));
      if(!built&&['index.html','demo.html','sales-demo.html','venue-view.js','app.js'].includes(path))contents=Buffer.from(stamp(contents.toString('utf8')));
      response.writeHead(200, {
        'Content-Type': contentTypes[extname(path)],
        'Content-Length': contents.length,
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(request.method === 'HEAD' ? undefined : contents);
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const host = '127.0.0.1';
  const port = Number(process.env.PORT) || 3000;
  const server = createPreviewServer();
  server.on('error', (error) => {
    console.error(`Unable to start Foodie by Atticoo on port ${port}. ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, host, () => console.log(`Foodie by Atticoo at http://${host}:${port}/?restaurant=mizora`));
}
