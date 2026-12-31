// Synthetic browser fixture. Never contact YouTube or real Supabase.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs");
const toData=x=>"data:text/javascript;base64,"+Buffer.from(x).toString("base64");
const clientModule=toData(fs.readFileSync("prc-video-client.js","utf8"));
const icons=toData(fs.readFileSync("prc-ui-icons.js","utf8")),diagnostic=toData(fs.readFileSync("prc-diagnostic.js","utf8")),search=toData(fs.readFileSync("analysis-search.js","utf8")),songPicker=toData(fs.readFileSync("analysis-song-picker.js","utf8").replace("./analysis-search.js",search));
const picker=toData(fs.readFileSync("prc-video-picker.js","utf8").replace("./prc-ui-icons.js",icons));
const pitchModule=toData(fs.readFileSync("prc-practice-pitch.js","utf8"));
const integration=toData(fs.readFileSync("practice-video-integration.js","utf8").replace("./prc-video-client.js",clientModule).replace("./prc-video-picker.js?v=prc-ui19",picker).replace("./prc-practice-pitch.js?v=prc-pitch-v1",pitchModule));
const access=toData(fs.readFileSync("practice-access.js","utf8").replace("./analysis-song-picker.js?v=prc-ui19",songPicker).replace("./prc-diagnostic.js?v=diag3",diagnostic).replace("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm",toData("export const createClient=()=>window.fixtureClient;")).replace("./practice-video-integration.js?v=prc-unified-v5",integration).replace("./prc-video-client.js",clientModule));
const recordId="12345678-1234-1234-1234-123456789abc",origin="https://mpewcakridmkfwefcilm.supabase.co";
const first="aaaaaaaaaaa",second="bbbbbbbbbbb",winner="ccccccccccc";
// Use the deployed HTML shell and actual theme, omitting scripts/CSP only in
// the synthetic fixture so its mocked data-URL modules can be imported.
const rawHtml=fs.readFileSync("practice-preview.html","utf8");
const fixtureHtml=rawHtml.slice(0,rawHtml.indexOf("<script>")).replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/,"")+"</body></html>";
fs.mkdirSync("artifacts/prc-video-ui",{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PRC_CHROMIUM?{executablePath:process.env.PRC_CHROMIUM}:{})});
 try{
  // Keep iframe loads pending so confirmation is tested before AND after loading.
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const releases=[];
  const releaseFrame=async()=>{for(let i=0;i<500&&!releases.length;i++)await new Promise(r=>setTimeout(r,10));assert.ok(releases.length,"expected synthetic iframe request");releases.shift()();};
  await page.route("https://www.youtube.com/**",async route=>{await new Promise(resolve=>releases.push(resolve));try{await route.fulfill({body:"<html><body>synthetic player</body></html>",contentType:"text/html"});}catch{/* frame was removed */}});
  await page.setContent('<main></main>');
  await page.evaluate(async ({url,origin,recordId,first,second,winner})=>{
   window.calls=[];window.allowed=true;
   window.fetch=async(url,opts)=>{if(String(url).endsWith("/functions/v1/owner-dashboard"))return {ok:true,json:async()=>({records:[{recordId:"12345678-1234-1234-1234-123456789abc",song:"試験曲",artist:"試験歌手",isVisible:true}]})};const body=JSON.parse(opts.body);window.calls.push(body);return {ok:true,json:async()=>body.action==="lookup"?{kind:"candidate",videoId:first,candidateIds:[first,second]}:{kind:"registered",videoId:winner}};};
   const {connectPracticeVideo}=await import(url);const client={supabaseUrl:origin,auth:{getSession:async()=>({data:{session:{access_token:"synthetic"}}})}};
   window.controller=new AbortController();
   connectPracticeVideo({client,projectOrigin:origin,host:document.querySelector("main"),recordId,allowed:()=>window.allowed,signal:window.controller.signal});
  },{url:integration,origin,recordId,first,second,winner});
  const confirm=page.locator("[data-video-confirm]"),frame=page.locator("iframe");
  await confirm.waitFor();
  await frame.waitFor();assert.equal(await confirm.isDisabled(),true);
  assert.equal(await page.getByRole("checkbox").count(),0);
  assert.equal(await frame.getAttribute("src"),"https://www.youtube.com/embed/"+first+"?autoplay=0&controls=1&playsinline=1");
  assert.equal(await frame.getAttribute("sandbox"),"allow-scripts allow-same-origin");
  assert.equal(await frame.getAttribute("referrerpolicy"),"strict-origin-when-cross-origin");
  assert.deepEqual(await page.evaluate(()=>window.calls.map(x=>x.action)),["lookup"]);
  // Disabled confirmation cannot trigger a write even with a synthetic click.
  await confirm.evaluate(btn=>btn.dispatchEvent(new Event("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.calls.length),1);
  await releaseFrame();
  await page.waitForFunction(()=>!document.querySelector("[data-video-confirm]").disabled);
  await page.getByRole("button",{name:"別の候補"}).click();
  assert.equal(await frame.getAttribute("src"),"https://www.youtube.com/embed/"+second+"?autoplay=0&controls=1&playsinline=1");
  assert.equal(await confirm.isDisabled(),true);
  await releaseFrame();
  await page.waitForFunction(()=>!document.querySelector("[data-video-confirm]").disabled);
  await confirm.click();
  await page.getByText("先に登録された共通動画を表示しました。").waitFor();
  assert.equal(await frame.getAttribute("src"),"https://www.youtube.com/embed/"+winner+"?autoplay=0&controls=1&playsinline=1");
  assert.equal(await confirm.isVisible(),false);
  assert.equal(await page.getByRole("button",{name:"別の候補"}).isVisible(),false);
  assert.deepEqual(await page.evaluate(()=>window.calls.map(x=>[x.action,x.videoId??null])),[["lookup",null],["confirm",second]]);
  await releaseFrame();
  await page.evaluate(()=>window.controller.abort());assert.equal(await page.locator("iframe").count(),0);
  await page.close();

  // Exercise the normal landing through the real access module, using only
  // a fixture auth and API. The isolated technical controls are never mounted
  // on the production path.
  for(const variant of ["expired_review","review","candidate","registered","not_found","denied","no_record","isolated_developer"]){
   const p=await browser.newPage({viewport:{width:375,height:812}});
   await p.route("https://example.test/**",r=>r.fulfill({body:fixtureHtml,contentType:"text/html"}));
   await p.route("https://www.youtube.com/**",r=>r.fulfill({body:"<html>synthetic</html>",contentType:"text/html"}));
   const path=variant==="isolated_developer"?"practice-isolated.html":"practice-preview.html";
   const hash=["no_record","isolated_developer"].includes(variant)?"":"#"+new URLSearchParams({song:"試験曲",artist:"試験歌手",recordId});
   await p.goto("https://example.test/"+path+hash);
   await p.evaluate(async ({url,variant,first})=>{
    window.calls=[];window.legacyOpened=0;window.featureChecks=0;
    window.KaraokeSynthetic={open(){window.legacyOpened++;},close(){}};
    const production="https://hwvjkzxjxkxuyhhetbfl.supabase.co",isolation="https://mpewcakridmkfwefcilm.supabase.co";
    window.fixtureClient={supabaseUrl:variant==="isolated_developer"?isolation:production,auth:{getSession:async()=>({data:{session:{access_token:"synthetic",user:{id:"synthetic-owner"}}}}),onAuthStateChange(){}},rpc:async(name)=>{if(name==='prc_practice_v2_enabled')return {data:false};window.featureChecks++;return {data:variant==="denied"?[]:["singing_practice"]};}};
    window.fetch=async(url,opts)=>{if(String(url).endsWith("/functions/v1/owner-dashboard"))return {ok:true,json:async()=>({records:[{recordId:"12345678-1234-1234-1234-123456789abc",song:"試験曲",artist:"試験歌手",isVisible:true}]})};const body=JSON.parse(opts.body);window.calls.push(body);return {ok:true,json:async()=>["review","expired_review"].includes(variant)?(body.action==="lookup"?{kind:"review",reviewCandidates:[{videoId:first,expires:Date.now()+(variant==="expired_review"&&window.calls.length===1?-1000:600000),proof:"a".repeat(64)}]}:{kind:"registered",videoId:first}):variant==="not_found"?{kind:"not_found"}:variant==="candidate"?{kind:"candidate",videoId:first,candidateIds:[first]}:{kind:"registered",videoId:first}};};
    await import(url);
   },{url:access,variant,first});
   await p.waitForFunction(()=>window.featureChecks===1);
   if(["review","expired_review"].includes(variant)){
    const confirm=p.locator("[data-video-confirm]");await confirm.waitFor();await p.waitForFunction(()=>!document.querySelector("[data-video-confirm]").disabled);
    await p.getByText("曲名の表記が異なります。動画が同じ曲か確認してください。").waitFor();
    assert.equal(await p.evaluate(()=>window.calls.length),1);await confirm.click();if(variant==="expired_review"){await p.waitForFunction(()=>window.calls.length===2&&!document.querySelector("[data-video-confirm]").disabled);assert.deepEqual(await p.evaluate(()=>window.calls.map(x=>x.action)),["lookup","lookup"]);await confirm.click();}await p.getByText("動画を登録しました。").waitFor();
    const sent=await p.evaluate(()=>window.calls.at(-1));assert.equal(sent.videoId,first);assert.equal(sent.review.confirmed,true);assert.equal(sent.review.proof,"a".repeat(64));assert.ok(sent.review.expires>Date.now());
   }else if(variant==="candidate"){
    const confirm=p.locator("[data-video-confirm]");
    await confirm.waitFor();await p.waitForFunction(()=>!document.querySelector("[data-video-confirm]").disabled);
    assert.equal(await p.getByRole("checkbox").count(),0);
    assert.equal(await p.getByText("動画の内容を確認してから登録してください。").isVisible(),true);
    assert.equal(await p.getByRole("link",{name:/カラオケログへ戻る/}).count(),1);
    assert.equal(await p.getByRole("button",{name:"別の候補"}).isVisible(),false);
    assert.equal(await p.locator("iframe").count(),1);
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await p.screenshot({path:"artifacts/prc-video-ui/candidate-mobile.png",fullPage:true});
   }else if(variant==="registered"){
    await p.locator("iframe").waitFor();assert.equal(await p.getByText("登録済みの動画",{exact:true}).isVisible(),false);
    assert.equal(await p.locator("iframe").count(),1);
    assert.equal(await p.locator("[data-prc-pitch]").count(),0);
    assert.equal(await p.locator("iframe").getAttribute("src"),"https://www.youtube.com/embed/"+first+"?autoplay=0&controls=1&playsinline=1");
    assert.equal(await p.locator("[data-video-confirm]").isVisible(),false);
    assert.equal(await p.getByRole("checkbox").count(),0);
    assert.equal(await p.getByRole("link",{name:/カラオケログへ戻る/}).count(),1);
    assert.equal(await p.locator("#songTrigger b").textContent(),"試験曲");
     assert.equal(await p.locator("#songTrigger small").textContent(),"試験歌手");
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
    assert.deepEqual(await p.evaluate(()=>window.calls.map(x=>x.action)),["lookup"]);
    assert.equal(await p.getByRole("link",{name:"YouTubeで動画を探す"}).isVisible(),false);
    assert.equal(await p.getByRole("button",{name:"歌唱練習を開く"}).isVisible(),false);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await p.screenshot({path:"artifacts/prc-video-ui/registered-mobile.png",fullPage:true});
    await p.evaluate(()=>window.dispatchEvent(new Event("pagehide")));assert.equal(await p.locator("iframe").count(),0);
   }else if(variant==="not_found"){
    await p.getByText("練習する動画が見つかりませんでした。").waitFor();
    assert.equal(await p.locator("iframe").count(),0);
    assert.equal(await p.locator("[data-video-confirm]").isVisible(),false);
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
   }else if(variant==="denied"){
    await p.getByText("この機能は現在利用できません。").waitFor();
    assert.equal(await p.locator("iframe").count(),0);assert.equal(await p.evaluate(()=>window.calls.length),0);
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
   }else if(variant==="no_record"){
    await p.getByText("練習する曲を選択してください。").waitFor();
    assert.equal(await p.locator("iframe").count(),0);assert.equal(await p.evaluate(()=>window.calls.length),0);
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
   }else{
    await p.waitForFunction(()=>window.legacyOpened===1);
    assert.equal(await p.evaluate(()=>window.calls.length),0);
   }
   await p.close();
  }
  // Inject only original synthetic note data into the test copy of the
  // catalog; use the real access gate, legacy clock and production origin.
  const notes={schema:"prc-notes-v1",title:"試験曲",coverage:"complete",videoId:first,lengthMs:4000,timeUnit:"ms",pitchUnit:"midi",records:[{start:0,duration:500,pitch:60},{start:1000,duration:500,pitch:62}]};
  const pair={videoId:first,lengthMs:4000,rightsVerified:true,alignmentVerified:true,publicationVerified:true,notes};
  const pitchFixture=toData(fs.readFileSync("prc-practice-pitch.js","utf8").replace("const approvedPairs=Object.freeze([]);","const approvedPairs=Object.freeze("+JSON.stringify([pair])+");"));
  const integrationFixture=toData(fs.readFileSync("practice-video-integration.js","utf8").replace("./prc-video-client.js",clientModule).replace("./prc-video-picker.js?v=prc-ui19",picker).replace("./prc-practice-pitch.js?v=prc-pitch-v1",pitchFixture));
  const accessFixture=toData(fs.readFileSync("practice-access.js","utf8").replace("./analysis-song-picker.js?v=prc-ui19",songPicker).replace("./prc-diagnostic.js?v=diag3",diagnostic).replace("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm",toData("export const createClient=()=>window.fixtureClient;")).replace("./practice-video-integration.js?v=prc-unified-v5",integrationFixture).replace("./prc-video-client.js",clientModule));
  const p=await browser.newPage({viewport:{width:375,height:812}});
  await p.route("https://chiuney.github.io/**",r=>r.fulfill({body:fixtureHtml,contentType:"text/html"}));
  await p.route("https://www.youtube.com/**",r=>r.fulfill({body:"<html><body>synthetic player</body></html>",contentType:"text/html"}));
  await p.goto("https://chiuney.github.io/karaoke-log-dev/practice-preview.html#"+new URLSearchParams({song:"試験曲",artist:"試験歌手",recordId}));
  await p.addScriptTag({content:rawHtml.match(/<script>([\s\S]*?)<\/script>/)[1]});
  await p.evaluate(async ({url,recordId,first,second,winner})=>{
   window.calls=[];window.features=0;
   window.fetch=async(url,opts)=>{if(String(url).endsWith("/functions/v1/owner-dashboard"))return {ok:true,json:async()=>({records:[{recordId:"12345678-1234-1234-1234-123456789abc",song:"試験曲",artist:"試験歌手",isVisible:true}]})};const body=JSON.parse(opts.body);window.calls.push(body);return {ok:true,json:async()=>body.action==="lookup"?{kind:"candidate",videoId:first,candidateIds:[first,second]}:{kind:"registered",videoId:winner}};};
   window.fixtureClient={supabaseUrl:"https://hwvjkzxjxkxuyhhetbfl.supabase.co",auth:{getSession:async()=>({data:{session:{access_token:"synthetic",user:{id:"synthetic-owner"}}}}),onAuthStateChange(){}},rpc:async(name)=>{if(name==='prc_practice_v2_enabled')return {data:false};window.features++;return {data:["singing_practice"]};}};
   window.emit=(info,variant="valid")=>{
    const f=document.querySelector("iframe"),widgetId=new URL(f.src).searchParams.get("widgetid");
    window.dispatchEvent(new MessageEvent("message",{source:variant==="source"?window:f.contentWindow,origin:variant==="origin"?"https://evil.example":"https://www.youtube.com",data:JSON.stringify({channel:"widget",id:variant==="widget"?"99999":widgetId,event:"infoDelivery",info})}));
   };
   await import(url);
  },{url:accessFixture,recordId,first,second,winner});
  await p.waitForFunction(()=>window.features===1);
  const bar=p.locator("[data-prc-pitch]"),pf=p.locator("iframe");
  await pf.waitFor();
  await p.waitForFunction(()=>!document.querySelector("[data-video-confirm]").disabled);
  assert.equal(await bar.isVisible(),false);
  const u=new URL(await pf.getAttribute("src"));
  assert.equal(u.searchParams.get("enablejsapi"),"1");assert.equal(u.searchParams.get("origin"),"https://chiuney.github.io");assert.equal(u.searchParams.get("autoplay"),"0");
  const info={videoData:{video_id:first},duration:4,currentTime:.25,playerState:1};
  for(const variant of ["source","origin","widget"]){await p.evaluate(([i,v])=>window.emit(i,v),[info,variant]);assert.equal(await bar.isVisible(),false);}
  await p.evaluate(i=>window.emit({...i,duration:20}),info);assert.equal(await bar.isVisible(),false);
  await p.evaluate(i=>window.emit(i),info);assert.equal(await bar.isVisible(),true);
  assert.equal(await bar.locator("rect.active").count(),1);
  assert.equal(await p.locator("#songTrigger b").textContent(),"試験曲");
   assert.equal(await p.locator("#songTrigger small").textContent(),"試験歌手");
  assert.equal(await p.getByText("利用権限を確認中…",{exact:true}).isVisible(),false);
  assert.equal(await p.getByRole("button",{name:"歌唱練習を開く"}).isVisible(),false);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.screenshot({path:"artifacts/prc-video-ui/pitch-mobile.png",fullPage:true});
  await p.evaluate(i=>window.emit({...i,currentTime:1.25,playerState:2}),info);
  assert.equal(await bar.locator("rect.active").count(),1);
  await p.evaluate(i=>window.emit({...i,videoData:{video_id:"zzzzzzzzzzz"}}),info);assert.equal(await bar.isVisible(),false);
  await p.evaluate(i=>window.emit(i),info);assert.equal(await bar.isVisible(),true);
  await p.waitForFunction(()=>document.querySelector("[data-prc-pitch]").hasAttribute("hidden"),{},{timeout:6000});
  await p.getByRole("button",{name:"別の候補"}).click();
  assert.equal(await bar.count(),0);
  assert.equal(await pf.getAttribute("src"),"https://www.youtube.com/embed/"+second+"?autoplay=0&controls=1&playsinline=1");
  await p.getByRole("button",{name:"別の候補"}).click();
  await p.waitForFunction(()=>!document.querySelector("[data-video-confirm]").disabled);
  await p.locator("[data-video-confirm]").click();
  await p.getByText("先に登録された共通動画を表示しました。").waitFor();
  assert.equal(await bar.count(),0);
  assert.equal(await pf.getAttribute("src"),"https://www.youtube.com/embed/"+winner+"?autoplay=0&controls=1&playsinline=1");
  await p.evaluate(()=>window.dispatchEvent(new Event("pagehide")));assert.equal(await pf.count(),0);assert.equal(await bar.count(),0);await p.close();
  console.log("PRC video and conditional pitch UI: passed");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
