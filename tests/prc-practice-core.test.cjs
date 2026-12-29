const {test}=require("node:test"),a=require("node:assert/strict");
const core=import("../prc-practice-core.js");
const id="aaaaaaaaaaa",base={videoId:id,start:60,end:65,lead:0,duration:180};
const snapshot=(time,state=1,extra={})=>({videoId:id,time,duration:180,state,rate:1,allowed:true,...extra});
test("interval validates identity, duration, ordering and clamped preroll",async()=>{
 const {makePracticeInterval:m}=await core;
 a.equal(m({...base,lead:2}).loopStart,58);
 a.equal(m({...base,start:1,lead:2}).loopStart,0);
 for(const patch of [{videoId:78787878787},{start:65},{start:-1},{end:181},{lead:-1},{duration:Infinity},{end:NaN}])a.throws(()=>m({...base,...patch}),/INVALID_INTERVAL/);
});
test("continuous crossing seeks once to pre-roll and waits for return",async()=>{
 const {createRepeatController:c}=await core;const r=c();r.configure({...base,lead:2});r.enable();
 a.deepEqual(r.observe(snapshot(64.98),100),{type:"none"});
 a.deepEqual(r.observe(snapshot(65.01),130),{type:"seek",time:58});
 for(const [t,s] of [[160,1],[200,3],[400,2]])a.equal(r.observe(snapshot(65.01,s),t).type,"none");
 a.equal(r.getState().pending,true);
 a.equal(r.observe(snapshot(58.22),700).type,"none");a.equal(r.getState().pending,false);
 r.observe(snapshot(64.98),8000);a.deepEqual(r.observe(snapshot(65.01),8030),{type:"seek",time:58});
});
test("pause/loading never auto-seek; fresh sample enables resume",async()=>{
 const {createRepeatController:c}=await core;const r=c();r.configure(base);r.enable();
 r.observe(snapshot(64.98),0);a.equal(r.observe(snapshot(64.98,2),40).type,"none");a.equal(r.observe(snapshot(64.98,3),2000).type,"none");
 r.observe(snapshot(64.98),2100);a.equal(r.observe(snapshot(65.01),2130).type,"seek");
});
test("outside, stale, wrong video, hidden, denied, error, lost rate and ended disable",async()=>{
 const {createRepeatController:c}=await core;
 for(const [s,t] of [[snapshot(75),30],[snapshot(65.01),600],[snapshot(65.01,1,{videoId:"bbbbbbbbbbb"}),30],[snapshot(65.01,1,{hidden:true}),30],[snapshot(65.01,1,{allowed:false}),30],[snapshot(65.01,1,{error:true}),30],[snapshot(65.01,1,{rate:.5}),30],[snapshot(65,0),30]]){
  const r=c();r.configure(base);r.enable();r.observe(snapshot(64.98),0);
  a.equal(r.observe(s,t).type,"disabled");a.equal(r.getState().enabled,false);
 }
});
test("manual seek outside disables; inside breaks continuity; pending times out",async()=>{
 const {createRepeatController:c}=await core;const r=c();r.configure(base);r.enable();r.observe(snapshot(64.98),0);r.manualSeek(62);
 a.equal(r.observe(snapshot(65.01),30).type,"disabled");
 r.enable();a.equal(r.manualSeek(75).reason,"outside-seek");
 r.enable();r.observe(snapshot(64.98),100);r.observe(snapshot(65.01),130);
 a.equal(r.observe(snapshot(65.01,3),2131).reason,"return-timeout");
});
test("slow speed follows media clock not wall-clock interval",async()=>{
 const {createRepeatController:c,availablePracticeRates:rates}=await core;
 a.deepEqual(rates([1,.75,.5,3,.75]),[.5,.75,1]);a.deepEqual(rates(null),[]);
 for(const rate of [.5,.75]){
  const r=c();r.configure(base);r.enable();r.observe(snapshot(64.99,1,{rate}),0);
  a.equal(r.observe(snapshot(65.005,1,{rate}),30).type,"seek");
 }
});
test("LRC supports multiple timestamps, literal text, empty line and ordering",async()=>{
 const {parseSyncedLyrics:p}=await core;
 a.deepEqual(p("[ar:Synthetic]\n[00:05.25][00:01.2]試験 <b>\n[00:05.250]別行\n[00:10.001]\n[00:12]最後"),
 [{timeMs:1200,lines:["試験 <b>"]},{timeMs:5250,lines:["試験 <b>","別行"]},{timeMs:10001,lines:[]},{timeMs:12000,lines:["最後"]}]);
 for(const s of ["", "plain text","[00:60]x","[offset:100]\n[00:01]x","[00:01]"])a.throws(()=>p(s));
});
test("lyric selection uses next boundary and never repeats the unsung outro",async()=>{
 const {parseSyncedLyrics:p,intervalFromLyricRows:i,activeLyricIndex:active}=await core;
 const rows=p("[00:02]架空の朝\n[00:04]架空の夜\n[00:06]\n[00:08]架空の終わり");
 a.equal(active(rows,2.1,500),-1);a.equal(active(rows,2.5,500),0);a.equal(active(rows,6.1),2);
 a.deepEqual(i({rows,first:0,last:1,duration:15,offsetMs:500}),{start:2.5,end:6.5,requiresManualEnd:false});
 a.deepEqual(i({rows,first:3,last:3,duration:15}),{start:8,end:null,requiresManualEnd:true});
 a.throws(()=>i({rows,first:2,last:2,duration:15}),/INVALID_LYRIC_SELECTION/);
 a.throws(()=>i({rows,first:3,last:3,duration:8}),/LYRIC_OUTSIDE_VIDEO/);
});
test("durable lyric reference contains only a positive numeric ID or null",async()=>{
 const {lyricReference}=await core;a.equal(lyricReference(42),42);a.equal(lyricReference(null),null);
 for(const x of ["42",{},0,-1,2.1,Infinity])a.throws(()=>lyricReference(x));
});
