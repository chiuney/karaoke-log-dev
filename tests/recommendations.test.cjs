"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {recommendations}=require("../recommendations.js");
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const row=(id,song,score,date,extra={})=>({id:uuid(id),song_id:uuid(song),title:"曲"+song,artist:"合成歌手",score,is_visible:true,scoring_method:"分析採点マスター",scoring_version:null,date_precision:"date",sung_date:date,...extra});
const known=a=>a==="合成歌手";
const fixture=[...Array.from({length:5},(_,i)=>row(i+1,1,80+i*2,"2026-01-0"+(i+1))),row(6,2,90,"2026-01-01"),row(7,3,70,"2026-01-02"),row(8,4,86,"2026-01-03"),row(9,5,85,"2026-01-04"),row(10,6,75,"2026-01-05")];
test("reference representative categories",()=>{
 const m=recommendations(fixture,true,known);
 assert.equal(m.reference,true);assert.equal(m.median,84.5);
 assert.deepEqual(m.stable.map(x=>x.songId),[uuid(1)]);
 assert.deepEqual(m.again.map(x=>x.songId),[uuid(2),uuid(4),uuid(5)]);
 assert.deepEqual(m.longTime.map(x=>x.songId),[uuid(2),uuid(3)]);
});
test("incomplete or invalid identity is not evaluated",()=>{
 assert.equal(recommendations(fixture,false,known),null);
 assert.equal(recommendations(fixture,true),null);
 assert.equal(recommendations([...fixture,row(11,7,90,"2026-01-01",{song_id:null})],true,known),null);
 assert.equal(recommendations([...fixture,fixture[0]],true,known),null);
});
test("visibility, method, version, artist and raw type exclusions",()=>{
 const extra=[{is_visible:false},{scoring_method:null},{scoring_version:"v1"},{artist:"不明"},{score:"99"}].map((x,i)=>row(20+i,20+i,99,"2026-01-01",x));
 assert.deepEqual(recommendations([...fixture,...extra],true,known),recommendations(fixture,true,known));
});
test("same display name does not merge distinct IDs",()=>{
 const rows=[row(1,1,80,"2026-01-01",{title:"同名"}),row(2,2,90,"2026-01-01",{title:"同名"})];
 assert.equal(recommendations(rows,true,known).songCount,2);
});
test("uncertain date boundary and insufficient songs",()=>{
 const rows=[...fixture.slice(0,5),row(11,1,95,null,{date_precision:"unknown"})];
 const m=recommendations(rows,true,known);
 assert.deepEqual(m.stable,[]);assert.equal(m.again,null);assert.equal(m.longTime,null);
});
