// The real inline boot controller and real auth/guest modules, using only synthetic data.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
const html=read('index.html'),boot=html.match(/<script id="startup-bootstrap">([\s\S]*?)<\/script>/)[1];
const auth=read('auth.js').replace(/^import[^\n]+\n/,'');
const guest=read('guest-entry.js').replace(/export /g,'');
function setup({session={user:{id:'fixture'},access_token:'synthetic'},sessionError=null,stored={},href='https://example.test/',shared=null}={}){
 const nodes=new Map(),events=new Map(),timers=new Map(),storage=new Map(Object.entries(stored)),local=new Map(),published=[],requests=[],calls=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:['app','gate','account','startup-error','onboarding'].includes(id),open:false,value:'',dataset:{},classList:{toggle(){},add(){},remove(){}},querySelectorAll(){return[]},setAttribute(){},addEventListener(n,f){this[n]=f},showModal(){this.open=true},close(){this.open=false}});return nodes.get(id)};
 const store=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});
 let now=0,seq=0,reloads=0,notice,sessionHandler=async()=>({data:{session},error:sessionError}),rpcHandler=async n=>({data:n==='get_my_features'?['singing_practice']:{display_name:'Fixture'},error:null}),fetchHandler=async()=>({ok:true,json:async()=>({records:[],model:{}})});
 const client={rpc:(n,a)=>{calls.push(n);const p=rpcHandler(n,a);p.abortSignal=()=>p;return p},auth:{onAuthStateChange(fn){notice=fn},getSession:()=>sessionHandler(),signOut:async()=>({error:null})}};
 const body={dataset:{startup:'pending'}},document={body,getElementById:node,visibilityState:'visible',addEventListener:(n,f)=>{const a=events.get(n)||[];a.push(f);events.set(n,a)}};
 const window={addEventListener:document.addEventListener,scrollTo(){},KaraokeDashboard:{clearRecords(){requests.push('clear')},setOwnerDashboard(v){published.push(v)},setGuestDashboard(v){published.push(v)}}};
 const location={href,hash:new URL(href).hash,pathname:'/',search:new URL(href).search,reload(){reloads++},replace(){}};
 const ctx=vm.createContext({window,document,location,history:{replaceState(){location.hash=''},pushState(){},back(){}},URL,URLSearchParams,AbortController,AbortSignal,Date:{now:()=>now},setTimeout:(fn,ms=0)=>{timers.set(++seq,{fn,at:now+ms});return seq},clearTimeout:i=>timers.delete(i),createClient:()=>client,fetch:(...args)=>{requests.push('fetch');return fetchHandler(...args)},sessionStorage:store(storage),localStorage:store(local),navigator:{},console});
 vm.runInContext(boot,ctx);
 function tick(ms){now+=ms;for(const [id,t] of [...timers])if(t.at<=now){timers.delete(id);t.fn()}}
 return {ctx,window,node,body,storage,local,published,calls,requests,events,tick,run:s=>vm.runInContext(s,ctx),loadAuth:()=>vm.runInContext(auth,ctx),loadGuest:()=>vm.runInContext(guest,ctx),setSession:f=>{sessionHandler=f},setRpc:f=>{rpcHandler=f},setFetch:f=>{fetchHandler=f},notify:(...args)=>notice(...args),reloads:()=>reloads,advance:ms=>{now+=ms}};
}
test('SP-03/22/39: hidden destinations, independent early monitor and noscript',()=>{
 assert.match(html,/<main id="gate" class="app-shell" hidden>/);assert.match(html,/<main id="app" class="app-shell" hidden>/);assert.match(html,/<main id="account" class="app-shell settings-shell" hidden>/);
 assert.ok(html.indexOf('id="startup-bootstrap"')<html.indexOf('href="styles.css'));assert.ok(html.indexOf('id="startup-bootstrap"')<html.indexOf('src="analysis.js'));assert.match(html,/<noscript>/);
 const h=setup();assert.equal(h.window.KaraokeStartup.pending(),true);assert.equal(h.node('gate').hidden,true);
});
test('SP-06/09/29/45/48: finite deadline, retry once, failure invalidates and ignores completion',()=>{
 const h=setup();let invalidated=0;h.window.KaraokeStartup.onFailure(()=>invalidated++);
 h.advance(30000);for(const fn of h.events.get('pageshow'))fn();assert.equal(h.body.dataset.startup,'failed');assert.equal(h.node('startup-error').hidden,false);assert.equal(invalidated,1);assert.equal(h.window.KaraokeStartup.signal.aborted,true);
 assert.equal(h.window.KaraokeStartup.complete(),false);
 const event={target:{id:'startup-retry'}};h.events.get('click')[0](event);h.events.get('click')[0](event);assert.equal(h.reloads(),1);
});
test('SP-21/33: success immediately cancels deadline, no error after background restore',()=>{
 const h=setup();assert.equal(h.window.KaraokeStartup.complete(),true);assert.equal(h.node('startup').hidden,true);h.tick(40000);for(const fn of h.events.get('pageshow'))fn();assert.equal(h.body.dataset.startup,'done');assert.equal(h.window.KaraokeStartup.fail(),false);
});
test('SP-48: script load failure detected before entry runs',()=>{
 const h=setup();h.events.get('error')[0]({target:{tagName:'SCRIPT'}});assert.equal(h.body.dataset.startup,'failed');
});
test('SP-01/03: owner stays hidden until all reads settle; optional feature read fails closed',async()=>{
 const h=setup();h.loadAuth();let release;
 h.setRpc(async(n)=>n==='get_my_features'?new Promise(r=>{release=r}):{data:{display_name:'Fixture'},error:null});
 const f=h.run('refresh({user:{id:"fixture"}})');while(!release)await new Promise(r=>setImmediate(r));
 assert.equal(h.node('app').hidden,true);assert.equal(h.node('gate').hidden,true);
 release({data:null,error:Error('unavailable')});await f;
 assert.equal(h.body.dataset.startup,'done');assert.equal(h.node('app').hidden,false);assert.equal(h.run('ready'),true);assert.equal(h.run('enabledFeatures.size'),0);
});
test('SP-02/41: initial session null from notification must be explicitly checked',async()=>{
 const h=setup({session:null,sessionError:Error('lookup failed')});h.loadAuth();h.notify('INITIAL_SESSION',null);assert.equal(h.node('gate').hidden,true);
 await h.run('resume()');assert.equal(h.body.dataset.startup,'failed');assert.equal(h.node('gate').hidden,true);
 const ok=setup({session:null});ok.loadAuth();await ok.run('resume()');assert.equal(ok.body.dataset.startup,'done');assert.equal(ok.node('login').hidden,false);
});
test('SP-41: callback with no session is not treated as logout',async()=>{
 const h=setup({session:null,href:'https://example.test/?code=fixture'});h.loadAuth();await h.run('resume()');assert.equal(h.body.dataset.startup,'failed');assert.equal(h.node('gate').hidden,true);
});
test('SP-29/36: late owner payload after timeout cannot publish',async()=>{
 const h=setup();h.loadAuth();let release;h.setFetch(()=>new Promise(r=>{release=r}));
 const f=h.run('refresh({user:{id:"fixture"}})');while(!release)await new Promise(r=>setImmediate(r));
 h.tick(30000);release({ok:true,json:async()=>({records:[],model:{}})});await f;
 assert.equal(h.published.length,0);assert.equal(h.node('app').hidden,true);assert.equal(h.run('ready'),false);
});
test('SP-32: interrupted invite never resends on reload unless a different explicit invite is opened',async()=>{
 const key='karaokeInviteV13',pending='karaokeInviteStartupPendingV1';
 const h=setup({stored:{[key]:'synthetic'}});h.loadAuth();let release;
 h.setRpc(async n=>n==='get_my_profile'?{data:null,error:Error('MEMBERSHIP_REQUIRED')}:new Promise(r=>{release=r}));
 const work=h.run('refresh({user:{id:"fixture"}})');while(!release)await new Promise(r=>setImmediate(r));
 assert.equal(h.storage.get(pending),'1');h.tick(30000);release({data:null,error:null});await work;assert.equal(h.storage.get(key),'synthetic');
 const next=setup({stored:Object.fromEntries(h.storage)});next.loadAuth();next.setRpc(async()=>({data:null,error:Error('MEMBERSHIP_REQUIRED')}));await next.run('refresh({user:{id:"fixture"}})');
 assert.deepEqual(next.calls,['get_my_profile']);assert.equal(next.node('retry').hidden,false);assert.equal(next.body.dataset.startup,'done');
});
test('SP-23/24/25: invite, no display name, membership gate complete only on explicit terminal',async()=>{
 const h=setup({stored:{karaokeInviteV13:'synthetic'}});h.loadAuth();let registered=false;
 h.setRpc(async n=>{if(n==='redeem_invite'){registered=true;return {data:null,error:null}}return registered?{data:null,error:null}:{data:null,error:Error('MEMBERSHIP_REQUIRED')}});
 await h.run('refresh({user:{id:"fixture"}})');assert.equal(h.body.dataset.startup,'done');assert.equal(h.node('onboarding').hidden,false);assert.equal(h.storage.has('karaokeInviteStartupPendingV1'),false);
 const no=setup();no.loadAuth();no.setRpc(async()=>({data:null,error:Error('MEMBERSHIP_REQUIRED')}));await no.run('refresh({user:{id:"fixture"}})');assert.equal(no.body.dataset.startup,'done');assert.match(no.node('auth-status').textContent,/招待リンク/);
});
test('SP-18/26/29/35: guest success, dedicated private error and stale response',async()=>{
 const token='12345678-1234-4234-8234-123456789abc';
 const h=setup();h.loadGuest();h.setFetch(async()=>({ok:true,json:async()=>({displayName:'Fixture',dashboard:{}})}));await h.run('openGuest("'+token+'")');assert.equal(h.body.dataset.startup,'done');assert.equal(h.node('app').hidden,false);
 h.setFetch(async()=>({status:403,json:async()=>({error:'SHARE_PRIVATE'})}));await h.run('openGuest("'+token+'")');assert.equal(h.body.dataset.startup,'done');assert.match(h.node('auth-status').textContent,/非公開/);
 const late=setup();late.loadGuest();let release;late.setFetch(()=>new Promise(r=>{release=r}));const f=late.run('openGuest("'+token+'")');late.tick(30000);release({ok:true,json:async()=>({displayName:'Fixture',dashboard:{}})});await f;assert.equal(late.published.length,0);assert.equal(late.body.dataset.startup,'failed');
});
test('SP-27/46: deletion submitted resumes dedicated status, no deletion resubmission',async()=>{
 const h=setup();h.local.set('karaokeAccountDeletionV1',JSON.stringify({uid:'fixture',phase:'submitted',token:'synthetic'}));h.loadAuth();h.setFetch(async()=>({ok:true,json:async()=> 'pending'}));await h.run('resume()');assert.equal(h.body.dataset.startup,'done');assert.equal(h.node('account').hidden,false);assert.equal(h.node('deletion-check').hidden,false);assert.equal(h.calls.includes('confirm_account_deletion'),false);
});
