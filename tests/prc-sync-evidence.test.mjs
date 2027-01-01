import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditSyncClockTrace,prepareIndependentSample,evaluateFormalSyncEvidence} from '../prc-sync-evidence.js';
const videoId='abcdefghijk',durationSec=30;
function trace(){
 const samples=Array.from({length:1501},(_,i)=>({elapsedMs:i*20,mediaSec:i*.02,durationSec,state:1,rate:1,gapMs:i?20:null,discontinuity:false}));
 return {schema:'prc-sync-clock-trace-v1',videoId,durationSec,stopped:true,reason:'player_ended',interruptions:[],samples,formalMeasurement:false};
}
const reference=Array.from({length:18},(_,i)=>{const sec=Math.floor(i/6)*10+1+i%6;return {lineId:'synthetic-'+i,text:'synthetic phrase '+i,vocalStartSec:sec,elapsedMs:sec*1000};});
function fixture(){
 const t=trace();
 const vocalCapture={captureId:'independent-vocal',sourceKind:'synthetic',sourceAuthorized:true,independentObservation:true,methodVerified:true,clockMappingVerified:true,referenceComplete:true,trace:t,uncertainty:{clockMappingSec:.005,eventResolutionSec:.005,avSkewSec:.005}};
 const displayCapture={...vocalCapture,captureId:'independent-display',completeDisplayReviewed:true,trace:trace()};
 const plan=prepareIndependentSample({reference,videoId,durationSec,captureId:vocalCapture.captureId});
 const displayRows=plan.sample.map(r=>({lineId:r.lineId,state:'observed',displayStartSec:r.vocalStartSec+.1,elapsedMs:r.vocalStartSec*1000+100,lineMatched:true}));
 return {videoId,durationSec,reference,vocalCapture,displayCapture,plan,planCommittedBeforeCandidateReview:true,displayRows,manualCorrectionUsed:false,perSongPreparationUsed:false};
}
test('clock audit supports legacy diagnostic exports without promoting them to formal evidence',()=>{
 const t=trace(),a=auditSyncClockTrace({trace:t,videoId,durationSec});
 assert.equal(a.state,'clock_only');assert.ok(Math.abs(a.coveredMediaSec-durationSec)<1e-8);assert.equal(a.spanCount,1);assert.equal(a.formalMeasurement,false);
 delete t.interruptions;assert.equal(auditSyncClockTrace({trace:t,videoId,durationSec}).reason,'LEGACY_INTERRUPTION_FIELD_MISSING');
 assert.equal(auditSyncClockTrace({trace:t,videoId:'zzzzzzzzzzz',durationSec}).state,'invalid');
});
test('clock audit excludes ads, interruptions, non-1x or gaps and never sums replayed media twice',()=>{
 const t=trace();for(const i of [60,61,62])t.samples[i].state=3;
 t.interruptions=[{elapsedMs:5100,reason:'unverified_media_clock'}];t.samples[200].rate=.75;
 const a=auditSyncClockTrace({trace:t,videoId,durationSec});assert.ok(a.excludedPairCount>=6);assert.ok(a.spanCount>=4);assert.ok(a.coverageRatio<1);
 const replay=trace(),copy=replay.samples.slice(0,101).map((r,i)=>({...r,elapsedMs:30020+i*20,gapMs:20,discontinuity:i===0}));
 replay.samples.push(...copy);const b=auditSyncClockTrace({trace:replay,videoId,durationSec});assert.ok(Math.abs(b.coverageRatio-1)<1e-8);assert.equal(b.spanCount,2);
});
test('malformed clock durations, time regression and inconsistent gap fail closed',()=>{
 for(const mutate of [t=>t.samples[4].durationSec++,t=>t.samples[5].elapsedMs=0,t=>t.samples[5].gapMs=8,t=>t.samples[2].mediaSec=31]){
  const t=trace();mutate(t);assert.equal(auditSyncClockTrace({trace:t,videoId,durationSec}).state,'invalid');
 }
});
test('precommitted 15 line plan is immutable and cannot use candidate times to replace observations',()=>{
 const p=fixture();assert.equal(p.plan.sample.length,15);assert.equal(Object.isFrozen(p.plan.sample),true);assert.equal(p.plan.sample[5].lineId,'synthetic-6');
 assert.equal(evaluateFormalSyncEvidence({...p,planCommittedBeforeCandidateReview:false}).state,'not_measured');
 const modified={...p.plan,sample:p.plan.sample.map((r,i)=>i===0?{...r,vocalStartSec:r.vocalStartSec+.1}:r)};
 assert.equal(evaluateFormalSyncEvidence({...p,plan:modified}).reason,'SAMPLE_PLAN_MISMATCH');
});
test('separate synthetic observed-vocal and display events calculate but never count as a real measurement',()=>{
 const r=evaluateFormalSyncEvidence(fixture());assert.equal(r.state,'pass');assert.equal(r.formalMeasurement,false);assert.equal(r.scope,'synthetic');
 assert.equal(r.observedCount,15);assert.ok(Math.abs(r.meanAbsoluteError-.1)<1e-9);assert.ok(r.observationUncertaintySec>=.07-1e-8);
});
test('missing provenance, legacy trace, or mismatched video never calculate',()=>{
 for(const mutate of [p=>p.vocalCapture.independentObservation=false,p=>p.displayCapture.clockMappingVerified=false,p=>delete p.vocalCapture.trace.interruptions,p=>p.displayCapture.trace.videoId='zzzzzzzzzzz',p=>p.displayCapture.sourceKind='authorized_recording',p=>delete p.displayCapture.uncertainty.avSkewSec]){
  const p=fixture();mutate(p);assert.equal(evaluateFormalSyncEvidence(p).state,'not_measured');
 }
});
test('vocal/display observations must be bracketed by verified continuous clocks, including non-sample reference rows',()=>{
 for(const mutate of [p=>p.displayRows[0].elapsedMs=5000,p=>p.displayCapture.trace.interruptions=[{elapsedMs:1100,reason:'unverified_media_clock'}],p=>p.vocalCapture.trace.samples[300].state=3]){
  const p=fixture();mutate(p);assert.equal(evaluateFormalSyncEvidence(p).state,'not_measured');
 }
});
test('unobserved is not zero or a confirmed missing line; reviewed actual absence is a failure without numeric metrics',()=>{
 const p=fixture();p.displayRows.pop();const r=evaluateFormalSyncEvidence(p);assert.equal(r.state,'not_measured');assert.equal(r.meanAbsoluteError,null);assert.equal(r.unobservedCount,1);
 const q=fixture(),lineId=q.displayRows[0].lineId;q.displayRows[0]={lineId,state:'confirmed_missing',absenceVerified:true};
 const missing=evaluateFormalSyncEvidence(q);assert.equal(missing.state,'fail');assert.equal(missing.confirmedMissingCount,1);assert.equal(missing.meanAbsoluteError,null);assert.equal(missing.formalMeasurement,false);
 q.displayCapture.completeDisplayReviewed=false;assert.equal(evaluateFormalSyncEvidence(q).state,'not_measured');
});
test('uncertainty, manual corrections, mismatches, and out-of-order observations cannot produce a false pass',()=>{
 const p=fixture();p.displayCapture.uncertainty.clockMappingSec=.4;assert.equal(evaluateFormalSyncEvidence(p).state,'not_measured');
 for(const key of ['manualCorrectionUsed','perSongPreparationUsed'])assert.equal(evaluateFormalSyncEvidence({...fixture(),[key]:true}).state,'fail');
 const q=fixture();q.displayRows[0].lineMatched=false;assert.equal(evaluateFormalSyncEvidence(q).state,'fail');
 const r=fixture();r.displayRows[1].displayStartSec=.5;r.displayRows[1].elapsedMs=500;assert.equal(evaluateFormalSyncEvidence(r).reason,'DISPLAY_SEQUENCE_INVALID');
});

