const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{const browser=await ({chromium,webkit}[process.env.PRC_BROWSER_ENGINE||'chromium']).launch();try{
const page=await browser.newPage(),external=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',async route=>{const u=new URL(route.request().url()),name=u.pathname.slice(1);if(u.origin!=='https://trial.invalid'||!(/^prc-[a-z0-9-]+\.(js|html)$/.test(name)||name==='prc-isolated-email/auth.js')){external.push(u.href);return route.abort();}return route.fulfill({contentType:name.endsWith('.html')?'text/html':'text/javascript',body:fs.readFileSync(path.join(__dirname,'..',name))});});
await page.goto('https://trial.invalid/prc-uni35-comparison.html');
assert.equal(await page.locator('#start').isDisabled(),true);assert.equal(await page.locator('iframe').count(),0);
assert.equal(await page.locator('#acquire').isDisabled(),true);
assert.equal(await page.locator('#private-use').isDisabled(),true);
const result=await page.evaluate(async()=>{
 const {createComparisonAuth}=await import('./prc-uni35-auth.js');
 const {FIXTURE_ID,FIXTURE_EMAIL}=await import('./prc-isolated-email/auth.js');
 let authNow=1000000,revoked=0;
 const user={id:FIXTURE_ID,email:FIXTURE_EMAIL,is_anonymous:false};
 const makeAuth=(u=user,features=['singing_practice'])=>createComparisonAuth({now:()=>authNow,onRevoke:()=>revoked++,createClient:()=>({auth:{signInWithPassword:async()=>({data:{user:u,session:{user:u,access_token:'mock',expires_at:1002}}}),getUser:async()=>({data:{user:u}}),signOut:async()=>({})},rpc:async name=>({data:name==='get_my_features'?features:[{feature_key:'singing_practice',release_status:'on'}]})})});
 const a=makeAuth();if(a.allowed())throw Error('unauthenticated');
 await a.login('mock');if(!a.allowed())throw Error('fixture denied');
 await a.logout();if(a.allowed())throw Error('logout');
 await a.login('mock');authNow=1003000;if(a.allowed())throw Error('expiry');a.revoke();authNow=1000000;
 for(const bad of [makeAuth({...user,id:'other'}),makeAuth(user,[])]){let denied=false;try{await bad.login('mock')}catch{denied=true}if(!denied||bad.allowed())throw Error('unauthorized');bad.revoke();}

 const {createLimitedMaterialLoader}=await import('./prc-uni39-limited-loader.js');
 const ids=[1883831,11373028];
 const fixture={id:ids[0],trackName:'ミュージック',artistName:'サカナクション',duration:323,instrumental:false,syncedLyrics:'[00:00.00]架空行A\n[00:02.00]架空行B'};
 const response=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}});
 const reject=async(fn)=>{try{await fn()}catch{return}throw Error('expected rejection')};
 let calls=0;
 const make=(fetcher,authorized=()=>true)=>createLimitedMaterialLoader({fetcher,authorized});
 const loader=make(async()=>{calls++;return response(fixture)});
 const material=await loader.get(ids[0]);
 if(material.rowCount!==2||material.selectedId!==null||material.canMeasure||material.productSelectionAllowed)throw Error('material gate');
 await reject(()=>loader.get(ids[0]));await reject(()=>loader.get(ids[1]));if(calls!==1)throw Error('duplicate');
 for(const bad of [{...fixture,id:ids[1]},{...fixture,artistName:'wrong'},{...fixture,duration:300},{...fixture,syncedLyrics:null},{...fixture,syncedLyrics:'invalid'}]){
 const l=make(async()=>response(bad));await reject(()=>l.get(ids[0]));await reject(()=>l.get(ids[1]));
 }
 for(const status of [429,500]){const l=make(async()=>response({},status));await reject(()=>l.get(ids[0]));await reject(()=>l.get(ids[1]));}
 const interrupted=make(async()=>{throw Error('network')});await reject(()=>interrupted.get(ids[0]));await reject(()=>interrupted.get(ids[1]));
 const denied=make(async()=>{throw Error('unexpected fetch')},()=>false);await reject(()=>denied.get(ids[0]));
 const fallback=make(async url=>url.endsWith(String(ids[0]))?response({},404):response({...fixture,id:ids[1]}));await reject(()=>fallback.get(ids[0]));if((await fallback.get(ids[1])).id!==ids[1])throw Error('fallback');

 const {createComparisonTrial,VIDEO_ID,CANDIDATE_IDS}=await import('./prc-uni35-comparison-trial.js');
 let time=1,state=2,rate=1,duration=323,visible=true,allowed=true,clock=0,id=VIDEO_ID;
 const host=document.getElementById('lyrics'),stops=[];
 const player={getVideoUrl:()=> 'https://www.youtube.com/watch?v='+id,getCurrentTime:()=>time,getDuration:()=>duration,getPlayerState:()=>state,getPlaybackRate:()=>rate,getAvailablePlaybackRates:()=>[1,2],seekTo:t=>{time=t},setPlaybackRate:r=>{rate=r},playVideo:()=>{state=1},pauseVideo:()=>{state=2}};
 const t=createComparisonTrial({host,player,allowed:()=>allowed,visible:()=>visible,contentControlAllowed:()=>true,now:()=>clock,onStop:r=>stops.push(r)});
 const m={id:CANDIDATE_IDS[0],videoId:VIDEO_ID,mode:'comparison_only',canMeasure:false,productSelectionAllowed:false,selectedId:null,sourceVerified:true,rowsVerified:true,reuseAuthorized:true,lrc:'[00:00.00]架空行A\n[00:02.00]架空行B\n[00:04.00]架空行C'};
 const check=(ok,msg)=>{if(!ok)throw Error(msg)},current=()=>host.querySelector('[aria-current=true]')?.textContent;
 for(const bad of [{...m,lrc:''},{...m,lrc:'invalid'},{...m,sourceVerified:false},{...m,id:0},{...m,canMeasure:true},{...m,productSelectionAllowed:true},{...m,selectedId:1}]){let rejected=false;try{t.select(bad)}catch{rejected=true}check(rejected,'bad material accepted');}
 t.select(m);check(current()==='架空行A','initial');t.playPause();check(state===1,'play');t.seek(2.5);clock+=100;t.tick();check(current()==='架空行B','seek');t.rate(2);check(rate===2,'rate');t.playPause();check(state===2,'pause');
 t.rate(1);t.seek(3.8);t.configure({start:2,end:4});t.loop(true);t.playPause();clock+=100;t.tick();time=4.05;clock+=250;t.tick();check(time===2,'loop crossing');clock+=100;t.tick();t.loop(false);t.playPause();
 t.select({...m,id:CANDIDATE_IDS[1]});check(t.getState().comparisonCandidateId===CANDIDATE_IDS[1]&&t.getState().selectedId===null&&!t.getState().canMeasure&&!t.getState().productSelectionAllowed,'selection isolation');
 duration=324;check(t.tick()===null,'duration stop');duration=323;t.select(m);visible=false;check(t.tick()===null,'hidden stop');visible=true;t.select(m);id='aaaaaaaaaaa';check(t.tick()===null,'identity stop');id=VIDEO_ID;t.select(m);check(t.getState().comparisonCandidateId===m.id,'recovery');t.destroy();return true;
});assert.equal(result,true);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('UNI-37 comparison mock PASS');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
