import {evaluateBeforeRegistration} from "./prc-video-context.js";
// Mounted-session only. No persistence, no lyric body retrieval, no new authorization.
export function createRegistrationEvaluation({trackName,artistName,provider,allowed,rightsApproved,signal,verifiedChannels=[],reviewedVideoEvidence=[]}){
 let pending=null;
 const active=()=>!signal?.aborted&&allowed()===true&&rightsApproved()===true;
 async function search(){
  if(!active())throw Error("forbidden");
  if(!pending)pending=Promise.resolve().then(()=>{if(!active())throw Error("forbidden");return provider.search({trackName,artistName,signal});});
  const items=await pending;
  if(!active())throw Error("forbidden");
  return items;
 }
 async function evaluateCandidates(videos){
  if(!active()||!Array.isArray(videos)||!videos.length||videos.length>10)return null;
  const items=await search();
  const matches=[];
  for(const video of videos){
   const context={videoId:video.id,generation:1,trackName,artistName};
   const result=evaluateBeforeRegistration({context,response:{state:"ok",generation:1,videoId:video.id,video},items,verifiedChannels,reviewedVideoEvidence});
   if(result.candidates.some(c=>c.recordingApproaches?.A===true||c.recordingApproaches?.B===true))matches.push(video.id);
  }
  return active()&&matches.length===1?matches[0]:null;
 }
 return {evaluateCandidates,search};
}
