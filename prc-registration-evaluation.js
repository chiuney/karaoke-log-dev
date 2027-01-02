import {evaluateBeforeRegistration,evaluateIsolatedSyncCandidates} from "./prc-video-context.js?v=prc-unified-v5";
// Mounted-session only. No persistence, no lyric body retrieval, no new authorization.
export function createRegistrationEvaluation({trackName,artistName,provider,allowed,rightsApproved,signal,verifiedChannels=[],reviewedVideoEvidence=[],releaseHints=[],isolatedTrialAllowed=()=>false}){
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
   const result=evaluateBeforeRegistration({context,response:{state:"ok",generation:1,videoId:video.id,video},items,verifiedChannels,reviewedVideoEvidence,releaseHints});
   if(result.candidates.some(c=>c.recordingApproaches?.A===true||c.recordingApproaches?.B===true))matches.push(video.id);
  }
  return active()&&matches.length===1?matches[0]:null;
 }
 // Separate diagnostic path; never returns a product selection or calls confirm.
 async function evaluateIsolatedCandidates(videos,{quotaAvailable=false,newRegistration=false,playerDurations={},usableSyncedIdsByVideo={},expectedKind,topicExplorationEvidence=[],songId,reviewedSongAliases=[]}={}){
  const permitted=()=>active()&&isolatedTrialAllowed()===true&&quotaAvailable===true&&newRegistration===true;
  if(!permitted()||!Array.isArray(videos)||!videos.length||videos.length>10)return [];
  const items=await search();
  if(!permitted())return [];
  const results=videos.map(video=>evaluateIsolatedSyncCandidates({
   context:{videoId:video.id,generation:1,trackName,artistName,duration:playerDurations[video.id]},
   response:{state:"ok",generation:1,videoId:video.id,video},items,verifiedChannels,reviewedVideoEvidence,releaseHints,
   isolated:true,authorized:true,rightsApproved:true,quotaAvailable,newRegistration,expectedKind,topicExplorationEvidence,songId,reviewedSongAliases,
   playerDurationVerified:Object.hasOwn(playerDurations,video.id),usableSyncedIds:usableSyncedIdsByVideo[video.id]??[]
  }));
  // TEST-02: this active diagnostic route is practical comparison only.
  // Even a single lead with verified player/rows cannot reopen formal measurement.
  for(const result of results)for(const candidate of result.candidates){candidate.mode="comparison_only";candidate.canMeasure=false;}
  return results;
 }
 return {evaluateCandidates,evaluateIsolatedCandidates,search};
}


