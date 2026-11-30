import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const incoming=new URL('../../reference/mizora-explore-videos/incoming/',import.meta.url);
const output=new URL('../public/assets/mizora-videos/',import.meta.url);
await mkdir(output,{recursive:true});
export const sources=[
 ['mizora-20','Yuzu Cheesecake_VIDEO.mp4','50% 50%'],
 ['mizora-drink-04','Champagne_VIDEO.mp4','50% 50%'],
 ['mizora-17','8oz Wagyu Skirt Steak_VIDEO.mp4','50% 50%'],
 ['mizora-16','Miso Black Cod_VIDEO.mp4','50% 50%'],
];
const records=[];
for(const [id,name,position] of sources){
 const input=fileURLToPath(new URL(encodeURIComponent(name),incoming));
 const target=fileURLToPath(new URL(id+'.mp4',output));
 const probe=path=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate,pix_fmt','-of','json',path],{encoding:'utf8',windowsHide:true}));
 const original=probe(input);
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',input,'-map','0:v:0','-an','-c:v','libx264','-preset','medium','-crf','19','-pix_fmt','yuv420p','-profile:v','high','-level','4.1','-movflags','+faststart','-y',target],{windowsHide:true});
 records.push({id,source:name,playback:'assets/mizora-videos/'+id+'.mp4',original,optimized:probe(target),position,scale:1,bytes:(await stat(target)).size});
}
const menuFile=new URL('../public/mizora.json',import.meta.url);
const menu=JSON.parse(await readFile(menuFile));
const drinksFile=new URL('../public/mizora-drinks.json',import.meta.url);
const drinks=JSON.parse(await readFile(drinksFile));
for(const record of records){
 const matches=[...menu.dishes,...drinks.dishes].filter(d=>d.id===record.id);
 if(matches.length!==1)throw Error('Ambiguous video mapping: '+record.id);
 const item=matches[0];
 item.media.exploreVideo={src:record.playback,type:'video/mp4',poster:item.media.backdrop||item.media.explore,position:record.position,scale:record.scale,playback:{muted:true,loop:true,inline:true,preload:'none'}};
}
await writeFile(menuFile,JSON.stringify(menu,null,2)+'\n');
await writeFile(drinksFile,JSON.stringify(drinks,null,2)+'\n');
await writeFile(new URL('../../docs/FM02_VIDEO_INVENTORY.json',import.meta.url),JSON.stringify(records,null,2)+'\n');
console.log(JSON.stringify(records.map(({id,source,bytes,optimized})=>({id,source,bytes,streams:optimized.streams})),null,2));
