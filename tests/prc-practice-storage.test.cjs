const {test}=require("node:test"),a=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const mod=import("../prc-practice-storage.js"),viewMod=import("../prc-practice-storage-view.js");
const recordId="1a000000-0000-4000-8000-000000000001",id="2a000000-0000-4000-8000-000000000002",vid="abcdefghijk",origin="https://mpewcakridmkfwefcilm.supabase.co";
const empty=()=>({videoId:vid,revision:0,settingsSaved:false,settings:{rate:1,leadSeconds:0,lyricId:null},sections:[]});
function mock(){
 let data=empty(),busy=false,enabled=true,fail=null,transform=x=>x,delayed=null;const calls=[],abort=new AbortController();
 const client={supabaseUrl:origin,rpc(name,payload){calls.push({name,payload});const finish=()=>{if(fail)return {error:fail};const p=payload.p_payload;
  if(payload.p_action!=="load"){
   if(payload.p_expected_revision!==data.revision)return {error:{code:"40001"}};
   data={...data,revision:data.revision+1};
   if(payload.p_action==="save_settings")data={...data,settingsSaved:true,settings:{...p}};
   if(payload.p_action==="create_section")data={...data,sections:[...data.sections,{id,...p}]};
   if(payload.p_action==="update_section")data={...data,sections:data.sections.map(s=>s.id===p.id?{...p}:s)};
   if(payload.p_action==="delete_section")data={...data,sections:data.sections.filter(s=>s.id!==p.id)};
  }
  return {data:transform(structuredClone(data)),error:null};};
  return {abortSignal(signal){a.equal(signal,abort.signal);return delayed?delayed.then(finish):Promise.resolve(finish());}};}};
 return {client,calls,abort,params:{client,projectOrigin:origin,recordId,videoId:vid,signal:abort.signal,allowed:()=>enabled},setEnabled:v=>enabled=v,setFail:v=>fail=v,setTransform:f=>transform=f,setDelayed:p=>delayed=p};
}
test("owner-only candidate destination, explicit gate, no writes before read",async()=>{
 const {createPracticeStorage}=await mod,m=mock();
 a.throws(()=>createPracticeStorage({...m.params,projectOrigin:"https://hwvjkzxjxkxuyhhetbfl.supabase.co"}),/INVALID_STORAGE/);
 a.throws(()=>createPracticeStorage({...m.params,client:{...m.client,supabaseUrl:"https://example.com"}}),/INVALID_STORAGE/);
 const storage=createPracticeStorage(m.params);a.throws(()=>storage.createSection({startMs:1,endMs:2}),/RELOAD_REQUIRED/);
 m.setEnabled(false);await a.rejects(storage.load(),/FORBIDDEN/);a.equal(m.calls.length,0);
});
test("loads, saves settings and creates/updates/deletes interval; no lyric text or user/song identifiers in payload",async()=>{
 const {createPracticeStorage}=await mod,m=mock(),s=createPracticeStorage(m.params);
 a.deepEqual(await s.load(),empty());
 let state=await s.createSection({startMs:1000,endMs:2000});a.equal(state.revision,1);a.equal(state.settingsSaved,false);a.equal(state.sections[0].id,id);
 state=await s.saveSettings({rate:.75,leadSeconds:2,lyricId:123});a.equal(state.settingsSaved,true);a.equal(state.settings.lyricId,123);
 state=await s.updateSection({id,startMs:1500,endMs:2200});a.equal(state.sections[0].startMs,1500);
 state=await s.deleteSection(id);a.deepEqual(state.sections,[]);a.equal(state.revision,4);
 a.deepEqual(m.calls.map(c=>c.payload.p_action),["load","create_section","save_settings","update_section","delete_section"]);
 a.ok(m.calls.every(c=>c.name==="prc_practice_state"&&Object.keys(c.payload).sort().join(",")==="p_action,p_expected_revision,p_payload,p_record_id,p_video_id"));
 a.throws(()=>s.saveSettings({rate:1,leadSeconds:0,lyricId:4,lyrics:"text"}),/INVALID_SETTINGS/);
 a.throws(()=>s.saveSettings({rate:1,leadSeconds:0,lyricId:"4"}),/INVALID_SETTINGS/);
 a.throws(()=>s.createSection({startMs:2000,endMs:1000}),/INVALID_SECTION/);
 a.equal(m.calls.length,5);
});
test("conflict, ambiguous response and wrong video require fresh read, no retry",async()=>{
 const {createPracticeStorage}=await mod,m=mock(),s=createPracticeStorage(m.params);await s.load();
 m.setFail({code:"40001"});await a.rejects(s.createSection({startMs:1,endMs:2}),/PRC_CONFLICT/);a.equal(s.getState(),null);
 a.throws(()=>s.createSection({startMs:1,endMs:2}),/RELOAD_REQUIRED/);
 m.setFail(null);await s.load();m.setTransform(v=>({...v,videoId:"12345678901"}));await a.rejects(s.createSection({startMs:1,endMs:2}),/INVALID_RESPONSE/);a.equal(s.getState(),null);
 m.setTransform(v=>v);const fresh=await s.load();a.equal(fresh.revision,1);a.equal(fresh.sections.length,1);
});
test("pending async load after cancellation is discarded, concurrent request blocked",async()=>{
 const {createPracticeStorage}=await mod,m=mock(),s=createPracticeStorage(m.params);let done;m.setDelayed(new Promise(r=>done=r));
 const request=s.load();await a.rejects(s.load(),/BUSY/);m.abort.abort();done();await a.rejects(request,/FORBIDDEN/);a.equal(s.getState(),null);a.equal(m.calls.length,1);
});
test("section conversion rejects stale/out-of-duration and never rounds beyond selected bounds",async()=>{
 const {practiceSectionMs}=await mod;a.deepEqual(practiceSectionMs({start:1.0001,end:2.9999,duration:3}),{startMs:1001,endMs:2999});
 for(const v of [{start:1,end:null,duration:3},{start:1,end:4,duration:3},{start:1,end:1.0001,duration:3},{start:-1,end:1,duration:3}])a.throws(()=>practiceSectionMs(v),/INVALID_SECTION/);
});
class E{constructor(doc){this.ownerDocument=doc;this.children=[];this.attrs={};this.events={};}
 append(...els){for(const e of els){e.parent=this;this.children.push(e);}}replaceChildren(...els){this.children=[];this.append(...els);}remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this);}setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,f,{signal}={}){this.events[k]=()=>{if(!signal?.aborted&&!this.disabled)f();};}click(){this.events.click?.();}}
