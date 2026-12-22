const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../auth.js'),'utf8').replace(/^import[^\n]+\n/,'');
function setup(invite=null){
  const elements=new Map(),timers=[],published=[],storage=new Map(),events=new Map(),historyEntries=[],previews=[];let redirected=null;
  const el=id=>{if(!elements.has(id))elements.set(id,{open:false,value:'',dataset:{},querySelectorAll(){return []},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){},showModal(){this.open=true},close(){this.open=false;this.onclose?.()}});return elements.get(id)};
  let rpcHandler=async()=>({data:{display_name:'既存'},error:null});
  let fetchHandler=async()=>({ok:true,json:async()=>({records:[],model:{}})});
  const client={rpc:(...args)=>{const p=rpcHandler(...args);p.abortSignal=()=>p;return p},auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{access_token:'test-token',user:{id:'owner'}}}})}};
  const ctx=vm.createContext({createClient:()=>client,fetch:(...args)=>fetchHandler(...args),URL,URLSearchParams,AbortSignal,location:{href:'https://example.test/',hash:'',replace(v){redirected=v}},document:{getElementById:el,visibilityState:'visible',addEventListener(){}},navigator:{},history:{pushState(value){historyEntries.push(value)},back(){historyEntries.push("back")}},window:{scrollTo(){},KaraokeDashboard:{clearRecords(){},setOwnerDashboard(payload){published.push(payload)},openGuestPreview(name,isPublic){previews.push([name,isPublic]);return true},closeGuestPreview(){previews.push("closed");return true}},addEventListener(name,fn){events.set(name,fn)}},localStorage:{getItem(k){return storage.get(k)??null},setItem(k,v){storage.set(k,v)},removeItem(k){storage.delete(k)}},sessionStorage:{getItem(){return invite},removeItem(){invite=null}},setTimeout:fn=>timers.push(fn),clearTimeout:id=>{timers[id-1]=null},console});
  vm.runInContext(source,ctx);
  return {run:s=>vm.runInContext(s,ctx),setRpc:fn=>{rpcHandler=fn},setFetch:fn=>{fetchHandler=fn},published,events,historyEntries,previews,redirected:()=>redirected};
}
test('session invalidation resets loading and advances both revisions',()=>{
  const h=setup();
  h.run('currentUser="old";loadingUser="old";generation=4;sessionRevision=7;invalidateSession("new")');
  assert.equal(h.run('currentUser'),'new');
  assert.equal(h.run('loadingUser'),null);
  assert.equal(h.run('generation'),5);
  assert.equal(h.run('sessionRevision'),8);
});
test('stale record response cannot publish after session invalidation',async()=>{
  const h=setup();
  let resolvePage,started;
  const waiting=new Promise(resolve=>{started=resolve});
  h.setFetch(()=>new Promise(resolve=>{resolvePage=resolve;started()}));
  const pending=h.run('refresh({user:{id:"old"}})');
  await waiting;
  h.run('invalidateSession(null);showGate("signed out",{login:true})');
  resolvePage({ok:true,json:async()=>({records:[],model:{}})});
  await pending;
  assert.equal(h.published.length,0);
  assert.equal(h.run('ready'),false);
  assert.equal(h.run('loadingUser'),null);
});
test('owner API receives session bearer and rejects failed response',async()=>{
 const h=setup();
 h.setFetch(async(url,options)=>{assert.ok(url.endsWith('/owner-dashboard'));assert.equal(options.headers.authorization,'Bearer test-token');return {ok:false,json:async()=>({error:'MEMBERSHIP_REQUIRED'})}});
 await assert.rejects(h.run('loadOwnerDashboard()'),/MEMBERSHIP_REQUIRED/);
});
test('session change prevents owner API result publication',async()=>{
 const h=setup();h.setFetch(async()=>{h.run('invalidateSession(null)');return {ok:true,json:async()=>({records:[],model:{}})}});
 await assert.rejects(h.run('loadOwnerDashboard()'),/SESSION_CHANGED/);
});

