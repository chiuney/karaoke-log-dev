// Isolated singing-practice fixture only. No credentials or session persistence; no product fallback.
import {mountIsolatedEvaluation} from '../prc-isolated-evaluation.js?v=prc-isolated-eval-v1';
export const ISOLATED_ORIGIN='https://mpewcakridmkfwefcilm.supabase.co';
const PUBLIC_KEY='sb_publishable_6RS2uJrk9yi5CL-dT1Ddgw_TxKoONtt';
export const FIXTURE_ID='5d4618d0-1cf6-47c0-815e-c80b2be29081';
export const FIXTURE_EMAIL='prc-sync-fixture-20270102@example.invalid';
const RECORD=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATH=/^\/karaoke-log-prc73-trial\/prc75-isolated-evaluation\/[0-9a-f]{12}\/prc-isolated-email\/practice-isolated\.html$/;
export function parseEmailRoute(location){
 if(location?.origin!=='https://chiuney.github.io'||!PATH.test(location.pathname??'')||location.search!==''||typeof location.hash!=='string'||!location.hash.startsWith('#'))return null;
 const p=new URLSearchParams(location.hash.slice(1));
 if([...p.keys()].some(k=>!['isolatedEvaluation','recordId'].includes(k))||p.getAll('isolatedEvaluation').length!==1||p.get('isolatedEvaluation')!=='1'||p.getAll('recordId').length>1)return null;
 const recordId=p.get('recordId');
 if(recordId!==null&&!RECORD.test(recordId))return null;
 return {pathname:location.pathname,recordId};
}
export const isFixtureUser=user=>user?.id===FIXTURE_ID&&user.email===FIXTURE_EMAIL&&user.is_anonymous!==true;
export function isolatedAuthFetch(fetchImpl){
 return (input,init={})=>{
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
  const method=(init.method??input?.method??'GET').toUpperCase();
  const allowed=(method==='POST'&&url.pathname==='/auth/v1/token'&&url.search==='?grant_type=password')||
   (method==='GET'&&url.pathname==='/auth/v1/user'&&!url.search)||
   (method==='POST'&&url.pathname==='/auth/v1/logout'&&url.search==='?scope=local')||
   (method==='POST'&&!url.search&&['/rest/v1/rpc/get_my_features','/rest/v1/rpc/list_feature_flags','/rest/v1/rpc/prc_video_record_context'].includes(url.pathname));
  if(url.origin!==ISOLATED_ORIGIN||url.username||url.password||url.hash||!allowed)throw Error('ISOLATED_AUTH_REQUEST_DENIED');
  return fetchImpl(input,{...init,method,redirect:'error',credentials:'omit',cache:'no-store'});
 };
}
export function mountEmailEvaluation({createClient,win=window,doc=win.document,location=win.location,fetchImpl=win.fetch.bind(win),mountEvaluation=mountIsolatedEvaluation,now=Date.now}={}){
 const el=id=>doc.getElementById(id);
 const status=el('status'),form=el('email-auth'),password=el('password'),login=el('login'),logout=el('logout'),recordForm=el('record-form'),record=el('record'),host=el('evaluation');
 const route=parseEmailRoute(location);
 if(!route){status.textContent='許可された隔離評価URLではありません。';return;}
 el('email').value=FIXTURE_EMAIL;record.value=route.recordId??'';
 let current=null,request=null,busy=false,generation=0,expiryTimer=null;
 const context=()=>parseEmailRoute(location);
 const activeRoute=()=>context()?.pathname===route.pathname;
 const valid=()=>current!==null&&!doc.hidden&&activeRoute()&&current.expiresAt>now()/1000;
 const stopEvaluation=()=>{request?.abort();request=null;host.replaceChildren();host.hidden=true;};
 function reset(message){
  generation++;busy=false;current=null;clearTimeout(expiryTimer);expiryTimer=null;
  stopEvaluation();password.value='';form.hidden=!activeRoute();password.disabled=false;login.disabled=false;
  logout.hidden=true;recordForm.hidden=true;status.textContent=message;
 }
 reset('既存の試験資格情報でログインしてください。');
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(busy||current||doc.hidden||!activeRoute())return;
  const secret=password.value;password.value='';
  if(!secret||secret.length>4096){status.textContent='試験資格情報を確認してください。';return;}
  busy=true;login.disabled=true;password.disabled=true;const id=++generation;
  let client;const still=()=>id===generation&&!doc.hidden&&activeRoute();
  try{
   client=createClient(ISOLATED_ORIGIN,PUBLIC_KEY,{auth:{flowType:'pkce',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:isolatedAuthFetch(fetchImpl)}});
   if(client.supabaseUrl!==ISOLATED_ORIGIN)throw Error('AUTH_CONTEXT');
   status.textContent='隔離認証中…';
   const {data,error}=await client.auth.signInWithPassword({email:FIXTURE_EMAIL,password:secret});
   const session=data?.session;
   if(!still())return;
   if(error||!isFixtureUser(data?.user)||!isFixtureUser(session?.user)||!session.access_token||!Number.isFinite(session.expires_at)||session.expires_at<=now()/1000)throw Error('AUTH_DENIED');
   const user=await client.auth.getUser();
   if(!still())return;
   if(user.error||!isFixtureUser(user.data?.user))throw Error('AUTH_DENIED');
   // Authentication success does not grant authorization. The same live gates
   // are also enforced again inside runIsolatedEvaluation for every lookup.
   current={client,expiresAt:session.expires_at,authorized:false};
   form.hidden=true;logout.hidden=false;
   expiryTimer=setTimeout(()=>reset('試験セッションが終了しました。再ログインしてください。'),Math.min(2147483647,Math.max(0,(session.expires_at-now()/1000)*1000)));
   const features=await client.rpc('get_my_features');
   if(!still()||!valid())return;
   if(features.error||!Array.isArray(features.data)||!features.data.includes('singing_practice')){status.textContent='認証成功。歌唱練習の利用権限は確認できません。';return;}
   const flags=await client.rpc('list_feature_flags');
   if(!still()||!valid())return;
   if(flags.error||!Array.isArray(flags.data)||!flags.data.some(f=>f?.feature_key==='singing_practice'&&typeof f.release_status==='string'&&f.release_status!=='off')){status.textContent='認証成功。隔離管理者の認可は確認できません。';return;}
   current.authorized=true;recordForm.hidden=false;status.textContent='認証・隔離管理者認可を確認しました。評価履歴を指定してください。';
  }catch{
   if(still()){
    if(current){status.textContent='認証成功。利用権限の確認に失敗しました。';}
    else reset('認証できませんでした。資格情報・隔離試験条件を確認してください。');
   }
  }finally{if(id===generation){busy=false;login.disabled=false;password.disabled=false;}}
 });
 recordForm.addEventListener('submit',e=>{
  e.preventDefault();stopEvaluation();
  if(!valid()||!current.authorized||busy)return;
  const rid=record.value.trim();if(!RECORD.test(rid)){status.textContent='正しい履歴UUIDを指定してください。';return;}
  const hash='#'+new URLSearchParams({isolatedEvaluation:'1',recordId:rid});
  try{win.history.replaceState(null,'',hash);}catch{status.textContent='評価URLを確認できません。';return;}
  const verified=context();
  if(verified?.recordId!==rid||verified.pathname!==route.pathname)return;
  const authenticated=current;request=new AbortController();const controller=request;host.hidden=false;
  mountEvaluation({client:authenticated.client,projectOrigin:ISOLATED_ORIGIN,pathname:verified.pathname,hash,host,recordId:rid,
   sessionUserId:FIXTURE_ID,signal:controller.signal,allowed:()=>valid()&&current===authenticated&&current.authorized&&context()?.recordId===rid&&!controller.signal.aborted&&!host.hidden});
 });
 logout.addEventListener('click',async()=>{
  if(busy||!current)return;
  const client=current.client;reset('試験セッションを終了中…');busy=true;login.disabled=true;const id=generation;
  try{const result=await client.auth.signOut({scope:'local'});if(id===generation)status.textContent=result.error?'画面のセッションは破棄しました。サーバーでの終了は未確認です。':'ログアウトしました。';}
  catch{if(id===generation)status.textContent='画面のセッションは破棄しました。サーバーでの終了は未確認です。';}
  finally{if(id===generation){busy=false;login.disabled=false;}}
 });
 win.addEventListener('hashchange',()=>reset('URLが変更されました。再ログインしてください。'));
 win.addEventListener('pagehide',()=>reset('ページを離れたため試験セッションを破棄しました。'));
 doc.addEventListener('visibilitychange',()=>{
  if(doc.hidden){password.value='';stopEvaluation();if(busy)reset('認証を中止しました。再ログインしてください。');}
  else if(current&&!valid())reset('試験セッションが終了しました。再ログインしてください。');
 });
}
