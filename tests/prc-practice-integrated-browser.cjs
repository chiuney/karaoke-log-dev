// Browser-only test of the actual production or isolated HTML/CSP, access module and candidate UI.
// Every network request is intercepted. The direct official API or opaque bridge, Auth/RPC and shared-video
// endpoint are synthetic; no media, lyrics, credentials or actual server requests.
const {chromium,webkit}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),base="https://chiuney.github.io/karaoke-log-dev/";
const production=process.env.PRC_TARGET_PRODUCTION==="1",entryFile=production?"practice-preview.html":"practice-isolated.html";
const isolation=production?"https://hwvjkzxjxkxuyhhetbfl.supabase.co":"https://mpewcakridmkfwefcilm.supabase.co",video="abcdefghijk",record="12345678-1234-1234-1234-123456789abc";
const entry=base+entryFile+"#"+new URLSearchParams({song:"合成曲",artist:"合成作者",recordId:record});
const moduleFiles=new Set(["practice-access.js","practice-video-integration.js","prc-video-client.js","prc-video-picker.js","prc-practice-pitch.js","prc-practice-integration.js","prc-practice-bridge.js","prc-practice-panel.js","prc-practice-storage-view.js","prc-practice-storage.js","prc-youtube-session.js","prc-practice-core.js","prc-practice-lyrics-flow.js","prc-practice-lyrics-view.js","prc-lyrics-client.js","prc-practice-owner-trial.js","prc-practice-direct-player.js"]);
const syntheticBridge=`<!doctype html><meta charset="utf-8"><body style="background:#232323;color:white;display:grid;place-items:center;height:90vh;font:16px sans-serif">合成プレーヤー<script>
let session,id,t=60,timer,state=2,rate=1;window.setFixtureState=v=>state=v;window.commands=[];window.setFixtureTime=v=>t=v;
function snapshot(){if(session)parent.postMessage({op:"snapshot",session,videoId:id,time:t,duration:180,state,rate,rates:[.5,.75,1]},"https://chiuney.github.io");}
addEventListener("message",e=>{if(e.source!==parent||e.origin!=="https://chiuney.github.io")return;const d=e.data;if(d.op==="init2"){session=d.session;id=d.value;parent.postMessage({op:"ready",session},"https://chiuney.github.io");snapshot();clearInterval(timer);timer=setInterval(snapshot,40);}else {window.commands.push(d.op);if(d.op==="rate")rate=d.value;if(d.op==="seek")t=d.value;}});
</script>`;
const syntheticOfficialApi=`window.YT={Player:function(frame,options){
 if(!(frame instanceof HTMLIFrameElement)||new URL(frame.src).searchParams.get("enablejsapi")!=="1")throw Error("Invalid direct embed");
 const id=new URL(frame.src).pathname.split("/").pop();let t=60,state=2,rate=1,dead=false;
 window.commands=[];window.setFixtureTime=v=>t=v;window.setFixtureState=v=>{state=v;options.events.onStateChange({data:v});};
 this.getVideoUrl=()=>"https://www.youtube.com/watch?v="+id;
 this.getCurrentTime=()=>t;this.getDuration=()=>180;this.getPlayerState=()=>state;
 this.getPlaybackRate=()=>rate;this.getAvailablePlaybackRates=()=>[.5,.75,1];
 this.setPlaybackRate=v=>{window.commands.push("rate");rate=v;};
 this.seekTo=v=>{window.commands.push("seek");t=v;};
 this.destroy=()=>{dead=true;};
 window.fixtureApiPlayers=(window.fixtureApiPlayers||0)+1;
 setTimeout(()=>{if(!dead)options.events.onReady({target:this});},30);
 }};window.onYouTubeIframeAPIReady();`;