test('visibility write rejects concurrent updates and stale session response',async()=>{
  const h=setup();
  h.run('currentUser="old";ready=true');
  let resolveWrite,calls=0;
  h.setRpc(()=>{calls++;return new Promise(resolve=>{resolveWrite=resolve})});
  const pending=h.run('window.KaraokeSetRecordVisibility("record",false,1)');
  await assert.rejects(h.run('window.KaraokeSetRecordVisibility("record",true,1)'),/AUTH_REQUIRED/);
  assert.equal(calls,1);
  h.run('invalidateSession("new");ready=false');
  resolveWrite({data:2,error:null});
  await assert.rejects(pending,/SESSION_CHANGED/);
  assert.equal(h.run('visibilityWriting'),false);
});
test('visibility write returns version for unchanged session',async()=>{
  const h=setup();
  h.run('currentUser="owner";ready=true');
  h.setRpc(async()=>({data:2,error:null}));
  const result=await h.run('window.KaraokeSetRecordVisibility("record",false,1)');assert.equal(result.version,2);assert.ok(result.payload);
  assert.equal(h.run('visibilityWriting'),false);
});

test('invite changes login heading and button',()=>{
 const h=setup('token');
 h.run('showGate("Googleアカウントでログインしてください",{login:true})');
 assert.equal(h.run('el("auth-heading").textContent'),'新規登録');
 assert.equal(h.run('el("login").textContent'),'Googleで登録');
});
test('invited nonmember is registered automatically',async()=>{
 const h=setup('token');let registered=false,calls=0;
 h.setRpc(async(name,args)=>{
 if(name==='get_my_profile'&&!registered)return {error:Error('MEMBERSHIP_REQUIRED')};
 if(name==='redeem_invite'){assert.equal(args.token,'token');registered=true;calls++}
 return {data:[],error:null};
 });
 await h.run('refresh({user:{id:"new"}})');
 assert.equal(calls,1);assert.equal(h.run('ready'),false);assert.equal(h.run('el("onboarding").hidden'),false);assert.equal(h.run('el("onboarding-save").textContent'),'はじめる');
});
test('invalid invitation does not publish records',async()=>{
 const h=setup('token');
 h.setRpc(async name=>({error:Error(name==='redeem_invite'?'INVITE_INVALID':'MEMBERSHIP_REQUIRED')}));
 await h.run('refresh({user:{id:"new"}})');
 assert.equal(h.run('ready'),false);
 assert.equal(h.run('el("auth-status").textContent'),'招待リンクが無効か、有効期限が切れています。');
 assert.equal(h.published.length,0);
});
test('existing member does not redeem invitation',async()=>{
 const h=setup('token');let calls=0;
 h.setRpc(async name=>{if(name==='redeem_invite')calls++;return {data:{display_name:'既存'},error:null}});
 await h.run('refresh({user:{id:"existing"}})');
 assert.equal(calls,0);assert.equal(h.run('ready'),true);
});
test('nonmember without invitation is denied',async()=>{
 const h=setup();
 h.setRpc(async()=>({error:Error('MEMBERSHIP_REQUIRED')}));
 await h.run('refresh({user:{id:"new"}})');
 assert.equal(h.run('ready'),false);
 assert.equal(h.run('el("auth-status").textContent'),'利用には招待リンクが必要です');
});

test('committed visibility change with failed refresh blocks stale dashboard',async()=>{
 const h=setup();h.run('currentUser="owner";ready=true');
 h.setRpc(async()=>({data:2,error:null}));
 h.setFetch(async()=>{throw Error('NETWORK_ERROR')});
 await assert.rejects(h.run('window.KaraokeSetRecordVisibility("record",false,1)'),/NETWORK_ERROR/);
 assert.equal(h.run('ready'),false);
 assert.equal(h.run('el("retry").hidden'),false);
 assert.match(h.run('el("auth-status").textContent'),/保存されました/);
 assert.equal(h.published.length,0);
});
test('failed visibility write does not claim successful save',async()=>{
 const h=setup();h.run('currentUser="owner";ready=true');
 h.setRpc(async()=>({error:Error('VERSION_CONFLICT')}));
 await assert.rejects(h.run('window.KaraokeSetRecordVisibility("record",false,1)'),/VERSION_CONFLICT/);
 assert.equal(h.run('ready'),true);
});

