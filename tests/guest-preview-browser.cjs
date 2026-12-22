// Real browser / existing CSS, synthetic data only. Run after Playwright browser installation.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),owner=require('../owner-projection.js'),guestAnalysis=require('../guest-analysis.js'),projection=require('../guest-projection.js');
const rows=Array.from({length:70},(_,i)=>({id:'fixture-'+i,registration_no:i+1,is_visible:i!==69,artist:'Artist '+i%4,title:i===69?'Hidden fixture':'Song '+i%9,score:88,date_precision:'date',sung_date:'2026-12-'+String(i%28+1).padStart(2,'0'),scoring_method:'分析採点マスター',scoring_details:{pitch:35,stability:26,long_tone:9,dynamics:14,technique:4}}));
const records=core.adaptRecords(rows),ownerPayload=owner.ownerProjection(records,core.computeRecords(records,analysis)),guestPayload={displayName:'テスト',dashboard:projection.guestProjection(core.computeRecords(records,guestAnalysis))};
const root=path.resolve(__dirname,'..'),mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.tsv':'text/plain','.png':'image/png'};
(async()=>{
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
 try{
  browser=await chromium.launch({headless:true});
  const base='http://127.0.0.1:'+server.address().port;
  fs.mkdirSync('artifacts/guest-preview',{recursive:true});
  for(const width of [320,375,430]){
   const context=await browser.newContext({viewport:{width,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   const page=await context.newPage();let publicState=false;const errors=[],requests=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({contentType:'text/javascript',body:`
   export function createClient(){const session={access_token:'synthetic',user:{id:'synthetic-owner'}};return {auth:{getSession:async()=>({data:{session}}),onAuthStateChange(fn){setTimeout(()=>fn('INITIAL_SESSION',session),0)}},rpc:async(name)=>{const r=await fetch('/fixture-rpc/'+name);return await r.json()}}}
   `}));
   await page.route('**/fixture-rpc/**',route=>{const name=route.request().url().split('/').at(-1);requests.push(name);return route.fulfill({json:{data:name==='get_my_share'?{display_name:'テスト',is_public:publicState,share_token:'12345678-1234-4234-8234-123456789abc'}:{display_name:'テスト'},error:null}})});
   await page.route('https://hwvjkzxjxkxuyhhetbfl.supabase.co/**',route=>{requests.push(route.request().url().split('/').at(-1));return route.fulfill({json:route.request().url().endsWith('guest-dashboard')?guestPayload:ownerPayload})});
   await page.goto(base);await page.locator('[data-account]').waitFor({state:'visible'});
   const settings=async()=>{await page.locator('[data-account]').click();await page.locator('[data-settings-page="share"]').click();await page.locator('#share-preview:enabled').waitFor()};
   await settings();await page.locator('.guest-scope-card').screenshot({path:'artifacts/guest-preview/settings-'+width+'.png'});
   for(const published of [false,true]){
    if(published){await page.reload();publicState=true;await page.locator('[data-account]').waitFor();await settings()}
    const n=requests.length;await page.locator('#share-preview').click();
    await page.locator('[data-preview-exit]').waitFor();assert.equal(await page.locator('[data-targets]').count(),0);assert.equal(await page.locator('[data-page="history"]').count(),0);
    for(const tab of ['home','ranking','detail']){
     await page.locator('[data-page="'+tab+'"]').click();await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await page.waitForTimeout(100);
     const bar=await page.locator('.guest-preview-bar').boundingBox(),exit=await page.locator('[data-preview-exit]').boundingBox(),nav=await page.locator('.tabs').boundingBox();
     assert.ok(bar.y>=-1&&exit.y>=-1&&exit.height>=44&&exit.y+exit.height<nav.y);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     if(tab==='ranking'){const sticky=await page.locator('.ranking-sticky').boundingBox();assert.ok(sticky.y>=bar.y+bar.height-1)}
     await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'artifacts/guest-preview/'+width+'-'+published+'-'+tab+'.png'});
    }
    assert.equal(requests.length,n);await page.locator('[data-preview-exit]').click();await page.locator('#share-preview').waitFor({state:'visible'});
    await page.goForward();await page.locator('[data-preview-exit]').waitFor();assert.equal(await page.locator('[data-page="home"].active').count(),1);
    await page.goBack();await page.locator('#share-preview').waitFor({state:'visible'});
    await page.locator('#share-preview').click();await page.reload();await page.locator('[data-account]').waitFor({state:'visible'});assert.equal(await page.locator('[data-preview-exit]').count(),0);
   }
   assert.deepEqual(errors,[]);await context.close();
  }
  console.log('Guest preview browser: 320/375/430px, public/private, all tabs, sticky controls, back/forward/reload passed');
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