test('precommitted 18-line evidence evaluates all rows without promoting synthetic evidence',()=>{
 const p=fixture();
 p.plan=prepareIndependentSample({reference,videoId,durationSec,captureId:p.vocalCapture.captureId,perSection:6});
 p.displayRows=p.plan.sample.map(r=>({lineId:r.lineId,state:'observed',displayStartSec:r.vocalStartSec+.1,elapsedMs:r.vocalStartSec*1000+100,lineMatched:true}));
 assert.equal(p.plan.sample.length,18);
 const result=evaluateFormalSyncEvidence(p);
 assert.equal(result.state,'pass');assert.equal(result.observedCount,18);assert.equal(result.formalMeasurement,false);
 assert.equal(evaluateFormalSyncEvidence({...p,displayRows:p.displayRows.slice(0,15)}).state,'not_measured');
 assert.equal(evaluateFormalSyncEvidence({...p,plan:{...p.plan,perSection:5}}).reason,'SAMPLE_PLAN_MISMATCH');
 for(const perSection of [4,7,5.5,167])assert.throws(()=>prepareIndependentSample({reference,videoId,durationSec,captureId:p.vocalCapture.captureId,perSection}));
});

test('mathematical 100 ms capture and bracket sum is measurable, genuine excess is not',()=>{
 const p=fixture();
 // Each capture: 30 ms declared + 20 ms full sampling interval.
 for(const c of [p.vocalCapture,p.displayCapture])c.uncertainty={clockMappingSec:.02,eventResolutionSec:.005,avSkewSec:.005};
 const result=evaluateFormalSyncEvidence(p);
 assert.notEqual(result.state,'not_measured');
 assert.equal(result.observationUncertaintySec,.1);
 assert.equal(result.formalMeasurement,false);
 p.displayCapture.uncertainty.clockMappingSec+=.000001;
 assert.equal(evaluateFormalSyncEvidence(p).state,'not_measured');
});