test('name validation rejects overflow and emoji and accepts Japanese',()=>{const h=setup();h.run('savedShare={display_name:"旧名"};el("share-name").value="あいうえおかきくけこさ";updateShareCount()');assert.equal(h.run('el("share-count").textContent'),'11/10');assert.equal(h.run('el("share-save").disabled'),true);h.run('el("share-name").value="😀";updateShareCount()');assert.equal(h.run('el("share-save").disabled'),true);h.run('el("share-name").value="あいうえおかきくけこ";updateShareCount()');assert.equal(h.run('el("share-save").disabled'),false);});
test('settings close clears links and status',()=>{const h=setup();h.run('settingsOpen=true;el("share-link").value="secret";el("invite-link").value="secret";status("保存しました");closeAccount()');assert.equal(h.run('settingsOpen'),false);assert.equal(h.run('el("share-link").value'),'');assert.equal(h.run('el("invite-link").value'),'');assert.equal(h.run('el("account-status").textContent'),'');});
test('unnamed existing member must set name before dashboard',async()=>{const h=setup();h.setRpc(async()=>({data:null,error:null}));await h.run('refresh({user:{id:"existing"}})');assert.equal(h.run('ready'),false);assert.equal(h.run('el("onboarding").hidden'),false);assert.equal(h.published.length,0);});

test('unknown deletion status preserves receipt and uses bounded fetch',async()=>{
 const h=setup();h.run('writeDeletion({uid:"owner",token:"test",phase:"submitted"})');
 h.setFetch(async(url,options)=>{assert.ok(options.signal instanceof AbortSignal);return {ok:true,json:async()=>"unknown"}});
 await h.run('checkDeletion()');
 assert.equal(h.run('readDeletion().phase'),'submitted');
 assert.equal(h.run('el("deletion-check").hidden'),false);
 assert.equal(h.redirected(),null);
});
test('confirmed cancellation permits recovery without repeating deletion',async()=>{
 const h=setup();h.run('writeDeletion({uid:"owner",token:"test",phase:"submitted"})');
 h.setRpc(async(name)=>{assert.equal(name,'recover_account_deletion');return {data:'not_deleted',error:null}});
 await h.run('recoverDeletion()');
 assert.equal(h.run('readDeletion().phase'),'recovered');
 assert.equal(h.redirected(),null);
 assert.equal(h.run('el("deletion-done").textContent'),'削除画面に戻る');
});
test('failed recovery retains submitted marker',async()=>{
 const h=setup();h.run('writeDeletion({uid:"owner",token:"test",phase:"submitted"})');
 h.setRpc(async()=>({error:Error('network')}));
 h.setFetch(async()=>{throw Error('timeout')});
 await h.run('recoverDeletion()');
 assert.equal(h.run('readDeletion().phase'),'submitted');
 assert.equal(h.redirected(),null);
});

test('pending recovery never clears the submitted marker',async()=>{
 const h=setup();h.run('writeDeletion({uid:"owner",token:"test",phase:"submitted"})');
 h.setRpc(async()=>({data:'pending',error:null}));
 await h.run('recoverDeletion()');
 assert.equal(h.run('readDeletion().phase'),'submitted');
 assert.equal(h.run('el("deletion-check").hidden'),false);
 assert.equal(h.redirected(),null);
});

