import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserLaunchOptions} from '../../backend/browser.js';
import {startServer} from './server.mjs';
import {bundleRecording} from './bundle.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const recording=JSON.parse(fs.readFileSync(path.join(root,'recording.json'),'utf8'));
const dir=path.join(root,...recording.video.split('/').slice(0,-1));
const server=await startServer(4186);let browser;
try{
 browser=await chromium.launch({...await browserLaunchOptions(),headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1050}});const page=await context.newPage();await context.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:4186'?r.continue():r.abort());
 await page.goto('http://127.0.0.1:4186/player.html');await page.waitForFunction(()=>document.getElementById('video').readyState>=2);
 const samples=[];for(let beat=0;beat<40;beat++){
  const requested=beat*16.5+8;
  const result=await page.evaluate(async time=>{const v=document.getElementById('video');v.pause();v.currentTime=time;await new Promise(resolve=>v.addEventListener('seeked',resolve,{once:true}));const canvas=document.createElement('canvas');canvas.width=v.videoWidth;canvas.height=v.videoHeight;canvas.getContext('2d').drawImage(v,0,0);const content=document.createElement('canvas');content.width=v.videoWidth;content.height=550;content.getContext('2d').drawImage(v,0,100,v.videoWidth,550,0,0,v.videoWidth,550);return {time:v.currentTime,width:v.videoWidth,height:v.videoHeight,png:canvas.toDataURL('image/png').split(',')[1],contentPng:content.toDataURL('image/png').split(',')[1]};},requested);
  const bytes=Buffer.from(result.png,'base64');const sha256=crypto.createHash('sha256').update(Buffer.from(result.contentPng,'base64')).digest('hex');samples.push({beat:beat+1,requested,time:result.time,sha256,hashRegion:'evidence panel and headings only; clock/footer excluded'});
  if([0,13,21,27,39].includes(beat))fs.writeFileSync(path.join(dir,`recorded-frame-beat-${String(beat+1).padStart(2,'0')}.png`),bytes);
 }
 const distinct=new Set(samples.map(s=>s.sha256)).size;if(distinct!==40)throw Error('Expected40 distinct decoded evidence beats, found '+distinct);
 await context.close();
 bundleRecording(dir,recording);
 const offline=await browser.newContext();const offlinePage=await offline.newPage();await offlinePage.goto(pathToFileURL(path.join(dir,'index.html')).href);await offlinePage.waitForFunction(()=>Number.isFinite(document.getElementById('video').duration)&&document.getElementById('video').duration>=600);const offlineResult=await offlinePage.evaluate(async()=>{const v=document.getElementById('video');v.muted=true;await v.play();await new Promise(r=>setTimeout(r,1200));v.pause();return {duration:v.duration,advanced:v.currentTime>0.5,chapterButtons:document.querySelectorAll('#chapters button').length};});if(!offlineResult.advanced||offlineResult.chapterButtons!==10)throw Error('Offline player verification failed');await offline.close();
 const verification={verifiedAt:new Date().toISOString(),mode:'Actual finalized video frames; not reconstructed slides',durationSeconds:recording.durationSeconds,distinctDecodedBeats:distinct,samples,offlinePlayer:offlineResult};fs.writeFileSync(path.join(dir,'frame-verification.json'),JSON.stringify(verification,null,2));bundleRecording(dir,recording);console.log(JSON.stringify({status:'VERIFIED',distinctDecodedBeats:distinct,offlinePlayer:offlineResult,bundleFolder:dir}));
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
