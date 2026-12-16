import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {inline} from './bundle.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const qe=path.dirname(root);
const load=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8').replace(/^\uFEFF/,''));
const data=load('data.json');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');

test('ten substantive chapters cover exactly 660 seconds without padding',()=>{
 assert.equal(data.chapters.length,10);assert.equal(data.durationSeconds,660);assert.equal(data.beatSeconds,16.5);
 data.chapters.forEach((c,i)=>{assert.equal(c.start,i*66);assert.equal(c.duration,66);assert.equal(c.beats.length,4);c.beats.forEach(b=>{assert.ok(b.caption.split(/\s+/).length>=30);assert.ok(b.panel.length>60);});});
 assert.equal(new Set(data.chapters.flatMap(c=>c.beats.map(b=>b.caption))).size,40);
 assert.ok(data.durationSeconds>=600&&data.durationSeconds<=720);
});
test('curated manifest declares four original traces and bundled image hashes verify',()=>{
 const manifest=load('source-manifest.json');assert.equal(manifest.traceHashes.length,4);
 // Public-clone tests validate curated metadata; raw workflows are deliberately not published.
 for(const entry of manifest.sources){assert.ok(!path.isAbsolute(entry.path));assert.ok(!entry.path.split('/').includes('..'));assert.match(entry.sha256,/^[a-f0-9]{64}$/);assert.match(entry.path,/^(workflows|examples|evaluation)\//);}
 assert.ok(manifest.traceHashes.every(e=>e.path.includes('0c0a468a-6ee2-4550-a67a-0372e78b4314')&&e.path.endsWith('/trace.zip')));
 assert.ok(manifest.screenshots.length>=1);for(const shot of manifest.screenshots)assert.equal(sha(fs.readFileSync(path.join(root,...shot.asset.split('/')))),shot.sha256);
});
test('fresh regression is explicitly separated from historical model and approval replay',()=>{
 const fresh=data.chapters.flatMap(c=>c.beats).find(b=>b.heading==='Fresh regression during this preparation');assert.ok(fresh);const p=JSON.parse(fresh.panel);assert.equal(p.stats.expected,31);assert.equal(p.stats.unexpected,0);assert.ok(p.stats.startTime);assert.equal(p.workers,2);assert.ok(p.retries.every(r=>r.retries===0));
 assert.match(data.label,/Assistant-led/);assert.match(data.mode,/HISTORICAL/);
 const text=JSON.stringify(data);assert.match(text,/forty percent/);assert.match(text,/three earlier uncertain/i);assert.doesNotMatch(text,/[A-Z]:\\\\Users\\\\/);
});
test('untrusted panels and captions use textContent rather than HTML interpolation',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');assert.match(html,/el\('panel'\)\.textContent=b\.panel/);assert.match(html,/el\('caption'\)\.textContent=b\.caption/);assert.doesNotMatch(html,/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
 const attack='<img src=x onerror="throw new Error(1)"><script>alert(1)</script>';
 const ids=['chapter','heading','caption','panel','image','beat'];const dom=Object.fromEntries(ids.map(id=>[id,{textContent:'',style:{}}]));
 const show=html.slice(html.indexOf('function show(n)'),html.indexOf('function tick()'));
 vm.runInNewContext(show+';show(0)',{beats:[{number:1,chapter:attack,heading:attack,caption:attack,panel:attack,index:1}],el:id=>dom[id],last:-1,window:{}});
 assert.equal(dom.panel.textContent,attack);assert.equal(dom.caption.textContent,attack);assert.ok(!Object.hasOwn(dom.panel,'innerHTML'));
});
test('offline embedded JSON cannot terminate its script element',()=>{
 const input={caption:'</script><script>alert(1)</script>',panel:'<img onerror=alert(1)>'};const output=inline(input);assert.doesNotMatch(output,/<\/script/i);assert.doesNotMatch(output,/</);assert.deepEqual(JSON.parse(output),input);
});
test('server allowlists presentation assets rather than exposing project files',()=>{
 const source=fs.readFileSync(path.join(root,'server.mjs'),'utf8');assert.match(source,/127\.0\.0\.1/);assert.match(source,/allowed\.includes\(p\)/);assert.match(source,/res\.writeHead\(404\)/);assert.doesNotMatch(source,/\.\.\/\.env|createReadStream\(req/);
});
test('recorder import is inert and missing consent rejects before creating files',()=>{
 const result=spawnSync(process.execPath,['--input-type=module','-e',"const m=await import('./presentation/record.mjs'); if(typeof m.record!=='function')throw Error('missing export'); try { await m.record([]); throw Error('consent accepted'); } catch(e) { if(!e.message.includes('Explicit consent required')) throw e; } console.log('INERT_IMPORT_AND_CONSENT_OK');"],{cwd:qe,encoding:'utf8',timeout:15000,windowsHide:true});
 assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/INERT_IMPORT_AND_CONSENT_OK/);
});
test('recorder enforces genuine elapsed time, metadata and advancing playback',()=>{
 const source=fs.readFileSync(path.join(root,'record.mjs'),'utf8');assert.match(source,/elapsedSeconds<600\|\|elapsedSeconds>720/);assert.match(source,/duration<600\|\|duration>720/);assert.match(source,/Playback did not advance/);assert.match(source,/video\.saveAs\(saved\)/);assert.ok(source.indexOf('video.saveAs(saved)')<source.indexOf('page.close()'));assert.ok(source.indexOf('savePromise,60000')<source.indexOf('context.close(),30000'));
 assert.doesNotMatch(source,/setpts|tpad|stream_loop/);
});
