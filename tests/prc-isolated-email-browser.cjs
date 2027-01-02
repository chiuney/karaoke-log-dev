// Local synthetic rendering only. Never navigate to or contact the live Pages/Supabase origin.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const root=path.resolve(__dirname,'..');
const engine=process.env.PRC_BROWSER_ENGINE==='webkit'?webkit:chromium;
const entry='prc-isolated-email/entry.js';
const stub=`import {mountEmailEvaluation,FIXTURE_ID,FIXTURE_EMAIL,ISOLATED_ORIGIN} from './auth.js';
const user={id:FIXTURE_ID,email:FIXTURE_EMAIL,is_anonymous:false};
const client={supabaseUrl:ISOLATED_ORIGIN,auth:{
 signInWithPassword:async ({email,password})=>{if(email!==FIXTURE_EMAIL||password!=='synthetic-only')throw Error('BAD_TEST_INPUT');return {data:{user,session:{user,access_token:'synthetic-token',expires_at:Date.now()/1000+600}}};},
 getUser:async()=>({data:{user}}),signOut:async()=>({error:null})},
 rpc:async name=>({data:name==='get_my_features'?['singing_practice']:[{feature_key:'singing_practice',release_status:'beta'}]})};
const blocked=()=>{throw Error('UNEXPECTED_NETWORK');};
if(new URLSearchParams(window.location.search).has('synthetic')){
 const location={origin:'https://chiuney.github.io',pathname:'/karaoke-log-prc73-trial/prc75-isolated-evaluation/123456789abc/prc-isolated-email/practice-isolated.html',search:'',hash:'#isolatedEvaluation=1'};
 const win={document,addEventListener:window.addEventListener.bind(window),history:{replaceState(_a,_b,hash){location.hash=hash;}}};
 mountEmailEvaluation({createClient:()=>client,win,document,location,fetchImpl:blocked});
}else mountEmailEvaluation({createClient:blocked,fetchImpl:blocked});`;
(async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname.slice(1);
  if(pathname===entry){res.writeHead(200,{'content-type':'text/javascript'});return res.end(stub);}
  const file=path.resolve(root,pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':'text/html'});res.end(fs.readFileSync(file));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await engine.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}}),external=[];
  await page.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort();});
  const url=origin+'/prc-isolated-email/practice-isolated.html';
  await page.goto(url);await page.getByText('許可された隔離評価URLではありません。').waitFor();assert.equal(await page.locator('#email-auth').isVisible(),false);
  await page.goto(url+'?synthetic=1');await page.locator('#email-auth').waitFor();
  await page.locator('#password').fill('synthetic-only');await page.getByRole('button',{name:'ログイン',exact:true}).click();
  await page.getByText('認証・隔離管理者認可を確認しました。評価履歴を指定してください。').waitFor();assert.equal(await page.locator('#password').inputValue(),'');
  await page.locator('#record').fill('12345678-1234-4234-8234-123456789012');await page.getByRole('button',{name:'評価画面を開く'}).click();
  await page.getByRole('heading',{name:'隔離候補評価（読み取り専用）'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'評価を1回実行'}).isDisabled(),true);
  await page.getByRole('button',{name:'ログアウト'}).click();
  await page.getByText('ログアウトしました。').waitFor();assert.equal(await page.locator('#evaluation').isVisible(),false);
  assert.deepEqual(external,[]);console.log('Synthetic isolated email page login, read-only evaluation gate, logout and no external network: pass');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
