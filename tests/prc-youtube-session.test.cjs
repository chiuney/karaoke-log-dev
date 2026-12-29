const {test}=require("node:test"),a=require("node:assert/strict");
const mod=import("../prc-youtube-session.js");
function fake(){
 let time=64.98,state=1,rate=1,id="aaaaaaaaaaa",visible=true,allowed=true,policy=true,clock=0;const actions=[];
 const p={getVideoUrl:()=>"https://www.youtube.com/watch?v="+id,getCurrentTime:()=>time,getDuration:()=>180,getPlayerState:()=>state,getPlaybackRate:()=>rate,getAvailablePlaybackRates:()=>[.5,.75,1],seekTo:(t,b)=>actions.push(["seek",t,b]),setPlaybackRate:r=>actions.push(["rate",r])};
 return {p,actions,options:{player:p,videoId:"aaaaaaaaaaa",allowed:()=>allowed,visible:()=>visible,contentControlAllowed:()=>policy,now:()=>clock},set(patch){if("time" in patch)time=patch.time;if("state" in patch)state=patch.state;if("rate" in patch)rate=patch.rate;if("id" in patch)id=patch.id;if("visible" in patch)visible=patch.visible;if("allowed" in patch)allowed=patch.allowed;if("policy" in patch)policy=patch.policy;if("clock" in patch)clock=patch.clock;}};
}
test("official API adapter emits one loop seek only for continuous playing crossing",async()=>{
 const {createYoutubePracticeSession:c}=await mod;const f=fake(),s=c(f.options);
 s.configure({start:60,end:65,lead:2});s.toggle(true);s.tick();
 f.set({time:65.01,clock:30});a.equal(s.tick().action.type,"seek");a.deepEqual(f.actions,[["seek",58,true]]);
 f.set({state:3,clock:60});s.tick();a.equal(f.actions.length,1);
 f.set({state:1,time:58.1,clock:550});s.tick();a.equal(s.getState().pending,false);
});
test("unverified content gate never arms or issues automatic seek",async()=>{
 const {createYoutubePracticeSession:c}=await mod;const f=fake(),s=c({...f.options,contentControlAllowed:undefined});s.configure({start:60,end:65});
 a.throws(()=>s.toggle(true),/CONTENT_CONTROL_NOT_AUTHORIZED/);a.throws(()=>s.seek(62),/CONTENT_CONTROL_NOT_AUTHORIZED/);a.throws(()=>s.setRate(.5),/CONTENT_CONTROL_NOT_AUTHORIZED/);a.equal(f.actions.length,0);
 const t=c(f.options);t.configure({start:60,end:65});t.toggle(true);t.tick();f.set({policy:false,time:65.01,clock:30});
 a.equal(t.tick().action.reason,"auto-seek-not-authorized");a.equal(f.actions.length,0);
});
test("hidden/changed video/player failure prevents control",async()=>{
 const {createYoutubePracticeSession:c}=await mod;
 for(const patch of [{visible:false},{allowed:false},{id:"bbbbbbbbbbb"}]){
  const f=fake(),s=c(f.options);s.configure({start:60,end:65});s.toggle(true);s.tick();f.set({...patch,time:65.01,clock:30});a.equal(s.tick().action.type,"disabled");a.equal(f.actions.length,0);
 }
 const f=fake(),s=c(f.options);s.configure({start:60,end:65});s.toggle(true);s.onPlayerError();a.equal(s.tick().snapshot,null);a.equal(f.actions.length,0);
});
test("rate is requested explicitly; actual rate observed; outside seek disables",async()=>{
 const {createYoutubePracticeSession:c}=await mod;const f=fake(),s=c(f.options);
 a.deepEqual(s.rates(),[.5,.75,1]);s.setRate(.75);a.equal(s.tick().snapshot.rate,1);f.set({rate:.75});a.equal(s.tick().snapshot.rate,.75);
 a.throws(()=>s.setRate(2),/INVALID_PLAYBACK_RATE/);
 s.configure({start:60,end:65});s.toggle(true);a.equal(s.seek(75).reason,"outside-seek");a.deepEqual(f.actions,[["rate",.75],["seek",75,true]]);
 s.destroy();a.throws(()=>s.seek(60),/INVALID_SEEK/);
});
