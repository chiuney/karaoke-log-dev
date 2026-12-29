"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {classifyCandidates}=require("../lib/prc-video-candidate.cjs");
const {createService}=require("../lib/prc-shared-video.cjs");
const {refreshVideo}=require("../lib/prc-youtube-api.cjs");

const song={title:"夜の歌",artist:"Synthetic Artist"};
const songId="00000000-0000-4000-8000-000000000001";
const videoId="aaaaaaaaaaa";
const topic="Synthetic Artist - Topic";
const item=(title,channelTitle=topic)=>({id:{videoId},snippet:{title,channelTitle}});
const review=item("Song of the Night");

test("REV-222 R03: a cross-script translated title is review-only, not a semantic identity assertion",()=>{
 assert.deepEqual(classifyCandidates(song.title,song.artist,[review]),{classification:"review",candidateIds:[videoId]});
});

test("REV-222 R04 R06 R07 R08: a disqualified first result cannot become a review candidate",()=>{
 for(const bad of [
  item("Song of the Night","Different Artist - Topic"),
  item("Song of the Night (Cover)"),
  item("Song of the Night (Instrumental)"),
  item("Song of the Night (Live)"),
  item("Song of the Night (Remix)")
 ]){
  assert.deepEqual(classifyCandidates(song.title,song.artist,[bad]).candidateIds,[],JSON.stringify(bad.snippet));
 }
});

for(const [requirement,status] of [
 ["R09 non-public", {privacyStatus:"private",embeddable:true}],
 ["R10 not embeddable", {privacyStatus:"public",embeddable:false}]
]){
 test("REV-222 "+requirement+": confirm rejects even a valid, explicitly confirmed review proof",async()=>{
  let inserts=0,lookups=0,verificationRequests=0;
  const service=createService({
   authorize:async actor=>actor==="test-user",
   repository:{getSong:async()=>song,isRetired:async()=>false,getMapping:async()=>null,insertFirst:async()=>{inserts++;throw Error("unexpected_insert");}},
   search:async()=>{lookups++;return [review];},
   verify:id=>refreshVideo(id,{apiKey:"synthetic-fixture",fetchImpl:async url=>{
    verificationRequests++;assert.equal(url.pathname,"/youtube/v3/videos");assert.equal(url.searchParams.get("id"),videoId);
    return {ok:true,json:async()=>({items:[{id:videoId,status,snippet:review.snippet}]})};
   }}),
   reviewKey:"0123456789abcdef".repeat(4),
   clock:()=>1000000
  });
  const result=await service.lookup("test-user",songId);
  assert.equal(result.kind,"review");
  const proof={...result.reviewCandidates[0],confirmed:true};
  await assert.rejects(service.confirm("test-user",songId,videoId,proof),/invalid_candidate/);
  assert.equal(inserts,0);
  assert.equal(lookups,1);
  assert.equal(verificationRequests,1);
 });
}
