const {test}=require("node:test"),a=require("node:assert/strict");
const mod=import("../prc-practice-direct-player.js");
const id="abcdefghijk";
function fixture(){
 let t=10,state=2,rate=1,duration=30,video=id,now=100,play,options,commands=[],destroyed=0;
 const timers=new Map();let next=0;
 const win={location:{origin:"https://chiuney.github.io"},performance:{now:()=>now},
  setTimeout:f=>{timers.set(++next,f);return next;},clearTimeout:i=>timers.delete(i),
  setInterval:f=>{timers.set(++next,f);return next;},clearInterval:i=>timers.delete(i)};
 const doc={defaultView:win,hidden:false,createElement(){return {ownerDocument:doc,isConnected:true,attrs:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];}};}};
 const YT={Player:function(frame,o){options=o;play=this;this.getVideoUrl=()=>"https://www.youtube.com/watch?v="+video;this.getCurrentTime=()=>t;this.getDuration=()=>duration;this.getPlayerState=()=>state;this.getPlaybackRate=()=>rate;this.getAvailablePlaybackRates=()=>[.5,1,2,2,3];this.seekTo=v=>commands.push(["seek",v]);this.setPlaybackRate=v=>commands.push(["rate",v]);this.destroy=()=>destroyed++;}};
 return {doc,win,load:async()=>YT,commands,timers,ready:()=>options.events.onReady({target:play}),observe:()=>options.events.onStateChange({data:state}),setState:s=>state=s,setVideo:v=>video=v,setNow:v=>now=v,setDuration:v=>duration=v,destroyed:()=>destroyed};
}
const flush=async()=>{await new Promise(r=>setImmediate(r));};
test("direct iframe retains native embed, explicit origin and user-only commands",async()=>{
 const {createDirectPracticeFrame,createDirectPracticePlayer}=await mod,m=fixture();let allowed=true,control=false,stale=0,errors=[];
 const frame=createDirectPracticeFrame(m.doc,id);const u=new URL(frame.src);
 a.equal(u.origin,"https://www.youtube.com");a.equal(u.searchParams.get("autoplay"),"0");a.equal(u.searchParams.get("enablejsapi"),"1");a.equal(u.searchParams.get("origin"),m.win.location.origin);a.equal(frame.getAttribute("sandbox"),"allow-scripts allow-same-origin");
 const p=createDirectPracticePlayer({frame,videoId:id,allowed:()=>allowed,commandAllowed:()=>control,onStale:()=>stale++,onError:x=>errors.push(x),apiLoader:m.load});
 await flush();m.ready();a.equal(p.read().time,10);a.deepEqual(p.read().rates,[.5,1,2]);a.throws(()=>p.player.seekTo(5,true),/NOT_AUTHORIZED/);
 control=true;p.player.setPlaybackRate(.5);p.player.seekTo(5,true);a.deepEqual(m.commands,[["rate",.5],["seek",5]]);
 m.setState(3);a.throws(()=>p.player.seekTo(5,true),/CHANGED/);m.observe();a.equal(p.read().state,3);
 m.setNow(700);a.equal(p.read(),null);
 m.setState(2);m.setDuration(0);m.observe();a.equal(stale,1);
 m.setVideo("zyxwvutsrqp");m.observe();a.deepEqual(errors,["VIDEO_MISMATCH"]);a.equal(m.destroyed(),1);a.equal(m.timers.size,0);
 allowed=false;a.equal(p.read(),null);
});
test("direct API is not loaded when authorization disappears before mounting",async()=>{
 const {createDirectPracticeFrame,createDirectPracticePlayer}=await mod,m=fixture();let calls=0;
 const frame=createDirectPracticeFrame(m.doc,id);const p=createDirectPracticePlayer({frame,videoId:id,allowed:()=>false,apiLoader:async()=>{calls++;return m.load();}});
 await flush();a.equal(calls,0);a.equal(p.read(),null);a.equal(m.timers.size,0);
});
test("direct API initialization failure triggers one standard-player recovery",async()=>{
 const {createDirectPracticeFrame,createDirectPracticePlayer}=await mod,m=fixture(),errors=[];
 const p=createDirectPracticePlayer({frame:createDirectPracticeFrame(m.doc,id),videoId:id,allowed:()=>true,apiLoader:async()=>{throw Error("synthetic failure");},onError:v=>errors.push(v)});
 await flush();p.destroy();a.deepEqual(errors,["PLAYER_API"]);a.equal(p.read(),null);a.equal(m.timers.size,0);
});
