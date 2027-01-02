// UNI-07/08 isolated evidence validation only. No fetch, UI, persistence,
// automatic selection, or proof of what is audible/visible. An independent
// reviewer must establish capture identity, method, and timebase provenance.
import {planIndependentSample} from './prc-sync-comparison.js';
import {assessSyncMeasurement} from './prc-sync-measurement.js';
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const identity=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const states=new Set([-1,0,1,2,3,5]),rates=new Set([.25,.5,.75,1,1.25,1.5,1.75,2]);
const durationValid=d=>finite(d,0.001,3600);
const EPS=.003; // receive clock fields are rounded to milliseconds in the exporter
const invalid=reason=>({state:'invalid',reason,formalMeasurement:false});
function analyzeClock({trace,videoId,durationSec}={}){
 if(!identity(videoId)||!durationValid(durationSec)||trace?.schema!=='prc-sync-clock-trace-v1'||
   trace.videoId!==videoId||trace.durationSec!==durationSec||trace.formalMeasurement!==false||
   !Array.isArray(trace.samples)||trace.samples.length<2||trace.samples.length>30000)return {summary:invalid('CLOCK_IDENTITY_OR_SCHEMA')};
 // Earlier v4 exports lack the interruption field; useful for diagnostic
 // coverage only, never sufficient evidence for the stricter formal gate.
 const legacy=trace.interruptions===undefined;
 const interruptions=legacy?[]:trace.interruptions;
 if(!Array.isArray(interruptions)||interruptions.length>30000||
   interruptions.some((r,i)=>!finite(r?.elapsedMs,0,900000)||!id(r.reason)||(i>0&&r.elapsedMs<interruptions[i-1].elapsedMs)))return {summary:invalid('CLOCK_INTERRUPTIONS_INVALID')};
 const s=trace.samples,pairs=[],spans=[];let p=0,previous=null,excludedPairs=0,activeSpan=null;
 for(let i=0;i<s.length;i++){
  const v=s[i];
  if(!finite(v?.elapsedMs,0,900000)||!finite(v.mediaSec,0,durationSec)||v.durationSec!==durationSec||
   !states.has(v.state)||!rates.has(v.rate)||typeof v.discontinuity!=='boolean'||
   (i===0?v.gapMs!==null:!finite(v.gapMs,0,900000)||v.elapsedMs<previous.elapsedMs||Math.abs(v.gapMs-(v.elapsedMs-previous.elapsedMs))>EPS))return {summary:invalid('CLOCK_SAMPLE_INVALID')};
  if(i){
   const dt=v.elapsedMs-previous.elapsedMs,dm=v.mediaSec-previous.mediaSec;
   while(p<interruptions.length&&interruptions[p].elapsedMs<previous.elapsedMs)p++;
   const interrupted=p<interruptions.length&&interruptions[p].elapsedMs<=v.elapsedMs;
   const usable=previous.state===1&&v.state===1&&previous.rate===1&&v.rate===1&&
    dt>0&&dt<=500&&dm>0&&Math.abs(dm-dt/1000)<=.35&&!v.discontinuity&&!interrupted;
   if(usable){
    const pair={elapsedStart:previous.elapsedMs,elapsedEnd:v.elapsedMs,mediaStart:previous.mediaSec,mediaEnd:v.mediaSec};
    pairs.push(pair);
    if(!activeSpan){activeSpan={...pair};spans.push(activeSpan);}
    else{activeSpan.elapsedEnd=pair.elapsedEnd;activeSpan.mediaEnd=pair.mediaEnd;}
   }else{excludedPairs++;activeSpan=null;}
  }
  previous=v;
 }
 // Count unique media-time coverage even when the same section was replayed.
 const intervals=spans.map(x=>[x.mediaStart,x.mediaEnd]).sort((a,b)=>a[0]-b[0]);
 let covered=0,left=null,right=null;
 for(const [a,b] of intervals){
  if(left===null){left=a;right=b;}
  else if(a<=right)right=Math.max(right,b);
  else{covered+=right-left;left=a;right=b;}
 }
 if(left!==null)covered+=right-left;
 const summary={state:'clock_only',reason:legacy?'LEGACY_INTERRUPTION_FIELD_MISSING':null,formalMeasurement:false,
  sampleCount:s.length,validPairCount:pairs.length,excludedPairCount:excludedPairs,spanCount:spans.length,
  coveredMediaSec:covered,coverageRatio:covered/durationSec,maxValidGapMs:pairs.length?Math.max(...pairs.map(x=>x.elapsedEnd-x.elapsedStart)):null,
  firstMediaSec:s[0].mediaSec,lastMediaSec:s.at(-1).mediaSec,interruptionCount:legacy?null:interruptions.length,
  stopped:trace.stopped===true,termination:typeof trace.reason==='string'&&id(trace.reason)?trace.reason:null};
 return {summary,pairs};
}
// Public output intentionally excludes samples, video ID, alignment keys,
// and event times: clock statistics alone never establish a sung line.
export function auditSyncClockTrace(input){return analyzeClock(input).summary;}

