const test=require("node:test"),assert=require("node:assert/strict");
const {runMaintenance}=require("../lib/prc-video-maintenance.cjs");
test("refreshes same ID, retires expired data, retries failures and respects concurrent changes",async()=>{
 const now=Date.parse("2026-12-28T00:00:00Z"),day=86400000;
 const row=(id,age)=>({song_id:id,video_id:id,youtube_checked_at:new Date(now-age*day).toISOString()});
 const rows=[row("refresh",25),row("expired",30),row("retry",26),row("gone",27),row("conflict",25)];
 const writes=[],calls=[];
 const repository={listDue:async(cutoff,limit)=>{assert.equal(cutoff,new Date(now-25*day).toISOString());assert.equal(limit,50);return rows;},retireIfCurrent:async r=>{writes.push(["retire",r.song_id]);return true;},refreshIfCurrent:async(r,date)=>{assert.equal(date,new Date(now).toISOString());writes.push(["refresh",r.song_id]);return r.song_id!=="conflict";}};
 const refresh=async id=>{calls.push(id);if(id==="retry")throw Error("network");return id==="gone"?null:{id};};
 assert.deepEqual(await runMaintenance({repository,refresh,clock:()=>now}),{checked:5,updated:1,retired:2,retry:1,conflict:1});
 assert.deepEqual(calls,["refresh","retry","gone","conflict"]);
 assert.deepEqual(writes,[["refresh","refresh"],["retire","expired"],["retire","gone"],["refresh","conflict"]]);
});
test("maintenance pages past retries without repeating them and retires expired data",async()=>{
 const {runMaintenanceAll}=require("../lib/prc-video-maintenance.cjs");
 const now=Date.parse("2026-12-28T00:00:00Z"),day=86400000;
 const rows=[30,27,26].map((age,i)=>({song_id:String(i),video_id:"id"+i,youtube_checked_at:new Date(now-age*day).toISOString()}));
 const seen=[],writes=[];
 const result=await runMaintenanceAll({clock:()=>now,limit:2,repository:{
 listDue:async(c,l,cursor)=>{seen.push(cursor?.song_id);return cursor?rows.slice(2):rows.slice(0,2);},
 retireIfCurrent:async r=>{writes.push("retire:"+r.song_id);return true;},refreshIfCurrent:async r=>{writes.push("refresh:"+r.song_id);return true;}
 },refreshBatch:async ids=>{if(ids[0]==="id1")throw Error("offline");return new Map([["id2",{id:"id2"}]]);}});
 assert.deepEqual(seen,[undefined,"1"]);assert.deepEqual(writes,["retire:0","refresh:2"]);assert.equal(result.retry,1);assert.equal(result.complete,true);assert.equal(result.checked,3);
});
