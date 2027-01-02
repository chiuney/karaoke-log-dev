// Offline B-16 adapter. Does not retrieve recordings or lyrics; does not
// authenticate a reviewer or independently certify a physical calibration.
// A real evaluation requires separately reviewed artifacts and their provenance.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {inspectRecordedAnchors} from '../prc-sync-capture.js';
import {evaluateFormalSyncEvidence} from '../prc-sync-evidence.js';
const bound=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=3600;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const requireThat=(ok,reason)=>{if(!ok)throw Error(reason)};
const readJson=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function hashFile(p){const h=createHash('sha256'),fd=fs.openSync(p,'r');try{const b=Buffer.alloc(1024*1024);let n;while((n=fs.readSync(fd,b,0,b.length,null))>0)h.update(b.subarray(0,n));return h.digest('hex')}finally{fs.closeSync(fd)}}
function videoPts(file){
 const p=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_frames','-show_streams','-show_entries','stream=time_base:frame=pts','-of','json',file],{maxBuffer:64*1024*1024,timeout:120000,encoding:'utf8'}));
 requireThat(p.streams?.length===1&&p.frames?.length>1,'RECORDING_PTS_MISSING');
 const [n,d]=p.streams[0].time_base.split('/').map(Number);
 requireThat(Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(d)&&d>0,'RECORDING_TIMEBASE_INVALID');
 const values=p.frames.map(f=>Number(f.pts));
 requireThat(values.every((v,i)=>Number.isSafeInteger(v)&&(!i||v>values[i-1])),'RECORDING_PTS_INVALID');
 const lookup=new Map(values.map((p,i)=>[p,{ms:p*n/d*1000,index:i}]));
 return lookup;
}
function audioSpan(file){
 const p=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_frames','-show_streams','-show_entries','stream=time_base,sample_rate:frame=pts,nb_samples','-of','json',file],{maxBuffer:64*1024*1024,timeout:120000,encoding:'utf8'}));
 requireThat(p.streams?.length===1&&p.frames?.length>1,'AUDIO_PTS_MISSING');
 const [n,d]=p.streams[0].time_base.split('/').map(Number),rate=Number(p.streams[0].sample_rate),start=Number(p.frames[0].pts)*n/d;
 requireThat(Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(d)&&d>0&&Number.isSafeInteger(rate)&&rate>0&&Number.isFinite(start),'AUDIO_TIMEBASE_INVALID');
 let sampleCount=0;
 for(const f of p.frames){
  const count=Number(f.nb_samples),pts=Number(f.pts);
  requireThat(Number.isSafeInteger(count)&&count>0&&Number.isSafeInteger(pts)&&Math.abs(pts*n/d-start-sampleCount/rate)<=1/rate+1e-12,'AUDIO_PTS_DISCONTINUITY');
  sampleCount+=count;
 }
 return {start,end:start+sampleCount/rate,rate};
}
export function scoreRecordingManifest(manifestFile){
 let scope=null;
 const blocked=reason=>({state:'not_measured',reason,scope,formalMeasurement:false,meanAbsoluteError:null,maxAbsoluteError:null});
 try{
  const m=readJson(manifestFile),base=path.dirname(path.resolve(manifestFile));
  const file=p=>{requireThat(typeof p==='string'&&p.length>0,'ARTIFACT_PATH_MISSING');return path.resolve(base,p)};
  scope=m.sourceKind;
  requireThat(m.schema==='prc-b-score-manifest-v1'&&['synthetic','authorized_recording'].includes(scope)&&['iphone_safari','iphone_pwa','synthetic'].includes(m.environment)&&id(m.deviceKey),'MANIFEST_INVALID');
  requireThat((scope==='synthetic')===(m.environment==='synthetic'),'SCOPE_ENVIRONMENT_MISMATCH');
  const c=m.calibration,diagnostic=readJson(file(c.diagnostic)),binding=diagnostic.traceCorrespondence;
  const recordingHash=hashFile(file(c.recording)),traceHash=hashFile(file(c.trace)),reviewHash=hashFile(file(c.frameReview)),diagHash=hashFile(file(c.diagnostic)),independentHash=hashFile(file(c.independentReference)),external=readJson(file(c.independentReview));
  requireThat(diagnostic.schema==='prc-b-recording-diagnostic-v1'&&diagnostic.formalMeasurement===false&&diagnostic.avSkewVerified===false&&diagnostic.recordingSha256===recordingHash&&binding?.state==='correspondence_checked'&&binding.recordingSha256===recordingHash&&binding.traceSha256===traceHash&&binding.reviewSha256===reviewHash&&binding.eventCount===5&&binding.audioFrequencyIdsChecked===true&&binding.formalMeasurement===false,'CALIBRATION_CORRESPONDENCE_REQUIRED');
  requireThat(external.schema==='prc-b-independent-calibration-review-v1'&&external.sourceKind===scope&&external.environment===m.environment&&external.deviceKey===m.deviceKey&&external.diagnosticSha256===diagHash&&external.independentReferenceSha256===independentHash&&![recordingHash,traceHash,reviewHash,diagHash].includes(independentHash)&&external.reviewed===true&&external.sameDeviceAndCaptureMethod===true&&external.physicalReferenceIndependent===true&&id(external.reviewerId)&&bound(external.avSkewUpperSec)&&external.method===(scope==='synthetic'?'synthetic_known_reference':'independent_physical_reference'),'INDEPENDENT_AV_BOUND_REQUIRED');
  const observations=readJson(file(m.observations)),observationsHash=hashFile(file(m.observations));
  requireThat(observations.schema==='prc-b-independent-observations-v1'&&observations.sourceKind===scope,'OBSERVATION_SCOPE_MISMATCH');
  const seen=new Map();
  function capture(entry,role){
   const rec=file(entry.recording),tr=file(entry.trace),rev=readJson(file(entry.review)),clockRef=hashFile(file(entry.clockReference));
   const recHash=hashFile(rec),trHash=hashFile(tr),traceFile=readJson(tr);
   requireThat(traceFile.schema==='prc-sync-observation-v1'&&traceFile.formalMeasurement===false&&traceFile.clockTrace&&traceFile.capture,'SYNC_TRACE_MISSING');
   const trace=traceFile.clockTrace,marker=traceFile.capture;
   requireThat(rev.schema==='prc-b-capture-review-v1'&&rev.role===role&&rev.sourceKind===scope&&rev.environment===m.environment&&rev.deviceKey===m.deviceKey&&rev.recordingSha256===recHash&&rev.traceSha256===trHash&&rev.observationsSha256===observationsHash&&rev.clockReferenceSha256===clockRef&&rev.calibrationDiagnosticSha256===diagHash&&![recHash,trHash].includes(clockRef)&&![recordingHash,traceHash].includes(recHash)&&rev.reviewerId&&id(rev.reviewerId)&&rev.sourceAuthorized===true&&rev.independentObservation===true&&rev.methodVerified===true&&rev.clockMappingVerified===true&&bound(rev.clockMappingSec)&&Number.isFinite(rev.recordingToTraceOffsetSec)&&bound(rev.eventResolutionSec),'CAPTURE_REVIEW_OR_BOUND_REQUIRED');
   requireThat(Array.isArray(rev.anchors)&&rev.anchors.length>=6,'CAPTURE_ANCHORS_REQUIRED');
   let pts=seen.get(recHash);if(!pts){pts=videoPts(rec);seen.set(recHash,pts)}
   const anchors=rev.anchors.map(a=>{
    requireThat(Number.isSafeInteger(a.framePts)&&pts.has(a.framePts),'ANCHOR_NOT_ACTUAL_FRAME_PTS');
    return {...a,framePtsMs:pts.get(a.framePts).ms};
   });
   const inspected=inspectRecordedAnchors({marker,trace,anchors});
   requireThat(inspected.state==='correspondence_only','CAPTURE_ANCHOR_CORRESPONDENCE_FAILED');
   // The relative marker spread is diagnostic only. A verified mapping bound
   // must cover it and any additional clock error; the external review is required.
   requireThat(rev.clockMappingSec*1000+1e-9>=inspected.relativeOffsetSpreadMs,'CLOCK_MAPPING_BOUND_TOO_SMALL');
   const playingAnchors=anchors.filter(a=>{const s=trace.samples[a.index-1];return s.state===1&&s.rate===1&&!s.discontinuity});
   requireThat(playingAnchors.every(a=>Math.abs(a.framePtsMs/1000-Number(a.elapsedMs)/1000-rev.recordingToTraceOffsetSec)<=rev.clockMappingSec+1e-12),'ANCHOR_OUTSIDE_REVIEWED_MAPPING');
   const expectedCount=role==='vocal'?observations.reference?.length:observations.displayRows?.filter(x=>x.state==='observed').length;
   requireThat(Array.isArray(rev.eventBrackets)&&rev.eventBrackets.length===expectedCount&&expectedCount>0,'EVENT_BRACKETS_REQUIRED');
   const eventRows=role==='vocal'?observations.reference:observations.displayRows.filter(x=>x.state==='observed');
   const expectedIds=new Set(eventRows.map(x=>x.lineId)),byId=new Map(eventRows.map(x=>[x.lineId,x]));
   const audio=role==='vocal'?audioSpan(rec):null;
   let maxEvent=0;
   for(const e of rev.eventBrackets){
    requireThat(expectedIds.delete(e?.lineId)&&bound(e.lowerSec)&&bound(e.upperSec)&&e.upperSec>=e.lowerSec,'EVENT_BRACKET_INVALID');
    if(role==='display'){
     const a=pts.get(e.lowerFramePts),b=pts.get(e.upperFramePts);
     requireThat(a&&b&&b.index===a.index+1&&Math.abs(a.ms/1000-e.lowerSec)<1e-9&&Math.abs(b.ms/1000-e.upperSec)<1e-9,'DISPLAY_BRACKET_NOT_ADJACENT_ACTUAL_FRAMES');
    }else{
     requireThat(e.lowerSec>=audio.start-1e-12&&e.upperSec<=audio.end+1e-12&&[e.lowerSec,e.upperSec].every(x=>Math.abs((x-audio.start)*audio.rate-Math.round((x-audio.start)*audio.rate))<1e-5),'VOCAL_BRACKET_NOT_AUDIO_SAMPLE_PTS');
    }
    const elapsedSec=byId.get(e.lineId).elapsedMs/1000,mappedLower=e.lowerSec-rev.recordingToTraceOffsetSec-rev.clockMappingSec,mappedUpper=e.upperSec-rev.recordingToTraceOffsetSec+rev.clockMappingSec;
    requireThat(Number.isFinite(elapsedSec)&&elapsedSec>=mappedLower-1e-12&&elapsedSec<=mappedUpper+1e-12,'OBSERVATION_OUTSIDE_EVENT_BRACKET');
    maxEvent=Math.max(maxEvent,e.upperSec-e.lowerSec);
   }
   requireThat(rev.eventResolutionSec+1e-12>=maxEvent,'EVENT_RESOLUTION_BOUND_TOO_SMALL');
   return {captureId:marker.tag,sourceKind:scope,sourceAuthorized:true,independentObservation:true,methodVerified:true,clockMappingVerified:true,referenceComplete:rev.referenceComplete===true,completeDisplayReviewed:rev.completeDisplayReviewed===true,trace,uncertainty:{clockMappingSec:rev.clockMappingSec,eventResolutionSec:rev.eventResolutionSec,avSkewSec:external.avSkewUpperSec}};
  }
  const vocalCapture=capture(m.vocal,'vocal'),displayCapture=capture(m.display,'display');
  const result=evaluateFormalSyncEvidence({...observations,vocalCapture,displayCapture});
  return {...result,calibrationReview:'operator_attested_independent_reference',environment:m.environment};
 }catch(e){return blocked(/^[A-Z_0-9]+$/.test(e?.message)?e.message:'ARTIFACT_READ_OR_PARSE_FAILED')}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const result=scoreRecordingManifest(process.argv[2]);console.log(JSON.stringify(result,null,2));if(result.state==='not_measured')process.exitCode=2;
}
