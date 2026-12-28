// Synthetic browser fixture, not a real API or YouTube connection.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs");
const toData=x=>"data:text/javascript;base64,"+Buffer.from(x).toString("base64");
(async()=>{
 const browser=await chromium.launch({headless:true, ...(process.env.PRC_CHROMIUM?{executablePath:process.env.PRC_CHROMIUM}:{})});
 try{
  const page=await browser.newPage();
  await page.route("https://www.youtube.com/**",route=>route.fulfill({body:"<html>synthetic</html>",contentType:"text/html"}));
  await page.setContent('<main><section class="prc-card"><label><input data-yt-id></label><label><input type="checkbox" data-yt-rights>利用権限</label><button data-yt-open>動画を表示</button><button data-yt-close>閉じる</button><div data-yt-direct hidden></div></section></main>');
  const client=toData(fs.readFileSync("prc-video-client.js","utf8")),picker=toData(fs.readFileSync("prc-video-picker.js","utf8"));
  const integration=toData(fs.readFileSync("practice-video-integration.js","utf8").replace("./prc-video-client.js",client).replace("./prc-video-picker.js",picker));
  await page.evaluate(async url=>{
   const preview=document.querySelector("[data-yt-direct]"),input=document.querySelector("[data-yt-id]");
   document.querySelector("[data-yt-close]").onclick=()=>{preview.hidden=true;preview.replaceChildren();};
   document.querySelector("[data-yt-open]").onclick=()=>{const iframe=document.createElement("iframe");iframe.src="https://www.youtube.com/embed/"+input.value;preview.hidden=false;preview.replaceChildren(iframe);};
   window.calls=[];const origin="https://mpewcakridmkfwefcilm.supabase.co";
   window.fetch=async(_,opts)=>{const body=JSON.parse(opts.body);window.calls.push(body);return {ok:true,json:async()=>body.action==="lookup"?{kind:"candidate",videoId:"aaaaaaaaaaa",candidateIds:["aaaaaaaaaaa","bbbbbbbbbbb"]}:{kind:"registered",videoId:body.videoId}};};
   const {connectPracticeVideo}=await import(url);const client={supabaseUrl:origin,auth:{getSession:async()=>({data:{session:{access_token:"synthetic"}}})}};
   window.controller=new AbortController();
   connectPracticeVideo({client,projectOrigin:origin,host:document.querySelector("main"),recordId:"12345678-1234-1234-1234-123456789abc",allowed:()=>true,signal:window.controller.signal});
  },integration);
  const confirm=page.getByRole("button",{name:"この動画を登録する"}),check=page.getByLabel("内容を確認し、この曲の動画として登録します");
  await confirm.waitFor();assert.equal(await confirm.isDisabled(),true);
  await page.getByText("利用権限",{exact:true}).click();
  await page.getByRole("button",{name:"動画を表示"}).click();
  await page.waitForFunction(()=>!document.querySelector(".prc-inline input").disabled);
  assert.equal(await confirm.isDisabled(),true);await check.check();assert.equal(await confirm.isEnabled(),true);
  await page.getByRole("button",{name:"別の候補"}).click();assert.equal(await check.isChecked(),false);assert.equal(await confirm.isDisabled(),true);
  await page.waitForFunction(()=>!document.querySelector(".prc-inline input").disabled);
  await check.check();await confirm.click();await page.getByText("動画を登録しました。").waitFor();
  assert.equal(await confirm.isVisible(),false);
  assert.deepEqual(await page.evaluate(()=>window.calls.map(x=>[x.action,x.videoId??null])),[["lookup",null],["confirm","bbbbbbbbbbb"]]);
  console.log("PRC picker browser fixture: passed");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
