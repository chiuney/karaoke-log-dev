import {diag} from "./prc-diagnostic.js?v=diag3";
import {parseSyncedLyrics,lyricReference} from "./prc-practice-core.js";
const BASE="https://lrclib.net";
const CLIENT="KaraokeLog practice-candidate/0.1 (https://github.com/chiuney/karaoke-log-dev)";
const MAX_BODY=2_000_000,MAX_TEXT=250_000;
const bounded=(v,max=300)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const validDuration=v=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=3600;
function safeMeta(d){
 if(!d||!Number.isSafeInteger(d.id)||d.id<1||!bounded(d.trackName)||!d.trackName.trim()||!bounded(d.artistName)||!d.artistName.trim()||
   !bounded(d.albumName)||!validDuration(d.duration)||typeof d.instrumental!=="boolean")throw Error("INVALID_LYRIC_METADATA");
 return {id:d.id,trackName:d.trackName,artistName:d.artistName,albumName:d.albumName,duration:d.duration,instrumental:d.instrumental};
}
function retryDelay(value,wallNow){
 if(typeof value!=="string"||!value.trim())return null;
 if(/^\d+$/.test(value.trim())){const n=Number(value);return Number.isSafeInteger(n)&&Number.isSafeInteger(n*1000)?n*1000:null;}
 const date=Date.parse(value);return Number.isFinite(date)?Math.max(0,date-wallNow):null;
}
function checkedText(value){
 if(value===null)return null;
 if(typeof value!=="string"||value.length>MAX_TEXT)throw Error("INVALID_LYRIC_TEXT");
 return value;
}

// Read only. Caller must authorize access before any LRCLIB request; application access is not a copyright license.
// Never infer lyric-display rights from an API result or a successful search.
// No DB credentials, persistent cache, record/user IDs or logging.
export function createLyricsClient({
 fetchImpl=globalThis.fetch?.bind(globalThis),rightsApproved=()=>false,
 now=()=>performance.now(),wallNow=()=>Date.now()
}={}){
 if(typeof fetchImpl!=="function"||typeof rightsApproved!=="function")throw Error("INVALID_LYRIC_CLIENT");
 let busy=false,blockedUntil=0;
 async function read(path,signal){
  if(rightsApproved()!==true)throw Error("LYRIC_RIGHTS_NOT_APPROVED");
  signal?.throwIfAborted();
  if(busy)throw Error("LYRIC_REQUEST_BUSY");
  if(now()<blockedUntil)throw Error("LYRIC_RETRY_LATER");
  busy=true;
  const target=path.startsWith('/api/v2/search?')?'lyrics_search':'lyrics_get';
  diag('lyrics_request',{target});
  try{
   const response=await fetchImpl(BASE+path,{
    method:"GET",headers:{"Lrclib-Client":CLIENT,Accept:"application/json"},
    credentials:"omit",mode:"cors",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal
   });
   diag('lyrics_response',{target,status:response.status});
   if(response.status===429||response.status===503){
    const delay=retryDelay(response.headers.get("Retry-After"),wallNow());
    // If CORS/edge conceals the header, fail closed for this client instance.
    blockedUntil=delay===null?Infinity:now()+delay;
    throw Error(response.status===429?"LYRIC_RATE_LIMIT":"LYRIC_UNAVAILABLE");
   }
   if(response.status===404)throw Error("LYRIC_NOT_FOUND");
   if(!response.ok)throw Error("LYRIC_HTTP_ERROR");
   if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get("Content-Type")||""))throw Error("LYRIC_INVALID_CONTENT_TYPE");
   const text=await response.text();
   if(rightsApproved()!==true)throw Error("LYRIC_RIGHTS_NOT_APPROVED");
   signal?.throwIfAborted();
   if(text.length>MAX_BODY)throw Error("LYRIC_RESPONSE_TOO_LARGE");
   return JSON.parse(text);
  }catch(e){diag('lyrics_error',{target,code:e?.message||e?.name});throw e;}finally{busy=false;}
 }
 return Object.freeze({
  // Beta metadata-only endpoint: no falling back to bulk lyric downloads.
  async search({trackName,artistName,signal}={}){
   if(!bounded(trackName)||!trackName.trim()||!bounded(artistName)||!artistName.trim())throw Error("INVALID_LYRIC_QUERY");
   // Query once using bounded canonical width/whitespace; do not strip
   // punctuation, transliterate, broaden the search or retry.
   const canonical=v=>v.normalize('NFKC').trim().replace(/\s+/gu,' ');
   const track=canonical(trackName),artist=canonical(artistName);
   if(!bounded(track)||!track||!bounded(artist)||!artist)throw Error("INVALID_LYRIC_QUERY");
   const params=new URLSearchParams({track_name:track,artist_name:artist});
   const data=await read("/api/v2/search?"+params,signal);
   if(!Array.isArray(data)||data.length>20)throw Error("INVALID_LYRIC_SEARCH");
   return Object.freeze(data.map(d=>{
    const meta=safeMeta(d);
    if(typeof d.hasPlainLyrics!=="boolean"||typeof d.hasSyncedLyrics!=="boolean")throw Error("INVALID_LYRIC_SEARCH");
    return Object.freeze({...meta,hasPlainLyrics:d.hasPlainLyrics,hasSyncedLyrics:d.hasSyncedLyrics});
   }));
  },
  // Request only the selected ID. The caller must check song/video identity
  // and alignment before mounting synchronized display; ID alone is not proof.
  async getById(id,{signal}={}){
   const ref=lyricReference(id);if(ref===null)throw Error("INVALID_LYRIC_ID");
   const data=await read("/api/get/"+ref,signal);
   const meta=safeMeta(data);if(meta.id!==ref)throw Error("LYRIC_ID_MISMATCH");
   const synced=checkedText(data.syncedLyrics),plain=checkedText(data.plainLyrics);
   let rows=null,syncIssue=null;
   if(synced&&!meta.instrumental){
    try{rows=parseSyncedLyrics(synced);}catch(e){syncIssue=e.message;}
   }
   // Only display data/metadata; raw Lyricsfile YAML is deliberately ignored.
   return Object.freeze({...meta,rows,plain:meta.instrumental?null:plain,syncIssue});
  }
 });
}