test('opposite relative positions within one bracket retain the full interval uncertainty',()=>{
 const p=fixture();
 // Media is close to the far endpoint; elapsed clock is near the other.
 // The 20 ms bracket is charged in full, never interpolated to zero.
 Object.assign(p.displayRows[0],{displayStartSec:1.4399,elapsedMs:1420.1});
 const result=evaluateFormalSyncEvidence(p);
 assert.equal(result.state,'inconclusive');
 assert.ok(result.observationUncertaintySec>=.07-1e-12);
 assert.ok(result.maxDisplayLag+result.observationUncertaintySec>.5);
 assert.equal(result.formalMeasurement,false);
 // Move elapsed just outside that bracket; no independent correspondence.
 p.displayRows[0].elapsedMs=1419.9;
 assert.equal(evaluateFormalSyncEvidence(p).reason,'DISPLAY_CLOCK_NOT_BRACKETED');
});

test('opposite relative vocal positions are also charged the full bracket',()=>{
 const p=fixture();
 p.reference=p.reference.map((r,i)=>i===0?{...r,vocalStartSec:1.0199,elapsedMs:1000.1}:r);
 p.plan=prepareIndependentSample({reference:p.reference,videoId,durationSec,captureId:p.vocalCapture.captureId});
 const result=evaluateFormalSyncEvidence(p);
 assert.equal(result.state,'pass');
 assert.ok(result.observationUncertaintySec>=.07-1e-12);
 assert.equal(result.formalMeasurement,false);
 p.reference[0].elapsedMs=999.9;
 assert.equal(evaluateFormalSyncEvidence(p).reason,'VOCAL_CLOCK_NOT_BRACKETED');
});

test('100 ms boundary also holds near the maximum supported media timestamp',()=>{
 const p=fixture(),durationSec=3600;
 p.durationSec=durationSec;
 p.reference=Array.from({length:18},(_,i)=>({lineId:'synthetic-'+i,text:'synthetic phrase '+i,
  vocalStartSec:[100,1400,3590][Math.floor(i/6)]+i%6,elapsedMs:(i+1)*1000}));
 const buildTrace=offset=>{
  const samples=p.reference.flatMap(r=>[-10,10].map(delta=>({elapsedMs:r.elapsedMs+delta,
   mediaSec:r.vocalStartSec+offset+delta/1000,durationSec,state:1,rate:1,discontinuity:false})));
  samples.forEach((s,i)=>s.gapMs=i?s.elapsedMs-samples[i-1].elapsedMs:null);
  return {...trace(),durationSec,samples};
 };
 const uncertainty={clockMappingSec:.02,eventResolutionSec:.005,avSkewSec:.005};
 p.vocalCapture={...p.vocalCapture,trace:buildTrace(0),uncertainty:{...uncertainty}};
 p.displayCapture={...p.displayCapture,trace:buildTrace(.1),uncertainty:{...uncertainty}};
 p.plan=prepareIndependentSample({reference:p.reference,videoId,durationSec,captureId:p.vocalCapture.captureId});
 p.displayRows=p.plan.sample.map(r=>({lineId:r.lineId,state:'observed',displayStartSec:r.vocalStartSec+.1,
  elapsedMs:p.reference.find(ref=>ref.lineId===r.lineId).elapsedMs,lineMatched:true}));
 const result=evaluateFormalSyncEvidence(p);
 assert.notEqual(result.state,'not_measured');
 assert.equal(result.observationUncertaintySec,.1);
 assert.equal(result.formalMeasurement,false);
 p.displayCapture.uncertainty.avSkewSec+=.000000001;
 assert.equal(evaluateFormalSyncEvidence(p).state,'not_measured');
});
