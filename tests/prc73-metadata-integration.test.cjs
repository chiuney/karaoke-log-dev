"use strict";
const test=require("node:test"),a=require("node:assert/strict");
const {createService}=require("../lib/prc-shared-video.cjs");
const {createHandler}=require("../lib/prc-video-http.cjs");
const id="abcdefghijk",other="zyxwvutsrqp",recordId="12345678-1234-1234-1234-123456789abc";
const iso="https://mpewcakridmkfwefcilm.supabase.co",prod="https://hwvjkzxjxkxuyhhetbfl.supabase.co";
const origin="https://chiuney.github.io",now=Date.now(),context={videoId:id,generation:1,duration:342,trackName:"架空曲",artistName:"架空作者"};
const item=(id,albumName="架空盤",duration=342,extra={})=>({id,trackName:context.trackName,artistName:context.artistName,albumName,duration,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true,...extra});
const detail=(title="架空作者 - 架空曲 (Original Version) (Official Audio)")=>({id,contentDetails:{duration:"PT5M42S"},status:{privacyStatus:"public",embeddable:true},snippet:{title,channelId:"synthetic-channel",liveBroadcastContent:"none",description:"not returned"}});
function setup({allowed=true,registered=id,verify=async()=>detail()}={}){
 let count=0;
 const service=createService({authorize:async()=>allowed,clock:()=>now,repository:{getSong:async()=>({title:context.trackName,artist:context.artistName}),isRetired:async()=>false,getMapping:async()=>({video_id:registered,youtube_checked_at:new Date(now).toISOString()}),insertFirst:()=>a.fail("write")},search:()=>a.fail("search"),verify:async(...args)=>{count++;return verify(...args)}});
 return {service,count:()=>count};
}
test("server only verifies bound registered video, no search or write, allowlist metadata",async()=>{
 const x=setup(),result=await x.service.metadata("token",recordId,id);
 a.equal(x.count(),1);a.equal(result.video.id,id);a.equal("description" in result.video.snippet,false);
 await a.rejects(x.service.metadata("token",recordId,other),/invalid_video/);a.equal(x.count(),1);
 const denied=setup({allowed:false});await a.rejects(denied.service.metadata("token",recordId,id),/forbidden/);a.equal(denied.count(),0);
});
test("isolated HTTP adapter only, production default denies metadata before dispatch",async()=>{
 const x=setup();const req=()=>new Request("https://example.test",{method:"POST",headers:{Origin:origin,Authorization:"Bearer synthetic"},body:JSON.stringify({action:"metadata",recordId,videoId:id})});
 a.equal((await createHandler(x.service)(req())).status,400);a.equal(x.count(),0);
 const r=await createHandler(x.service,{metadataEnabled:true})(req());a.equal(r.status,200);a.equal((await r.json()).videoId,id);
});
test("actual client -> handler -> registered-video service, concurrent and repeated requests coalesce",async t=>{
 const x=setup(),handler=createHandler(x.service,{metadataEnabled:true}),{createPracticeVideoClient,getPracticeVideoEndpoint}=await import("../prc-video-client.js");
 const old=global.fetch;t.after(()=>global.fetch=old);let calls=0;
 global.fetch=async(url,opts)=>{calls++;return handler(new Request(url,{...opts,headers:{...opts.headers,Origin:origin}}));};
 const client=o=>({supabaseUrl:o,auth:{getSession:async()=>({data:{session:{access_token:"synthetic"}}})}});
 const api=createPracticeVideoClient(client(iso),getPracticeVideoEndpoint(iso),iso);
 const [first,second]=await Promise.all([api.metadata(recordId,id),api.metadata(recordId,id)]);a.deepEqual(first,second);a.equal(first.id,id);await api.metadata(recordId,id);a.equal(calls,1);a.equal(x.count(),1);
 const blocked=createPracticeVideoClient(client(prod),getPracticeVideoEndpoint(prod),prod);a.equal(await blocked.metadata(recordId,id),null);a.equal(calls,1);
 const {selectWithContext}=await import("../prc-video-context.js");
 const out=selectWithContext({context,response:{state:"ok",generation:1,videoId:id,video:first},verifiedChannels:[{channelId:"synthetic-channel",artistName:context.artistName,reviewed:true}],items:[item(1),item(2,"架空 Remix",346)]});
 a.equal(out.selectedId,1);a.equal(out.state,"auto_provisional");a.equal(out.excluded[0].id,2);
});
test("unknown and fetch failures hold; nearer remix cannot win; mismatched reply cannot choose",async()=>{
 const {selectWithContext}=await import("../prc-video-context.js");
 const items=[item(1,"架空盤",346),item(2,"架空 Remix",342)];
 const unknown=selectWithContext({context,items});a.equal(unknown.selectedId,null);a.equal(unknown.candidates.length,2);
 const stale=selectWithContext({context,response:{state:"ok",generation:1,videoId:other,video:detail()},items});a.equal(stale.selectedId,null);a.equal(stale.candidates.length,0);
});
test("standalone video format additions do not assert recording identity",async()=>{
 const {deriveVideoContext}=await import("../prc-video-context.js");
 for(const [suffix,expected] of [["Lyric Video","lyric_video"],["Live Video","live_video"]]){
 const r=deriveVideoContext({context,response:{state:"ok",generation:1,videoId:id,video:detail("架空作者 - 架空曲 ("+suffix+")")}});
 a.equal(r.format,expected);a.equal(r.recordingKind,"unknown");}
});
test("new version labels on trusted synthetic channel conflict with explicit different candidate",async()=>{
 const {selectWithContext}=await import("../prc-video-context.js");
 const r=selectWithContext({context,response:{state:"ok",generation:1,videoId:id,video:detail("架空作者 - 架空曲 (Movie Version)")},verifiedChannels:[{channelId:"synthetic-channel",artistName:context.artistName,reviewed:true}],items:[item(1,"架空 Remix"),item(2,"架空 Movie Version"),item(3)]});
 a.equal(r.videoContext.recordingKind,"alternate");a.equal(r.candidates[0].id,2);a.equal(r.selectedId,null);a.ok(r.excluded.some(x=>x.id===1));
});
test("metadata failure cached for mounted practice and distinguished from missing",async t=>{
 const {createPracticeVideoClient,getPracticeVideoEndpoint}=await import("../prc-video-client.js");
 const old=global.fetch;t.after(()=>global.fetch=old);let calls=0;global.fetch=async()=>{calls++;throw Error("synthetic offline")};
 const api=createPracticeVideoClient({supabaseUrl:iso,auth:{getSession:async()=>({data:{session:{access_token:"synthetic"}}})}},getPracticeVideoEndpoint(iso),iso);
 const result=await api.metadata(recordId,id);a.deepEqual(result,{id,metadataFailed:true});await api.metadata(recordId,id);a.equal(calls,1);
 const {selectWithContext}=await import("../prc-video-context.js");const r=selectWithContext({context,response:{state:"failed",generation:1,videoId:id},items:[item(1)]});a.equal(r.videoContext.metadataState,"unavailable");a.equal(r.candidates.length,1);a.equal(r.selectedId,null);
});

test("provider duration missing or inconsistent never auto-selects despite reviewed channel",async()=>{
 const {selectWithContext}=await import("../prc-video-context.js");
 for(const duration of [undefined,"PT5M45S","PT0S","invalid"]){
 const video={...detail(),contentDetails:{duration}};
 const out=selectWithContext({context,response:{state:"ok",generation:1,videoId:id,video},verifiedChannels:[{channelId:"synthetic-channel",artistName:context.artistName,reviewed:true}],items:[item(1)]});
 a.equal(out.selectedId,null);a.notEqual(out.state,"auto_provisional");
 }
});
