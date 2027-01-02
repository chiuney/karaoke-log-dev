// Isolated test helpers. Dependency-injected existing provider, no new API or
// audio handling; exported material never includes lyric body or user credentials.
const MAX_CANDIDATES=8, MAX_ROWS=500, MAX_LINE_CHARS=1000;
const validTime=(x,max)=>Number.isFinite(x)&&x>=0&&x<=max;
const norm=s=>typeof s==='string'?s.normalize('NFC').trim():'';
const metaNorm=s=>norm(s).normalize('NFKC').toLowerCase().replace(/\s+/gu,' ');
const hex=/^[a-f0-9]{64}$/;
async function digest(s,cryptoImpl){
 const a=await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
}
function makeMeta(record,id,trackName,artistName){
 if(record?.id!==id||typeof record.instrumental!=='boolean'||!Number.isFinite(record.duration)||record.duration<=0||record.duration>3600||
    metaNorm(record.trackName)!==metaNorm(trackName)||metaNorm(record.artistName)!==metaNorm(artistName)||
    typeof record.albumName!=='string'||record.albumName.length>300)throw Error('CANDIDATE_METADATA_MISMATCH');
 return {id,trackName:record.trackName,artistName:record.artistName,albumName:record.albumName,duration:record.duration,instrumental:record.instrumental};
}
// Use the already-authorized getById implementation. One finite sequence, no
// searching/retrying; abort/authorization loss and first provider error stop it.
export async function inspectSuppliedCandidateIds({ids,trackName,artistName,getById,allowed,signal,cryptoImpl=globalThis.crypto,onProgress=()=>{}}={}){
 if(!Array.isArray(ids)||!ids.length||ids.length>MAX_CANDIDATES||new Set(ids).size!==ids.length||ids.some(id=>!Number.isSafeInteger(id)||id<1)||
    !metaNorm(trackName)||!metaNorm(artistName)||typeof getById!=='function'||typeof allowed!=='function'||!cryptoImpl?.subtle)throw Error('INVALID_INSPECTION');
 const permitted=()=>allowed()===true&&!signal?.aborted;
 const candidates=[],groups=new Map();
 let state='complete',reason=null;
 for(const id of ids){
  if(!permitted()){state='stopped';reason='AUTHORIZATION_LOST';break;}
  try{
   const record=await getById(id,{signal});
   if(!permitted())throw Error('AUTHORIZATION_LOST');
   const metadata=makeMeta(record,id,trackName,artistName);
   const parsed=record.rows;
   if(metadata.instrumental||!Array.isArray(parsed)||!parsed.length||parsed.length>MAX_ROWS||
      !parsed.some(r=>Array.isArray(r.lines)&&r.lines.length)){
    candidates.push({...metadata,state:'unusable',rowCount:null,lineCount:null,groupId:null,rows:null});
   }else{
    const rows=[];let prev=-1,count=0;
    for(const r of parsed){
     if(!permitted())throw Error('AUTHORIZATION_LOST');
     if(!Number.isSafeInteger(r?.timeMs)||r.timeMs<=prev||!validTime(r.timeMs,record.duration*1000+2000)||
        !Array.isArray(r.lines)||r.lines.some(s=>!norm(s)||norm(s).length>MAX_LINE_CHARS))throw Error('INVALID_PARSED_ROWS');
     prev=r.timeMs;
     count+=r.lines.length;if(count>MAX_ROWS)throw Error('INVALID_PARSED_ROWS');
     const lineHashes=await Promise.all(r.lines.map(s=>digest(norm(s),cryptoImpl)));
     if(!lineHashes.every(h=>hex.test(h)))throw Error('DIGEST_FAILED');
     rows.push({timeMs:r.timeMs,lineHashes});
    }
    if(!permitted())throw Error('AUTHORIZATION_LOST');
    const key=JSON.stringify(rows);let group=groups.get(key);
    if(!group){group={groupId:'g'+(groups.size+1),ids:[],rows};groups.set(key,group);}
    group.ids.push(id);
    candidates.push({...metadata,state:'usable_comparison_only',rowCount:rows.length,lineCount:count,groupId:group.groupId});
   }
   onProgress(candidates.length,ids.length);
  }catch(e){
   state='stopped';reason=permitted()?(typeof e?.message==='string'&&/^[A-Z_0-9]{1,80}$/.test(e.message)?e.message:'PROVIDER_ERROR'):'AUTHORIZATION_LOST';
   break;
  }
 }
 return {schema:'prc-sync-opaque-candidates-v1',state,reason,requestedCount:ids.length,inspectedCount:candidates.length,candidates,groups:[...groups.values()],formalMeasurement:false,productSelectionAllowed:false};
}
// Samples are receive timestamps, NOT an independently observed audible clock.
// Preserve discontinuities; export only the clock trace and no audio or text.
export function createSyncClockTrace({now=()=>performance.now(),maxSamples=15000,minGapMs=70}={}){
 if(typeof now!=='function'||!Number.isSafeInteger(maxSamples)||maxSamples<2||maxSamples>30000||!Number.isFinite(minGapMs)||minGapMs<0)throw Error('INVALID_TRACE_CONFIG');
 let origin=null,previous=null,stopped=false,reason=null,interrupted=false;const samples=[],interruptions=[];
 function stop(code='user_stopped'){if(!stopped){stopped=true;reason=code;}}
 // Explicitly quarantine unverified clocks (e.g. ads or a stale bridge). Never
 // interpolate across an interruption, even when the receive gap is short.
 function interrupt(code){
  if(stopped||interrupted)return;
  const t=now();if(!Number.isFinite(t)){stop('invalid_clock');return;}
  if(origin===null)origin=t;
  interrupted=true;interruptions.push({elapsedMs:Number((t-origin).toFixed(3)),reason:code});
 }
 function add(s){
  if(stopped)return false;
  const t=now();
  if(!Number.isFinite(t)||!s||typeof s.videoId!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(s.videoId)||!Number.isFinite(s.duration)||s.duration<=0||!validTime(s.time,s.duration)||
     ![-1,0,1,2,3,5].includes(s.state)||![.25,.5,.75,1,1.25,1.5,1.75,2].includes(s.rate)) {stop('invalid_snapshot');return false;}
  if(origin===null)origin=t;
  if(previous&&(t<previous.absoluteMs||s.videoId!==previous.videoId||s.duration!==previous.duration)){stop('identity_or_clock_changed');return false;}
  const elapsedMs=t-origin;
  const changed=!previous||s.state!==previous.state||s.rate!==previous.rate||Math.abs(s.time-previous.time)>0.5;
  if(previous&&!interrupted&&!changed&&t-previous.absoluteMs<minGapMs)return true;
  if(samples.length>=maxSamples){stop('sample_limit');return false;}
  const gapMs=previous?t-previous.absoluteMs:null;
  const expected=previous&&previous.state===1&&s.state===1&&previous.rate===s.rate?gapMs*s.rate/1000:null;
  const discontinuity=interrupted||(previous&&(gapMs>500||(expected!==null&&(s.time<previous.time-0.001||Math.abs(s.time-previous.time-expected)>0.35))||s.rate!==1||previous.rate!==1));
  samples.push({elapsedMs:Number(elapsedMs.toFixed(3)),mediaSec:s.time,durationSec:s.duration,state:s.state,rate:s.rate,gapMs,discontinuity:Boolean(discontinuity)});
  previous={...s,absoluteMs:t};interrupted=false;return true;
 }
 function exportTrace(){return {schema:'prc-sync-clock-trace-v1',videoId:previous?.videoId??null,durationSec:previous?.duration??null,stopped,reason,interruptions:[...interruptions],samples:[...samples],formalMeasurement:false};}
 // An exact copy of the latest persisted sample, not the unthrottled
 // player event. The 1-based index matches the JSON array plus one.
 function latestSample(){const sample=samples.at(-1);return sample?{index:samples.length,...sample}:null;}
 return Object.freeze({add,interrupt,stop,exportTrace,latestSample});
}
