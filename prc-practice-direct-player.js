// Owner-approved official IFrame API, attached to the same direct cross-origin
// embed as the standard player. This external script runs in the parent
// origin; load it only after the server's owner gate. No credentials or
// personal data are passed to the player. No autoplay/ad/private API commands.
const ROOT="https://chiuney.github.io",API="https://www.youtube.com/iframe_api";
const VIDEO=/^[A-Za-z0-9_-]{11}$/,RATES=[.25,.5,.75,1,1.25,1.5,1.75,2],STATES=[-1,0,1,2,3,5];
let loading=null;
export function createDirectPracticeFrame(doc,videoId){
 if(!VIDEO.test(videoId)||doc.defaultView.location.origin!==ROOT)throw Error("INVALID_DIRECT_FRAME");
 const f=doc.createElement("iframe");f.title="YouTube公式プレイヤー";
 f.referrerPolicy="strict-origin-when-cross-origin";
 f.setAttribute("sandbox","allow-scripts allow-same-origin");
 f.setAttribute("allow","encrypted-media; picture-in-picture; fullscreen");f.allowFullscreen=true;
 const url=new URL("https://www.youtube.com/embed/"+videoId);
 for(const [k,v] of Object.entries({autoplay:"0",controls:"1",playsinline:"1",enablejsapi:"1",origin:ROOT}))url.searchParams.set(k,v);
 f.src=url.href;return f;
}
function loadApi(doc){
 const win=doc.defaultView;
 if(typeof win.YT?.Player==="function")return Promise.resolve(win.YT);
 if(loading)return loading;
 loading=new Promise((resolve,reject)=>{
  const script=doc.createElement("script");script.src=API;script.referrerPolicy="strict-origin-when-cross-origin";script.async=true;
  const previous=win.onYouTubeIframeAPIReady;
  let ended=false,timer;
  function finish(ok){if(ended)return;ended=true;win.clearTimeout(timer);
   if(win.onYouTubeIframeAPIReady===ready){if(previous===undefined)delete win.onYouTubeIframeAPIReady;else win.onYouTubeIframeAPIReady=previous;}
   script.onerror=null;
   if(ok&&typeof win.YT?.Player==="function")resolve(win.YT);else{script.remove();reject(Error("API_LOAD"));}
  }
  function ready(){finish(true);}
  win.onYouTubeIframeAPIReady=ready;
  script.onerror=()=>finish(false);timer=win.setTimeout(()=>finish(false),15000);
  doc.head.append(script);
 }).catch(e=>{loading=null;throw e;});
 return loading;
}
function observedId(player){
 try{const u=new URL(player.getVideoUrl());if(u.protocol!=="https:"||u.username||u.password||u.port)return null;
  if(["www.youtube.com","youtube.com","m.youtube.com"].includes(u.hostname)&&u.pathname==="/watch")return u.searchParams.get("v");
  if(u.hostname==="youtu.be")return u.pathname.slice(1);
 }catch{}return null;
}
export function createDirectPracticePlayer({frame,videoId,allowed,commandAllowed=()=>false,onReady=()=>{},onSnapshot=()=>{},onStale=()=>{},onError=()=>{},onCommand=()=>{},
 win=frame?.ownerDocument?.defaultView,now=()=>win.performance.now(),apiLoader=loadApi}={}){
 const doc=frame?.ownerDocument;
 function fixedFrame(){try{const u=new URL(frame.src);return u.origin==="https://www.youtube.com"&&u.pathname==="/embed/"+videoId&&u.searchParams.get("enablejsapi")==="1"&&u.searchParams.get("origin")===ROOT&&frame.getAttribute("sandbox")==="allow-scripts allow-same-origin";}catch{return false;}}
 if(!doc||!win||win.location.origin!==ROOT||!VIDEO.test(videoId)||!fixedFrame()||typeof allowed!=="function"||typeof commandAllowed!=="function")throw Error("INVALID_DIRECT_PLAYER");
 let disposed=false,yt=null,ready=false,last=null,receivedAt=0,stale=false,timer=null,poll=null;
 const active=()=>{try{return !disposed&&allowed()===true&&frame.isConnected&&!doc.hidden&&fixedFrame();}catch{return false;}};
 const controllable=()=>{try{return active()&&commandAllowed()===true;}catch{return false;}};
 function destroy(){if(disposed)return;disposed=true;last=null;win.clearTimeout(timer);win.clearInterval(poll);try{yt?.destroy();}catch{}yt=null;}
 function fail(code){if(disposed)return;destroy();onError(code);}
 function invalidate(){if(last&&!stale){stale=true;last=null;onStale();}else last=null;}
 function observe(){
  if(!active()){destroy();return;}
  if(!ready||!yt)return;
  try{
   const id=observedId(yt);if(id!==videoId){invalidate();if(VIDEO.test(id||""))fail("VIDEO_MISMATCH");return;}
   const time=yt.getCurrentTime(),duration=yt.getDuration(),state=yt.getPlayerState(),rate=yt.getPlaybackRate(),a=yt.getAvailablePlaybackRates();
   if(!Number.isFinite(time)||!Number.isFinite(duration)||time<0||duration<=0||time>duration||!STATES.includes(state)||!RATES.includes(rate)||!Array.isArray(a)){invalidate();return;}
   const rates=RATES.filter(r=>a.includes(r));
   last=Object.freeze({videoId,time,duration,state,rate,rates:Object.freeze(rates)});
   receivedAt=now();stale=false;onSnapshot(last);
  }catch{invalidate();}
 }
 function read(){return active()&&last&&now()>=receivedAt&&now()-receivedAt<=500?last:null;}
 function current(){const s=read();if(!s)throw Error("DIRECT_NO_CLOCK");return s;}
 function command(op,value){
  if(!controllable())throw Error("DIRECT_CONTROL_NOT_AUTHORIZED");
  const s=current();if(![1,2,5].includes(s.state))throw Error("DIRECT_PLAYER_NOT_CONTROLLABLE");
  if(op==="seek"&&(!Number.isFinite(value)||value<0||value>s.duration)||op==="rate"&&!s.rates.includes(value))throw Error("DIRECT_INVALID_COMMAND");
  if(observedId(yt)!==videoId||![1,2,5].includes(yt.getPlayerState()))throw Error("DIRECT_PLAYER_CHANGED");
  // Record own seek before sending it, in case the API emits buffering synchronously.
  onCommand(op,value);
  if(op==="seek")yt.seekTo(value,true);else yt.setPlaybackRate(value);
 }
 const player=Object.freeze({
  getVideoUrl:()=>"https://www.youtube.com/watch?v="+current().videoId,
  getCurrentTime:()=>current().time,getDuration:()=>current().duration,getPlayerState:()=>current().state,
  getPlaybackRate:()=>current().rate,getAvailablePlaybackRates:()=>[...current().rates],
  seekTo:(t,allowSeekAhead)=>{if(allowSeekAhead!==true)throw Error("DIRECT_INVALID_SEEK");command("seek",t);},
  setPlaybackRate:r=>command("rate",r)
 });
 // Wait one microtask for the UI to mount; don't load external code if the
 // authorization or route is gone before initialization.
 Promise.resolve().then(()=>{
  if(!active()){destroy();return null;}
  return apiLoader(doc);
 }).then(YT=>{
  if(!YT||!active()){destroy();return;}
  timer=win.setTimeout(()=>fail("PLAYER_TIMEOUT"),15000);
  yt=new YT.Player(frame,{events:{
   onReady:()=>{if(!active()){destroy();return;}if(ready)return;ready=true;win.clearTimeout(timer);onReady();poll=win.setInterval(observe,30);observe();},
   onStateChange:()=>{if(ready)observe();},onPlaybackRateChange:()=>{if(ready)observe();},
   onError:e=>fail("YT_"+String(e.data)),onAutoplayBlocked:()=>{invalidate();}
  }});
 }).catch(()=>fail("PLAYER_API"));
 return Object.freeze({player,read,destroy});
}
