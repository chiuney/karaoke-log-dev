// PRC new practice core: no DOM, storage, network, audio or private player protocol.
export const PLAYBACK_RATES=Object.freeze([0.25,0.5,0.75,1,1.25,1.5,1.75,2]);
const videoPattern=/^[A-Za-z0-9_-]{11}$/;
const states=new Set([-1,0,1,2,3,5]);
const isTime=value=>typeof value==="number"&&Number.isFinite(value)&&value>=0;
const noop=()=>({type:"none"});

// Start/end/lead are seconds in the media clock, not wall time.
export function makePracticeInterval({videoId,start,end,lead=0,duration}={}){
 if(typeof videoId!=="string"||!videoPattern.test(videoId)||![start,end,lead,duration].every(isTime)||!(start<end&&end<=duration))throw Error("INVALID_INTERVAL");
 return Object.freeze({videoId,start,end,lead,duration,loopStart:Math.max(0,start-lead)});
}

export function availablePracticeRates(rates){
 return Array.isArray(rates)?PLAYBACK_RATES.filter(r=>rates.includes(r)):[];
}

// A 30ms poll was used for preliminary VT-01..07. These are candidate
// defensive observation bounds, not claims about actual audible timing.
export function createRepeatController({maxGapMs=250,crossingSlackSeconds=0.10,recoveryTimeoutMs=2000,returnToleranceSeconds=0.35,sampledCrossing=false,suspensionTimeoutMs=8000}={}){
 if(![maxGapMs,crossingSlackSeconds,recoveryTimeoutMs,returnToleranceSeconds,suspensionTimeoutMs].every(n=>isTime(n)&&n>0))throw Error("INVALID_LIMITS");
 let spec=null,enabled=false,prev=null,pending=null,suspendedAt=null,resumeWait=false;
 const disable=reason=>{enabled=false;prev=pending=null;suspendedAt=null;resumeWait=false;return {type:"disabled",reason};};
 const getState=()=>Object.freeze({enabled,pending:pending!==null,interval:spec});
 const inside=t=>t>=spec.loopStart&&t<spec.end;
 function configure(config){spec=makePracticeInterval(config);enabled=false;prev=pending=null;suspendedAt=null;resumeWait=false;return spec;}
 function enable(){
  if(!spec)throw Error("NO_INTERVAL");
  enabled=true;prev=pending=null;suspendedAt=null;resumeWait=false;return getState();
 }
 function manualSeek(target){
  if(!enabled)return noop();
  if(!isTime(target)||!inside(target))return disable("outside-seek");
  // Explicit user seeks break continuity; only a later natural crossing loops.
  prev=pending=null;suspendedAt=null;resumeWait=false;return noop();
 }
 // A successful explicit play command from an in-range paused snapshot
 // may temporarily remove the control gate before a fresh clock qualifies.
 // Preserve intent only, never permission to send a command.
 function prepareResume(s,now){
  if(!enabled||pending!==null||suspendedAt!==null||!isTime(now)||!s||
     s.videoId!==spec.videoId||s.allowed!==true||s.hidden===true||s.error===true||
     s.state!==2||s.duration!==spec.duration||!isTime(s.time)||!inside(s.time)||
     !PLAYBACK_RATES.includes(s.rate))return false;
  suspendedAt=now;resumeWait=true;prev=null;return true;
 }
 function observe(s,now){
  if(!enabled)return noop();
  if(!isTime(now)||!s||s.videoId!==spec.videoId||s.allowed!==true||s.hidden===true||s.error===true)return disable("unavailable");
  if(!isTime(s.time)||!isTime(s.duration)||s.duration<spec.end||s.time>s.duration||!states.has(s.state)||!PLAYBACK_RATES.includes(s.rate))return disable("invalid-snapshot");
  if(s.state===0)return disable("ended");
  if(s.suspend===true||suspendedAt!==null){
   if(suspendedAt===null){
    if(s.state!==3||pending!==null||s.duration!==spec.duration||!inside(s.time))return disable("suspension-invalid");
    suspendedAt=now;prev=null;
   }
   if(now<suspendedAt||now-suspendedAt>suspensionTimeoutMs)return disable("suspension-timeout");
   if(s.duration!==spec.duration||!inside(s.time)||(![1,3].includes(s.state)&&!(resumeWait&&s.state===2)))return disable("suspension-invalid");
   if(s.state===1)resumeWait=false;
   if(s.suspend===true||s.state!==1)return {type:"suspended"};
   suspendedAt=null;resumeWait=false;prev={time:s.time,now,rate:s.rate};return noop();
  }
  if(pending!==null){
   if(now<pending.at||now-pending.at>recoveryTimeoutMs)return disable("return-timeout");
   // While paused/buffering, never send another seek.
   if(s.state!==1)return noop();
   const tolerance=Math.min(returnToleranceSeconds,(spec.end-spec.loopStart)/2);
   if(s.time>=spec.loopStart&&s.time<=spec.loopStart+tolerance){
    prev={time:s.time,now,rate:s.rate};pending=null;
   }
   return noop();
  }
  if(s.state!==1){
   prev=null;
   if(s.state===2&&!inside(s.time))return disable("outside-seek");
   return noop();
  }
  if(inside(s.time)){
   prev={time:s.time,now,rate:s.rate};
   return noop();
  }
  // Accept only a plausible continuous forward crossing of B. Large jumps,
  // stale samples, rate transitions and ambiguous jumps fail closed.
  if(prev&&prev.rate===s.rate&&now>=prev.now&&now-prev.now<=maxGapMs&&s.time>=spec.end&&s.time-spec.end<=crossingSlackSeconds+(sampledCrossing?s.rate*(now-prev.now)/1000:0)&&
     s.time>=prev.time&&s.time-prev.time<=s.rate*(now-prev.now)/1000+crossingSlackSeconds){
   pending={at:now};prev=null;
   return {type:"seek",time:spec.loopStart};
  }
  return disable("outside-or-discontinuous");
 }
 return Object.freeze({configure,enable,disable:()=>disable("manual"),manualSeek,prepareResume,observe,getState});
}