function setupFixture({isolation,video}){
 let data={videoId:video,revision:0,settingsSaved:false,settings:{rate:1,leadSeconds:0,lyricId:null},sections:[]};
 const id="2a000000-0000-4000-8000-000000000002";
 window.fixtureCalls=[];window.fixtureOwnerAllowed=true;window.fixtureFeatureAllowed=true;window.fixtureClient={
  supabaseUrl:isolation,
  auth:{getSession:async()=>({data:{session:{access_token:"synthetic-fixture-only"}}}),onAuthStateChange(){}},
  rpc(name,body){
   if(name==="get_my_features")return Promise.resolve({data:window.fixtureFeatureAllowed?["singing_practice"]:[]});
   if(name==="prc_practice_v2_enabled")return Promise.resolve({data:window.fixtureOwnerAllowed});
   if(name!=="prc_practice_state")throw Error("fixture refused RPC");
   window.fixtureCalls.push(body.p_action);
   const p=body.p_payload;
   const run=()=>{
    if(body.p_action!=="load"){
     if(body.p_expected_revision!==data.revision)return {error:{code:"40001"}};
     data={...data,revision:data.revision+1};
     if(body.p_action==="create_section")data.sections.push({id,...p});
     if(body.p_action==="update_section")data.sections=data.sections.map(s=>s.id===p.id?{...p}:s);
     if(body.p_action==="delete_section")data.sections=data.sections.filter(s=>s.id!==p.id);
     if(body.p_action==="save_settings"){data.settingsSaved=true;data.settings={...p};}
    }
    return {data:structuredClone(data),error:null};
   };
   return {abortSignal(signal){return Promise.resolve(signal.aborted?{error:{code:"ABORT"}}:run());}};
  }
 };
}
async function run(){
 const engine=process.env.PRC_BROWSER_ENGINE||"chromium";
 assert.ok(["chromium","webkit"].includes(engine));
 const browser=await ({chromium,webkit}[engine]).launch({headless:true,...(process.env.PRC_BROWSER_PATH?{executablePath:process.env.PRC_BROWSER_PATH}:{}),args:engine==="chromium"?["--no-sandbox"]:[]});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
  const denied=[],lookup=[],pageErrors=[],apiRequests=[];
  await context.addInitScript(setupFixture,{isolation,video});
  await context.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.origin==="https://chiuney.github.io"&&p==="/favicon.ico")return route.fulfill({status:204,body:""});
   if(u.origin==="https://chiuney.github.io"&&u.href.startsWith(base)){
    const file=p.slice(new URL(base).pathname.length);
    if(file===entryFile)return route.fulfill({contentType:"text/html; charset=utf-8",body:fs.readFileSync(path.join(root,file),"utf8")});
    if(file==="practice-youtube-bridge.html")return route.fulfill({contentType:"text/html; charset=utf-8",body:syntheticBridge});
    if(moduleFiles.has(file))return route.fulfill({contentType:"text/javascript; charset=utf-8",body:fs.readFileSync(path.join(root,file),"utf8")});
   }
   if(req.url()==="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm")return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:"export const createClient=()=>window.fixtureClient;"});
   if(req.url()===isolation+"/functions/v1/"+(production?"prc-shared-video":"prc-shared-video-test")){
    const headers={"access-control-allow-origin":"https://chiuney.github.io","access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    const body=req.postDataJSON();lookup.push(body.action);assert.equal(body.action,"lookup");assert.equal(body.recordId,record);
    return route.fulfill({contentType:"application/json",headers,body:JSON.stringify({kind:"registered",videoId:video})});
   }
   if(production&&req.url()==="https://www.youtube.com/iframe_api"){apiRequests.push("bootstrap");return route.fulfill({contentType:"text/javascript",body:"const s=document.createElement('script');s.src='https://www.youtube.com/s/player/synthetic/widget.js';document.head.append(s);"});}
   if(production&&req.url()==="https://www.youtube.com/s/player/synthetic/widget.js"){apiRequests.push("widget");return route.fulfill({contentType:"text/javascript",body:syntheticOfficialApi});}
   if(u.origin==="https://www.youtube.com"&&p==="/embed/"+video)return route.fulfill({contentType:"text/html",body:"<html><body>synthetic native player</body></html>"});
   denied.push(req.url());return route.abort();
  });
  const page=await context.newPage();page.on("pageerror",e=>pageErrors.push(e.message));
  await page.goto(entry);
  try{await page.getByText("1:00.0 / 3:00.0",{exact:true}).waitFor({timeout:15000});}catch(e){console.error("fixture diagnostics",{status:await page.locator("body").innerText().then(t=>t.slice(0,1000)),denied,lookup,pageErrors,frames:page.frames().map(f=>f.url())});throw e;}
  const start=page.getByRole("button",{name:"現在位置を開始 A に設定"}),end=page.getByRole("button",{name:"現在位置を終了 B に設定"});
  const save=page.locator(".prc-storage-actions button").first(),settings=page.getByRole("button",{name:"設定を保存",exact:true});
  await settings.waitFor();
  assert.equal(await save.isDisabled(),true);assert.equal(await end.isDisabled(),true);
  assert.equal(await page.getByRole("button",{name:"反復する",exact:true}).isDisabled(),true);
  assert.equal(await page.getByLabel("再生速度",{exact:true}).isDisabled(),true);
  assert.ok(await page.getByText("歌詞表示は利用条件の確認後に有効になります。").isVisible());
  assert.deepEqual(await page.evaluate(()=>window.fixtureCalls),["load"]);assert.deepEqual(lookup,["lookup"]);
  const frame=production?page:page.frames().find(f=>f.url().startsWith(base+"practice-youtube-bridge.html"));assert.ok(frame);
  assert.equal(await page.locator("iframe").getAttribute("sandbox"),production?"allow-scripts allow-same-origin":"allow-scripts");
  if(production){const url=new URL(await page.locator("iframe").getAttribute("src"));assert.equal(url.origin,"https://www.youtube.com");assert.equal(url.searchParams.get("enablejsapi"),"1");assert.equal(url.searchParams.get("origin"),"https://chiuney.github.io");assert.deepEqual(apiRequests,["bootstrap","widget"]);}

  await start.click();await frame.evaluate(()=>window.setFixtureTime(65));
  await page.getByText("1:05.0 / 3:00.0").waitFor();await end.click();
  if(production){
   const enable=page.getByRole("button",{name:"本編を確認して練習操作を有効にする"});
   await enable.click();
   const speed=page.getByLabel("再生速度",{exact:true});
   assert.equal(await speed.isDisabled(),false);
   await speed.selectOption("0.75");
   await frame.waitForFunction(()=>window.commands.includes("rate"));
   await speed.selectOption("1");
   await frame.waitForFunction(()=>window.commands.filter(s=>s==="rate").length===2);
   await page.getByRole("button",{name:"反復する",exact:true}).click();
   await frame.waitForFunction(()=>window.commands.includes("seek"));
   await page.getByRole("button",{name:"反復を解除",exact:true}).click();
   await frame.evaluate(()=>window.setFixtureTime(65));
   await page.getByText("1:05.0 / 3:00.0").waitFor();
   await frame.evaluate(()=>window.setFixtureState(3));
   await enable.waitFor();
   assert.equal(await speed.isDisabled(),true);
   await frame.evaluate(()=>window.setFixtureState(2));
   await page.getByText("1:05.0 / 3:00.0").waitFor();
  }
  assert.equal(await save.isDisabled(),false);await save.click();
  await page.getByText("練習区間を保存しました。").waitFor();assert.equal(await save.isDisabled(),true);assert.equal(await save.textContent(),"区間は保存済み");
  const row=page.getByRole("button",{name:"1:00 – 1:05",exact:true});await row.click();
  assert.equal(await row.getAttribute("aria-pressed"),"true");assert.equal(await page.getByRole("button",{name:"現在のA・Bで更新"}).isDisabled(),true);
  await frame.evaluate(()=>window.setFixtureTime(66));await page.getByText("1:06.0 / 3:00.0").waitFor();await end.click();
  await page.getByRole("button",{name:"現在のA・Bで更新"}).click();await page.getByText("練習区間を更新しました。").waitFor();
  await page.getByRole("button",{name:"1:00 – 1:06",exact:true}).waitFor();
  await page.getByLabel("助走",{exact:true}).selectOption("2");await settings.click();await page.getByText("設定を保存しました。").waitFor();
  assert.ok(await page.getByText("前回：1倍 ／ 助走 2秒").isVisible());
  for(const size of [{width:320,height:640},{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(size);
   const layout=await page.evaluate(()=>{
    const nodes=[...document.querySelectorAll(".prc-session-host button,.prc-session-host select")].filter(e=>e.getClientRects().length&&!e.hidden);
    return {fits:document.documentElement.scrollWidth<=innerWidth,targets:nodes.every(e=>e.getBoundingClientRect().height>=44&&e.getBoundingClientRect().width>=44)};
   });
   assert.deepEqual(layout,{fits:true,targets:true},"viewport "+JSON.stringify(size));
  }
  const destroy=page.getByRole("button",{name:"削除",exact:true});await destroy.click();assert.ok(await page.getByText("この保存区間を削除しますか？").isVisible());
  const before=await page.evaluate(()=>window.fixtureCalls.length);
  await page.getByRole("button",{name:"キャンセル",exact:true}).click();assert.equal(await page.evaluate(()=>window.fixtureCalls.length),before);
  await destroy.click();await page.getByRole("button",{name:"削除する",exact:true}).click();await page.getByText("練習区間を削除しました。").waitFor();
  assert.ok(await page.getByText("保存した区間はありません。").isVisible());
  await page.getByRole("button",{name:"区間をクリア"}).click();assert.equal(await save.isDisabled(),true);
  assert.deepEqual(await frame.evaluate(()=>window.commands),production?["rate","rate","seek"]:[]);
  assert.deepEqual(await page.evaluate(()=>window.fixtureCalls),["load","create_section","update_section","save_settings","delete_section"]);
  await page.getByRole("button",{name:"標準プレーヤーに戻す"}).click();assert.equal(await page.locator(".prc-session-host").count(),0);
  assert.match(await page.locator("iframe").getAttribute("src"),/^https:\/\/www\.youtube\.com\/embed\//);
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));assert.equal(await page.locator("iframe").count(),0);
  if(production){
   await page.evaluate(()=>{window.fixtureOwnerAllowed=false;window.dispatchEvent(new Event("hashchange"));});
   await page.locator('iframe[src*="youtube.com/embed"]').waitFor();
   assert.equal(await page.locator(".prc-session-host").count(),0);
   await page.evaluate(()=>{window.fixtureFeatureAllowed=false;window.dispatchEvent(new Event("hashchange"));});
   await page.getByText("この機能は現在利用できません。").waitFor();
   assert.equal(await page.locator("iframe").count(),0);
   assert.equal(await page.evaluate(()=>window.fixtureCalls.length),5);assert.equal(await page.evaluate(()=>window.fixtureApiPlayers),1);
  }
  // Playwright 1.62.1 instruments navigator.serviceWorker to block it.
  // In this deliberately opaque sandbox the getter itself throws. Preserve
  // both browser protections and tolerate only the exact observed message.
  const expectedSandboxErrors=new Set([
   "Failed to read the 'serviceWorker' property from 'Navigator': Service worker is disabled because the context is sandboxed and lacks the 'allow-same-origin' flag.",
   "Service Worker is disabled because the context is sandboxed and lacks the 'allow-same-origin' flag"
  ]);
  const sandboxErrors=pageErrors.filter(e=>expectedSandboxErrors.has(e));
  assert.ok(sandboxErrors.length<=1);assert.deepEqual(pageErrors.filter(e=>!expectedSandboxErrors.has(e)),[]);assert.deepEqual(denied,[]);
  console.log("Expected opaque-sandbox Service Worker blocker rejection:",sandboxErrors.length);
  await context.close();
  console.log("PRC integrated browser ("+engine+"): real HTML/CSP, synthetic bridge and RPC, 3 viewports, external requests 0: PASS");
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
