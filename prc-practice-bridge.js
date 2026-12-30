import {diag} from "./prc-diagnostic.js?v=diag3";
// Sandboxed separate-origin bridge. The auth-bearing parent never executes
// the external YouTube API script or grants it access to app-origin storage.
const ROOT="https://chiuney.github.io";
const BRIDGE_ORIGIN="https://chiuney-karaoke-player.github.io";
const BRIDGE=BRIDGE_ORIGIN+"/practice-youtube-bridge-v5.html";
const SANDBOX="allow-scripts allow-same-origin";
const VIDEO=/^[A-Za-z0-9_-]{11}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const STAGES=new Set(["API_LOADING","API_SCRIPT_LOADED","API_READY","PLAYER_CREATED","PLAYER_READY","WAIT_VIDEO_ID","WAIT_DURATION","WAIT_CLOCK","WAIT_RATE","SNAPSHOT_SENT","PLAY_BLOCKED"]);
const RATES=[.25,.5,.75,1,1.25,1.5,1.75,2],STATES=[-1,0,1,2,3,5];
const keys=(d,k)=>d&&typeof d==="object"&&!Array.isArray(d)&&Object.keys(d).sort().join(",")===k;
function sessionId(crypto){
 if(typeof crypto?.randomUUID==="function")return crypto.randomUUID();
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const hex=Array.from(b,v=>v.toString(16).padStart(2,"0")).join("");
 return hex.replace(/^(........)(....)(....)(....)(............)$/,"$1-$2-$3-$4-$5");
}
export function createPracticeBridgeFrame(doc){
 const f=doc.createElement("iframe");
 f.title="YouTube公式プレーヤー";
 f.referrerPolicy="strict-origin-when-cross-origin";
 // Only this distinct, dedicated origin receives allow-same-origin.
 // Never grant top-navigation, popups or forms.
 f.setAttribute("sandbox",SANDBOX);
 f.setAttribute("allow","autoplay; encrypted-media; picture-in-picture; fullscreen");
 f.allowFullscreen=true;
 f.src=BRIDGE;return f;
}

