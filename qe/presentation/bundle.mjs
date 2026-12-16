import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
export const inline=value=>JSON.stringify(value).replaceAll('<','\\u003c');
export function bundleRecording(dir,recording){
 const data=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8'));
 const local={...recording,video:'walkthrough.webm'};
 for(const file of ['data.json','source-manifest.json','chapters.vtt','SCRIPT.md','QA.md','server.mjs','BENCHMARK-ADDENDUM.md'])if(fs.existsSync(path.join(root,file)))fs.copyFileSync(path.join(root,file),path.join(dir,file));
 fs.cpSync(path.join(root,'assets'),path.join(dir,'assets'),{recursive:true});
 const player=fs.readFileSync(path.join(root,'player.html'),'utf8').replace("const r=await(await fetch('recording.json')).json();",`const r=${inline(local)};`).replace("const d=await(await fetch('data.json')).json();",`const d=${inline(data)};`).replace('href="index.html"','href="replay.html"');
 fs.writeFileSync(path.join(dir,'index.html'),player);fs.writeFileSync(path.join(dir,'player.html'),player);
 const replay=fs.readFileSync(path.join(root,'index.html'),'utf8').replace("const d=await(await fetch('data.json')).json();",`const d=${inline(data)};`);
 fs.writeFileSync(path.join(dir,'replay.html'),replay);
 fs.writeFileSync(path.join(dir,'recording.json'),JSON.stringify(local,null,2));
 fs.writeFileSync(path.join(dir,'README.md'),'# Assistant-led technical walkthrough\n\nNot independent associate delivery. Open index.html in Edge to watch the actual caption-led video offline; open replay.html for the static evidence replay. All assets are relative and bundled. If browser local-file restrictions apply, run `node server.mjs` from this folder and open http://127.0.0.1:4186/. The server binds loopback only. Historical approvals and CI are not newly executed. Fresh preparation regression is distinctly labelled. BENCHMARK-ADDENDUM.md is outside the recorded narrative.\n\nVideo duration: '+recording.durationSeconds+' seconds. Actual recording elapsed: '+recording.elapsedSeconds+' seconds. SHA-256: '+recording.sha256+'.\n');
 fs.mkdirSync(path.join(dir,'source'),{recursive:true});for(const file of ['build.mjs','record.mjs','bundle.mjs','presentation.test.mjs'])fs.copyFileSync(path.join(root,file),path.join(dir,'source',file));
 const files=fs.readdirSync(dir,{recursive:true}).filter(p=>fs.statSync(path.join(dir,p)).isFile()&&p!=='bundle-manifest.json').map(p=>({path:p.replaceAll('\\','/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,p))).digest('hex'),bytes:fs.statSync(path.join(dir,p)).size}));
 fs.writeFileSync(path.join(dir,'bundle-manifest.json'),JSON.stringify({label:recording.label,offlineEntry:'index.html',servedEntry:'http://127.0.0.1:4186/',files},null,2));
 return files.length;
}
