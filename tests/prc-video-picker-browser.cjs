// Synthetic browser fixture. Never contact YouTube or real Supabase.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs");
const toData=x=>"data:text/javascript;base64,"+Buffer.from(x).toString("base64");
const clientModule=toData(fs.readFileSync("prc-video-client.js","utf8"));
const picker=toData(fs.readFileSync("prc-video-picker.js","utf8"));
const integration=toData(fs.readFileSync("practice-video-integration.js","utf8").replace("./prc-video-client.js",clientModule).replace("./prc-video-picker.js?v=rev215-practice-ui-v2",picker));
const access=toData(fs.readFileSync("practice-access.js","utf8").replace("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm",toData("export const createClient=()=>window.fixtureClient;")).replace("./practice-video-integration.js?v=rev215-practice-ui-v2",integration).replace("./prc-video-client.js",clientModule));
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
   window.fetch=async(_,opts)=>{const body=JSON.parse(opts.body);window.calls.push(body);return {ok:true,json:async()=>body.action==="lookup"?{kind:"candidate",videoId:first,candidateIds:[first,second]}:{kind:"registered",videoId:winner}};};
   const {connectPracticeVideo}=await import(url);const client={supabaseUrl:origin,auth:{getSession:async()=>({data:{session:{access_token:"synthetic"}}})}};
   window.controller=new AbortController();
   connectPracticeVideo({client,projectOrigin:origin,host:document.querySelector("main"),recordId,allowed:()=>window.allowed,signal:window.controller.signal});
  },{url:integration,origin,recordId,first,second,winner});
  const confirm=page.getByRole("button",{name:"この動画を登録する"}),frame=page.locator("iframe");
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
  for(const variant of ["candidate","registered","not_found","denied","no_record","isolated_developer"]){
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
    window.fixtureClient={supabaseUrl:variant==="isolated_developer"?isolation:production,auth:{getSession:async()=>({data:{session:{access_token:"synthetic"}}}),onAuthStateChange(){}},rpc:async()=>{window.featureChecks++;return {data:variant==="denied"?[]:["singing_practice"]};}};
    window.fetch=async(_,opts)=>{window.calls.push(JSON.parse(opts.body));return {ok:true,json:async()=>variant==="not_found"?{kind:"not_found"}:variant==="candidate"?{kind:"candidate",videoId:first,candidateIds:[first]}:{kind:"registered",videoId:first}};};
    await import(url);
   },{url:access,variant,first});
   await p.waitForFunction(()=>window.featureChecks===1);
   if(variant==="candidate"){
    const confirm=p.getByRole("button",{name:"この動画を登録する"});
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
    await p.getByText("登録済みの動画",{exact:true}).waitFor();
    assert.equal(await p.locator("iframe").count(),1);
    assert.equal(await p.locator("iframe").getAttribute("src"),"https://www.youtube.com/embed/"+first+"?autoplay=0&controls=1&playsinline=1");
    assert.equal(await p.getByRole("button",{name:"この動画を登録する"}).isVisible(),false);
    assert.equal(await p.getByRole("checkbox").count(),0);
    assert.equal(await p.getByRole("link",{name:/カラオケログへ戻る/}).count(),1);
    assert.equal(await p.getByText("試験曲 ／ 試験歌手",{exact:true}).isVisible(),true);
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
    assert.deepEqual(await p.evaluate(()=>window.calls.map(x=>x.action)),["lookup"]);
    assert.equal(await p.getByRole("link",{name:"YouTubeで動画を検索"}).isVisible(),false);
    assert.equal(await p.getByRole("button",{name:"歌唱練習を開く"}).isVisible(),false);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await p.screenshot({path:"artifacts/prc-video-ui/registered-mobile.png",fullPage:true});
    await p.evaluate(()=>window.dispatchEvent(new Event("pagehide")));assert.equal(await p.locator("iframe").count(),0);
   }else if(variant==="not_found"){
    await p.getByText("一致する動画が見つかりませんでした。").waitFor();
    assert.equal(await p.locator("iframe").count(),0);
    assert.equal(await p.getByRole("button",{name:"この動画を登録する"}).isVisible(),false);
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
   }else if(variant==="denied"){
    await p.getByText("この機能は現在利用できません。").waitFor();
    assert.equal(await p.locator("iframe").count(),0);assert.equal(await p.evaluate(()=>window.calls.length),0);
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
   }else if(variant==="no_record"){
    await p.getByText("分析画面から曲を選択してください。").waitFor();
    assert.equal(await p.locator("iframe").count(),0);assert.equal(await p.evaluate(()=>window.calls.length),0);
    assert.equal(await p.evaluate(()=>window.legacyOpened),0);
   }else{
    await p.waitForFunction(()=>window.legacyOpened===1);
    assert.equal(await p.evaluate(()=>window.calls.length),0);
   }
   await p.close();
  }
  console.log("PRC simplified browser UI, authorization, candidate switching, race and registered reuse: passed");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
