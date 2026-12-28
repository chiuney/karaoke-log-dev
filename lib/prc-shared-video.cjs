"use strict";
const {lifecycle}=require("./prc-video-lifecycle.cjs");
const {selectCandidate,selectCandidates,cleanSongTitle,needsRecordingMetadata}=require("./prc-video-candidate.cjs");
// Dependencies must be trusted server adapters, never browser-provided.
function createService({authorize,repository,search,verify,clock=Date.now}){
 async function context(actor,songId){
  if(!await authorize(actor))throw new Error("forbidden");
  if(typeof songId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(songId))throw new Error("invalid_song");
  const song=await repository.getSong(songId);
  if(!song)throw new Error("song_not_found");
  return song;
 }
 async function existing(songId){
  if(await repository.isRetired(songId))throw new Error("mapping_retired");
  const row=await repository.getMapping(songId);
  if(row&&lifecycle(row.youtube_checked_at,clock())==="expire")throw new Error("mapping_expired");
  return row;
 }
 return {
  async lookup(actor,songId){
   const song=await context(actor,songId);
   const row=await existing(songId);
   if(row)return {kind:"registered",videoId:row.video_id};
   const items=await search(cleanSongTitle(song.title),song.artist);
   // Search snippets may truncate album metadata; verify only exact, known
   // localized recording candidates with videos.list. Never relax version matching.
   const verified=new Map();
   const candidates=await Promise.all(items.map(async item=>{
    if(!needsRecordingMetadata(song.title,song.artist,item))return item;
    const id=item.id.videoId;
    if(!verified.has(id))verified.set(id,Promise.resolve().then(()=>verify(id)));
    const video=await verified.get(id);
    return video?.id===id?{id:{videoId:id},snippet:video.snippet}:null;
   }));
   const candidateIds=selectCandidates(song.title,song.artist,candidates);
   return candidateIds.length?{kind:"candidate",videoId:candidateIds[0],candidateIds}:{kind:"not_found"};
  },
  async confirm(actor,songId,videoId){
   const song=await context(actor,songId);
   const row=await existing(songId);
   if(row)return {kind:"registered",videoId:row.video_id};
   if(typeof videoId!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(videoId))throw new Error("invalid_video");
   const video=await verify(videoId);
   if(!video||video.id!==videoId||selectCandidate(song.title,song.artist,[{id:{videoId},snippet:video.snippet}])!==videoId)throw new Error("invalid_candidate");
   const winner=await repository.insertFirst({song_id:songId,video_id:videoId,youtube_checked_at:new Date(clock()).toISOString()});
   if(!winner||lifecycle(winner.youtube_checked_at,clock())==="expire")throw new Error("mapping_unavailable");
   return {kind:"registered",videoId:winner.video_id};
  }
 };
}
module.exports={createService};
