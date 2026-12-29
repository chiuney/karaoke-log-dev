// Fixed isolated/production origins. Production also requires the server-confirmed
// owner-only rollout flag. Both RPCs independently enforce server authorization.
const ISOLATED="https://mpewcakridmkfwefcilm.supabase.co",PRODUCTION="https://hwvjkzxjxkxuyhhetbfl.supabase.co";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,VIDEO=/^[A-Za-z0-9_-]{11}$/;
const RATES=[.25,.5,.75,1,1.25,1.5,1.75,2],LEADS=[0,1,2],MAX_INT=2147483647,MAX_SECTIONS=100;
const validId=x=>typeof x==="string"&&UUID.test(x);
const int=x=>Number.isInteger(x)&&x>=0&&x<=MAX_INT;
const keys=(v,k)=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===k;
function checkedSettings(v){
 if(!keys(v,"leadSeconds,lyricId,rate")||!RATES.includes(v.rate)||!LEADS.includes(v.leadSeconds)||
   v.lyricId!==null&&(!Number.isSafeInteger(v.lyricId)||v.lyricId<1))throw Error("PRC_INVALID_SETTINGS");
 return Object.freeze({rate:v.rate,leadSeconds:v.leadSeconds,lyricId:v.lyricId});
}
function checkedSection(v,withId){
 if(!keys(v,withId?"endMs,id,startMs":"endMs,startMs")||withId&&!validId(v.id)||!int(v.startMs)||!int(v.endMs)||v.startMs>=v.endMs)throw Error("PRC_INVALID_SECTION");
 return Object.freeze({...v});
}
export function practiceSectionMs({start,end,duration}={}){
 if(![start,end,duration].every(Number.isFinite)||start<0||end>duration||end<=start)throw Error("PRC_INVALID_SECTION");
 // Round inward: saved range cannot exceed observed video duration.
 return checkedSection({startMs:Math.ceil(start*1000),endMs:Math.floor(end*1000)},false);
}
function checkedState(v,videoId){
 if(!keys(v,"revision,sections,settings,settingsSaved,videoId")||v.videoId!==videoId||!int(v.revision)||typeof v.settingsSaved!=="boolean"||!Array.isArray(v.sections)||v.sections.length>MAX_SECTIONS)throw Error("PRC_INVALID_RESPONSE");
 const sections=v.sections.map(s=>checkedSection(s,true));
 if(new Set(sections.map(s=>s.id.toLowerCase())).size!==sections.length||v.revision===0&&(sections.length||v.settingsSaved))throw Error("PRC_INVALID_RESPONSE");
 const settings=checkedSettings(v.settings);
 if(!v.settingsSaved&&(settings.rate!==1||settings.leadSeconds!==0||settings.lyricId!==null))throw Error("PRC_INVALID_RESPONSE");
 return Object.freeze({videoId,revision:v.revision,settingsSaved:v.settingsSaved,settings,sections:Object.freeze(sections)});
}
export function createPracticeStorage({client,projectOrigin,recordId,videoId,allowed,signal,ownerV2=false}={}){
 if(!(projectOrigin===ISOLATED||projectOrigin===PRODUCTION&&ownerV2===true)||!client||typeof client.rpc!=="function"||typeof client.supabaseUrl!=="string"||
    new URL(client.supabaseUrl).origin!==projectOrigin||!validId(recordId)||typeof videoId!=="string"||!VIDEO.test(videoId)||
    typeof allowed!=="function"||!signal)throw Error("PRC_INVALID_STORAGE");
 let state=null,busy=false,disposed=false;
 const active=()=>{try{return !disposed&&!signal.aborted&&allowed()===true;}catch{return false;}};
 async function invoke(action,payload,revision){
  if(!active())throw Error("PRC_STORAGE_FORBIDDEN");
  if(busy)throw Error("PRC_STORAGE_BUSY");
  busy=true;
  try{
   // Supabase session is managed by the existing authenticated SDK.
   // No caller-provided user_id/song_id or new credential handling.
   let request=client.rpc("prc_practice_state",{p_record_id:recordId,p_video_id:videoId,p_action:action,p_expected_revision:revision,p_payload:payload});
   if(typeof request?.abortSignal==="function")request=request.abortSignal(signal);
   const {data,error}=await request;
   if(!active())throw Error("PRC_STORAGE_FORBIDDEN");
   if(error){if(error.code==="40001")throw Error("PRC_CONFLICT");throw Error("PRC_STORAGE_UNAVAILABLE");}
   const result=checkedState(data,videoId);
   if(action!=="load"&&result.revision!==revision+1)throw Error("PRC_INVALID_RESPONSE");
   state=result;return result;
  }catch(e){
   // A lost response may have committed. Discard the local revision; require
   // a fresh load before any new mutation. Never blindly retry.
   state=null;throw e;
  }finally{busy=false;}
 }
 function mutate(action,payload){if(!state)throw Error("PRC_RELOAD_REQUIRED");return invoke(action,payload,state.revision);}
 return Object.freeze({
  load:()=>invoke("load",{},null),
  saveSettings:v=>mutate("save_settings",checkedSettings(v)),
  createSection:v=>mutate("create_section",checkedSection(v,false)),
  updateSection:v=>mutate("update_section",checkedSection(v,true)),
  deleteSection:id=>{if(!validId(id))throw Error("PRC_INVALID_SECTION");return mutate("delete_section",{id});},
  getState:()=>active()?state:null,
  destroy(){disposed=true;state=null;}
 });
}
