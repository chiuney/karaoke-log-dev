import {availablePracticeRates,createRepeatController} from "./prc-practice-core.js?v=prc-resumefix1";

const videoIdPattern=/^[A-Za-z0-9_-]{11}$/;
function actualVideoId(player){
 try{
  const url=new URL(player.getVideoUrl());
  if(url.protocol!=="https:"||url.username||url.password||url.port)return null;
  if(["www.youtube.com","youtube.com","m.youtube.com"].includes(url.hostname)&&url.pathname==="/watch"){
   const id=url.searchParams.get("v");return videoIdPattern.test(id||"")?id:null;
  }
  if(url.hostname==="youtu.be"){const id=url.pathname.slice(1);return videoIdPattern.test(id)?id:null;}
 }catch{}
 return null;
}

// Requires a ready official YT.Player supplied by an isolated caller.
// No script loading, postMessage protocol, autoplay, volume or ad controls.
// No background playback. Caller must stop and destroy on navigation/logout.
export function createYoutubePracticeSession({player,videoId,allowed,visible,contentControlAllowed=()=>false,now=()=>performance.now(),sampledBridge=false}={}){
 if(!player||typeof videoId!=="string"||!videoIdPattern.test(videoId)||typeof allowed!=="function"||typeof visible!=="function"||typeof contentControlAllowed!=="function")throw Error("INVALID_PLAYER");
 const control=createRepeatController(sampledBridge?{maxGapMs:500,sampledCrossing:true}:{});
 let disposed=false,failed=false;
 const active=()=>{try{return !disposed&&!failed&&allowed()===true&&visible()===true;}catch{return false;}};
 const canControl=()=>{try{return active()&&contentControlAllowed()===true;}catch{return false;}};
 function snapshot(){
  if(!active())return null;
  try{
   const id=actualVideoId(player);
   if(id!==videoId)return null;
   return {videoId:id,time:player.getCurrentTime(),duration:player.getDuration(),state:player.getPlayerState(),rate:player.getPlaybackRate(),allowed:true};
  }catch{return null;}
 }
 function tick(){
  const s=snapshot();
  const action=control.observe(s&&sampledBridge&&!canControl()?{...s,suspend:true}:s,now());
  if(action.type==="seek"){
   // Recheck lifecycle and current video before every automatic command.
   if(!canControl()||actualVideoId(player)!==videoId){control.disable();return {snapshot:null,action:{type:"disabled",reason:"auto-seek-not-authorized"}};}
   try{player.seekTo(action.time,true);}catch{failed=true;control.disable();return {snapshot:null,action:{type:"disabled",reason:"player-error"}};}
  }
  return {snapshot:s,action};
 }
 function configure({start,end,lead=0}={}){
  const s=snapshot();if(!s)throw Error("PLAYER_UNAVAILABLE");
  return control.configure({videoId,start,end,lead,duration:s.duration});
 }
 function toggle(on){
  if(!on)return control.disable();
  if(!snapshot())throw Error("PLAYER_UNAVAILABLE");
  if(!canControl())throw Error("CONTENT_CONTROL_NOT_AUTHORIZED");
  return control.enable();
 }
 function seek(seconds){
  const s=snapshot();
  if(!s||!Number.isFinite(seconds)||seconds<0||seconds>s.duration)throw Error("INVALID_SEEK");
  if(!canControl())throw Error("CONTENT_CONTROL_NOT_AUTHORIZED");
  const action=control.manualSeek(seconds);
  try{player.seekTo(seconds,true);}catch(e){failed=true;control.disable();throw e;}return action;
 }
 // Only a direct UI gesture calls this method; automatic loop logic never plays or pauses.
 function togglePlayback(){
  const s=snapshot();
  if(!s||![1,2].includes(s.state))throw Error("PLAYER_UNAVAILABLE");
  if(!canControl())throw Error("CONTENT_CONTROL_NOT_AUTHORIZED");
  const op=s.state===1?"pauseVideo":"playVideo";
  if(typeof player[op]!=="function")throw Error("PLAYER_UNAVAILABLE");
  player[op]();
 }
 function noteResume(){
  if(!sampledBridge)return false;
  return control.prepareResume(snapshot(),now());
 }
 function rates(){
  return snapshot()?availablePracticeRates(player.getAvailablePlaybackRates()):[];
 }
 function setRate(rate){
  if(!rates().includes(rate))throw Error("INVALID_PLAYBACK_RATE");
  if(!canControl())throw Error("CONTENT_CONTROL_NOT_AUTHORIZED");
  try{player.setPlaybackRate(rate);}catch(e){failed=true;control.disable();throw e;}
  // Do not claim rate was accepted; read the actual rate on subsequent ticks.
 }
 return Object.freeze({configure,toggle,tick,seek,rates,setRate,togglePlayback,noteResume,
  getState:control.getState,
  onPlayerError(){failed=true;control.disable();},
  destroy(){disposed=true;control.disable();}
 });
}