export function createPracticeBridge({frame,videoId,allowed,commandAllowed=()=>false,transportAllowed=()=>false,onReady=()=>{},onSnapshot=()=>{},onStale=()=>{},onError=()=>{},onCommand=()=>{},onStatus=()=>{},onPlaybackBlocked=()=>{},
 win=frame?.ownerDocument?.defaultView,now=()=>win.performance.now()}={}){
 if(!frame||!win||win.location.origin!==ROOT||frame.src!==BRIDGE||frame.getAttribute("sandbox")!==SANDBOX||typeof videoId!=="string"||!VIDEO.test(videoId)||
 typeof allowed!=="function"||typeof commandAllowed!=="function"||typeof transportAllowed!=="function")throw Error("INVALID_BRIDGE");
 const session=sessionId(win.crypto);if(!UUID.test(session))throw Error("INVALID_BRIDGE_SESSION");
 let disposed=false,loaded=false,ready=false,last=null,receivedAt=0,stale=false,timeout=null,poll=null,source=null,stage="FRAME_LOADING";
 const authorized=()=>{try{return !disposed&&allowed()===true;}catch{return false;}};
 const controllable=()=>{try{return authorized()&&commandAllowed()===true;}catch{return false;}};
 function destroy(){
  if(disposed)return;
  disposed=true;last=null;win.clearTimeout(timeout);win.clearInterval(poll);
  frame.removeEventListener("load",load);win.removeEventListener("message",receive);
 }
 function status(next){if(stage===next)return;stage=next;try{onStatus(next);}catch{fail("BRIDGE_CALLBACK");}}
 function fail(reason){if(disposed)return;diag('bridge_error',{code:reason});destroy();onError(reason);}
 function send(op,value){
  if(!authorized()||!loaded||frame.src!==BRIDGE||frame.getAttribute("sandbox")!==SANDBOX||frame.contentWindow!==source||!source)throw Error("BRIDGE_UNAVAILABLE");
  // Bind exact WindowProxy, origin, nonce, sandbox and fixed URL.
  // Send only video ID or numeric command.
  source.postMessage({op,session,value},BRIDGE_ORIGIN);
  diag('bridge_send',{op,value:typeof value==='number'?value:undefined});
 }
 function load(){
  if(!authorized()){destroy();return;}
  if(loaded){fail("BRIDGE_NAVIGATED");return;}
  loaded=true;source=frame.contentWindow;
  try{status("INIT_SENT");send("init4",videoId);}catch{fail("BRIDGE_INIT");}
 }
 function receive(e){
  if(!authorized()){destroy();return;}
  if(!loaded||frame.src!==BRIDGE||frame.getAttribute("sandbox")!==SANDBOX||e.source!==source||e.source!==frame.contentWindow||e.origin!==BRIDGE_ORIGIN)return;
  const d=e.data;if(!d||d.session!==session)return;
  if(d.op==="error"&&keys(d,"code,op,session")&&typeof d.code==="string"&&/^[A-Z0-9_]{1,50}$/.test(d.code)){fail(d.code);return;}
  if(d.op==="status"&&keys(d,"code,op,session")&&STAGES.has(d.code)){if(d.code==="PLAY_BLOCKED"){onPlaybackBlocked();return;}status(d.code);return;}
  if(d.op==="ready"&&keys(d,"op,session")){
   if(!ready){ready=true;status("PLAYER_READY");try{onReady();}catch{fail("BRIDGE_CALLBACK");}}
   return;
  }
  if(!ready||d.op!=="snapshot"||!keys(d,"duration,op,rate,rates,session,state,time,videoId"))return;
  if(d.videoId!==videoId||!Number.isFinite(d.time)||!Number.isFinite(d.duration)||d.duration<=0||d.time<0||d.time>d.duration||!STATES.includes(d.state)||
    !RATES.includes(d.rate)||!Array.isArray(d.rates)||d.rates.length>RATES.length||new Set(d.rates).size!==d.rates.length||d.rates.some(r=>!RATES.includes(r)))return;
  last=Object.freeze({videoId,time:d.time,duration:d.duration,state:d.state,rate:d.rate,rates:Object.freeze([...d.rates])});
  diag('bridge_snapshot',{state:d.state,time:d.time,duration:d.duration,rate:d.rate});
  receivedAt=now();stale=false;win.clearTimeout(timeout);status("SNAPSHOT_READY");
  try{onSnapshot(last);}catch{fail("BRIDGE_CALLBACK");}
 }
 function read(){
  if(!authorized()||!last||now()<receivedAt||now()-receivedAt>500)return null;
  return last;
 }
 function current(){const s=read();if(!s)throw Error("BRIDGE_NO_CLOCK");return s;}
 function command(op,value){
  if(!controllable())throw Error("BRIDGE_CONTROL_NOT_AUTHORIZED");
  const s=current();if(![1,2,5].includes(s.state))throw Error("BRIDGE_PLAYER_NOT_CONTROLLABLE");
  if((op==="play"&&s.state!==2)||(op==="pause"&&s.state!==1))throw Error("BRIDGE_PLAYER_NOT_CONTROLLABLE");
  if(op==="seek"&&(!Number.isFinite(value)||value<0||value>s.duration)||op==="rate"&&!s.rates.includes(value))throw Error("BRIDGE_INVALID_COMMAND");
  send(op,value);onCommand(op,value);
 }
 function canTransport(){
  try{return authorized()&&transportAllowed()===true&&ready&&(read()?[-1,0,1,2,5].includes(read().state):last===null);}catch{return false;}
 }
 function transport(){if(!canTransport())throw Error("BRIDGE_TRANSPORT_UNAVAILABLE");send(read()?.state===1?"transport_pause":"transport_play",null);}
 const player=Object.freeze({
  getVideoUrl:()=>"https://www.youtube.com/watch?v="+current().videoId,
  getCurrentTime:()=>current().time,getDuration:()=>current().duration,getPlayerState:()=>current().state,
  getPlaybackRate:()=>current().rate,getAvailablePlaybackRates:()=>[...current().rates],
  seekTo:(t,allowSeekAhead)=>{if(allowSeekAhead!==true)throw Error("BRIDGE_INVALID_SEEK");command("seek",t);},
  setPlaybackRate:r=>command("rate",r),
  playVideo:()=>command("play",null),pauseVideo:()=>command("pause",null)
 });
 frame.addEventListener("load",load);win.addEventListener("message",receive);
 timeout=win.setTimeout(()=>fail("BRIDGE_TIMEOUT_"+stage),30000);
 poll=win.setInterval(()=>{
  if(!authorized()){destroy();return;}
  if(ready&&last&&now()-receivedAt>=150&&win.document?.hidden!==true){try{send("sample",null);}catch{fail("BRIDGE_SAMPLE");return;}}
  if(last&&!read()){if(!stale){stale=true;status("CLOCK_STALE");try{onStale();}catch{fail("BRIDGE_CALLBACK");}}
    if(now()-receivedAt>10000)fail("BRIDGE_CLOCK_STALE");
   }
 },100);
 return Object.freeze({player,read,destroy,canTransport,transport});
}
