// Approved production release; set false for rollback to the previous player.
const PRODUCTION_SHARED_VIDEO_ENABLED=true;
const ISOLATED_ORIGIN="https://mpewcakridmkfwefcilm.supabase.co";
const PRODUCTION_ORIGIN="https://hwvjkzxjxkxuyhhetbfl.supabase.co";
export function getPracticeVideoEndpoint(projectOrigin){
 if(projectOrigin===ISOLATED_ORIGIN)return ISOLATED_ORIGIN+"/functions/v1/prc-shared-video-test";
 if(PRODUCTION_SHARED_VIDEO_ENABLED&&projectOrigin===PRODUCTION_ORIGIN)return PRODUCTION_ORIGIN+"/functions/v1/prc-shared-video";
 return null;
}
// Allowlisted diagnostic declarations; never grant trust from uploader text.
function recordingDeclarations(value){
 const clean=v=>typeof v==="string"&&v.length<=300&&v.trim()&&!/[\x00-\x1f\x7f<>]/.test(v)?v.trim():null;
 if(value?.source!=="uploader_description"||typeof value.conflict!=="boolean")return null;
 return {source:"uploader_description",artist:clean(value.artist),album:clean(value.album),distributor:clean(value.distributor),publisher:clean(value.publisher),label:clean(value.label),provider:clean(value.provider),version:clean(value.version),conflict:value.conflict};
}
const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{11}$/.test(id);
function sanitizeVideo(video,videoId){
 if(!validId(videoId)||video?.id!==videoId||video.status?.privacyStatus!=="public"||video.status.embeddable!==true)throw Error("invalid_response");
   const sn=video.snippet;
   if(typeof sn?.title!=="string"||sn.title.length>300||!sn.title.trim()||typeof sn.channelId!=="string"||!sn.channelId||!["none","live","upcoming"].includes(sn.liveBroadcastContent))throw Error("invalid_response");
   return {id:videoId,status:{privacyStatus:"public",embeddable:true},snippet:{title:sn.title,channelId:sn.channelId,liveBroadcastContent:sn.liveBroadcastContent,channelTitle:typeof sn.channelTitle==="string"&&sn.channelTitle.length<=300?sn.channelTitle:null},recordingDeclarations:recordingDeclarations(video.recordingDeclarations),contentDetails:{duration:typeof video.contentDetails?.duration==="string"&&video.contentDetails.duration.length<=32&&/^PT(?=\d)(?:\d+H)?(?:\d+M)?(?:\d+S)?$/.test(video.contentDetails.duration)?video.contentDetails.duration:null}};
}
const validChannel=id=>typeof id==="string"&&/^UC[A-Za-z0-9_-]{22}$/.test(id);
const normalizeTopic=v=>String(v??"").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu,"");
const safeTopicText=v=>typeof v==="string"&&v.trim()&&v.length<=300&&!/[\x00-\x1f\x7f]/.test(v);
function topicEvidence(result,searchDiagnostics,reviewMetadata,topicSearchStatus,expectedSong){
 const output=[];
 if(!expectedSong||!["first_page_review","review_only"].includes(topicSearchStatus)||!Array.isArray(result.topicExplorationEvidence)||result.topicExplorationEvidence.length>10)return output;
 if(typeof expectedSong.id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(expectedSong.id)||!safeTopicText(expectedSong.title)||!safeTopicText(expectedSong.artist))return output;
 const artist=expectedSong.artist.normalize("NFKC").trim(),songTitle=normalizeTopic(expectedSong.title.normalize("NFKC").replace(/\s*《\s*本人映像\s*》\s*$/u,""));
 if(!songTitle||!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(artist))return output;
 const duplicate=id=>result.topicExplorationEvidence.filter(e=>e?.videoId===id).length!==1;
 const singleDiagnostic=id=>Array.isArray(result.searchDiagnostics)&&result.searchDiagnostics.filter(d=>d?.videoId===id).length===1;
 const observation=o=>validId(o?.videoId)&&validChannel(o?.channelId)&&safeTopicText(o?.title)&&safeTopicText(o?.channelTitle);
 const copy=o=>({videoId:o.videoId,channelId:o.channelId,title:o.title,channelTitle:o.channelTitle});
 for(const e of result.topicExplorationEvidence){
  if(e?.source!=="bilingual_topic_search"||e.mode!=="comparison_only"||e.identityVerified!==false||e.searchStatus!==topicSearchStatus||
    e.song?.id!==expectedSong.id||e.song.title!==expectedSong.title||e.song.artist!==expectedSong.artist||
    !validId(e.videoId)||duplicate(e.videoId)||!validChannel(e.channelId)||!safeTopicText(e.alias)||
    !observation(e.seed)||!observation(e.witness)||e.witness.channelId!==e.channelId)continue;
  const seed=searchDiagnostics.find(d=>d.videoId===e.seed.videoId&&d.classification==="exact");
  const lead=searchDiagnostics.find(d=>d.videoId===e.videoId&&d.classification==="review");
  const detail=reviewMetadata.find(v=>v.id===e.videoId)?.snippet;
  if(!singleDiagnostic(e.seed.videoId)||!singleDiagnostic(e.videoId)||!seed||seed.channelId!==e.seed.channelId||seed.title!==e.seed.title||seed.channelTitle!==e.seed.channelTitle||
    !lead||lead.channelId!==e.channelId||!detail||detail.channelId!==e.channelId)continue;
  const label=e.seed.channelTitle.normalize("NFKC").trim(),tail=label.slice(artist.length),alias=tail.trim();
  if(normalizeTopic(label.slice(0,artist.length))!==normalizeTopic(artist)||!/^\s+[a-z][a-z0-9 .&'-]{1,79}$/i.test(tail)||
    /\b(?:official|channel|topic|fan|cover)\b/i.test(alias)||normalizeTopic(alias)!==e.alias||e.alias===normalizeTopic(artist)||
    ![e.witness.channelTitle,lead.channelTitle,detail.channelTitle].every(v=>normalizeTopic(v)===e.alias+"topic")||
    ![lead.title,detail.title].every(v=>normalizeTopic(v)===songTitle))continue;
  // If the first-page witness is still in the bounded manifest, require
  // equality; otherwise its snapshot is diagnostic provenance only.
  const witness=searchDiagnostics.find(d=>d.videoId===e.witness.videoId);
  if(witness&&(!singleDiagnostic(e.witness.videoId)||witness.channelId!==e.witness.channelId||witness.title!==e.witness.title||witness.channelTitle!==e.witness.channelTitle))continue;
  if(topicSearchStatus==="first_page_review"&&e.witness.videoId===e.videoId&&e.witness.title!==lead.title)continue;
  output.push({source:e.source,mode:"comparison_only",identityVerified:false,song:{id:expectedSong.id,title:expectedSong.title,artist:expectedSong.artist},
   videoId:e.videoId,channelId:e.channelId,alias:e.alias,searchStatus:topicSearchStatus,seed:copy(e.seed),witness:copy(e.witness)});
 }
 return output;
}
function diagnosticMetadata(result,expectedSong){
 const safe=v=>typeof v==="string"&&v.length<=300&&!/[\x00-\x1f\x7f]/.test(v)?v:null;
 const searchDiagnostics=[],reviewMetadata=[],seen=new Set();
 if(Array.isArray(result.searchDiagnostics)&&result.searchDiagnostics.length<=10)for(const item of result.searchDiagnostics){
  if(!validId(item?.videoId)||seen.has(item.videoId)||!["exact","review","excluded"].includes(item.classification))continue;
  seen.add(item.videoId);searchDiagnostics.push({videoId:item.videoId,title:safe(item.title),channelTitle:safe(item.channelTitle),channelId:validChannel(item.channelId)?item.channelId:null,classification:item.classification});
 }
 const reviewIds=new Set(searchDiagnostics.filter(x=>x.classification==="review").map(x=>x.videoId));
 if(Array.isArray(result.reviewMetadata)&&result.reviewMetadata.length<=10)for(const video of result.reviewMetadata){
  if(!reviewIds.delete(video?.id))continue;
  try{const clean=sanitizeVideo(video,video.id);if(clean.snippet.liveBroadcastContent==="none")reviewMetadata.push(clean);}catch{}
 }
 const topicSearchStatus=["not_attempted","first_page_review","review_only","no_exact_title","unavailable"].includes(result.topicSearchStatus)?result.topicSearchStatus:null;
 return {searchDiagnostics,reviewMetadata,...(topicSearchStatus?{topicSearchStatus,topicExplorationEvidence:topicEvidence(result,searchDiagnostics,reviewMetadata,topicSearchStatus,expectedSong)}:{})};
}
export function getIsolatedCandidateEndpoint(projectOrigin){return projectOrigin===ISOLATED_ORIGIN?ISOLATED_ORIGIN+"/functions/v1/prc-sync-v3-candidates-test":null;}
export function createPracticeVideoClient(client,endpoint,projectOrigin,{diagnosticOnly=false,signal}={}){
 const url=new URL(endpoint);
 if(url.protocol!=="https:"||url.origin!==projectOrigin||new URL(client.supabaseUrl).origin!==projectOrigin||
    url.href!==(diagnosticOnly?getIsolatedCandidateEndpoint(projectOrigin):getPracticeVideoEndpoint(projectOrigin))||url.username||url.password||url.search||url.hash)throw Error("invalid_endpoint");
 async function call(action,recordId,videoId,review,includeCandidateMetadata=false,recordingSearch=false,expectedSong){
  if(recordingSearch===true&&!diagnosticOnly)throw Error("diagnostic_read_only");
  if(diagnosticOnly&&action!=="lookup")throw Error("diagnostic_read_only");
  if(typeof recordId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recordId))throw Error("invalid_record");
  if((action==="confirm"||action==="metadata")&&!validId(videoId))throw Error("invalid_video");
  if(diagnosticOnly)signal?.throwIfAborted();
  const {data,error}=await client.auth.getSession();
  if(diagnosticOnly)signal?.throwIfAborted();
  if(error||!data.session?.access_token)throw Error("unauthorized");
  const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({action,recordId,videoId,review,...(action==="lookup"&&includeCandidateMetadata===true&&projectOrigin===ISOLATED_ORIGIN?{includeCandidateMetadata:true}:{}) ,...(diagnosticOnly&&action==="lookup"&&recordingSearch===true?{recordingSearch:true}:{})}),cache:"no-store",redirect:"error",credentials:"omit",...(diagnosticOnly&&signal?{signal}:{})});
  if(!response.ok)throw Error("video_unavailable");
  const result=await response.json();
  if(diagnosticOnly)signal?.throwIfAborted();
  if(action==="metadata"){
   if(result.kind!=="metadata"||result.videoId!==videoId||result.video?.id!==videoId||result.video.status?.privacyStatus!=="public"||result.video.status.embeddable!==true)throw Error("invalid_response");
   return sanitizeVideo(result.video,videoId);
  }
  if(result.kind==="not_found"&&action==="lookup")return diagnosticOnly?{kind:"not_found",...diagnosticMetadata(result,recordingSearch?expectedSong:undefined)}:result;
  if(action==="lookup"&&result.kind==="review"){
   const items=result.reviewCandidates;if(!Array.isArray(items)||items.length<1||items.length>10||!items.every(x=>validId(x?.videoId)&&Number.isSafeInteger(x.expires)&&typeof x.proof==="string"&&/^[0-9a-f]{64}$/i.test(x.proof))||new Set(items.map(x=>x.videoId)).size!==items.length)throw Error("invalid_response");
   return {kind:"review",reviewCandidates:items.map(({videoId,expires,proof})=>({videoId,expires,proof}))};
  }
  if(!validId(result.videoId))throw Error("invalid_response");
  if(result.kind==="registered")return {kind:result.kind,videoId:result.videoId};
  if(action!=="lookup"||result.kind!=="candidate"||!Array.isArray(result.candidateIds)||result.candidateIds.length<1||result.candidateIds.length>10||
    result.candidateIds[0]!==result.videoId||!result.candidateIds.every(validId)||new Set(result.candidateIds).size!==result.candidateIds.length)throw Error("invalid_response");
  const output={kind:result.kind,videoId:result.videoId,candidateIds:result.candidateIds};
  if(includeCandidateMetadata===true&&projectOrigin===ISOLATED_ORIGIN){
   output.candidateMetadata=[];
   const seen=new Set();
   if(Array.isArray(result.candidateMetadata)&&result.candidateMetadata.length<=10)for(const video of result.candidateMetadata){
    if(!output.candidateIds.includes(video?.id)||seen.has(video.id))continue;
    try{const clean=sanitizeVideo(video,video.id);if(clean.snippet.liveBroadcastContent==="none"){output.candidateMetadata.push(clean);seen.add(video.id);}}catch{}
   }
  }
  if(diagnosticOnly)Object.assign(output,diagnosticMetadata(result,recordingSearch?expectedSong:undefined));
  return output;
 }
 // One in-flight/completed result per registered video and record, for this
 // mounted practice only. The new request is NEVER sent to the production endpoint.
 const details=new Map();
 function metadata(recordId,videoId){
  if(projectOrigin!==ISOLATED_ORIGIN)return Promise.resolve(null);
  if(!validId(videoId))return Promise.resolve(null);
  const key=recordId+":"+videoId;
  if(!details.has(key))details.set(key,call("metadata",recordId,videoId).catch(()=>({id:videoId,metadataFailed:true})));
  return details.get(key);
 }
 if(diagnosticOnly)return Object.freeze({lookup:(id,options)=>call("lookup",id,undefined,undefined,true,options?.recordingSearch===true,options?.expectedSong)});
 return {metadata,lookup:(id,options)=>call("lookup",id,undefined,undefined,options?.includeCandidateMetadata===true),confirm:(id,video,review)=>call("confirm",id,video,review)};
}
