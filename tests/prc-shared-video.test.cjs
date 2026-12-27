const test=require("node:test"),assert=require("node:assert/strict");
const {createService}=require("../lib/prc-shared-video.cjs");
const id="12345678-1234-1234-1234-123456789abc",now=Date.parse("2026-12-28T00:00:00Z"),videoId="aaaaaaaaaaa",snippet={title:"曲 歌手",channelTitle:"歌手"};
function setup(initial=null,retired=false){
 let row=initial,searches=0;
 const service=createService({authorize:async actor=>actor==="member",clock:()=>now,repository:{isRetired:async()=>retired,getSong:async()=>({title:"曲",artist:"歌手"}),getMapping:async()=>row,insertFirst:async value=>row??=value},search:async()=>{searches++;return [{id:{videoId},snippet}];},verify:async id=>({id,snippet})});
 return {service,searches:()=>searches};
}
test("first search and confirmation then reuse",async()=>{const {service,searches}=setup();assert.deepEqual(await service.lookup("member",id),{kind:"candidate",videoId,candidateIds:[videoId]});assert.deepEqual(await service.confirm("member",id,videoId),{kind:"registered",videoId});assert.deepEqual(await service.lookup("member",id),{kind:"registered",videoId});assert.equal(searches(),1);});
test("registered mapping cannot be overwritten",async()=>{const {service}=setup({video_id:videoId,youtube_checked_at:new Date(now).toISOString()});assert.deepEqual(await service.confirm("member",id,"bbbbbbbbbbb"),{kind:"registered",videoId});});
test("unauthorized requests fail before search",async()=>{const {service,searches}=setup();await assert.rejects(service.lookup("guest",id),/forbidden/);await assert.rejects(service.confirm("guest",id,videoId),/forbidden/);assert.equal(searches(),0);});
test("expired mapping is not returned or automatically replaced",async()=>{const {service,searches}=setup({video_id:videoId,youtube_checked_at:new Date(now-30*86400000).toISOString()});await assert.rejects(service.lookup("member",id),/mapping_expired/);assert.equal(searches(),0);});

test("retired song never searches or confirms automatically",async()=>{const {service,searches}=setup(null,true);await assert.rejects(service.lookup("member",id),/mapping_retired/);await assert.rejects(service.confirm("member",id,videoId),/mapping_retired/);assert.equal(searches(),0);});
test("alternatives use one search and confirm a different valid candidate",async()=>{
 let row=null,searches=0;
 const service=createService({authorize:async()=>true,clock:()=>now,repository:{isRetired:async()=>false,getSong:async()=>({title:"曲",artist:"歌手"}),getMapping:async()=>row,insertFirst:async v=>row??=v},search:async()=>{searches++;return ["aaaaaaaaaaa","bbbbbbbbbbb"].map(videoId=>({id:{videoId},snippet}));},verify:async id=>({id,snippet})});
 assert.deepEqual(await service.lookup("member",id),{kind:"candidate",videoId:"aaaaaaaaaaa",candidateIds:["aaaaaaaaaaa","bbbbbbbbbbb"]});
 assert.deepEqual(await service.confirm("member",id,"bbbbbbbbbbb"),{kind:"registered",videoId:"bbbbbbbbbbb"});
 assert.deepEqual(await service.lookup("member",id),{kind:"registered",videoId:"bbbbbbbbbbb"});assert.equal(searches,1);
});
