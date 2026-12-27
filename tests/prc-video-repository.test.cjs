const test=require("node:test"),assert=require("node:assert/strict");
const {createRepository}=require("../lib/prc-video-repository.cjs");
test("repository uses correct schema and ignores duplicate mapping",async()=>{
 const calls=[],winner={song_id:"s",video_id:"aaaaaaaaaaa",youtube_checked_at:"2026-12-28T00:00:00Z"};
 const client={schema(name){calls.push(name);return {from(table){calls.push(table);return {upsert(row,options){calls.push(options);return Promise.resolve({data:null,error:null});},select(fields){calls.push(fields);return {eq(key,id){calls.push([key,id]);return {maybeSingle:async()=>({data:winner,error:null})};}};}};}};}};
 const repo=createRepository(client);
 assert.deepEqual(await repo.insertFirst({...winner,video_id:"bbbbbbbbbbb"}),winner);
 assert.deepEqual(calls[2],{onConflict:"song_id",ignoreDuplicates:true});
 assert.equal(calls[0],"karaoke_v13");
 assert.equal(calls[1],"song_practice_videos");
});
test("repository hides database error details",async()=>{
 const repo=createRepository({schema:()=>({from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({error:{message:"secret"}})})})})})});
 await assert.rejects(repo.getMapping("s"),/^Error: repository_unavailable$/);
});