// Simple LRC line timestamps; no audio/lyrics acquisition or invented timing.
const timestamp=/^\[(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?\]/;
const metadata=/^\[(?:ar|al|ti|au|by|re|ve|length):[^\]\r\n]*\]$/i;
const MAX_LRC=250000;
export function parseSyncedLyrics(input){
 if(typeof input!=="string"||!input.trim()||input.length>MAX_LRC)throw Error("INVALID_LRC");
 const items=[];let ordinal=0;
 for(const raw of input.replace(/^\uFEFF/,"").split(/\r?\n/)){
  const line=raw.trim();if(!line||metadata.test(line))continue;
  // Non-zero embedded offset semantics must be resolved before applying it.
  if(/^\[offset:\s*[+-]?0\s*\]$/i.test(line))continue;
  if(/^\[offset:/i.test(line))throw Error("UNSUPPORTED_LRC_OFFSET");
  let rest=line;const times=[];let m;
  while((m=rest.match(timestamp))){
   const ms=Number(m[1])*60000+Number(m[2])*1000+Number((m[3]||"").padEnd(3,"0"));
   times.push(ms);rest=rest.slice(m[0].length);
  }
  if(!times.length)throw Error("INVALID_LRC_LINE");
  // Timed empty lines remain boundaries; HTML-like text stays literal.
  for(const timeMs of times)items.push({timeMs,text:rest.trim(),ordinal:ordinal++});
 }
 if(!items.length||!items.some(x=>x.text))throw Error("NO_SYNCED_LYRICS");
 items.sort((a,b)=>a.timeMs-b.timeMs||a.ordinal-b.ordinal);
 const groups=[];
 for(const {timeMs,text} of items){
  const last=groups.at(-1);
  if(last?.timeMs===timeMs){if(text&&!last.lines.includes(text))last.lines.push(text);}
  else groups.push({timeMs,lines:text?[text]:[]});
 }
 return Object.freeze(groups.map(x=>Object.freeze({timeMs:x.timeMs,lines:Object.freeze(x.lines)})));
}

export function activeLyricIndex(rows,videoTimeSeconds,offsetMs=0){
 if(!Array.isArray(rows)||!rows.length||!isTime(videoTimeSeconds)||!Number.isSafeInteger(offsetMs))return -1;
 const t=videoTimeSeconds*1000-offsetMs;
 let l=0,r=rows.length;
 while(l<r){const m=(l+r)>>1;if(rows[m].timeMs<=t)l=m+1;else r=m;}
 return l-1;
}

// Select consecutive line(s). A following timestamp bounds the final chosen
// line. Without one, B must be supplied manually; never assume the outro end.
export function intervalFromLyricRows({rows,first,last,offsetMs=0,duration}={}){
 if(!Array.isArray(rows)||!Number.isInteger(first)||!Number.isInteger(last)||first<0||last<first||last>=rows.length||!Number.isSafeInteger(offsetMs)||!isTime(duration)||
    !rows[first]?.lines?.length||!rows[last]?.lines?.length)throw Error("INVALID_LYRIC_SELECTION");
 const start=(rows[first].timeMs+offsetMs)/1000;
 const next=rows[last+1];const end=next?(next.timeMs+offsetMs)/1000:null;
 if(start<0||start>=duration||end!==null&&(!(end>start)||end>duration))throw Error("LYRIC_OUTSIDE_VIDEO");
 return Object.freeze({start,end,requiresManualEnd:end===null});
}

// The durable settings shape excludes lyrics, YAML, private history and tokens.
export function lyricReference(id){
 if(id===null)return null;
 if(!Number.isSafeInteger(id)||id<1)throw Error("INVALID_LYRIC_ID");
 return id;
}
