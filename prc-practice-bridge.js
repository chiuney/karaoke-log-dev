// Sandboxed same-site bridge, with its own opaque origin. The auth-bearing
// parent never executes the external YouTube API script.
const ROOT="https://chiuney.github.io";
const BRIDGE=ROOT+"/karaoke-log-dev/practice-youtube-bridge.html?v=prc-v2-candidate";
const VIDEO=/^[A-Za-z0-9_-]{11}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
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
 // Never grant allow-same-origin, top-navigation, popups, forms or storage.
 f.setAttribute("sandbox","allow-scripts");
 f.setAttribute("allow","encrypted-media; picture-in-picture; fullscreen");
 f.allowFullscreen=true;
 f.src=BRIDGE;return f;
}

export function createPracticeBridge({frame,videoId,allowed,commandAllowed=()=>false,onReady=()=>{},onSnapshot=()=>{},onStale=()=>{},onError=()=>{},onCommand=()=>{},
 win=frame?.ownerDocument?.defaultView,now=()=>win.performance.now()}={}){
 if(!frame||!win||win.location.origin!==ROOT||frame.src!==BRIDGE||frame.getAttribute("sandbox")!=="allow-scripts"||typeof videoId!=="string"||!VIDEO.test(videoId)||
 typeof allowed!=="function"||typeof commandAllowed!=="function")throw Error("INVALID_BRIDGE");
 const session=sessionId(win.crypto);if(!UUID.test(session))throw Error("INVALID_BRIDGE_SESSION");
 let disposed=false,loaded=false,ready=false,last=null,receivedAt=0,stale=false,timeout=null,poll=null,source=null;
 const authorized=()=>{try{return !disposed&&allowed()===true;}catch{return false;}};
 const controllable=()=>{try{return authorized()&&commandAllowed()===true;}catch{return false;}};
 function destroy(){
  if(disposed)return;
  disposed=true;last=null;win.clearTimeout(timeout);win.clearInterval(poll);
  frame.removeEventListener("load",load);win.removeEventListener("message",receive);
 }
 function fail(reason){if(disposed)return;destroy();onError(reason);}
 function send(op,value){
  if(!authorized()||!loaded||frame.src!==BRIDGE||frame.getAttribute("sandbox")!=="allow-scripts"||frame.contentWindow!==source||!source)throw Error("BRIDGE_UNAVAILABLE");
  // Opaque origin cannot be a targetOrigin. Bind exact WindowProxy, nonce,
  // fixed sandbox and fixed URL; send only video ID or numeric command.
  source.postMessage({op,session,value},"*");
 }
 function load(){
  if(!authorized()){destroy();return;}
  if(loaded){fail("BRIDGE_NAVIGATED");return;}
  loaded=true;source=frame.contentWindow;
  try{send("init2",videoId);}catch{fail("BRIDGE_INIT");}
 }
 function receive(e){
  if(!authorized()){destroy();return;}
  if(!loaded||frame.src!==BRIDGE||frame.getAttribute("sandbox")!=="allow-scripts"||e.source!==source||e.source!==frame.contentWindow||e.origin!=="null")return;
  const d=e.data;if(!d||d.session!==session)return;
  if(d.op==="error"&&keys(d,"code,op,session")&&typeof d.code==="string"&&/^[A-Z0-9_]{1,50}$/.test(d.code)){fail(d.code);return;}
  if(d.op==="ready"&&keys(d,"op,session")){
   if(!ready){ready=true;try{onReady();}catch{fail("BRIDGE_CALLBACK");}}
   return;
  }
  if(!ready||d.op!=="snapshot"||!keys(d,"duration,op,rate,rates,session,state,time,videoId"))return;
  if(d.videoId!==videoId||!Number.isFinite(d.time)||!Number.isFinite(d.duration)||d.duration<=0||d.time<0||d.time>d.duration||!STATES.includes(d.state)||
    !RATES.includes(d.rate)||!Array.isArray(d.rates)||d.rates.length>RATES.length||new Set(d.rates).size!==d.rates.length||d.rates.some(r=>!RATES.includes(r)))return;
  last=Object.freeze({videoId,time:d.time,duration:d.duration,state:d.state,rate:d.rate,rates:Object.freeze([...d.rates])});
  receivedAt=now();stale=false;win.clearTimeout(timeout);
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
  if(op==="seek"&&(!Number.isFinite(value)||value<0||value>s.duration)||op==="rate"&&!s.rates.includes(value))throw Error("BRIDGE_INVALID_COMMAND");
  send(op,value);onCommand(op,value);
 }
 const player=Object.freeze({
  getVideoUrl:()=>"https://www.youtube.com/watch?v="+current().videoId,
  getCurrentTime:()=>current().time,getDuration:()=>current().duration,getPlayerState:()=>current().state,
  getPlaybackRate:()=>current().rate,getAvailablePlaybackRates:()=>[...current().rates],
  seekTo:(t,allowSeekAhead)=>{if(allowSeekAhead!==true)throw Error("BRIDGE_INVALID_SEEK");command("seek",t);},
  setPlaybackRate:r=>command("rate",r)
 });
 frame.addEventListener("load",load);win.addEventListener("message",receive);
 timeout=win.setTimeout(()=>fail("BRIDGE_TIMEOUT"),30000);
 poll=win.setInterval(()=>{
  if(!authorized()){destroy();return;}
  if(last&&!read()&&!stale){stale=true;try{onStale();}catch{fail("BRIDGE_CALLBACK");}}
 },250);
 return Object.freeze({player,read,destroy});
}
