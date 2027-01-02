"use strict";
const {extractRecordingDeclarations}=require("./prc-recording-declarations.cjs");
const {lifecycle}=require("./prc-video-lifecycle.cjs");
const {selectCandidate,selectCandidates,cleanSongTitle,needsRecordingMetadata,reviewCandidate,classifyCandidates,recordingTopicHint,isRecordingTopicReview}=require("./prc-video-candidate.cjs");
// Dependencies must be trusted server adapters, never browser-provided.
function createService({authorize,repository,search,verify,verifyBatch,reviewKey,clock=Date.now}){
 const validKey=typeof reviewKey==="string"&&/^[0-9a-f]{64}$/i.test(reviewKey)&&new Set(reviewKey.toLowerCase()).size>=8;
 async function proof(actor,songId,videoId,expires){
  if(!validKey)throw Error("invalid_candidate");
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey("raw",enc.encode(reviewKey),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const bytes=await crypto.subtle.sign("HMAC",key,enc.encode(JSON.stringify(["prc-review-v1",actor,songId,videoId,expires])));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
 }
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
 function sanitizeMetadata(v,videoId){
   const sn=v?.snippet;
   if(v?.id!==videoId||v.status?.privacyStatus!=="public"||v.status.embeddable!==true||
      typeof sn?.title!=="string"||!sn.title||sn.title.length>300||typeof sn.channelId!=="string"||!sn.channelId||
      !["none","live","upcoming"].includes(sn.liveBroadcastContent))throw Error("metadata_unavailable");
   return {kind:"metadata",videoId,video:{id:videoId,status:{privacyStatus:"public",embeddable:true},
    snippet:{title:sn.title,channelId:sn.channelId,liveBroadcastContent:sn.liveBroadcastContent,channelTitle:typeof sn.channelTitle==="string"&&sn.channelTitle.length<=300?sn.channelTitle:null},recordingDeclarations:extractRecordingDeclarations(sn.description),contentDetails:{duration:typeof v.contentDetails?.duration==="string"&&v.contentDetails.duration.length<=32&&/^PT(?=\d)(?:\d+H)?(?:\d+M)?(?:\d+S)?$/.test(v.contentDetails.duration)?v.contentDetails.duration:null}}};
 }
 return {
  // Read-only detail for the already registered ID. Reuse existing authorization,
  // retirement and expiry checks; never search or accept an arbitrary video.
  async metadata(actor,songId,videoId){
   await context(actor,songId);
   const row=await existing(songId);
   if(!row||row.video_id!==videoId||typeof videoId!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(videoId))throw Error("invalid_video");
   return sanitizeMetadata(await verify(videoId),videoId);
  },
  async lookup(actor,songId,{includeCandidateMetadata=false,diagnosticDiscovery=false,recordingSearch=false}={}){
   const song=await context(actor,songId);
   const row=await existing(songId);
   if(row)return {kind:"registered",videoId:row.video_id};
   // Separate bounded metadata query only on the explicitly requested isolated diagnostic path.
   if(recordingSearch===true&&!(diagnosticDiscovery===true&&includeCandidateMetadata===true))throw Error("invalid_candidate");
   let items=await (recordingSearch===true?search(cleanSongTitle(song.title),song.artist,{recordingSearch:true}):search(cleanSongTitle(song.title),song.artist));
   let topicHint=null,topicReviewIds=new Set(),topicSearchStatus="not_attempted";
   if(recordingSearch===true){
    topicHint=recordingTopicHint(song.title,song.artist,items,{includeEvidence:true});
    if(topicHint){
     try{
      const observed=items.filter(item=>isRecordingTopicReview(song.title,topicHint,item));
      const scoped=observed.length?observed:await search(cleanSongTitle(song.title),song.artist,{recordingSearch:true,topicChannelId:topicHint.channelId});
      const leads=scoped.filter(item=>isRecordingTopicReview(song.title,topicHint,item));
      topicReviewIds=new Set(leads.map(item=>item.id.videoId));
      // Preserve first-page exact matches; then prioritize new review leads.
      // No candidate from the scoped page is ever promoted to exact.
      const firstExact=new Set(selectCandidates(song.title,song.artist,items));
      const combined=[...items.filter(item=>firstExact.has(item?.id?.videoId)),...leads,...items];
      const dedup=new Map();for(const item of combined){const id=item?.id?.videoId;if(id&&!dedup.has(id))dedup.set(id,item);}
      items=[...dedup.values()].slice(0,10);
      topicSearchStatus=observed.length?"first_page_review":leads.length?"review_only":"no_exact_title";
     }catch{topicSearchStatus="unavailable";}
    }
   }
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
   const candidateIds=selectCandidates(song.title,song.artist,candidates).filter(id=>!topicReviewIds.has(id));
   if(diagnosticDiscovery===true&&includeCandidateMetadata===true){
    // Isolation-only manifest: no review proofs, no mutation, one bounded detail batch.
    const seen=new Set(),searchDiagnostics=[];
    for(const item of candidates.slice(0,10)){
     const videoId=item?.id?.videoId,sn=item?.snippet;
     if(typeof videoId!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(videoId)||seen.has(videoId))continue;
     seen.add(videoId);
     const safe=v=>typeof v==="string"&&v.length<=300&&!/[\x00-\x1f\x7f]/.test(v)?v:null;
     searchDiagnostics.push({videoId,title:safe(sn?.title),channelTitle:safe(sn?.channelTitle),channelId:typeof sn?.channelId==="string"&&/^UC[A-Za-z0-9_-]{22}$/.test(sn.channelId)?sn.channelId:null,
      classification:candidateIds.includes(videoId)?"exact":(topicReviewIds.has(videoId)||reviewCandidate(song.title,song.artist,item))?"review":"excluded"});
    }
    const reviewIds=searchDiagnostics.filter(x=>x.classification==="review").map(x=>x.videoId);
    const ids=[...new Set([...candidateIds,...reviewIds])].slice(0,10);
    const missing=ids.filter(id=>!verified.has(id));
    if(missing.length&&typeof verifyBatch==="function"){
     try{const batch=await verifyBatch(missing);for(const id of missing)if(batch instanceof Map&&batch.has(id))verified.set(id,Promise.resolve(batch.get(id)));}catch{}
    }
    const candidateMetadata=[],reviewMetadata=[];
    for(const id of ids){
     if(!verified.has(id))continue;
     try{const metadata=sanitizeMetadata(await verified.get(id),id).video;if(metadata.snippet.liveBroadcastContent==="none"&&(!topicReviewIds.has(id)||isRecordingTopicReview(song.title,topicHint,{id:{videoId:id},snippet:metadata.snippet})))(candidateIds.includes(id)?candidateMetadata:reviewMetadata).push(metadata);}catch{}
    }
    // Evidence only for detail-revalidated, retained Topic review leads. The
    // discovery witness can be an explicitly rejected version; it proves only
    // where the search was scoped, never the recording or artist identity.
    const topicExplorationEvidence=[];
    const evidence=topicHint?.evidence;
    if(recordingSearch===true&&evidence&&["first_page_review","review_only"].includes(topicSearchStatus)&&
      searchDiagnostics.some(d=>d.classification==="exact"&&d.videoId===evidence.seed.videoId&&d.channelId===evidence.seed.channelId&&d.title===evidence.seed.title&&d.channelTitle===evidence.seed.channelTitle)){
     for(const video of reviewMetadata){
      if(!topicReviewIds.has(video.id))continue;
      const diagnostic=searchDiagnostics.find(d=>d.videoId===video.id&&d.classification==="review");
      if(!diagnostic||diagnostic.channelId!==video.snippet.channelId)continue;
      topicExplorationEvidence.push({source:"bilingual_topic_search",mode:"comparison_only",identityVerified:false,
       song:{id:songId,title:song.title,artist:song.artist},videoId:video.id,channelId:topicHint.channelId,alias:topicHint.alias,
       searchStatus:topicSearchStatus,seed:evidence.seed,witness:evidence.witness});
     }
    }
    return {...(candidateIds.length?{kind:"candidate",videoId:candidateIds[0],candidateIds}:{kind:"not_found"}),candidateMetadata,reviewMetadata,searchDiagnostics,...(recordingSearch===true?{topicSearchStatus,topicExplorationEvidence}:{})};
   }
   if(candidateIds.length){
    const result={kind:"candidate",videoId:candidateIds[0],candidateIds};
    // Reuse only already verified search candidates; no additional API requests.
    if(includeCandidateMetadata===true){
     result.candidateMetadata=[];
     const missing=candidateIds.slice(0,10).filter(id=>!verified.has(id));
     if(missing.length&&typeof verifyBatch==="function"){
      try{
       const batch=await verifyBatch(missing);
       for(const id of missing)if(batch instanceof Map&&batch.has(id))verified.set(id,Promise.resolve(batch.get(id)));
      }catch{} // Preserve normal registration on metadata failure.
     }
     for(const id of candidateIds.slice(0,10)){
      if(!verified.has(id))continue;
      try{const metadata=sanitizeMetadata(await verified.get(id),id).video;if(metadata.snippet.liveBroadcastContent==="none")result.candidateMetadata.push(metadata);}catch{}
     }
    }
    return result;
   }
   const fallback=classifyCandidates(song.title,song.artist,candidates).candidateIds;
   if(!fallback.length||!validKey)return {kind:"not_found"};
   const expires=clock()+10*60*1000;
   const reviewCandidates=await Promise.all(fallback.map(async videoId=>({videoId,expires,proof:await proof(actor,songId,videoId,expires)})));
   return {kind:"review",reviewCandidates};
  },
  async confirm(actor,songId,videoId,review){
   const song=await context(actor,songId);
   const row=await existing(songId);
   if(row)return {kind:"registered",videoId:row.video_id};
   if(typeof videoId!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(videoId))throw new Error("invalid_video");
   const video=await verify(videoId);
   if(!video||video.id!==videoId)throw Error("invalid_candidate");
   const item={id:{videoId},snippet:video.snippet};
   if(selectCandidate(song.title,song.artist,[item])!==videoId){
    if(!reviewCandidate(song.title,song.artist,item)||review?.confirmed!==true||!Number.isSafeInteger(review.expires)||review.expires<clock()||review.expires>clock()+600000||typeof review.proof!=="string")throw Error("invalid_candidate");
    const expected=await proof(actor,songId,videoId,review.expires);
    if(review.proof.length!==expected.length)throw Error("invalid_candidate");
    let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^review.proof.charCodeAt(i);
    if(diff)throw Error("invalid_candidate");
   }
   const winner=await repository.insertFirst({song_id:songId,video_id:videoId,youtube_checked_at:new Date(clock()).toISOString()});
   if(!winner||lifecycle(winner.youtube_checked_at,clock())==="expire")throw new Error("mapping_unavailable");
   return {kind:"registered",videoId:winner.video_id};
  }
 };
}
module.exports={createService};