// Reuse the prescribed first-five-per-third plan; no candidate time or
// candidate body is accepted. The operator records the returned plan before
// candidate inspection. This is not cryptographic proof of that chronology.
export function prepareIndependentSample({reference,videoId,durationSec,captureId,perSection=5}={}){
 if(!identity(videoId)||!id(captureId)||!durationValid(durationSec)||!Array.isArray(reference)||reference.some((r,i)=>!id(r?.lineId)||!finite(r.elapsedMs,0,900000)||(i>0&&r.elapsedMs<reference[i-1].elapsedMs)))throw Error('INVALID_CAPTURE_CONTEXT');
 const sample=planIndependentSample({reference,duration:durationSec,perSection});
 return Object.freeze({schema:'prc-sync-sample-plan-v1',videoId,durationSec,captureId,perSection,referenceCount:reference.length,
  sample:Object.freeze(sample.map(r=>Object.freeze({...r})))});
}
const unmeasured=(reason,extra={})=>({state:'not_measured',reason,formalMeasurement:false,meanAbsoluteError:null,maxAbsoluteError:null,...extra});
function checkCapture(c,ctx){
 if(!c||!id(c.captureId)||!['authorized_recording','synthetic'].includes(c.sourceKind)||
    c.sourceAuthorized!==true||c.independentObservation!==true||c.methodVerified!==true||c.clockMappingVerified!==true)return null;
 const analysis=analyzeClock({trace:c.trace,...ctx});
 if(analysis.summary.state!=='clock_only'||analysis.summary.reason!==null||!analysis.summary.stopped||!analysis.pairs.length)return null;
 const b=c.uncertainty;
 if(!b||!['clockMappingSec','eventResolutionSec','avSkewSec'].every(k=>finite(b[k],0,3600)))return null;
 return {...analysis,bound:b.clockMappingSec+b.eventResolutionSec+b.avSkewSec};
}
// Both observed event media time and its independently mapped trace elapsed
// time must be bracketed by adjacent valid, uninterrupted 1x snapshots.
// Never derive a vocal or display event from a candidate timestamp.
function bracket(pairs,mediaSec,elapsedMs){
 if(!finite(elapsedMs,0,900000)||!Number.isFinite(mediaSec))return null;
 let lo=0,hi=pairs.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(pairs[mid].elapsedEnd<elapsedMs)lo=mid+1;else hi=mid;}
 for(let i=lo;i<pairs.length&&pairs[i].elapsedStart<=elapsedMs;i++){
  const p=pairs[i];if(mediaSec>=p.mediaStart&&mediaSec<=p.mediaEnd&&elapsedMs<=p.elapsedEnd)return p;
 }
 return null;
}
// Full width, not half-width or interpolated residual: two positions anywhere
// within the same verified uninterrupted interval can differ by up to its
// entire media/elapsed width. Both captures charge that width independently.
// Bracketing alone does not verify the underlying event or clock mapping.
const bracketBound=p=>Math.max(p.mediaEnd-p.mediaStart,(p.elapsedEnd-p.elapsedStart)/1000);
// Accept only separately verified vocal and display observation packages,
// which may refer to the same media capture but not to candidate timing data.
// "confirmed_missing" requires independently reviewed complete display
// evidence; a mere missing input is NOT a documented missing line.
export function evaluateFormalSyncEvidence({videoId,durationSec,reference,vocalCapture,displayCapture,plan,planCommittedBeforeCandidateReview,
 displayRows,manualCorrectionUsed,perSongPreparationUsed}={}){
 const ctx={videoId,durationSec};
 if(!identity(videoId)||!durationValid(durationSec)||planCommittedBeforeCandidateReview!==true||
   vocalCapture?.referenceComplete!==true||typeof manualCorrectionUsed!=='boolean'||typeof perSongPreparationUsed!=='boolean')return unmeasured('EVIDENCE_NOT_PRECOMMITTED_OR_COMPLETE');
 const vocal=checkCapture(vocalCapture,ctx),display=checkCapture(displayCapture,ctx);
 if(!vocal||!display||vocalCapture.sourceKind!==displayCapture.sourceKind)return unmeasured('INDEPENDENT_CAPTURE_UNVERIFIED');
 let expected;
 try{expected=prepareIndependentSample({reference,...ctx,captureId:vocalCapture.captureId,perSection:plan?.perSection??5});}catch{return unmeasured('INDEPENDENT_SAMPLE_INVALID');}
 if(plan?.schema!==expected.schema||plan.videoId!==videoId||plan.durationSec!==durationSec||plan.captureId!==expected.captureId||
   plan.referenceCount!==expected.referenceCount||!Array.isArray(plan.sample)||plan.sample.length!==expected.sample.length||
   expected.sample.some((r,i)=>r.lineId!==plan.sample[i]?.lineId||r.section!==plan.sample[i]?.section||r.vocalStartSec!==plan.sample[i]?.vocalStartSec))return unmeasured('SAMPLE_PLAN_MISMATCH');
 if(!Array.isArray(displayRows)||displayRows.length>expected.sample.length)return unmeasured('DISPLAY_SAMPLE_INVALID');
 const ids=new Set(expected.sample.map(r=>r.lineId)),byId=new Map(),ref=new Map(reference.map(r=>[r.lineId,r]));
 for(const r of displayRows){
  if(!ids.has(r?.lineId)||byId.has(r.lineId)||!['observed','confirmed_missing','unobserved'].includes(r.state))return unmeasured('DISPLAY_SAMPLE_INVALID');
  byId.set(r.lineId,r);
 }
 // Validate every independent occurrence used to establish the first five,
 // not only the selected rows. Missing clock coverage cannot define the sample.
 if(reference.some(r=>!bracket(vocal.pairs,r.vocalStartSec,r.elapsedMs)))return unmeasured('VOCAL_CLOCK_NOT_BRACKETED');
 let maxVocalSampling=0,maxDisplaySampling=0,confirmedMissing=0,priorDisplay=null;
 const rows=[],unobserved=[],mismatches=[];
 for(const r of expected.sample){
  const v=bracket(vocal.pairs,r.vocalStartSec,ref.get(r.lineId).elapsedMs);
  if(!v)return unmeasured('VOCAL_CLOCK_NOT_BRACKETED');
  maxVocalSampling=Math.max(maxVocalSampling,bracketBound(v));
  const d=byId.get(r.lineId);
  if(d?.state==='confirmed_missing'){
   if(displayCapture.completeDisplayReviewed!==true||d.absenceVerified!==true||d.displayStartSec!==undefined||d.elapsedMs!==undefined)return unmeasured('DISPLAY_ABSENCE_UNVERIFIED');
   confirmedMissing++;continue;
  }
  if(d?.state!=='observed'){unobserved.push(r.lineId);continue;}
  if(!finite(d.displayStartSec,0,durationSec)||typeof d.lineMatched!=='boolean')return unmeasured('DISPLAY_OBSERVATION_INVALID');
  const b=bracket(display.pairs,d.displayStartSec,d.elapsedMs);
  if(!b)return unmeasured('DISPLAY_CLOCK_NOT_BRACKETED');
  if(priorDisplay&&(d.displayStartSec<priorDisplay.displayStartSec||d.elapsedMs<priorDisplay.elapsedMs))return unmeasured('DISPLAY_SEQUENCE_INVALID');
  priorDisplay=d;
  maxDisplaySampling=Math.max(maxDisplaySampling,bracketBound(b));
  if(!d.lineMatched)mismatches.push(r.lineId);
  rows.push({...r,displayStartSec:d.displayStartSec,lineMatched:d.lineMatched});
 }
 const scope=vocalCapture.sourceKind;
 // A verified missing occurrence or mismatch is failure, not zero error.
 // The numerical metrics remain null if any required event is not observed.
 if(confirmedMissing||unobserved.length){
  if(confirmedMissing||mismatches.length||manualCorrectionUsed||perSongPreparationUsed)return {state:'fail',reason:'CONFIRMED_FAILURE_WITH_INCOMPLETE_TIMINGS',scope,formalMeasurement:false,
   meanAbsoluteError:null,maxAbsoluteError:null,lineMismatchCount:mismatches.length,confirmedMissingCount:confirmedMissing,unobservedCount:unobserved.length,observedCount:rows.length};
  return unmeasured('DISPLAY_OBSERVATIONS_INCOMPLETE',{scope,confirmedMissingCount:0,unobservedCount:unobserved.length,observedCount:rows.length});
 }
 // Sum two independently bounded timebase, event, A/V, and bracketing errors.
 // Do not treat bridge receipt spacing as proof of audible/visible accuracy.
 // Do not round individual components (which could understate the bound).
 // The scorer normalizes only floating-point overshoot at the 100 ms limit.
 const uncertainty=vocal.bound+display.bound+maxVocalSampling+maxDisplaySampling;
 const result=assessSyncMeasurement({rows,observationUncertaintySec:uncertainty,independentVocalObservation:true,displayObservation:true,measurementMethodVerified:true,manualCorrectionUsed,perSongPreparationUsed});
 return {...result,scope,formalMeasurement:scope==='authorized_recording'&&result.state!=='not_measured',confirmedMissingCount:0,unobservedCount:0,observedCount:rows.length};
}
