const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../auth.js'),'utf8').replace(/^import[^\n]+\n/,'');
function setup(){
  const elements=new Map(),timers=[],published=[];
  const el=id=>{if(!elements.has(id))elements.set(id,{open:false,addEventListener(){},close(){this.open=false}});return elements.get(id)};
  let rpcHandler=async()=>({data:[],error:null});
  const client={rpc:(...args)=>rpcHandler(...args),auth:{onAuthStateChange(){}}};
  const ctx=vm.createContext({createClient:()=>client,URL,URLSearchParams,location:{href:'https://example.test/',hash:''},document:{getElementById:el,visibilityState:'visible',addEventListener(){}},window:{KaraokeDashboard:{clearRecords(){},setRecords(rows){published.push(rows)}},addEventListener(){}},localStorage:{getItem(){return null}},sessionStorage:{getItem(){return null}},setTimeout:fn=>timers.push(fn),console});
  vm.runInContext(source,ctx);
  return {run:s=>vm.runInContext(s,ctx),setRpc:fn=>{rpcHandler=fn},published};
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
  h.setRpc(name=>name==='list_my_records'?new Promise(resolve=>{resolvePage=resolve;started()}):Promise.resolve({data:null,error:null}));
  const pending=h.run('refresh({user:{id:"old"}})');
  await waiting;
  h.run('invalidateSession(null);showGate("signed out",{login:true})');
  resolvePage({data:[{registration_no:1}],error:null});
  await pending;
  assert.equal(h.published.length,0);
  assert.equal(h.run('ready'),false);
  assert.equal(h.run('loadingUser'),null);
});
test('pagination rejects a non-advancing cursor',async()=>{
  const h=setup();
  h.setRpc(async()=>({data:Array.from({length:200},()=>({registration_no:0})),error:null}));
  await assert.rejects(h.run('loadRecords()'),/履歴の取得が進みません/);
});

test('session change stops subsequent page requests',async()=>{
  const h=setup();let calls=0;
  h.setRpc(async()=>{calls++;h.run('invalidateSession(null)');return {data:Array.from({length:200},(_,i)=>({registration_no:i+1})),error:null}});
  await assert.rejects(h.run('loadRecords()'),/SESSION_CHANGED/);
  assert.equal(calls,1);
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
  assert.equal(await h.run('window.KaraokeSetRecordVisibility("record",false,1)'),2);
  assert.equal(h.run('visibilityWriting'),false);
});
