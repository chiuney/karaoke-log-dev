const test=require("node:test"),assert=require("node:assert/strict");
const {lifecycle,maintain}=require("../lib/prc-video-lifecycle.cjs");
const day=86400000,now=Date.parse("2026-12-28T00:00:00Z"),at=d=>new Date(now-d*day).toISOString();
test("25 and 30 day boundaries",()=>{assert.equal(lifecycle(at(25-1/day),now),"keep");assert.equal(lifecycle(at(25),now),"refresh");assert.equal(lifecycle(at(30-1/day),now),"refresh");assert.equal(lifecycle(at(30),now),"expire");});
test("invalid or future timestamps expire",()=>{assert.equal(lifecycle("bad",now),"expire");assert.equal(lifecycle(at(-1),now),"expire");});
test("refresh preserves ID and updates check time only on success",async()=>{const r={video_id:"aaaaaaaaaaa",youtube_checked_at:at(25)};assert.deepEqual(await maintain(r,{now,refresh:async id=>({id})}),{action:"update",youtube_checked_at:at(0)});assert.deepEqual(await maintain(r,{now,refresh:async()=>{throw Error("offline")}}),{action:"retry"});assert.deepEqual(await maintain(r,{now,refresh:async()=>null}),{action:"delete"});});
test("expired data never triggers refresh",async()=>assert.deepEqual(await maintain({video_id:"aaaaaaaaaaa",youtube_checked_at:at(30)},{now,refresh:()=>assert.fail()}),{action:"delete"}));
