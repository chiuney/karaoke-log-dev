"use strict";
const test=require("node:test"),a=require("node:assert/strict");
const {createHandler}=require("../lib/prc-video-http.cjs");
const {createRpcVideoServer}=require("../lib/prc-video-server.cjs");
const origin="https://chiuney.github.io",iso="https://mpewcakridmkfwefcilm.supabase.co";
const recordId="12345678-1234-1234-1234-123456789abc",songId="87654321-4321-4321-4321-cba987654321",vid="abcdefghijk";
const req=(action,extra={})=>new Request(iso,{method:"POST",headers:{Origin:origin,Authorization:"Bearer sample"},body:JSON.stringify({action,recordId,...extra})});
test("diagnostic handler permits only new-registration lookup, forces metadata option; never dispatches confirm or metadata",async()=>{
 const calls=[];const service={lookup:async(...args)=>{calls.push(args);return {kind:"not_found"}},confirm:()=>a.fail("write"),metadata:()=>a.fail("registered metadata")};
 const handler=createHandler(service,{metadataEnabled:true,diagnosticLookupOnly:true});
 for(const action of ["confirm","metadata","retire","insert_first"])a.equal((await handler(req(action,{videoId:vid}))).status,400);
 a.equal(calls.length,0);a.equal((await handler(req("lookup"))).status,200);a.deepEqual(calls,[["sample",recordId,{includeCandidateMetadata:true,diagnosticDiscovery:true}]]);
});
test("diagnostic client only accepts the isolated endpoint; exposes no mutation method",async t=>{
 const {createPracticeVideoClient,getIsolatedCandidateEndpoint}=await import("../prc-video-client.js"),endpoint=getIsolatedCandidateEndpoint(iso);
 const c=o=>({supabaseUrl:o,auth:{getSession:async()=>({data:{session:{access_token:"sample"}}})}});
 a.equal(getIsolatedCandidateEndpoint("https://hwvjkzxjxkxuyhhetbfl.supabase.co"),null);
 a.throws(()=>createPracticeVideoClient(c(iso),iso+"/functions/v1/prc-shared-video-test",iso,{diagnosticOnly:true}),/invalid_endpoint/);
 a.throws(()=>createPracticeVideoClient(c(iso),endpoint,iso),/invalid_endpoint/);
 const old=global.fetch;t.after(()=>global.fetch=old);let count=0;
 global.fetch=async(url,opts)=>{count++;a.equal(String(url),endpoint);a.equal(JSON.parse(opts.body).includeCandidateMetadata,true);return Response.json({kind:"not_found"})};
 const api=createPracticeVideoClient(c(iso),endpoint,iso,{diagnosticOnly:true});a.deepEqual(Object.keys(api),["lookup"]);a.equal((await api.lookup(recordId)).kind,"not_found");a.equal(count,1);
});
test("real adapter path: unauthorized and registered cases no API; new case one search and one detail batch without raw description",async()=>{
 let calls=[],mapping=null,allowed=true;
 const svc=createRpcVideoServer({client:{auth:{getUser:async()=>({data:{user:{id:"synthetic"}}})},rpc:async(name,args)=>{
 a.equal(name,"prc_video_mapping");a.ok(["mapping","retired"].includes(args.p_action));return {data:args.p_action==="mapping"?mapping:false};
 }},featureClient:()=>({rpc:async()=>allowed?{data:{id:songId,title:"Example",artist:"Artist"}}:{error:{code:"42501"}}}),apiKey:"synthetic",
 fetchImpl:async url=>{const p=new URL(url);calls.push(p.pathname);return Response.json({items:[p.pathname.endsWith("/search")?{id:{videoId:vid},snippet:{title:"Example",channelTitle:"Artist"}}:{id:vid,status:{privacyStatus:"public",embeddable:true},snippet:{title:"Example",channelId:"x",channelTitle:"Artist",liveBroadcastContent:"none",description:"Unstructured uploader text"},contentDetails:{duration:"PT3M"}}]});}
 });
 const handler=createHandler(svc,{metadataEnabled:true,diagnosticLookupOnly:true});
 allowed=false;a.equal((await handler(req("lookup"))).status,403);a.equal(calls.length,0);
 allowed=true;mapping={video_id:vid,youtube_checked_at:new Date().toISOString()};
 a.equal((await (await handler(req("lookup"))).json()).kind,"registered");a.equal(calls.length,0);
 mapping=null;const out=await (await handler(req("lookup"))).json();a.equal(out.kind,"candidate");a.equal(out.candidateMetadata.length,1);
 a.equal("description" in out.candidateMetadata[0].snippet,false);a.deepEqual(calls,["/youtube/v3/search","/youtube/v3/videos"]);
 a.equal((await handler(req("confirm",{videoId:vid}))).status,400);a.equal(calls.length,2);
});
test("diagnostic manifest only; one combined batch; never promotes cross-script review candidates",async()=>{
 const {createService}=require("../lib/prc-shared-video.cjs");
 const exact={id:{videoId:vid},snippet:{title:"架空曲",channelTitle:"Artist"}};
 const review={id:{videoId:"zyxwvutsrqp"},snippet:{title:"Example",channelTitle:"Artist - Topic"}};
 const other={id:{videoId:"abcdefghij1"},snippet:{title:"Other",channelTitle:"Other"}};
 const batches=[];
 const service=createService({authorize:async()=>true,repository:{getSong:async()=>({title:"架空曲",artist:"Artist"}),getMapping:async()=>null,isRetired:async()=>false,insertFirst:()=>a.fail("write")},search:async()=>[exact,review,other],verify:()=>a.fail("per-video lookup"),verifyBatch:async ids=>{batches.push(ids);return new Map(ids.map(id=>[id,{id,status:{privacyStatus:"public",embeddable:true},snippet:{title:id===vid?"架空曲":"Example",channelId:"synthetic",channelTitle:"Artist - Topic",liveBroadcastContent:"none",description:"Album: Example Album"},contentDetails:{duration:"PT3M"}}]));}});
 const out=await service.lookup("actor",recordId,{includeCandidateMetadata:true,diagnosticDiscovery:true});
 a.deepEqual(out.candidateIds,[vid]);a.deepEqual(out.searchDiagnostics.map(x=>x.classification),["exact","review","excluded"]);a.deepEqual(out.reviewMetadata.map(x=>x.id),[review.id.videoId]);a.deepEqual(batches,[[vid,review.id.videoId]]);a.equal("description" in out.reviewMetadata[0].snippet,false);a.equal("reviewCandidates" in out,false);
 const normal=await service.lookup("actor",recordId,{includeCandidateMetadata:true});
 a.deepEqual(normal.candidateIds,[vid]);a.equal("searchDiagnostics" in normal,false);a.equal("reviewMetadata" in normal,false);a.deepEqual(batches[1],[vid]);
});
test("recording search uses one targeted query only in diagnostic handler and never mutates",async()=>{
 let calls=[],mapping=null,allowed=true;
 const svc=createRpcVideoServer({client:{auth:{getUser:async()=>({data:{user:{id:"synthetic"}}})},rpc:async(name,args)=>{
 a.equal(name,"prc_video_mapping");a.ok(["mapping","retired"].includes(args.p_action));return {data:args.p_action==="mapping"?mapping:false};
 }},featureClient:()=>({rpc:async()=>allowed?{data:{id:songId,title:"架空曲",artist:"Artist"}}:{error:{code:"42501"}}}),apiKey:"synthetic",
 fetchImpl:async url=>{const p=new URL(url);calls.push({path:p.pathname,q:p.searchParams.get("q")});return Response.json({items:[p.pathname.endsWith("/search")?{id:{videoId:vid},snippet:{title:"架空曲",channelTitle:"Artist - Topic"}}:{id:vid,status:{privacyStatus:"public",embeddable:true},snippet:{title:"架空曲",channelId:"x",channelTitle:"Artist - Topic",liveBroadcastContent:"none",description:"Artist: Artist\nAlbum: Example Album"},contentDetails:{duration:"PT3M"}}]});}
 });
 const handler=createHandler(svc,{metadataEnabled:true,diagnosticLookupOnly:true}),normal=createHandler(svc,{metadataEnabled:true});
 a.equal((await normal(req("lookup",{recordingSearch:true}))).status,400);
 a.equal((await handler(req("lookup",{recordingSearch:"true"}))).status,400);
 allowed=false;a.equal((await handler(req("lookup",{recordingSearch:true}))).status,403);
 allowed=true;mapping={video_id:vid,youtube_checked_at:new Date().toISOString()};a.equal((await(await handler(req("lookup",{recordingSearch:true}))).json()).kind,"registered");
 a.equal(calls.length,0);
 mapping=null;const out=await(await handler(req("lookup",{recordingSearch:true}))).json();
 a.equal(out.kind,"candidate");a.equal(out.candidateMetadata.length,1);a.deepEqual(calls,[{path:"/youtube/v3/search",q:"架空曲 Artist Topic"},{path:"/youtube/v3/videos",q:null}]);
 a.equal((await handler(req("confirm",{recordingSearch:true,videoId:vid}))).status,400);a.equal(calls.length,2);
 await normal(req("lookup"));a.equal(calls[2].q,"架空曲 Artist");
});
test("recording option emitted only by diagnostic client",async t=>{
 const {createPracticeVideoClient,getIsolatedCandidateEndpoint,getPracticeVideoEndpoint}=await import("../prc-video-client.js"),c={supabaseUrl:iso,auth:{getSession:async()=>({data:{session:{access_token:"sample"}}})}};
 const old=global.fetch;t.after(()=>global.fetch=old);const bodies=[];
 global.fetch=async(url,opts)=>{bodies.push(JSON.parse(opts.body));return Response.json({kind:"not_found"})};
 const api=createPracticeVideoClient(c,getIsolatedCandidateEndpoint(iso),iso,{diagnosticOnly:true});
 await api.lookup(recordId,{recordingSearch:true});
 await api.lookup(recordId);
 await createPracticeVideoClient(c,getPracticeVideoEndpoint(iso),iso).lookup(recordId,{recordingSearch:true});
 a.equal(bodies[0].recordingSearch,true);a.equal(bodies[1].recordingSearch,undefined);a.equal(bodies[2].recordingSearch,undefined);
});
test("Topic exploration uses an unverified bilingual hint, scopes one extra search, preserves exact and only reviews a plain title",async()=>{
 const {createRpcVideoServer}=require("../lib/prc-video-server.cjs");
 const topic="UC"+"a".repeat(22),mv="abcdefghijk",remix="abcdefghij1",plain="abcdefghij2",wrong="abcdefghij3";
 const items=[
  {id:{videoId:mv},snippet:{title:"架空作家 / 架空曲 -Music Video-",channelTitle:"架空作家 Example Artist",channelId:"UC"+"b".repeat(22)}},
  {id:{videoId:remix},snippet:{title:"架空曲 (Remix)",channelTitle:"Example Artist - Topic",channelId:topic}}
 ];
 const calls=[];let scopedAvailable=true,changedDetail=false;
 const svc=createRpcVideoServer({client:{auth:{getUser:async()=>({data:{user:{id:"synthetic"}}})},rpc:async(name,args)=>{a.equal(name,"prc_video_mapping");a.ok(["mapping","retired"].includes(args.p_action));return {data:args.p_action==="mapping"?null:false};}},
 featureClient:()=>({rpc:async()=>({data:{id:songId,title:"架空曲",artist:"架空作家"}})}),apiKey:"synthetic",fetchImpl:async url=>{
  const p=new URL(url);calls.push(p);
  if(p.pathname.endsWith("/search")){
   if(!p.searchParams.has("channelId"))return Response.json({items});
   a.equal(p.searchParams.get("channelId"),topic);a.equal(p.searchParams.get("q"),"架空曲");
   if(!scopedAvailable)return Response.json({}, {status:403});
   return Response.json({items:[{id:{videoId:plain},snippet:{title:"架空曲",channelTitle:"Example Artist - Topic",channelId:topic}},items[1],{id:{videoId:wrong},snippet:{title:"架空曲",channelTitle:"Example Artist - Topic",channelId:"UC"+"c".repeat(22)}}]});
  }
  const ids=p.searchParams.get("id").split(",");
  a.deepEqual(ids,scopedAvailable&&ids.includes(plain)?[mv,plain]:[mv]);
  return Response.json({items:ids.map(id=>({id,status:{privacyStatus:"public",embeddable:true},snippet:{title:id===mv?items[0].snippet.title:changedDetail?"架空曲 (Remix)":"架空曲",channelId:id===mv?items[0].snippet.channelId:topic,channelTitle:id===mv?items[0].snippet.channelTitle:"Example Artist - Topic",liveBroadcastContent:"none",description:"self-reported metadata"},contentDetails:{duration:"PT3M"}}))});
 }});
 const handler=createHandler(svc,{metadataEnabled:true,diagnosticLookupOnly:true}),normal=createHandler(svc,{metadataEnabled:true});
 let out=await(await handler(req("lookup",{recordingSearch:true}))).json();
 a.equal(out.topicSearchStatus,"review_only");a.deepEqual(out.candidateIds,[mv]);a.deepEqual(out.reviewMetadata.map(x=>x.id),[plain]);a.equal(out.searchDiagnostics.find(x=>x.videoId===plain).classification,"review");
 a.equal(calls.length,3);a.equal(calls[1].searchParams.get("channelId"),topic);a.equal("reviewCandidates" in out,false);
 a.deepEqual(out.topicExplorationEvidence,[{source:"bilingual_topic_search",mode:"comparison_only",identityVerified:false,
   song:{id:songId,title:"架空曲",artist:"架空作家"},videoId:plain,channelId:topic,alias:"exampleartist",searchStatus:"review_only",
   seed:{videoId:mv,...items[0].snippet},witness:{videoId:remix,...items[1].snippet}}]);
 a.equal(out.searchDiagnostics.find(d=>d.videoId===plain).channelId,topic);
 changedDetail=true;out=await(await handler(req("lookup",{recordingSearch:true}))).json();a.equal(out.reviewMetadata.length,0);a.deepEqual(out.topicExplorationEvidence,[]);
 scopedAvailable=false;out=await(await handler(req("lookup",{recordingSearch:true}))).json();a.equal(out.topicSearchStatus,"unavailable");a.deepEqual(out.candidateIds,[mv]);a.deepEqual(out.topicExplorationEvidence,[]);
 const before=calls.length;out=await(await normal(req("lookup"))).json();a.deepEqual(out.candidateIds,[mv]);a.equal(calls.length,before+1);a.equal("topicSearchStatus" in out,false);a.equal("topicExplorationEvidence" in out,false);
});
test("Topic hint fails closed on absent or ambiguous bilingual/channel evidence and an already exact plain recording",()=>{
 const {recordingTopicHint,isRecordingTopicReview}=require("../lib/prc-video-candidate.cjs");
 const topic="UC"+"a".repeat(22),other="UC"+"b".repeat(22);
 const seed={id:{videoId:"abcdefghijk"},snippet:{title:"架空作家 / 架空曲 -Music Video-",channelTitle:"架空作家 Example Artist"}};
 const hint={id:{videoId:"abcdefghij1"},snippet:{title:"架空曲 (Remix)",channelTitle:"Example Artist - Topic",channelId:topic}};
 const check=items=>recordingTopicHint("架空曲","架空作家",items);
 a.equal(check([seed]),null);a.equal(check([hint]),null);a.equal(check([seed,hint,{...hint,id:{videoId:"abcdefghij2"},snippet:{...hint.snippet,channelId:other}}]),null);
 a.equal(check([seed,hint,{id:{videoId:"abcdefghij3"},snippet:{title:"架空曲",channelTitle:"架空作家 - Topic"}}]),null);
 const found=check([seed,hint]);a.deepEqual(found,{alias:"exampleartist",channelId:topic});
 a.equal(isRecordingTopicReview("架空曲",found,hint),false);
 a.equal(isRecordingTopicReview("架空曲",found,{...hint,snippet:{...hint.snippet,title:"架空曲"}}),true);
});
test("already observed Topic track avoids a duplicate channel search",async()=>{
 const {createService}=require("../lib/prc-shared-video.cjs");
 const topic="UC"+"a".repeat(22),mv="abcdefghijk",plain="abcdefghij2",items=[
  {id:{videoId:mv},snippet:{title:"架空作家 / 架空曲 -Music Video-",channelTitle:"架空作家 Example Artist",channelId:"UC"+"b".repeat(22)}},
  {id:{videoId:plain},snippet:{title:"架空曲",channelTitle:"Example Artist - Topic",channelId:topic}}
 ];let searches=0;
 const svc=createService({authorize:async()=>true,repository:{getSong:async()=>({title:"架空曲",artist:"架空作家"}),getMapping:async()=>null,isRetired:async()=>false,insertFirst:()=>a.fail("write")},search:async()=>{searches++;return items},verify:()=>a.fail("per-video lookup"),verifyBatch:async ids=>new Map(ids.map(id=>[id,{id,status:{privacyStatus:"public",embeddable:true},snippet:{...items.find(item=>item.id.videoId===id).snippet,liveBroadcastContent:"none"},contentDetails:{duration:"PT3M"}}]))});
 const out=await svc.lookup("actor",recordId,{includeCandidateMetadata:true,diagnosticDiscovery:true,recordingSearch:true});
 a.equal(searches,1);a.equal(out.topicSearchStatus,"first_page_review");a.deepEqual(out.candidateIds,[mv]);a.deepEqual(out.reviewMetadata.map(x=>x.id),[plain]);
 a.equal(out.topicExplorationEvidence[0].witness.videoId,plain);a.equal(out.topicExplorationEvidence[0].mode,"comparison_only");
});
test("Topic search state passes diagnostic client allowlist only",async t=>{
 const {createPracticeVideoClient,getIsolatedCandidateEndpoint,getPracticeVideoEndpoint}=await import("../prc-video-client.js"),c={supabaseUrl:iso,auth:{getSession:async()=>({data:{session:{access_token:"sample"}}})}};
 const old=global.fetch;t.after(()=>global.fetch=old);
 let status="no_exact_title";global.fetch=async()=>Response.json({kind:"not_found",topicSearchStatus:status});
 const diagnostic=createPracticeVideoClient(c,getIsolatedCandidateEndpoint(iso),iso,{diagnosticOnly:true});
 a.equal((await diagnostic.lookup(recordId,{recordingSearch:true})).topicSearchStatus,status);
 status="invalid";a.equal((await diagnostic.lookup(recordId)).topicSearchStatus,undefined);
});
test("Topic provenance is bound to the caller's authorized song, review manifest and revalidated video; rejects mismatches",async t=>{
 const {createPracticeVideoClient,getIsolatedCandidateEndpoint,getPracticeVideoEndpoint}=await import("../prc-video-client.js");
 const topic="UC"+"a".repeat(22),seedChannel="UC"+"b".repeat(22),plain="abcdefghij2",remix="abcdefghij1";
 const song={id:songId,title:"架空曲",artist:"架空作家"};
 const seed={videoId:vid,title:"架空作家 / 架空曲 -Music Video-",channelTitle:"架空作家 Example Artist",channelId:seedChannel};
 const witness={videoId:remix,title:"架空曲 (Remix)",channelTitle:"Example Artist - Topic",channelId:topic};
 const lead={videoId:plain,title:song.title,channelTitle:witness.channelTitle,channelId:topic};
 const evidence={source:"bilingual_topic_search",mode:"comparison_only",identityVerified:false,song,videoId:plain,channelId:topic,alias:"exampleartist",searchStatus:"review_only",seed,witness};
 const response={kind:"candidate",videoId:vid,candidateIds:[vid],topicSearchStatus:"review_only",topicExplorationEvidence:[evidence],
  searchDiagnostics:[{...seed,classification:"exact"},{...lead,classification:"review"},{...witness,classification:"excluded"}],
  reviewMetadata:[{id:plain,status:{privacyStatus:"public",embeddable:true},snippet:{title:lead.title,channelTitle:lead.channelTitle,channelId:topic,liveBroadcastContent:"none"},contentDetails:{duration:"PT3M"}}]};
 const c={supabaseUrl:iso,auth:{getSession:async()=>({data:{session:{access_token:"synthetic"}}})}};
 const client=createPracticeVideoClient(c,getIsolatedCandidateEndpoint(iso),iso,{diagnosticOnly:true});
 let payload=response;const old=global.fetch;t.after(()=>global.fetch=old);
 global.fetch=async(_url,opts)=>{a.equal("expectedSong" in JSON.parse(opts.body),false);return Response.json(payload)};
 const lookup=opts=>client.lookup(recordId,{recordingSearch:true,expectedSong:song,...opts});
 const valid=await lookup();a.deepEqual(valid.topicExplorationEvidence,[evidence]);a.deepEqual(valid.candidateIds,[vid]);a.equal(valid.reviewMetadata[0].id,plain);
 a.deepEqual((await lookup({expectedSong:undefined})).topicExplorationEvidence,[]);
 a.deepEqual((await lookup({expectedSong:{...song,id:recordId}})).topicExplorationEvidence,[]);
 for(const mutate of [
  x=>x.topicExplorationEvidence[0].song.artist="別人",
  x=>x.topicExplorationEvidence[0].song.title="別曲",
  x=>x.topicExplorationEvidence[0].videoId=vid,
  x=>x.topicExplorationEvidence[0].channelId=seedChannel,
  x=>x.topicExplorationEvidence[0].alias="unrelated",
  x=>x.topicExplorationEvidence[0].identityVerified=true,
  x=>x.topicExplorationEvidence[0].mode="auto",
  x=>x.topicExplorationEvidence[0].seed.channelId=topic,
  x=>x.topicExplorationEvidence[0].witness.channelId=seedChannel,
  x=>x.searchDiagnostics[0].classification="review",
  x=>x.searchDiagnostics[1].classification="exact",
  x=>x.searchDiagnostics[1].channelId=null,
  x=>x.searchDiagnostics.push(x.searchDiagnostics[1]),
  x=>x.reviewMetadata[0].snippet.channelId=seedChannel,
  x=>x.reviewMetadata[0].snippet.title+=" (Remix)",
  x=>x.reviewMetadata[0].snippet.liveBroadcastContent="live",
  x=>x.topicExplorationEvidence.push(x.topicExplorationEvidence[0])
 ]){
  payload=structuredClone(response);mutate(payload);
  a.deepEqual((await lookup()).topicExplorationEvidence,[]);
 }
 payload=response;
 a.equal("topicExplorationEvidence" in await createPracticeVideoClient(c,getPracticeVideoEndpoint(iso),iso).lookup(recordId),false);
});
