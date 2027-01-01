const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const base='https://chiuney.github.io',pathname='/karaoke-log-prc73-trial/prc75-isolated-evaluation/123456789abc/prc-isolated-email/practice-isolated.html',rid='12345678-1234-4234-8234-123456789012';
const location=()=>({origin:base,pathname,search:'',hash:'#isolatedEvaluation=1'});
const mod=()=>import('../prc-isolated-email/auth.js');
const tick=()=>new Promise(r=>setImmediate(r));
test('only the dedicated versioned isolated URL and a single explicit mode are accepted',async()=>{
 const {parseEmailRoute}=await mod(),l=location();
 assert.deepEqual(parseEmailRoute(l),{pathname,recordId:null});
 assert.equal(parseEmailRoute({...l,hash:l.hash+'&recordId='+rid}).recordId,rid);
 for(const x of [{origin:'https://example.test'},{pathname:'/karaoke-log-dashboard/practice-isolated.html'},{pathname:pathname.replace('prc-isolated-email/','')},{pathname:pathname.replace('123456789abc','main')},{search:'?password=secret'},{hash:''},{hash:'#isolatedEvaluation=0'},{hash:l.hash+'&isolatedEvaluation=1'},{hash:l.hash+'&recordId=bad'},{hash:l.hash+'&recordId='+rid+'&recordId='+rid},{hash:l.hash+'&access_token=synthetic'}])assert.equal(parseEmailRoute({...l,...x}),null);
});
test('auth client fetch allows only isolated password, user, local logout and read gates',async()=>{
 const {isolatedAuthFetch,ISOLATED_ORIGIN}=await mod(),calls=[];
 const f=isolatedAuthFetch(async(u,o)=>{calls.push({u,o});return new Response('{}');});
 for(const [p,method] of [['/auth/v1/token?grant_type=password','POST'],['/auth/v1/user','GET'],['/auth/v1/logout?scope=local','POST'],['/rest/v1/rpc/get_my_features','POST'],['/rest/v1/rpc/list_feature_flags','POST'],['/rest/v1/rpc/prc_video_record_context','POST']])await f(ISOLATED_ORIGIN+p,{method,redirect:'follow',credentials:'include'});
 assert.equal(calls.length,6);
 for(const {o} of calls){assert.equal(o.redirect,'error');assert.equal(o.credentials,'omit');assert.equal(o.cache,'no-store');}
 for(const [url,method] of [[ISOLATED_ORIGIN+'/auth/v1/signup','POST'],[ISOLATED_ORIGIN+'/auth/v1/token?grant_type=refresh_token','POST'],[ISOLATED_ORIGIN+'/auth/v1/logout?scope=global','POST'],[ISOLATED_ORIGIN+'/rest/v1/rpc/set_feature_status','POST'],[ISOLATED_ORIGIN+'/rest/v1/memberships','PATCH'],[ISOLATED_ORIGIN+'/functions/v1/prc-sync-v3-candidates-test','POST'],['https://example.test/auth/v1/token?grant_type=password','POST'],[ISOLATED_ORIGIN+'/auth/v1/user','POST']])assert.throws(()=>f(url,{method}),/ISOLATED_AUTH_REQUEST_DENIED/);
 assert.equal(calls.length,6);
});
function element(){return Object.assign(new EventTarget(),{hidden:true,disabled:false,value:'',textContent:'',replaceChildren(){}});}
async function fixture(t,changes={}){
 const m=await mod(),l=location(),els=Object.fromEntries(['status','email-auth','email','password','login','logout','record-form','record','evaluation'].map(k=>[k,element()]));
 const doc=Object.assign(new EventTarget(),{hidden:false,getElementById:id=>els[id]});
 const win=Object.assign(new EventTarget(),{document:doc,location:l,history:{replaceState(_s,_t,hash){l.hash=hash;}}});
 const user={id:m.FIXTURE_ID,email:m.FIXTURE_EMAIL,is_anonymous:false},state={...changes},calls=[],mounts=[];
 let time=1700000000000;
 const client={supabaseUrl:m.ISOLATED_ORIGIN,auth:{
 signInWithPassword:async input=>{calls.push(['login',input.email,input.password==='synthetic-password']);assert.equal(els.password.value,'');if(state.wait)await state.wait;return state.fail?{error:{message:'SECRET-MUST-NOT-LEAK'}}:{data:{user:state.user??user,session:{user:state.user??user,access_token:'synthetic-token',expires_at:time/1000+600}}};},
 getUser:async()=>{calls.push(['user']);return {data:{user:state.checkedUser??user}};},
 signOut:async options=>{calls.push(['logout',options]);return {};}
 },rpc:async name=>{calls.push(['rpc',name]);if(name==='get_my_features')return {data:state.feature===false?[]:['singing_practice']};if(name==='list_feature_flags')return state.admin===false?{error:{}}:{data:[{feature_key:'singing_practice',release_status:'beta'}]};assert.fail('unexpected RPC');}};
 if(state.location)Object.assign(l,state.location);
 m.mountEmailEvaluation({win,doc,location:l,createClient:(origin,key,opts)=>{calls.push(['create',origin,opts.auth]);assert.equal(key.startsWith('sb_publishable_'),true);return client;},fetchImpl:()=>assert.fail('unexpected external request'),mountEvaluation:o=>mounts.push(o),now:()=>time});
 t.after(()=>win.dispatchEvent(new Event('pagehide')));
 const fire=async(id,type)=>{els[id].dispatchEvent(new Event(type,{cancelable:true}));await tick();};
 return {els,calls,mounts,doc,win,l,advance:()=>{time+=601000;},fire,login:async()=>{els.password.value='synthetic-password';await fire('email-auth','submit');}};
}
test('new singing-practice fixture identity is fixed and previous BCP identities are rejected',async()=>{
 const {FIXTURE_ID,FIXTURE_EMAIL,isFixtureUser}=await mod();
 assert.equal(FIXTURE_ID,'5d4618d0-1cf6-47c0-815e-c80b2be29081');
 assert.equal(FIXTURE_EMAIL,'prc-sync-fixture-20270102@example.invalid');
 assert.equal(isFixtureUser({id:FIXTURE_ID,email:FIXTURE_EMAIL,is_anonymous:false}),true);
 assert.equal(isFixtureUser({id:'56375a0f-67df-4739-8da4-7b9000a4531f',email:'bcp-fixture-b-20261226@example.invalid'}),false);
 assert.equal(isFixtureUser({id:'065a8481-d40a-4d8d-943d-a3187c827383',email:'bcp-fixture-a-20261226@example.invalid'}),false);
});
test('wrong URL does not create a client or expose the credential form',async t=>{
 const f=await fixture(t,{location:{origin:'https://example.test'}});assert.equal(f.els['email-auth'].hidden,true);await f.login();assert.deepEqual(f.calls,[]);
});
test('invalid password and wrong or anonymous identity do not reach read gates or leak errors',async t=>{
 const {FIXTURE_ID,FIXTURE_EMAIL}=await mod();
 for(const state of [{fail:true},{user:{id:'other',email:FIXTURE_EMAIL}},{user:{id:FIXTURE_ID,email:'other@example.invalid'}},{user:{id:FIXTURE_ID,email:FIXTURE_EMAIL,is_anonymous:true}},{checkedUser:{id:'other',email:FIXTURE_EMAIL}}]){
  const f=await fixture(t,state);await f.login();
  assert.equal(f.els['record-form'].hidden,true);assert.ok(!f.calls.some(x=>x[0]==='rpc'));assert.ok(!f.els.status.textContent.includes('SECRET'));assert.equal(f.els.password.value,'');assert.equal(f.mounts.length,0);
 }
});
test('authenticated member and feature-only account cannot mount the evaluation',async t=>{
 for(const state of [{feature:false},{admin:false}]){const f=await fixture(t,state);await f.login();assert.match(f.els.status.textContent,/認証成功/);assert.equal(f.els['record-form'].hidden,true);f.els.record.value=rid;await f.fire('record-form','submit');assert.equal(f.mounts.length,0);}
});
test('fresh fixture login is memory-only, evaluation is explicitly requested, logout aborts it',async t=>{
 const f=await fixture(t);assert.deepEqual(f.calls,[]);await f.login();
 assert.deepEqual(f.calls[0],[ 'create','https://mpewcakridmkfwefcilm.supabase.co',{flowType:'pkce',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}]);
 assert.equal(f.els['record-form'].hidden,false);assert.equal(f.mounts.length,0);
 f.els.record.value='invalid';await f.fire('record-form','submit');assert.equal(f.mounts.length,0);
 f.els.record.value=rid;await f.fire('record-form','submit');assert.equal(f.mounts.length,1);
 const o=f.mounts[0];assert.equal(o.recordId,rid);assert.equal(o.allowed(),true);assert.equal(o.hash,'#isolatedEvaluation=1&recordId='+rid);
 await f.fire('logout','click');assert.equal(o.signal.aborted,true);assert.equal(o.allowed(),false);assert.deepEqual(f.calls.at(-1),['logout',{scope:'local'}]);assert.equal(f.els.evaluation.hidden,true);
});
test('visibility, expiry and URL changes invalidate outstanding evaluation',async t=>{
 const f=await fixture(t);await f.login();f.els.record.value=rid;await f.fire('record-form','submit');const o=f.mounts[0];
 f.doc.hidden=true;f.doc.dispatchEvent(new Event('visibilitychange'));assert.equal(o.allowed(),false);assert.equal(o.signal.aborted,true);
 f.doc.hidden=false;await f.fire('record-form','submit');assert.equal(f.mounts[1].allowed(),true);
 f.advance();assert.equal(f.mounts[1].allowed(),false);f.doc.dispatchEvent(new Event('visibilitychange'));assert.equal(f.els['record-form'].hidden,true);
 const g=await fixture(t);await g.login();g.els.record.value=rid;await g.fire('record-form','submit');g.l.hash='#isolatedEvaluation=0';g.win.dispatchEvent(new Event('hashchange'));assert.equal(g.mounts[0].signal.aborted,true);assert.equal(g.els['email-auth'].hidden,true);
});
test('hidden during an in-flight login prevents session or evaluation from being accepted',async t=>{
 let release;const wait=new Promise(r=>release=r),f=await fixture(t,{wait});await f.login();f.doc.hidden=true;f.doc.dispatchEvent(new Event('visibilitychange'));release();await tick();assert.deepEqual(f.calls.map(x=>x[0]),['create','login']);assert.equal(f.els['record-form'].hidden,true);
});
test('dedicated entry restricts network and native form navigation; no product URL or credential persistence',()=>{
 const h=fs.readFileSync('prc-isolated-email/practice-isolated.html','utf8'),s=fs.readFileSync('prc-isolated-email/auth.js','utf8');
 assert.match(h,/connect-src https:\/\/mpewcakridmkfwefcilm\.supabase\.co https:\/\/lrclib\.net\/api\/v2\/search;/);
 assert.match(h,/frame-src 'none'/);assert.match(h,/form-action 'none'/);assert.match(h,/type="password" required autocomplete="off"/);
 assert.doesNotMatch(h+s,/hwvjkzxjxkxuyhhetbfl|localStorage|sessionStorage|signUp\(|resetPasswordForEmail\(|console\.log/);
});
