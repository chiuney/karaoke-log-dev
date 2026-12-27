const test=require("node:test"),assert=require("node:assert/strict");
const {searchVideos,refreshVideo}=require("../lib/prc-youtube-api.cjs");
test("search requests embeddable videos with server credential",async()=>{
 const result=await searchVideos("曲","歌手",{apiKey:"synthetic",fetchImpl:async(url,opts)=>{
 assert.equal(url.searchParams.get("q"),"曲 歌手");assert.equal(url.searchParams.get("videoEmbeddable"),"true");assert.equal(url.searchParams.has("key"),false);assert.equal(opts.headers["X-Goog-Api-Key"],"synthetic");return {ok:true,json:async()=>({items:[]})};}});assert.deepEqual(result,[]);
});
test("missing credential prevents requests",async()=>{await assert.rejects(searchVideos("曲","歌手",{fetchImpl:()=>assert.fail()}),/youtube_not_configured/);});
test("refresh uses existing video ID without search",async()=>{const video={id:"aaaaaaaaaaa",status:{embeddable:true,privacyStatus:"public"}};assert.deepEqual(await refreshVideo(video.id,{apiKey:"synthetic",fetchImpl:async(url)=>{assert.equal(url.pathname,"/youtube/v3/videos");assert.equal(url.searchParams.get("id"),video.id);return {ok:true,json:async()=>({items:[video]})};}}),video);});
test("unavailable video is not replaced",async()=>{assert.equal(await refreshVideo("aaaaaaaaaaa",{apiKey:"synthetic",fetchImpl:async()=>({ok:true,json:async()=>({items:[]})})}),null);});
test("batch refresh deduplicates IDs and filters unavailable videos",async()=>{
 const {refreshVideos}=require("../lib/prc-youtube-api.cjs");
 const good={id:"aaaaaaaaaaa",status:{embeddable:true,privacyStatus:"public"}},bad={id:"bbbbbbbbbbb",status:{embeddable:false,privacyStatus:"public"}};
 const result=await refreshVideos([good.id,bad.id,good.id],{apiKey:"synthetic",fetchImpl:async url=>{assert.equal(url.searchParams.get("id"),good.id+","+bad.id);return {ok:true,json:async()=>({items:[good,bad]})};}});
 assert.deepEqual([...result],[[good.id,good]]);
});
