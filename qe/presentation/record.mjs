import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {startServer} from './server.mjs';
import {bundleRecording} from './bundle.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const bounded=(promise,ms,label)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),ms);})]).finally(()=>clearTimeout(timer));};
export async function record(args=process.argv.slice(2)) {
if(!args.includes('--record'))throw Error('Explicit consent required: node presentation/record.mjs --record. This records static historical evidence only, never tests/models/approvals.');
const {chromium}=await import('playwright');
const {browserLaunchOptions}=await import('../../backend/browser.js');
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const dir=path.join(root,'recordings',stamp);fs.mkdirSync(dir,{recursive:true});
const server=await startServer(4186);
let browserServer,browser,context;
try{
 const options=await browserLaunchOptions();
 browserServer=await chromium.launchServer({...options,headless:false,args:[...options.args,'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'],timeout:60000});
 browserServer.process().once('exit',(code,signal)=>console.log(JSON.stringify({event:'browser-server-process-exit',at:new Date().toISOString(),code,signal})));
  browser=await chromium.connect(browserServer.wsEndpoint());
  browser.on('disconnected',()=>console.log(JSON.stringify({event:'browser-disconnected',at:new Date().toISOString()})));
  context=await browser.newContext({viewport:{width:1440,height:900},recordVideo:{dir,size:{width:1440,height:900}}});
 await context.route('**/*',route=>{const url=new URL(route.request().url());return url.origin==='http://127.0.0.1:4186'?route.continue():route.abort();});
 const page=await context.newPage();await page.goto('http://127.0.0.1:4186/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.presentationReady);
 const video=page.video();const saved=path.join(dir,'capture.webm');let saveError;const savePromise=video.saveAs(saved).catch(error=>{saveError=error;console.error('Video stream error at '+new Date().toISOString()+': '+error.message);});
 page.on('close',()=>console.log(JSON.stringify({event:'recorded-page-closed',at:new Date().toISOString()})));
 const startedAt=new Date().toISOString();const start=performance.now();await page.evaluate(()=>window.startPresentation());
 console.log(JSON.stringify({status:'RECORDING',startedAt,durationTargetSeconds:660,recordFolder:dir,player:'http://127.0.0.1:4186/',label:'ASSISTANT-LED; not independent associate delivery'}));
 const seen=new Set();for(let i=0;i<44;i++){await page.waitForTimeout(15000);const state=await page.evaluate(()=>({beat:window.currentBeat,done:window.presentationDone}));seen.add(state.beat);if(i%4===0)console.log(`Recording elapsed ${Math.round((performance.now()-start)/1000)}s / 660s; beat ${state.beat+1}/40`);}
 await page.waitForFunction(()=>window.presentationDone,{},{timeout:10000});
 const elapsedSeconds=(performance.now()-start)/1000;if(elapsedSeconds<600||elapsedSeconds>720)throw Error(`Unexpected real elapsed duration ${elapsedSeconds}`);
 await bounded(page.close(),30000,'page close');await bounded(savePromise,60000,'video save');if(saveError)throw saveError;await bounded(context.close(),30000,'context close');context=null;
 const final=path.join(dir,'walkthrough.webm');const ffmpeg=path.join(process.env.LOCALAPPDATA,'ms-playwright','ffmpeg-1013','ffmpeg-win64.exe');
 await bounded(new Promise((resolve,reject)=>{const child=spawn(ffmpeg,['-y','-i',saved,'-c','copy',final],{windowsHide:true,stdio:['ignore','ignore','pipe']});let err='';child.stderr.on('data',b=>{err+=b;});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error('Remux failed: '+err)));}),60000,'WebM remux');
 const verify=await browser.newContext({viewport:{width:1440,height:900}});await verify.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:4186'?route.continue():route.abort());const check=await verify.newPage();await check.goto('http://127.0.0.1:4186/player.html');
 const videoUrl=`recordings/${stamp}/walkthrough.webm`;
 const result=await check.evaluate(async url=>{const v=document.getElementById('video');v.src=url;await new Promise((resolve,reject)=>{v.onloadedmetadata=resolve;v.onerror=()=>reject(Error('Metadata load failed'));});const duration=v.duration;if(!Number.isFinite(duration)||duration<600||duration>720)throw Error('Video duration outside 600–720: '+duration);const seeks=[];for(const time of [2,264,398,650]){v.currentTime=time;await new Promise(resolve=>v.addEventListener('seeked',resolve,{once:true}));if(v.readyState<2)await new Promise(resolve=>v.addEventListener('loadeddata',resolve,{once:true}));seeks.push({requested:time,actual:v.currentTime,readyState:v.readyState});}v.muted=true;v.currentTime=1;await v.play();await new Promise(resolve=>setTimeout(resolve,1200));const progressed=v.currentTime>1.5;v.pause();if(!progressed)throw Error('Playback did not advance');return {durationSeconds:duration,width:v.videoWidth,height:v.videoHeight,seeks,playbackVerified:progressed};},videoUrl);
 await check.screenshot({path:path.join(dir,'playback-verified.png')});await verify.close();
 const sha256=crypto.createHash('sha256').update(fs.readFileSync(final)).digest('hex');
 const recording={label:'Assistant-led technical walkthrough — not independent associate delivery',mode:'Historical replay; distinct fresh preparation regression panel',startedAt,completedAt:new Date().toISOString(),elapsedSeconds,...result,video:videoUrl,sha256,bytes:fs.statSync(final).size,observedBeatCount:seen.size,audio:'No audio; full technical captions',chapterDurationSeconds:66};
 fs.writeFileSync(path.join(root,'recording.json'),JSON.stringify(recording,null,2));fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(recording,null,2));fs.unlinkSync(saved);
 bundleRecording(dir,recording);
 console.log(JSON.stringify({status:'FINALIZED_AND_PLAYBACK_VERIFIED',...recording}));
}finally{if(context)await bounded(context.close(),15000,'cleanup context').catch(()=>{});if(browser)await bounded(browser.close(),15000,'browser close').catch(()=>{});if(browserServer)await bounded(browserServer.close(),15000,'browser server close').catch(()=>{});await new Promise(resolve=>server.close(resolve));}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))record().catch(error=>{console.error(error);process.exitCode=1;});
