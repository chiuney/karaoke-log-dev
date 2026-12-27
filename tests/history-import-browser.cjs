// Browser layout/navigation regression, using synthetic records and mocked auth/API only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),owner=require('../owner-projection.js');
const rows=[
 {id:'visible',registration_no:1,is_visible:true,artist:'Example',title:'Sample',score:90,date_precision:'date',sung_date:'2026-12-01',scoring_method:'分析採点マスター'},
 {id:'hidden',registration_no:2,is_visible:false,artist:'Example',title:'Hidden sample',score:85,date_precision:'date',sung_date:'2026-12-02',scoring_method:'分析採点マスター'}
];
const records=core.adaptRecords(rows),payload=owner.ownerProjection(records,core.computeRecords(records,analysis));
const root=path.resolve(__dirname,'..'),mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.tsv':'text/plain','.png':'image/png','.svg':'image/svg+xml'};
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
  fs.mkdirSync('artifacts/history-import',{recursive:true});
  for(const width of [320,375,390,430]){
   const context=await browser.newContext({viewport:{width,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   const page=await context.newPage(),errors=[],requests=[];
   page.on('pageerror',e=>errors.push(e.message));
   // No actual JOYSOUND or Supabase traffic is allowed, including accidental navigation.
   await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===base){
     if(u.pathname.startsWith('/fixture-rpc/')){
      const name=u.pathname.split('/').at(-1);requests.push(name);
      return route.fulfill({json:{data:name==='get_my_features'?['home','repertoire','analysis','history','score_import','guest_share']:{display_name:'テスト'},error:null}});
     }
     return route.continue();
    }
    if(u.hostname==='cdn.jsdelivr.net')return route.fulfill({contentType:'text/javascript',body:`
     export function createClient(){const session={access_token:'synthetic',user:{id:'synthetic-owner'}};return {auth:{getSession:async()=>({data:{session}}),onAuthStateChange(fn){setTimeout(()=>fn('INITIAL_SESSION',session),0)}},rpc:async(name)=>{const r=await fetch('/fixture-rpc/'+name);return await r.json()}}}
    `});
    if(u.hostname==='hwvjkzxjxkxuyhhetbfl.supabase.co'){
     requests.push(u.pathname.split('/').at(-1));return route.fulfill({json:payload});
    }
    requests.push('unexpected external: '+u.hostname);return route.abort();
   });
   await page.goto(base);await page.locator('[data-account]').waitFor({state:'visible'});
   const link=page.locator('.history-import-link'),row=page.locator('.history-view-nav'),hidden=page.locator('.history-view-trigger');
   assert.equal(await link.count(),0);
   await page.locator('[data-page="history"]').click();
   await link.waitFor({state:'visible'});
   assert.equal(await link.count(),1);
   assert.equal(await link.getAttribute('href'),'import-unified.html?v=8');
   const a=await link.boundingBox(),b=await hidden.boundingBox(),r=await row.boundingBox();
   assert.ok(a.height>=44&&b.height>=44,'touch targets: '+width);
   assert.ok(Math.abs(a.x-r.x)<=1&&a.x+a.width<b.x&&Math.abs(b.x+b.width-r.x-r.width)<=1,'left/right placement: '+width);
   assert.ok(a.y>=r.y&&b.y>=r.y&&a.y+a.height<=r.y+r.height+1&&b.y+b.height<=r.y+r.height+1,'single row: '+width);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow: '+width);
   await page.screenshot({path:'artifacts/history-import/'+width+'-history.png'});
   await hidden.click();
   assert.equal(await link.count(),0);
   assert.match(await hidden.innerText(),/戻る/);
   const hiddenRow=await row.boundingBox();
   assert.ok(Math.abs(hiddenRow.height-r.height)<=1,'existing row height: '+width);
   await hidden.click();
   await link.waitFor({state:'visible'});
   const before=requests.length;
   await link.click();
   await page.waitForURL(base+'/import-unified.html?v=8');
   await page.locator('#repeat').waitFor({state:'visible'});
   assert.equal(await page.locator('#guide').isVisible(),false);
   assert.equal(await page.locator('#repeat a[href*="utasuki.joysound.com"]').count(),1);
   await page.locator('#setup').click();
   await page.locator('[data-step="1"]').waitFor({state:'visible'});
   assert.equal(await page.locator('#repeat').isVisible(),false);
   await page.locator('#back').click();
   await page.locator('#repeat').waitFor({state:'visible'});
   assert.deepEqual(requests.slice(before),['get_my_features'],'only feature permission lookup caused by navigation');
   assert.deepEqual(errors,[]);
   await context.close();
  }
  console.log('History import browser: 320/375/390/430px, 44px targets, one row, hidden-history return, normal import and initial setup entry passed');
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
