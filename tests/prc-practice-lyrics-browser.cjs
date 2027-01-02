// Local synthetic DOM test. No requests to YouTube, LRCLIB, or Supabase.
const assert=require("node:assert/strict"),fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,"..");
const fixture=`<!doctype html><meta charset="utf-8"><main id="host"></main><script type="module">
import {parseSyncedLyrics} from '/prc-practice-core.js';
import {mountPracticeLyrics} from '/prc-practice-lyrics-view.js';
window.selections=[];window.allowed=true;
const lrc=Array.from({length:11},(_,i)=>'[00:'+String(i*2).padStart(2,'0')+']'+(i===0?'<img src=x> 架空テキスト':'架空行 '+i)).join('\\n');
window.view=mountPracticeLyrics({host:document.getElementById('host'),rows:parseSyncedLyrics(lrc),duration:30,allowed:()=>window.allowed,onSection:i=>window.selections.push(i)});
window.mountPlain=()=>mountPracticeLyrics({host:document.getElementById('host'),plain:'<b>架空歌詞</b>',duration:30,allowed:()=>true,onSection:()=>{}});
</script>`;
(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==="/"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end(fixture);return;}
  if(!["/prc-practice-core.js","/prc-practice-lyrics-view.js","/prc-ui-icons.js"].includes(req.url)){res.writeHead(404).end();return;}
  res.setHeader("Content-Type","text/javascript; charset=utf-8");res.end(fs.readFileSync(path.join(root,req.url.slice(1))));
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const base="http://127.0.0.1:"+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.PRC_CHROMIUM_PATH?{executablePath:process.env.PRC_CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
  const external=[];await page.route("**/*",r=>{if(r.request().url().startsWith(base+"/"))return r.continue();external.push(r.request().url());return r.abort();});
  await page.goto(base);await page.locator(".prc-lyrics-line").first().waitFor();
  const buttons=page.locator(".prc-lyrics-line");
  assert.equal(await buttons.count(),11);assert.equal(await page.locator(".prc-lyrics img").count(),0);assert.match(await buttons.first().textContent(),/\<img src=x\>/);
  await page.evaluate(()=>window.view.setPosition(2.5));assert.equal(await buttons.nth(1).getAttribute("aria-current"),"true");
  await page.evaluate(()=>window.view.beginSelection());await buttons.nth(1).click();await buttons.nth(3).click();await page.getByRole("button",{name:"歌詞範囲を確定"}).click();assert.deepEqual(await page.evaluate(()=>window.selections[0]),{start:2,end:8,requiresManualEnd:false});
  await page.evaluate(()=>window.view.beginSelection());await buttons.last().click();await page.getByRole("button",{name:"歌詞範囲を確定"}).click();assert.deepEqual(await page.evaluate(()=>window.selections[1]),{start:20,end:null,requiresManualEnd:true});
  assert.equal(await page.locator(".prc-lyrics-follow").getAttribute("aria-pressed"),"true");
  await page.evaluate(()=>{window.view.setFollow(true);document.querySelector(".prc-lyrics-lines").scrollTop=0;window.view.setPosition(20.5);});
  assert.equal(await buttons.last().isVisible(),true);
  await page.evaluate(()=>{window.view.setFollow(false);document.querySelector(".prc-lyrics-lines").scrollTop=0;window.view.setPosition(18.5);});
  assert.equal(await page.locator(".prc-lyrics-lines").evaluate(e=>e.scrollTop),0);
  await page.evaluate(()=>{window.allowed=false;window.view.setPosition(1);});
  assert.equal(await page.locator(".prc-lyrics").count(),0);
  await page.evaluate(()=>window.plainView=window.mountPlain());assert.equal(await page.locator(".prc-lyrics p").textContent(),"<b>架空歌詞</b>");assert.equal(await page.locator(".prc-lyrics b").count(),0);
  await page.evaluate(()=>window.plainView.destroy());assert.equal(await page.locator(".prc-lyrics").count(),0);
  assert.deepEqual(external,[]);console.log("PRC lyrics view: synthetic DOM pass; external requests 0");
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