test('status recheck never invokes cancellation RPC',async()=>{
 const h=setup();h.run('writeDeletion({uid:"owner",token:"test",phase:"submitted"})');
 h.setRpc(async()=>{throw Error('unexpected cancellation RPC')});
 h.setFetch(async()=>({ok:true,json:async()=>'unknown'}));
 await h.run('el("deletion-check").onclick()');
 assert.equal(h.run('readDeletion().phase'),'submitted');
 assert.equal(h.run('el("deletion-recover").hidden'),false);
});
test('confirmed recovery survives reload without submitting deletion',async()=>{
 const h=setup();h.run('writeDeletion({uid:"owner",token:"test",phase:"recovered"})');
 await h.run('resumeDeletion({user:{id:"owner"}})');
 assert.equal(h.run('readDeletion().phase'),'recovered');
 assert.equal(h.run('el("deletion-done").textContent'),'削除画面に戻る');
 assert.equal(h.redirected(),null);
});

test('private share hides entire link card',()=>{const h=setup();h.run('showShare({display_name:"名前",is_public:false})');assert.equal(h.run('el("share-link-card").hidden'),true);h.run('showShare({display_name:"名前",is_public:true,share_token:"token"})');assert.equal(h.run('el("share-link-card").hidden'),false)});
test('cancel publication never writes settings',async()=>{const h=setup();let calls=0;h.setRpc(async()=>{calls++;return {data:{},error:null}});h.run('ready=true;settingsOpen=true;showShare({display_name:"名前",is_public:false});el("share-public").checked=true');const p=h.run('saveSetting("public")');h.run('el("settings-confirm-cancel").onclick()');await p;assert.equal(calls,0);assert.equal(h.run('el("share-public").checked'),false)});
test('confirmed publication writes once',async()=>{const h=setup();let calls=0;h.setRpc(async(name,args)=>{calls++;assert.equal(name,'set_my_share_state');assert.equal(args.p,true);return {data:{display_name:"名前",is_public:true,share_token:"token"},error:null}});h.run('ready=true;settingsOpen=true;showShare({display_name:"名前",is_public:false});el("share-public").checked=true');const p=h.run('saveSetting("public")');h.run('el("settings-confirm-ok").onclick()');await p;assert.equal(calls,1);assert.equal(h.run('el("share-link-card").hidden'),false)});
test('invite success shows terms and close resets state',async()=>{const h=setup();h.setRpc(async()=>({data:'token',error:null}));h.run('ready=true;settingsOpen=true;settingsPage="invite";el("issue").hidden=false');await h.run('el("issue").onclick()');assert.equal(h.run('el("invite-terms").hidden'),false);assert.equal(h.run('el("issue").textContent'),'新しい招待リンクを発行');h.run('closeAccount()');assert.equal(h.run('el("invite-terms").hidden'),true)});

test('owner preview opens without RPC writes and returns to settings by history',async()=>{
 const h=setup();h.setRpc(async()=>{throw Error('unexpected RPC')});
 for(const published of [false,true]){
  h.run('ready=true;currentUser="owner"; settingsOpen=true;settingsPage="share";settingsSession="same-session";savedShare={display_name:"Test",is_public:'+published+'}');
  h.run('el("share-preview").onclick()');
  assert.equal(h.run('previewActive'),true);assert.deepEqual(h.previews.at(-1),['Test',published]);
  assert.equal(h.historyEntries.at(-1).karaokeGuestPreview,'same-session');
  assert.equal(h.run('app.hidden'),false);assert.equal(h.run('dialog.hidden'),true);
  await assert.rejects(h.run('window.KaraokeSetRecordVisibility("record",false,1)'),/AUTH_REQUIRED/);
  h.run('window.KaraokeCloseGuestPreview()');assert.equal(h.historyEntries.at(-1),'back');
  await h.events.get('popstate')({state:{karaokeSettings:'share'}});
  assert.equal(h.run('previewActive'),false);assert.equal(h.run('dialog.hidden'),false);
  assert.equal(h.previews.at(-1),'closed');
  await h.events.get('popstate')({state:{karaokeSettings:'share',karaokeGuestPreview:'same-session'}});
  assert.equal(h.run('previewActive'),true);
  await h.events.get('popstate')({state:{karaokeSettings:'share'}});
  assert.equal(h.run('previewActive'),false);
 }
});
