// TEST-03 isolated practical-comparison preparation. No network, persistence,
// automatic selection, measurement, or product UI. The caller supplies a live,
// authorized evaluator result and a locally supplied, reviewed lyric source.
import {parseSyncedLyrics} from './prc-practice-core.js';
const videoIdOk=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{11}$/.test(s);
const idOk=n=>Number.isSafeInteger(n)&&n>0;
const durationOk=n=>Number.isFinite(n)&&n>0&&n<=3600;
const comparison=x=>x?.selectedId===null&&x.productSelectionAllowed===false;
const candidateOnly=x=>x?.mode==='comparison_only'&&x.canMeasure===false;
const unique=(rows,match)=>{
 if(!Array.isArray(rows))return null;
 const found=rows.filter(match);return found.length===1?found[0]:null;
};
const fail=()=>{throw Error('PRACTICAL_COMPARISON_UNAVAILABLE');};
export function createReviewedLocalMaterialGate({getAuthorizedEvaluation,allowed=()=>false,rightsApproved=()=>false,sourceReviewed=()=>false}={}){
 // No data is held by this adapter after the call. A consuming isolated
 // session must discard returned material on authorization loss or song change.
 const active=()=>allowed()===true&&rightsApproved()===true&&sourceReviewed()===true;
 return Object.freeze({prepare({videoId,lyricId,raw,playerDuration}={}){
  if(!active()||typeof getAuthorizedEvaluation!=='function'||!videoIdOk(videoId)||!idOk(lyricId)||!durationOk(playerDuration)||typeof raw!=='string'||raw.length>500000)fail();
  const result=getAuthorizedEvaluation();
  if(!comparison(result)||result.state!=='advisory'||result.practicalSyncStatus!=='unconfirmed')fail();
  const row=unique(result.results,r=>r?.videoId===videoId);
  if(!row||!comparison(row.evaluation)||row.evaluation.state!=='advisory')fail();
  const candidate=unique(row.evaluation.candidates,c=>c?.id===lyricId&&c.videoId===videoId);
  const meta=unique(result.lyricsMetadata,m=>m?.id===lyricId);
  if(!candidateOnly(candidate)||!meta||meta.instrumental!==false||meta.hasSyncedLyrics!==true||
    !durationOk(candidate.apiDuration)||!durationOk(candidate.lyricDuration)||candidate.lyricDuration!==meta.duration||
    Math.abs(candidate.apiDuration-playerDuration)>2||Math.abs(meta.duration-playerDuration)>2)fail();
  let source,rows;
  try{
   source=JSON.parse(raw);
   if(!source||source.id!==lyricId||source.instrumental!==false||source.trackName!==meta.trackName||
     source.artistName!==meta.artistName||source.albumName!==meta.albumName||source.duration!==meta.duration||
     typeof source.syncedLyrics!=='string')fail();
   rows=parseSyncedLyrics(source.syncedLyrics);
  }catch{fail();}
  if(!rows?.length||!rows.some(r=>r.lines.some(t=>t.trim()))||
    rows.some(r=>r.timeMs>=Math.min(playerDuration,meta.duration)*1000)||!active()||getAuthorizedEvaluation()!==result)fail();
  return Object.freeze({id:lyricId,videoId,mode:'comparison_only',canMeasure:false,selectedId:null,productSelectionAllowed:false,
   sourceVerified:true,rowsVerified:true,reuseAuthorized:true,recordingIdentityVerified:false,practicalSyncStatus:'unconfirmed',
   sourceDuration:meta.duration,playerDuration,rowCount:rows.length,lrc:source.syncedLyrics});
 }});
}
