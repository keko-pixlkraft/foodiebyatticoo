import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {refreshMenuPresentation} from '../src/explore-media.ts';

const read=p=>readFileSync(new URL(p,import.meta.url)),json=p=>JSON.parse(read(p));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const baseline=json('./fixtures/ax07-baseline.json'),inventory=baseline.newVideos;
const targetIds=['mizora-02','mizora-drink-19','mizora-drink-01','mizora-29','mizora-27','mizora-24','mizora-drink-25'];
const laterVideoIds=new Set(['mizora-07','mizora-13','mizora-18','mizora-23','mizora-25','mizora-26','mizora-28','mizora-31','mizora-32']);
const menus=['mizora.json','mizora-drinks.json'].map(f=>({name:f,data:json('../public/'+f)})),dishes=menus.flatMap(m=>m.data.dishes);

test('seven video assignments leave every other menu field and approved Overview byte unchanged',()=>{
 assert.deepEqual(inventory.map(r=>r.id),targetIds);assert.equal(dishes.length,58);assert.equal(new Set(dishes.map(d=>d.id)).size,58);
 for(const {name,data} of menus){
  const protectedData=structuredClone(data);
  delete protectedData.demoFoodProfile;
  for(const dish of protectedData.dishes){
   if(targetIds.includes(dish.id)||laterVideoIds.has(dish.id))delete dish.media.exploreVideo;
   else if(dish.media?.exploreVideo)delete dish.media.exploreVideo.loadingPoster;
  }
  assert.equal(hash(JSON.stringify(protectedData)),baseline.menus[name].protectedHash);
 }
 for(const r of baseline.overview){assert.equal(dishes.find(d=>d.id===r.id).media.overview,r.path);assert.equal(hash(read('../public/'+r.path)),r.sha256);}
 for(const r of baseline.oldVideos){const video=structuredClone(dishes.find(d=>d.id===r.id).media.exploreVideo);delete video.loadingPoster;assert.deepEqual(video,r.media);assert.equal(hash(read('../public/'+r.path)),r.sha256);}
});

test('silent fast-start H264 playback copies retain video bitstreams and existing static fallback',()=>{
 for(const r of inventory){
  const d=dishes.find(d=>d.id===r.id),v=d.media.exploreVideo,bytes=read('../public/'+r.path);
  assert.equal(v.src,r.path);assert.equal(v.scale,1);assert.equal(v.poster,r.poster);assert.ok(read('../public/'+v.poster).length);assert.deepEqual(v.playback,{muted:true,loop:true,inline:true,preload:'none'});
  assert.equal(r.bitstreamPreserved,true);assert.equal(hash(bytes),r.playbackSha256);assert.ok(r.playback.streams.every(s=>s.codec_type==='video'));assert.equal(r.playback.streams[0].codec_name,'h264');assert.equal(r.playback.streams[0].pix_fmt,'yuv420p');assert.equal(r.playback.streams[0].width,720);assert.equal(r.playback.streams[0].height,1280);
  const boxes=[];for(let i=0;i+8<=bytes.length;){const size=bytes.readUInt32BE(i);if(size<8)break;boxes.push(bytes.toString('ascii',i+4,i+8));i+=size;}assert.ok(boxes.indexOf('moov')>=0&&boxes.indexOf('moov')<boxes.indexOf('mdat'));
 }
});

test('existing saved items acquire the canonical video without losing Owner edits or custom media',()=>{
 for(const id of targetIds){const seed=dishes.find(d=>d.id===id),stored={...structuredClone(seed),price:97,summary:'Owner recipe',customPhoto:'data:image/png;base64,owner',media:{...seed.media}};delete stored.media.exploreVideo;const before=structuredClone(stored),[updated]=refreshMenuPresentation([stored],[seed],false);assert.equal(updated.price,97);assert.equal(updated.summary,'Owner recipe');assert.equal(updated.customPhoto,stored.customPhoto);assert.equal(updated.media.overview,stored.media.overview);assert.deepEqual(updated.media.exploreVideo,seed.media.exploreVideo);assert.deepEqual(stored,before);}
});
