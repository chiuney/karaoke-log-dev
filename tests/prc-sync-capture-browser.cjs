// Browser proof of the isolated marker/UI-to-export contract. Synthetic clock
// only, no YouTube, real audio, lyric requests, user records or auth.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const files=new Set(['prc-sync-observation-view.js','prc-sync-observation.js','prc-sync-capture.js']);
const html=`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:12px;font:16px system-ui;}main{max-width:540px;margin:auto}button{min-height:44px}#sync-clock{padding:8px;background:#e7eee8;text-align:center;font-size:16px}#sync-player{height:140px;background:#eee}</style><main><section id="sync-observation">
<button id="sync-prepare">観測準備</button><button id="sync-clock-only">時刻観測のみ</button><button id="sync-stop">観測停止</button><button id="sync-result">結果ファイルを保存</button>
<p id="sync-status" role="status"></p><p id="sync-clock"></p><div id="sync-player"></div></section></main>
<script type="module">
import {mountSyncObservationView} from '/prc-sync-observation-view.js';
const r={song:'Synthetic Title',artist:'Synthetic Artist'};let snapshots,stale;window.providerCalls=0;
window.fixtureView=mountSyncObservationView({doc:document,fixture:{trackName:r.song,artistName:r.artist,videoId:'abcdefghijk',expectedDuration:90,ids:[1]},record:()=>r,allowed:()=>true,reauthorize:async()=>{},createProvider:()=>{window.providerCalls++;throw Error('NO_PROVIDER');},createFrame:doc=>doc.createElement('div'),createBridge:cfg=>{snapshots=cfg.onSnapshot;stale=cfg.onStale;return {destroy(){}}}});
window.clockUpdate=(time,state=1)=>snapshots({videoId:'abcdefghijk',duration:90,time,state,rate:1});window.clockStale=()=>stale();
</script></html>`;
(async()=>{
 const server=http.createServer((req,res)=>{
  const name=req.url.slice(1);
  if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
  if(!files.has(name)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(fs.readFileSync(path.join(root,name)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  const engine=process.env.PRC_BROWSER_ENGINE==='webkit'?webkit:chromium;
  browser=await engine.launch({headless:true,...(engine===chromium?{args:['--no-sandbox']}:{})});
  const page=await browser.newPage({viewport:{width:320,height:640},acceptDownloads:true});
  const external=[];await page.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();external.push(r.request().url());return r.abort();});
  await page.goto(base);await page.waitForFunction(()=>!!window.fixtureView);
  await page.locator('#sync-clock-only').click();
  await page.locator('#sync-clock').filter({hasText:'楽曲時刻の確認待ち'}).waitFor();
  await page.evaluate(()=>window.clockUpdate(0,2));
  const clock=page.locator('#sync-clock');const read=()=>clock.textContent();const initial=await read();
  assert.match(initial,/観測 [A-F0-9]{4}(?:-[A-F0-9]{4}){3}\n#1  E 0\.000 ms/);
  for(const width of [320,375,390]){await page.setViewportSize({width,height:812});const layout=await clock.evaluate(el=>({fits:el.scrollWidth<=el.clientWidth&&document.documentElement.scrollWidth<=innerWidth,visible:el.getBoundingClientRect().height>32}));assert.deepEqual(layout,{fits:true,visible:true});}
  await page.evaluate(()=>window.clockStale());assert.match(await read(),/現在時刻未確認/);assert.ok(!(await read()).includes('#1'));
  await page.evaluate(()=>window.clockUpdate(0.125,1));const observed=await read();
  const match=observed.match(/^([\d.]+) \/ ([\d.]+) 秒\n観測 ([A-F0-9-]+)\n#(\d+)  E ([\d.]+) ms$/);assert.ok(match);
  await page.locator('#sync-stop').click();const download=page.waitForEvent('download');await page.locator('#sync-result').click();const saved=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
  assert.equal(saved.capture.tag,match[3]);const sample=saved.clockTrace.samples[Number(match[4])-1];assert.equal(sample.mediaSec.toFixed(3),match[1]);assert.equal(sample.durationSec.toFixed(3),match[2]);assert.equal(sample.elapsedMs.toFixed(3),match[5]);assert.equal(saved.formalMeasurement,false);assert.equal(saved.candidateInspection,null);
  assert.equal(await page.evaluate(()=>window.providerCalls),0);assert.deepEqual(external,[]);
  console.log('PRC capture marker: logged anchor matches downloaded trace, waiting state has no anchor, 320/375/390px, external requests 0: PASS');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
