// Local Chromium/Playwright browser regression. Only synthetic RPC/Edge responses;
// CDN is intercepted and all other external requests are blocked. No real accounts.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),owner=require('../owner-projection.js'),guestAnalysis=require('../guest-analysis.js'),projection=require('../guest-projection.js');
const rows=[{id:'fixture',registration_no:1,is_visible:true,artist:'Fixture artist',title:'Fixture song',score:88,date_precision:'date',sung_date:'2026-12-01',scoring_method:'分析採点マスター',scoring_details:{pitch:35,stability:26,long_tone:9,dynamics:14,technique:4}}];
const records=core.adaptRecords(rows),ownerPayload=owner.ownerProjection(records,core.computeRecords(records,analysis)),guestPayload={displayName:'テスト',dashboard:projection.guestProjection(core.computeRecords(records,guestAnalysis))};
const root=path.resolve(__dirname,'..'),mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png','.tsv':'text/plain'};
const token='12345678-1234-4234-8234-123456789abc';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.STARTUP_CHROMIUM_PATH?{executablePath:process.env.STARTUP_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  const base='http://127.0.0.1:'+server.address().port;fs.mkdirSync('artifacts/startup',{recursive:true});
  async function fixture({width=375,height=812,session=true,block=null,low=false,motion='no-preference',offline=false,guestBlock=false}={}){
   const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:motion});
   const page=await context.newPage(),requests=[],external=[];let fail=offline,hold=low,blocked=block,guestFailed=guestBlock;
   await context.route('**/*',async route=>{
    const url=route.request().url(),u=new URL(url);
    if(url.startsWith(base)){
     if(blocked&&u.pathname.endsWith(blocked)){return route.abort()}
     if(u.pathname.startsWith('/fixture-rpc/')){
      const n=u.pathname.split('/').at(-1);requests.push(n);
      return route.fulfill({json:{data:n==='get_my_features'?['dashboard_home','dashboard_repertoire','dashboard_analysis','dashboard_history','singing_practice']:{display_name:'テスト'},error:null}});
     }
     return route.continue();
    }
    if(u.hostname==='cdn.jsdelivr.net'){
     requests.push('cdn');
     return route.fulfill({contentType:'text/javascript',body:`export function createClient(){const session=${session?JSON.stringify({access_token:'synthetic',user:{id:'synthetic-owner'}}):'null'};return {auth:{getSession:async()=>({data:{session}}),onAuthStateChange(fn){setTimeout(()=>fn('INITIAL_SESSION',session),0)},signOut:async()=>({error:null})},rpc:async(name)=>{const r=await fetch('/fixture-rpc/'+name);return r.json()}}}`});
    }
    if(u.hostname==='hwvjkzxjxkxuyhhetbfl.supabase.co'){
     const n=u.pathname.split('/').at(-1);requests.push(n);
     while(hold)await sleep(15);
     if(fail||guestFailed&&n==='guest-dashboard')return route.abort();
     return route.fulfill({json:n==='guest-dashboard'?guestPayload:ownerPayload});
    }
    external.push(u.hostname);return route.abort();
   });
   await page.addInitScript(()=>{window.startupFrames=[];function sample(){if(document.body){const visible=id=>{const e=document.getElementById(id);return !!e&&getComputedStyle(e).display!=='none'&&!e.hidden};window.startupFrames.push([visible('startup'),visible('gate'),visible('app'),visible('account')])}requestAnimationFrame(sample)}requestAnimationFrame(sample)});
   return {context,page,requests,external,release(){hold=false;fail=false;blocked=null;guestFailed=false}};
  }
  async function visible(p,id){await p.locator(id).waitFor({state:'visible',timeout:8000})}
  async function assertPending(p){await visible(p,'#startup');assert.equal(await p.locator('#gate').isVisible(),false);assert.equal(await p.locator('#app').isVisible(),false);assert.equal(await p.locator('#account').isVisible(),false);}
  async function noDouble(p){const frames=await p.evaluate(()=>window.startupFrames);assert.ok(frames.every(f=>!(f[0]&&(f[1]||f[2]||f[3]))));}
  for(const [width,height] of [[375,812],[320,568],[812,375]]){
   const h=await fixture({width,height,low:true,motion:width===320?'reduce':'no-preference'});const p=h.page;
   await p.goto(base,{waitUntil:'commit'});await assertPending(p);
   await p.waitForFunction(()=>document.querySelector('#startup .startup-brand').getBoundingClientRect().width===78);
   const dims=await p.evaluate(()=>({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,innerWidth,innerHeight,animation:getComputedStyle(document.querySelector('.startup-spinner')).animationName}));
   assert.ok(dims.width<=dims.innerWidth+1&&dims.height<=dims.innerHeight+1,JSON.stringify(dims));
   if(width===320)assert.equal(dims.animation,'none');
   await p.screenshot({path:`artifacts/startup/pending-${width}x${height}.png`});
   h.release();await visible(p,'#app');assert.equal(await p.locator('#startup').isVisible(),false);await noDouble(p);
   assert.equal(h.requests.filter(n=>n==='owner-dashboard').length,1);assert.deepEqual(h.external,[]);
   await h.context.close();console.log(`PASS owner startup/viewport ${width}x${height}`,JSON.stringify(dims));
  }
  {
   const h=await fixture({session:false});await h.page.goto(base);await visible(h.page,'#login');assert.equal(await h.page.locator('#startup').isVisible(),false);assert.equal(h.requests.includes('owner-dashboard'),false);await noDouble(h.page);await h.context.close();console.log('PASS normal unauthenticated gate');
  }
  {
   const h=await fixture({offline:true});await h.page.goto(base);await visible(h.page,'#startup-error');assert.equal(await h.page.locator('#gate').isVisible(),false);
   assert.ok((await h.page.locator('#startup-retry').boundingBox()).height>=44);
   await h.page.screenshot({path:'artifacts/startup/error.png'});
   h.release();await h.page.locator('#startup-retry').click();await visible(h.page,'#app');await h.context.close();console.log('PASS network error and fresh-document recovery');
  }
  for(const blocked of ['entry.js','guest-entry.js']){
   const h=await fixture({block:blocked});
   await h.page.goto(base+(blocked==='guest-entry.js'?'#share='+token:''));await visible(h.page,'#startup-error');
   if(blocked==='guest-entry.js')assert.ok(h.page.url().endsWith('#share='+token));
   h.release();await h.page.locator('#startup-retry').click();await visible(h.page,'#app');
   if(blocked==='guest-entry.js'){assert.equal(h.requests.includes('owner-dashboard'),false);assert.equal(h.requests.filter(n=>n==='guest-dashboard').length,1);}
   await h.context.close();console.log('PASS missing '+blocked+' recovery');
  }
  {
   const h=await fixture({guestBlock:true});await h.page.goto(base+'#share='+token);await visible(h.page,'#startup-error');
   assert.equal(await h.page.evaluate(()=>sessionStorage.getItem('karaokeActiveShareV1')),token);h.release();await h.page.locator('#startup-retry').click();await visible(h.page,'#app');
   assert.equal(h.requests.includes('owner-dashboard'),false);await h.context.close();console.log('PASS saved share target preserved on network failure');
  }
  {
   const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:375,height:812}});
   const p=await ctx.newPage();await p.goto(base);await visible(p,'#startup');await visible(p,'noscript p');assert.equal(await p.locator('#gate').isVisible(),false);assert.equal(await p.locator('#startup-wait').isVisible(),false);await ctx.close();console.log('PASS JavaScript disabled fallback');
  }
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
