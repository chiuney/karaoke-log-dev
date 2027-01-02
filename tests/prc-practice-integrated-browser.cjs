// Browser-only test of the actual production or isolated HTML/CSP, access module and candidate UI.
// Real separate-origin bridge HTML/CSP and real parent modules. The official API surface,
// Auth/RPC, owner catalog and shared-video endpoint are synthetic; external requests 0.
const {chromium,webkit}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),base="https://chiuney.github.io/karaoke-log-dev/";
const bridgeOrigin="https://chiuney-karaoke-player.github.io",bridgePath="/practice-youtube-bridge-v5.html";
const production=process.env.PRC_TARGET_PRODUCTION==="1",entryFile=production?"practice-preview.html":"practice-isolated.html";
const isolation=production?"https://hwvjkzxjxkxuyhhetbfl.supabase.co":"https://mpewcakridmkfwefcilm.supabase.co",video="abcdefghijk",record="12345678-1234-1234-1234-123456789abc";
const entry=base+entryFile+"#"+new URLSearchParams({song:"合成曲",artist:"合成作者",recordId:record});
const moduleFiles=new Set(["practice-access.js","practice-video-integration.js","prc-video-client.js","prc-video-picker.js","prc-practice-pitch.js","prc-practice-integration.js","prc-practice-bridge.js","prc-practice-panel.js","prc-practice-storage-view.js","prc-practice-storage.js","prc-youtube-session.js","prc-practice-core.js","prc-practice-lyrics-flow.js","prc-video-context.js","prc-lyrics-selector.js","prc-lyrics-identity.js","prc-practice-lyrics-view.js","prc-lyrics-client.js","prc-practice-owner-trial.js","prc-practice-control-policy.js","prc-diagnostic.js","prc-ui-icons.js","analysis-song-picker.js","analysis-search.js","prc-isolated-evaluation.js","prc-registration-evaluation.js"]);
const secondRecord="12345678-1234-1234-1234-123456789abd",hiddenRecord="12345678-1234-1234-1234-123456789abe";
const syntheticApi=`(()=>{
 let t=60,state=2,rate=1,options;window.commands=[];
 setInterval(()=>{if(state===1)t+=.03;},30);
 window.setFixtureState=v=>{state=v;options?.events.onStateChange();};window.setFixtureTime=v=>{t=v;options?.events.onStateChange();};
 window.failFixture=()=>options?.events.onError({data:153});
 window.YT={Player:function(_id,o){options=o;const id=o.videoId;setTimeout(()=>o.events.onReady(),0);
 return {getVideoUrl:()=>"https://www.youtube.com/watch?v="+id,getCurrentTime:()=>t,getDuration:()=>180,getPlayerState:()=>state,getPlaybackRate:()=>rate,getAvailablePlaybackRates:()=>[.5,.75,1],
 seekTo(v){window.commands.push("seek");t=v;},setPlaybackRate(v){window.commands.push("rate");rate=v;},
 playVideo(){window.commands.push("play");state=1;options.events.onStateChange();},pauseVideo(){window.commands.push("pause");state=2;options.events.onStateChange();},destroy(){}};}};
 window.onYouTubeIframeAPIReady();
})();`;
function setupFixture({isolation,video}){
 if(location.origin!=="https://chiuney.github.io")return;
 let data={videoId:video,revision:0,settingsSaved:false,settings:{rate:1,leadSeconds:0,lyricId:null},sections:[]};
 const id="2a000000-0000-4000-8000-000000000002";
 function assertEvaluation(){if(new URLSearchParams(location.hash.slice(1)).get("isolatedEvaluation")!=="1")throw Error("unexpected evaluation RPC");}
 window.fixtureCalls=[];window.fixtureAdminAllowed=true;window.fixtureOwnerAllowed=true;window.fixtureFeatureAllowed=true;window.fixtureClient={
  supabaseUrl:isolation,
  auth:{getSession:async()=>({data:{session:{access_token:"synthetic-fixture-only",user:{id:"synthetic-owner"}}}}),onAuthStateChange(){}},
  rpc(name,body){
   if(name==="get_my_features")return Promise.resolve({data:window.fixtureFeatureAllowed?["singing_practice"]:[]});
   if(name==="prc_practice_v2_enabled")return Promise.resolve({data:window.fixtureOwnerAllowed});
   if(name==="list_feature_flags"||name==="prc_video_record_context"){
    assertEvaluation();
    return Promise.resolve(name==="list_feature_flags"?(window.fixtureAdminAllowed?{data:[{feature_key:"singing_practice",release_status:"beta"}]}:{error:{}}):{data:{id,title:"合成曲",artist:"合成作者"}});
   }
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
  const denied=[],lookup=[],confirmCalls=[],catalogCalls=[],pageErrors=[],lyricCalls=[];let bridgeLoads=0,apiLoads=0,newlyRegistered=false,evaluationActive=false,evaluationLookups=0;
  await context.addInitScript(setupFixture,{isolation,video});
  await context.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.origin==="https://chiuney.github.io"&&p==="/favicon.ico")return route.fulfill({status:204,body:""});
   if(u.origin==="https://chiuney.github.io"&&u.href.startsWith(base)){
    const file=p.slice(new URL(base).pathname.length);
    if(file===entryFile)return route.fulfill({contentType:"text/html; charset=utf-8",body:fs.readFileSync(path.join(root,file),"utf8")});
    if(moduleFiles.has(file))return route.fulfill({contentType:"text/javascript; charset=utf-8",body:fs.readFileSync(path.join(root,file),"utf8")});
   }
   if(u.origin===bridgeOrigin&&p===bridgePath){bridgeLoads++;assert.equal(req.headers().authorization,undefined);return route.fulfill({contentType:"text/html; charset=utf-8",body:fs.readFileSync(path.join(root,bridgePath.slice(1)),"utf8")});}
   if(req.url()==="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm")return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:"export const createClient=()=>window.fixtureClient;"});
   if(production&&req.url()===isolation+"/functions/v1/owner-dashboard"){
    const headers={"access-control-allow-origin":"https://chiuney.github.io","access-control-allow-headers":"authorization,apikey,content-type","access-control-allow-methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    catalogCalls.push(req.method());assert.equal(req.headers().authorization,"Bearer synthetic-fixture-only");
    return route.fulfill({contentType:"application/json",headers,body:JSON.stringify({records:[
     {recordId:record,song:"合成曲",artist:"合成作者",isVisible:true},
     {recordId:secondRecord,song:"別の合成曲",artist:"合成作者",isVisible:true},
     {recordId:hiddenRecord,song:"非表示",artist:"合成作者",isVisible:false}]})});
   }
   if(u.origin==="https://lrclib.net"){
    assert.ok(production||evaluationActive,"ordinary isolated page must not contact lyrics provider");
    if(!production)assert.equal(p,"/api/v2/search");
    assert.equal(req.headers().authorization,undefined);assert.equal(req.headers().cookie,undefined);assert.equal(req.headers().referer,undefined);
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"lrclib-client,accept","access-control-allow-methods":"GET,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    assert.equal(req.method(),"GET");assert.match(req.headers()["lrclib-client"]||"",/KaraokeLog/);
    lyricCalls.push(p);
    const metadata=(second=false)=>({id:second?102:101,trackName:second?"別の合成曲":"合成曲",artistName:"合成作者",albumName:"合成盤",duration:180,instrumental:false});
    if(p==="/api/v2/search"){
     assert.equal(u.searchParams.get("artist_name"),"合成作者");
     const song=u.searchParams.get("track_name");assert.ok(["合成曲","別の合成曲"].includes(song));
     assert.equal([...u.searchParams.keys()].length,2);
     return route.fulfill({contentType:"application/json",headers,body:JSON.stringify([{...metadata(song==="別の合成曲"),hasPlainLyrics:true,hasSyncedLyrics:true}])});
    }
    assert.ok(["/api/get/101","/api/get/102"].includes(p));assert.equal(u.search,"");
    return route.fulfill({contentType:"application/json",headers,body:JSON.stringify({...metadata(p.endsWith("102")),plainLyrics:"直前の合成行\n合成行A\n合成行B\n合成行C（長いフレーズの折り返しを確認するための架空文字列）\n合成行D",syncedLyrics:"[00:54.00]直前の合成行\n[00:59.00]合成行A\n[01:04.00]合成行B\n[01:10.00]合成行C（長いフレーズの折り返しを確認するための架空文字列）\n[01:14.00]合成行D"})});
   }
   if(u.origin==="https://www.youtube.com"&&p==="/iframe_api"){apiLoads++;return route.fulfill({contentType:"text/javascript; charset=utf-8",body:syntheticApi});}
   if(!production&&req.url()===isolation+"/functions/v1/prc-sync-v3-candidates-test"){
    assert.equal(evaluationActive,true);
    const headers={"access-control-allow-origin":"https://chiuney.github.io","access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    assert.equal(req.method(),"POST");assert.equal(req.headers().authorization,"Bearer synthetic-fixture-only");
    assert.deepEqual(req.postDataJSON(),{action:"lookup",recordId:record,includeCandidateMetadata:true,recordingSearch:true});evaluationLookups++;
    const meta={id:video,status:{privacyStatus:"public",embeddable:true},snippet:{title:"合成曲",channelId:"synthetic",channelTitle:"合成作者 - Topic",liveBroadcastContent:"none"},recordingDeclarations:{source:"uploader_description",artist:"合成作者",album:"合成盤",conflict:false},contentDetails:{duration:"PT3M"}};
    return route.fulfill({contentType:"application/json",headers,body:JSON.stringify({kind:"candidate",videoId:video,candidateIds:[video],candidateMetadata:[meta]})});
   }
   if(req.url()===isolation+"/functions/v1/"+(production?"prc-shared-video":"prc-shared-video-test")){
    const headers={"access-control-allow-origin":"https://chiuney.github.io","access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    const body=req.postDataJSON();assert.ok([record,secondRecord].includes(body.recordId));
    if(body.action==="confirm"){
     assert.ok(production&&!newlyRegistered&&body.recordId===record&&body.videoId===video);
     confirmCalls.push(body.recordId);newlyRegistered=true;
     return route.fulfill({contentType:"application/json",headers,body:JSON.stringify({kind:"registered",videoId:video})});
    }
    assert.equal(body.action,"lookup");lookup.push(body.recordId);
    const result=production&&body.recordId===record&&!newlyRegistered?{kind:"candidate",videoId:video,candidateIds:[video]}:{kind:"registered",videoId:video};
    return route.fulfill({contentType:"application/json",headers,body:JSON.stringify(result)});
   }
   if(u.origin==="https://www.youtube.com"&&p==="/embed/"+video)return route.fulfill({contentType:"text/html",body:"<html><body>synthetic native player</body></html>"});
   denied.push(req.url());return route.abort();
  });
  const page=await context.newPage();page.on("pageerror",e=>pageErrors.push(e.message));
  await page.goto(entry);
  if(production){
   // New registration through actual access, picker, video client, and real
   // HTML/CSP: no lyric query or registered practice until explicit video
   // registration. Metadata remains disabled in this production-like fixture.
   const confirm=page.locator("[data-video-confirm]");await confirm.waitFor();
   await page.waitForFunction(()=>!document.querySelector("[data-video-confirm]").disabled);
   assert.equal(await page.locator(".prc-session-panel").count(),0);
   assert.deepEqual(lyricCalls,[]);assert.deepEqual(lookup,[record]);assert.deepEqual(confirmCalls,[]);
   await confirm.click();await page.getByText("動画を登録しました。").waitFor();
   assert.deepEqual(confirmCalls,[record]);
  }
  await page.locator(".prc-session-panel").waitFor({state:"attached"});
  await page.locator("iframe[src*=\"practice-youtube-bridge-v5.html\"]").waitFor({state:"attached"});
  let frame=await page.locator("iframe[src*=\"practice-youtube-bridge-v5.html\"]").elementHandle().then(h=>h.contentFrame());assert.ok(frame);await frame.waitForURL(url=>url.origin===bridgeOrigin&&url.pathname===bridgePath);
  assert.equal(await page.locator("iframe").count(),1);
  assert.equal(await page.locator("iframe").getAttribute("sandbox"),"allow-scripts allow-same-origin");
  assert.deepEqual(await frame.evaluate(()=>{let parentBlocked=false;try{void parent.document;}catch(_){parentBlocked=true;}return {origin:window.origin,parentBlocked,fixtureClient:typeof window.fixtureClient};}),{origin:bridgeOrigin,parentBlocked:true,fixtureClient:"undefined"});
  if(production){
   const play=page.locator(".prc-v15-play");await play.waitFor();await page.setViewportSize({width:375,height:812});
   assert.equal(await page.getByRole("button",{name:"練習を開始",exact:true}).count(),0);
   await page.locator(".prc-session-clock span").first().filter({hasText:/^1:00$/}).waitFor();
   assert.ok(await play.isEnabled());assert.equal(await page.getByRole("button",{name:"標準プレーヤーに戻す"}).count(),0);
   await frame.evaluate(()=>{window.setFixtureTime(0);window.setFixtureState(-1);});
   await page.locator(".prc-session-clock span").first().filter({hasText:/^0:00$/}).waitFor();
   await play.click();await page.getByRole("button",{name:"一時停止",exact:true}).waitFor();
   // Speed can be chosen before playback; wait for the independent stable-clock gate.
   await page.waitForFunction(()=>!document.querySelector('input[aria-label="再生位置"]').disabled);
   await play.click();await page.getByRole("button",{name:"再生",exact:true}).waitFor();
   await frame.evaluate(()=>window.setFixtureTime(60));
   fs.mkdirSync("artifacts/prc-video-ui",{recursive:true});await page.screenshot({path:"artifacts/prc-video-ui/waiting-"+engine+".png",fullPage:true});
   assert.deepEqual(await frame.evaluate(()=>window.commands),["play","pause"]);
   const select=page.locator("#songTrigger");assert.ok(await select.isVisible());assert.match(await select.textContent(),/合成曲/);await select.click();assert.equal(await page.locator("#songOptions [data-song]").count(),2);await page.getByRole("searchbox").fill("別の");assert.equal(await page.locator("#songOptions [data-song]").count(),1);await select.click();
  }
  await page.locator(".prc-session-clock span").first().filter({hasText:/^1:00$/}).waitFor();
  const start=page.getByLabel("練習範囲の開始位置"),end=page.getByLabel("練習範囲の終了位置"),rangeStatus=page.locator(".prc-session-range-status");
  assert.equal(await end.isVisible(),false);assert.equal(await page.locator(".prc-v15-menu").count(),0);
  assert.equal(await page.locator(".prc-storage").count(),0);
  assert.equal(await page.getByLabel("助走",{exact:true}).isVisible(),false);
  assert.equal(await page.getByRole("button",{name:"歌詞を追加",exact:true}).count(),0);
  if(production){
   await page.locator(".prc-lyric-choice").first().waitFor({state:"attached"});
   assert.equal(await page.getByRole("dialog",{name:"歌詞設定"}).isVisible(),false);
   await page.getByRole("button",{name:"歌詞の設定"}).click();
   assert.equal(await page.locator(".prc-lyrics-line").count(),0);
   assert.deepEqual(lyricCalls,["/api/v2/search"]); // no auto GET without approved recording evidence
   await page.locator(".prc-lyric-choice").first().click();
   await page.locator(".prc-lyrics-line").first().waitFor();
   await page.getByRole("button",{name:"歌詞設定を閉じる"}).click();
   await page.locator('.prc-lyrics-line[aria-current="true"]').filter({hasText:"合成行A"}).waitFor();
   assert.equal(await page.locator(".prc-lyrics-line:visible").count(),4);
   assert.ok(await page.locator(".prc-lyrics-line").filter({hasText:"合成行B"}).isVisible());
   assert.ok(await page.locator(".prc-lyrics-line").filter({hasText:"合成行C"}).isVisible());
   assert.equal(await page.locator(".prc-lyrics-line").filter({hasText:"合成行D"}).isVisible(),false);
   const commandsBefore=await frame.evaluate(()=>window.commands.slice());
   await page.locator(".prc-lyrics-lines").dispatchEvent("wheel",{deltaY:40});
   assert.equal(await page.locator(".prc-lyrics-lines").getAttribute("data-follow"),"false");
   assert.equal(await page.locator(".prc-lyrics-line:visible").count(),5);
   await page.getByRole("button",{name:"再生位置に戻る"}).click();
   assert.equal(await page.locator(".prc-lyrics-lines").getAttribute("data-follow"),"true");
   assert.deepEqual(await frame.evaluate(()=>window.commands),commandsBefore);
   await page.getByRole("button",{name:"歌詞の設定"}).click();
   const sheet=page.getByRole("dialog",{name:"歌詞設定"});assert.ok(await sheet.isVisible());
   const layout=await sheet.evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs(r.bottom-innerHeight)<2&&r.top>=0;});assert.equal(layout,true);
   await page.getByRole("button",{name:"表示タイミング調整"}).click();
   assert.equal(await sheet.isVisible(),false);assert.ok(await page.locator(".prc-uiux-timing").isVisible());
   await page.getByRole("button",{name:"歌詞を0.5秒遅らせる"}).click();await page.getByRole("button",{name:"同期調整をリセット"}).click();await page.getByRole("button",{name:"完了",exact:true}).click();
   await page.getByRole("button",{name:"歌詞の設定"}).click();await page.getByRole("button",{name:"歌詞から区間指定を有効にする"}).click();await page.getByRole("button",{name:"歌詞設定を閉じる"}).click();
   // Rate state is driven by the actual bridge snapshot; no select/dropdown.
   await page.waitForFunction(()=>!document.querySelector('button[data-rate="0.5"]').disabled);
   for(const [value,caption] of [[.5,"0.5×"],[.75,"0.75×"],[1,"1.0×"]]){
    await page.getByRole("button",{name:caption,exact:true}).click();await page.locator('button[data-rate="'+value+'"][aria-pressed="true"][data-pending="false"]').waitFor();
   }
   await page.getByRole("button",{name:"5秒戻す"}).click();await page.locator(".prc-session-clock span").first().filter({hasText:/^0:55$/}).waitFor();
   await page.getByRole("button",{name:"5秒進む"}).click();await page.locator(".prc-session-clock span").first().filter({hasText:/^1:00$/}).waitFor();
   assert.deepEqual(lyricCalls,["/api/v2/search","/api/get/101"]);
   assert.equal(await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]).includes("合成行A")),false);
  }else{
   assert.ok(await page.getByText("歌詞表示は利用できません",{exact:true}).isVisible());
   assert.deepEqual(lyricCalls,[]);
  }
  fs.mkdirSync("artifacts/prc-video-ui",{recursive:true});
  for(const size of [{width:320,height:640},{width:375,height:812},{width:844,height:390}]){
   await page.setViewportSize(size);
   const layout=await page.evaluate(()=>{
    const nodes=[...document.querySelectorAll(".prc-session-host button,.prc-session-host select")].filter(e=>e.getClientRects().length&&!e.hidden);
    return {fits:document.documentElement.scrollWidth<=innerWidth,targets:nodes.every(e=>e.getBoundingClientRect().height>=44&&e.getBoundingClientRect().width>=44),undersized:nodes.filter(e=>e.getBoundingClientRect().height<44||e.getBoundingClientRect().width<44).map(e=>({tag:e.tagName,cls:e.className,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}))};
   });
   assert.deepEqual(layout,{fits:true,targets:true,undersized:[]},"viewport "+JSON.stringify(size)+" "+JSON.stringify(layout.undersized));
   await page.screenshot({path:"artifacts/prc-video-ui/practice-"+engine+"-"+production+"-"+size.width+".png",fullPage:true});
  }
  await page.setViewportSize({width:375,height:812});
  const method=page.getByRole("button",{name:"練習範囲を選ぶ",exact:true}),change=page.getByRole("button",{name:"範囲を変更",exact:true});
  const openTime=async(button)=>{await button.click();await page.getByRole("button",{name:"範囲を指定する"}).click();};
  const moveThumb=async(el,value)=>el.evaluate((input,value)=>{input.value=String(value);input.dispatchEvent(new Event("input",{bubbles:true}));},value);
  await openTime(method);
  assert.ok(await start.isVisible()&&await end.isVisible());assert.ok(Number(await start.getAttribute("min"))>0);assert.ok(Number(await end.getAttribute("max"))<180);
  await page.getByRole("button",{name:"曲全体を表示"}).click();assert.equal(await start.getAttribute("min"),"0");assert.equal(await end.getAttribute("max"),"180");
  await page.getByRole("button",{name:"現在位置付近を表示"}).click();
  await moveThumb(end,65);await moveThumb(start,60);await moveThumb(end,65);
  await page.getByRole("button",{name:"範囲を確定"}).click();assert.match(await rangeStatus.textContent(),/1:00〜1:05/);
  await openTime(change);await page.getByRole("button",{name:"開始位置 −1秒"}).click();await page.getByRole("button",{name:"終了位置 +1秒"}).click();await page.getByRole("button",{name:"キャンセル",exact:true}).click();assert.match(await rangeStatus.textContent(),/1:00〜1:05/);
  await openTime(change);await page.getByRole("button",{name:"開始位置 −1秒"}).click();await page.getByRole("button",{name:"終了位置 +1秒"}).click();await page.getByRole("button",{name:"範囲を確定"}).click();assert.match(await rangeStatus.textContent(),/0:59〜1:06/);
  await page.screenshot({path:"artifacts/prc-video-ui/range-"+engine+"-"+production+".png",fullPage:true});
  await frame.evaluate(()=>window.setFixtureTime(65));await page.locator(".prc-session-clock span").first().filter({hasText:/^1:05$/}).waitFor();
  if(production){
   await page.locator('.prc-lyrics-line[aria-current="true"]').filter({hasText:"合成行B"}).waitFor();
   await change.click();await page.getByRole("button",{name:"歌詞から選ぶ"}).click();
   const lines=page.locator(".prc-lyrics-line");await lines.filter({hasText:"合成行B"}).click();await page.getByRole("button",{name:"歌詞範囲を確定"}).click();
   assert.match(await rangeStatus.textContent(),/1:04〜1:10/);
   await change.click();await page.getByRole("button",{name:"歌詞から選ぶ"}).click();await lines.filter({hasText:"合成行D"}).click();await page.getByRole("button",{name:"歌詞範囲を確定"}).click();
   assert.ok(await page.getByText("終了位置を手動で指定してください。").isVisible());assert.ok(await page.getByRole("button",{name:"範囲を確定"}).isDisabled());
   await page.getByRole("button",{name:"キャンセル",exact:true}).click();assert.match(await rangeStatus.textContent(),/1:04〜1:10/);
   await page.waitForFunction(()=>!document.querySelector('input[aria-label="再生位置"]').disabled);
   await change.click();await page.getByRole("button",{name:/今のところをもう一度/}).click();
   await page.getByRole("button",{name:"繰り返し解除"}).waitFor();await page.waitForFunction(()=>!document.querySelector('[data-prc-repeat]').disabled);
   assert.match(await rangeStatus.textContent(),/0:55〜1:05/);
   await page.getByRole("button",{name:"繰り返し解除"}).click();assert.match(await rangeStatus.textContent(),/0:55〜1:05/);
  }else{
   await change.click();assert.ok(await page.getByRole("button",{name:"歌詞から選ぶ"}).isDisabled());await page.getByRole("button",{name:"閉じる",exact:true}).click();
  }
  await page.getByRole("button",{name:"範囲をリセット"}).click();assert.equal(await end.isVisible(),false);assert.equal(await rangeStatus.isVisible(),false);
  assert.deepEqual(await page.evaluate(()=>window.fixtureCalls),[]);
  assert.deepEqual(lookup,[record]);
  // The actual bridge reports a simulated official API error across the separate-origin boundary.
  await frame.evaluate(()=>window.failFixture());
  await page.getByText(/YT_153/).waitFor();assert.equal(await page.locator(".prc-session-host").count(),0);
  await page.getByRole("button",{name:"練習プレーヤーを再試行"}).click();
  await page.locator(".prc-session-clock span").first().filter({hasText:/^1:00$/}).waitFor();
  assert.deepEqual(lookup,[record]); // Retry must not issue a new Data API lookup.
  if(production){
   await page.locator(".prc-lyric-choice").first().waitFor({state:"attached"});
   assert.equal(await page.getByRole("dialog",{name:"歌詞設定"}).isVisible(),false);
   await page.getByRole("button",{name:"歌詞の設定"}).click();
   assert.equal(await page.locator(".prc-lyrics-line").count(),0);
   await page.locator(".prc-lyric-choice").first().click();
   await page.locator(".prc-lyrics-line").first().waitFor();
   await page.getByRole("button",{name:"歌詞設定を閉じる"}).click();
   const changed=page.waitForResponse(response=>response.url().endsWith("/functions/v1/prc-shared-video")&&response.request().method()==="POST"&&response.request().postDataJSON()?.recordId===secondRecord);
   await page.locator("#songTrigger").click();await page.locator("#songOptions [data-song]").filter({hasText:"別の合成曲"}).click();await changed;
   await page.waitForFunction(id=>new URLSearchParams(location.hash.slice(1)).get("recordId")===id,secondRecord);
   await page.locator(".prc-session-clock span").first().filter({hasText:/^1:00$/}).waitFor();
   assert.deepEqual(lookup,[record,secondRecord]);assert.deepEqual(catalogCalls,["POST"]);
   await page.locator(".prc-lyric-choice").first().waitFor({state:"attached"});
   assert.equal(await page.getByRole("dialog",{name:"歌詞設定"}).isVisible(),false);
   await page.getByRole("button",{name:"歌詞の設定"}).click();
   assert.equal(await page.locator(".prc-lyrics-line").count(),0);
   await page.locator(".prc-lyric-choice").first().click();
   await page.locator(".prc-lyrics-line").first().waitFor();
   await page.getByRole("button",{name:"歌詞設定を閉じる"}).click();
   await page.locator('.prc-lyrics-line[aria-current="true"]').filter({hasText:"合成行A"}).waitFor();
   assert.deepEqual(lyricCalls,["/api/v2/search","/api/get/101","/api/v2/search","/api/get/101","/api/v2/search","/api/get/102"]);
  }
  const activeFrame=await page.locator("iframe").elementHandle().then(h=>h.contentFrame());await activeFrame.evaluate(()=>window.failFixture());await page.getByText(/YT_153/).waitFor();
  assert.equal(await page.locator(".prc-session-host").count(),0);
  assert.equal(await page.locator(".prc-lyrics").count(),0);
  if(production){
   const count=lyricCalls.length;
   const deniedLookup=page.waitForResponse(response=>response.url().endsWith("/functions/v1/prc-shared-video")&&response.request().method()==="POST"&&response.request().postDataJSON()?.recordId===record);
   await page.evaluate(id=>{window.fixtureOwnerAllowed=false;const p=new URLSearchParams(location.hash.slice(1));p.set("recordId",id);location.hash=p.toString();},record);
   await deniedLookup;
   await page.locator('iframe[src*="/embed/"]').waitFor({state:"attached"});
   assert.equal(await page.locator(".prc-session-host").count(),0);
   assert.equal(lyricCalls.length,count);
  }
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));assert.equal(await page.locator("iframe").count(),0);
  if(!production){
   // New, explicit entry path; ordinary isolated practice above remains unchanged.
   evaluationActive=true;
   const evalPage=await context.newPage();evalPage.on("pageerror",e=>pageErrors.push(e.message));
   await evalPage.goto(base+entryFile+"#"+new URLSearchParams({isolatedEvaluation:"1",recordId:record}));
   const evaluate=evalPage.getByRole("button",{name:"評価を1回実行"});
   await evaluate.waitFor();
   assert.equal(await evaluate.isEnabled(),false);
   assert.equal(await evalPage.locator("iframe,.prc-session-host,[data-video-confirm]").count(),0);
   const checks=evalPage.locator("[data-prc-isolated-evaluation] input");
   await checks.nth(0).check();assert.equal(await evaluate.isEnabled(),false);await checks.nth(1).check();
   assert.equal(evaluationLookups,0);assert.deepEqual(lyricCalls,[]);
   await evaluate.click();
   await evalPage.getByText("候補評価完了（正式測定・自動選定ではありません）。",{exact:true}).waitFor();
   const result=JSON.parse(await evalPage.locator("[data-prc-isolated-evaluation] pre").textContent());
   assert.equal(result.selectedId,null);assert.equal(result.productSelectionAllowed,false);
   assert.equal(result.results[0].evaluation.candidates[0].canMeasure,false);
   assert.equal(evaluationLookups,1);assert.deepEqual(lyricCalls,["/api/v2/search"]);
   assert.equal(await evalPage.locator("iframe,.prc-session-host,[data-video-confirm]").count(),0);
   assert.deepEqual(await evalPage.evaluate(()=>window.fixtureCalls),[]);
   assert.deepEqual(lookup,[record]);assert.deepEqual(confirmCalls,[]);
   await checks.nth(0).uncheck();assert.equal(await evalPage.locator("[data-prc-isolated-evaluation] pre").textContent(),"");
   await checks.nth(0).check();assert.equal(await evaluate.isEnabled(),false);
   await evalPage.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
   assert.equal(await evalPage.locator("[data-prc-isolated-evaluation]").count(),0);
  }
  assert.deepEqual(pageErrors,[]);assert.deepEqual(denied,[]);assert.equal(apiLoads,bridgeLoads);
  assert.deepEqual(confirmCalls,production?[record]:[]);
  await context.close();
  console.log("PRC integrated browser ("+engine+"): real HTML/CSP and bridge, synthetic YT API and RPC, 3 viewports, new registration "+(production?"1, unverified lyrics held":"not applicable")+", external requests 0: PASS");
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
