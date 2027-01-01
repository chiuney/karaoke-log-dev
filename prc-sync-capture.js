// Isolated capture-link diagnostics. No audio, lyric, network, auth or product
// selection. A marker binds a recording to a trace as an observation aid,
// not an authenticated assertion about audible time or physical display latency.
const TAG=/^[A-F0-9]{4}(?:-[A-F0-9]{4}){3}$/;
const validTime=(n,max)=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=max;
export function createCaptureMarker(cryptoImpl=globalThis.crypto){
 if(typeof cryptoImpl?.getRandomValues!=="function")throw Error("CAPTURE_RANDOM_UNAVAILABLE");
 const bytes=cryptoImpl.getRandomValues(new Uint8Array(8));
 const tag=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("").toUpperCase().match(/.{4}/g).join("-");
 return Object.freeze({schema:"prc-sync-capture-marker-v1",tag,anchorDisplay:"logged-sample-v1"});
}
function validMarker(marker){return marker?.schema==="prc-sync-capture-marker-v1"&&TAG.test(marker.tag)&&marker.anchorDisplay==="logged-sample-v1";}
export function captureAnchor(marker,sample){
 if(!validMarker(marker)||!Number.isSafeInteger(sample?.index)||sample.index<1||sample.index>30000||
 !validTime(sample.elapsedMs,900000)||!validTime(sample.durationSec,3600)||sample.durationSec<=0||
 !validTime(sample.mediaSec,sample.durationSec))throw Error("INVALID_CAPTURE_ANCHOR");
 return {tag:marker.tag,index:sample.index,elapsedMs:sample.elapsedMs.toFixed(3),mediaSec:sample.mediaSec.toFixed(3),durationSec:sample.durationSec.toFixed(3)};
}
export function formatCaptureClock(marker,sample){
 const a=captureAnchor(marker,sample);
 return a.mediaSec+" / "+a.durationSec+" 秒\n観測 "+a.tag+"\n#"+a.index+"  E "+a.elapsedMs+" ms";
}
// The analyst supplies exact visible marker fields and video-frame PTS from
// a user-provided recording. Never infer them from candidate lyrics or a
// different trial. No extrapolation through a missing/invalid clock interval.
// This only verifies correspondence and describes relative clock offsets.
export function inspectRecordedAnchors({marker,trace,anchors}={}){
 const result=(state,reason,extra={})=>({state,reason,formalMeasurement:false,clockMappingVerified:false,productSelectionAllowed:false,...extra});
 if(!validMarker(marker))return result("unbound","CAPTURE_MARKER_MISSING");
 if(trace?.schema!=="prc-sync-clock-trace-v1"||!trace.stopped||!Array.isArray(trace.samples)||
    !trace.samples.length||trace.samples.length>30000||!validTime(trace.durationSec,3600)||trace.durationSec<=0||
    !Array.isArray(anchors)||anchors.length>30000)return result("invalid","INVALID_ANCHOR_CONTEXT");
 if(!anchors.length)return result("insufficient","NO_RECORDED_ANCHORS");
 let prevIndex=0,prevPts=-1,prevElapsed=-1;const offsets=[],sections=[0,0,0];
 for(const a of anchors){
  if(a?.tag!==marker.tag)return result("unbound","CAPTURE_MARKER_MISMATCH");
  if(!Number.isSafeInteger(a.index)||a.index<=prevIndex||a.index>trace.samples.length||
     !validTime(a.framePtsMs,900000)||a.framePtsMs<=prevPts)return result("invalid","INVALID_ANCHOR_ORDER");
  const sample=trace.samples[a.index-1];let expected;
  try{expected=captureAnchor(marker,{...sample,index:a.index});}catch{return result("invalid","INVALID_TRACE_ANCHOR");}
  if(a.elapsedMs!==expected.elapsedMs||a.mediaSec!==expected.mediaSec||a.durationSec!==expected.durationSec||
    sample.durationSec!==trace.durationSec||sample.elapsedMs<=prevElapsed)return result("unbound","ANCHOR_VALUE_MISMATCH");
  prevIndex=a.index;prevPts=a.framePtsMs;prevElapsed=sample.elapsedMs;
  // A stopped, paused, non-1x, or explicitly discontinuous observation
  // cannot supply a playing anchor. Skip it rather than claiming precision.
  if(sample.state!==1||sample.rate!==1||sample.discontinuity!==false)continue;
  offsets.push(a.framePtsMs-sample.elapsedMs);
  sections[Math.min(2,Math.floor(sample.mediaSec/trace.durationSec*3))]++;
 }
 const spread=offsets.length?Math.max(...offsets)-Math.min(...offsets):null;
 const info={visibleAnchors:anchors.length,eligibleAnchors:offsets.length,eligibleByTimeThird:sections,
  relativeOffsetSpreadMs:spread,absoluteOffsetNotCertified:true};
 if(sections.some(n=>n<2))return result("insufficient","ANCHORS_DO_NOT_SPAN_ALL_THIRDS",info);
 return result("correspondence_only","AUDIO_VISUAL_MAPPING_REQUIRES_INDEPENDENT_REVIEW",info);
}