const flush=()=>new Promise(r=>setImmediate(r));
test("storage view loads only, explicitly saves observed options and applies saved section without playback",async()=>{
 const {createPracticeStorage}=await mod,{mountPracticeStorage}=await viewMod,m=mock(),storage=createPracticeStorage(m.params),doc={createElement(){return new E(this);}},host=doc.createElement(),applied=[],refs=[];
 const panel={getSaveableSection:()=>({start:1,end:2,duration:3}),getObservedSettings:()=>({rate:.75,leadSeconds:2}),applySavedSettings:v=>{applied.push(v);return true;},setSection:v=>{applied.push(v);return true;}};
 const view=mountPracticeStorage({host,storage,panel,allowed:()=>true,signal:m.abort.signal,getLyricId:()=>123,onSavedLyricId:v=>refs.push(v)});
 await flush();const [,status,options,list]=host.children[0].children;a.equal(m.calls.length,1);a.equal(options.children.length,2);a.equal(applied.length,0);
 options.children[0].click();await flush();a.match(status.textContent,/保存しました/);a.equal(options.children.length,2);a.equal(list.children.length,1);
 list.children[0].children[0].click();a.deepEqual(applied[0],{start:1,end:2});a.equal(m.calls.length,2);
 options.children[1].click();await flush();a.equal(refs.at(-1),123);a.equal(options.children.length,3);
 options.children[2].click();a.deepEqual(applied[1],{rate:.75,leadSeconds:2,lyricId:123});a.equal(m.calls.length,3);
 m.abort.abort();a.equal(host.children.length,0);view.destroy();
});
test("draft has private tables, explicit FK cascade/owner gate/revision and no lyric body columns",()=>{
 const sql=fs.readFileSync(path.join(__dirname,"../database-drafts/prc-practice-settings.sql"),"utf8");
 a.match(sql,/user_id uuid not null references auth.users\(id\) on delete cascade/);
 a.match(sql,/settings_id uuid not null references karaoke_v13.practice_settings\(id\) on delete cascade/);
 a.match(sql,/unique \(user_id,song_id\)/);
 a.match(sql,/practice_settings enable row level security/);a.match(sql,/practice_sections enable row level security/);
 a.match(sql,/revoke all on karaoke_v13.practice_settings,karaoke_v13.practice_sections from public,anon,authenticated,service_role/);
 a.match(sql,/prc_video_record_context\(p_record_id\)/);a.match(sql,/v\.video_id=p_video_id/);a.match(sql,/saved\.revision<>p_expected_revision/);
 a.match(sql,/where id=section_id and settings_id=saved\.id/);a.match(sql,/grant execute on function public\.prc_practice_state\(uuid,text,text,integer,jsonb\) to authenticated/);
 a.doesNotMatch(sql,/lyrics?_(?:text|body|content)|plain_lyrics|synced_lyrics/i);
});
test("production storage requires server-confirmed owner gate after video registration",()=>{
 const read=n=>fs.readFileSync(path.join(__dirname,"../"+n),"utf8");
 const access=read("practice-access.js"),integration=read("practice-video-integration.js"),storage=read("prc-practice-storage.js");
 a.match(access,/const isolated=location\.pathname\.endsWith\('\/practice-isolated\.html'\)/);
 a.match(access,/rpc\('prc_practice_v2_enabled'\);ownerV2=!gateError&&enabled===true/);
 a.match(access,/practiceCandidate:isolated\|\|ownerV2,storageCandidate:isolated\|\|ownerV2,ownerV2/);
 a.match(integration,/storageCandidate=false/);
 a.match(integration,/if\(!practiceCandidate\|\|!active\(\)\|\|selected!==id\)return/);
 a.match(integration,/if\(storageCandidate===true\)\{/);
 a.match(storage,/projectOrigin===ISOLATED\|\|projectOrigin===PRODUCTION&&ownerV2===true/);
 a.match(storage,/new URL\(client.supabaseUrl\).origin!==projectOrigin/);
});

test("storage controls follow live range availability, selected-only update and two-step deletion",async()=>{
 const {createPracticeStorage}=await mod,{mountPracticeStorage}=await viewMod,m=mock(),storage=createPracticeStorage(m.params),doc={createElement(){return new E(this);}},host=doc.createElement(),applied=[];
 let interval=null,observed=null,change,unsubscribed=false;
 const panel={getSaveableSection:()=>interval,getObservedSettings:()=>observed,applySavedSettings:()=>true,
  setSection:v=>{applied.push(v);interval={...v,duration:10};change?.();return true;},subscribe:f=>{change=f;return()=>{unsubscribed=true;change=null;};}};
 const view=mountPracticeStorage({host,storage,panel,allowed:()=>true,signal:m.abort.signal});
 await flush();const [,status,options,list]=host.children[0].children;
 a.equal(options.children[0].disabled,true);a.equal(options.children[1].disabled,true);
 options.children[0].click();a.equal(m.calls.length,1);
 observed={rate:1,leadSeconds:0};interval={start:1,end:2,duration:10};change();
 a.equal(options.children[0].disabled,false);a.equal(options.children[1].disabled,false);
 options.children[0].click();await flush();
 a.equal(options.children[0].disabled,true);a.equal(options.children[0].textContent,"区間は保存済み");a.equal(list.children[0].children.length,1);
 const choose=()=>list.children[0].children[0];
 choose().click();a.equal(choose().attrs["aria-pressed"],"true");a.equal(applied.length,1);
 let rowActions=list.children[0].children[1];
 a.equal(rowActions.children[0].disabled,true);a.equal(rowActions.children[1].textContent,"削除");
 interval={start:1,end:3,duration:10};change();a.equal(rowActions.children[0].disabled,false);
 rowActions.children[0].click();await flush();
 a.equal(m.calls.at(-1).payload.p_action,"update_section");a.equal(m.calls.at(-1).payload.p_payload.endMs,3000);
 rowActions=list.children[0].children[1];let count=m.calls.length;
 rowActions.children[1].click();a.equal(m.calls.length,count);
 rowActions=list.children[0].children[1];a.equal(rowActions.children[2].textContent,"削除する");
 rowActions.children[1].click();a.equal(m.calls.length,count);
 list.children[0].children[1].children[1].click();list.children[0].children[1].children[2].click();await flush();
 a.equal(m.calls.at(-1).payload.p_action,"delete_section");a.equal(list.children[0].textContent,"保存した区間はありません。");a.match(status.textContent,/削除しました/);
 m.abort.abort();a.equal(unsubscribed,true);a.equal(host.children.length,0);view.destroy();
});
test("selected update conflict removes stale selection and requires explicit reload",async()=>{
 const {createPracticeStorage}=await mod,{mountPracticeStorage}=await viewMod,m=mock(),storage=createPracticeStorage(m.params),doc={createElement(){return new E(this);}},host=doc.createElement();
 let current={start:1,end:2,duration:10},change;
 const panel={getSaveableSection:()=>current,getObservedSettings:()=>({rate:1,leadSeconds:0}),setSection:()=>true,subscribe:f=>{change=f;return()=>{};}};
 mountPracticeStorage({host,storage,panel,allowed:()=>true,signal:m.abort.signal});
 await flush();const [,status,options,list]=host.children[0].children;
 options.children[0].click();await flush();list.children[0].children[0].click();
 current={start:1,end:3,duration:10};change();m.setFail({code:"40001"});
 list.children[0].children[1].children[0].click();await flush();
 a.match(status.textContent,/再読み込み/);a.equal(list.children.length,0);a.equal(options.children[0].textContent,"再読み込み");
 a.equal(m.calls.length,3);m.setFail(null);options.children[0].click();await flush();
 a.equal(list.children[0].children[0].attrs["aria-pressed"],"false");a.equal(list.children[0].children.length,1);a.equal(m.calls.length,4);m.abort.abort();
});

test("production destination requires explicit owner confirmation, matching origin and server-side authorization",async()=>{
 const {createPracticeStorage}=await mod,m=mock(),production="https://hwvjkzxjxkxuyhhetbfl.supabase.co";
 const params={...m.params,client:{...m.client,supabaseUrl:production},projectOrigin:production};
 a.throws(()=>createPracticeStorage(params),/INVALID_STORAGE/);
 a.throws(()=>createPracticeStorage({...params,client:m.client,ownerV2:true}),/INVALID_STORAGE/);
 const s=createPracticeStorage({...params,ownerV2:true});
 a.deepEqual(await s.load(),empty());
 m.setFail({code:"42501"});await a.rejects(s.load(),/STORAGE_UNAVAILABLE/);
 a.equal(s.getState(),null);
 const sql=fs.readFileSync(path.join(__dirname,"../database-drafts/prc-practice-settings-production.sql"),"utf8");
 a.match(sql,/count\(\*\) from karaoke_v13\.memberships m[\s\S]*?\)=1/);
 a.match(sql,/f\.release_status='dev'/);a.match(sql,/m\.user_id=auth\.uid\(\) and m\.role='admin'/);
 a.match(sql,/from auth\.sessions s/);a.match(sql,/s\.user_id=auth\.uid\(\)/);a.match(sql,/s\.not_after>pg_catalog\.now\(\)/);
 a.match(sql,/or not karaoke_v13\.prc_practice_v2_enabled\(\)/);
 a.match(sql,/public\.prc_practice_v2_enabled\(\)\s*returns boolean language sql stable security invoker set search_path=''/i);
 a.match(sql,/revoke all on function public\.prc_practice_v2_enabled\(\) from public,anon,authenticated,service_role/);
});
