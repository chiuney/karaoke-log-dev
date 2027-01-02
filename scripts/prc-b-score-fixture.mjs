// Integration proof for new adapter: all media and reference conditions generated locally.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {prepareIndependentSample} from '../prc-sync-evidence.js';
import {scoreRecordingManifest} from './prc-b-score-recording.mjs';
const out=path.resolve(process.argv[2]||'artifacts/prc-b-score'),cal=path.resolve(process.argv[3]||'artifacts/prc-b-binding');
fs.mkdirSync(out,{recursive:true});
const file=n=>path.join(out,n),write=(p,x)=>fs.writeFileSync(p,JSON.stringify(x,null,2)),hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const beginnings=[1,2,3,4,5,11,12,13,14,15,21,22,23,24,25],rec=file('score.nut');
const enable=beginnings.map(t=>`between(t,${t+.1},${t+.19})`).join('+');
const audio=beginnings.map(t=>`between(t\\,${t}\\,${t+.08})`).join('+');
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i',`color=c=black:s=64x64:r=100:d=30,drawbox=x=0:y=0:w=64:h=64:color=white:t=fill:enable='${enable}'`,'-f','lavfi','-i',`aevalsrc=0.2*sin(2*PI*1000*t)*(${audio}):s=48000:d=30`,'-c:v','ffv1','-c:a','pcm_s16le','-shortest','-f','nut',rec]);
const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_streams','-show_frames','-show_entries','stream=time_base:frame=pts','-of','json',rec]));
const ptsAt=sec=>Number(probe.frames[Math.round(sec*100)].pts);
const videoId='abcdefghijk',durationSec=30,sourceKind='synthetic',environment='synthetic',deviceKey='synthetic-fixture',tag='1234-5678-9ABC-DEF0';
const trace={schema:'prc-sync-clock-trace-v1',videoId,durationSec,stopped:true,reason:'player_ended',interruptions:[],formalMeasurement:false,samples:Array.from({length:1501},(_,i)=>({elapsedMs:i*20,mediaSec:i/50,durationSec,state:1,rate:1,gapMs:i?20:null,discontinuity:false}))};
const tracePath=file('sync.json');write(tracePath,{schema:'prc-sync-observation-v1',formalMeasurement:false,capture:{schema:'prc-sync-capture-marker-v1',tag,anchorDisplay:'logged-sample-v1'},clockTrace:trace});
const reference=beginnings.map((s,i)=>({lineId:'synthetic-'+i,text:'synthetic event '+i,vocalStartSec:s,elapsedMs:s*1000}));
const plan=prepareIndependentSample({reference,videoId,durationSec,captureId:tag});
const displayRows=reference.map(r=>({lineId:r.lineId,state:'observed',displayStartSec:r.vocalStartSec+.1,elapsedMs:r.elapsedMs+100,lineMatched:true}));
const observations=file('observations.json');write(observations,{schema:'prc-b-independent-observations-v1',sourceKind,videoId,durationSec,reference,plan,displayRows,planCommittedBeforeCandidateReview:true,manualCorrectionUsed:false,perSongPreparationUsed:false});
const independentReference=file('independent.json');write(independentReference,{sourceKind,knownSyntheticConstruction:true,knownRecordingToTraceOffsetSec:0,knownDisplayLagSec:.1,knownCalibrationLagSec:.03,fixtureOnly:true});
const diagnostic=path.join(cal,'binding-result.json'),independentReview=file('independent-review.json');
const external={schema:'prc-b-independent-calibration-review-v1',sourceKind,environment,deviceKey,diagnosticSha256:hash(diagnostic),independentReferenceSha256:hash(independentReference),reviewed:true,sameDeviceAndCaptureMethod:true,physicalReferenceIndependent:true,reviewerId:'synthetic-generator',avSkewUpperSec:.005,method:'synthetic_known_reference'};
write(independentReview,external);
const anchors=[2,4,12,14,22,24].map(sec=>({tag,index:sec*50+1,elapsedMs:(sec*1000).toFixed(3),mediaSec:sec.toFixed(3),durationSec:durationSec.toFixed(3),framePts:ptsAt(sec)}));
const common={schema:'prc-b-capture-review-v1',sourceKind,environment,deviceKey,recordingSha256:hash(rec),traceSha256:hash(tracePath),observationsSha256:hash(observations),clockReferenceSha256:hash(independentReference),calibrationDiagnosticSha256:hash(diagnostic),reviewerId:'synthetic-generator',sourceAuthorized:true,independentObservation:true,methodVerified:true,clockMappingVerified:true,clockMappingSec:.005,recordingToTraceOffsetSec:0,anchors};
const vocal={...common,role:'vocal',referenceComplete:true,eventResolutionSec:.002,eventBrackets:reference.map(r=>({lineId:r.lineId,lowerSec:r.vocalStartSec-.001,upperSec:r.vocalStartSec+.001}))};
const display={...common,role:'display',completeDisplayReviewed:true,eventResolutionSec:.01,eventBrackets:displayRows.map(r=>({lineId:r.lineId,lowerSec:r.displayStartSec-.01,upperSec:r.displayStartSec,lowerFramePts:ptsAt(r.displayStartSec-.01),upperFramePts:ptsAt(r.displayStartSec)}))};
const vp=file('vocal-review.json'),dp=file('display-review.json');write(vp,vocal);write(dp,display);
const manifest={schema:'prc-b-score-manifest-v1',sourceKind,environment,deviceKey,calibration:{diagnostic,recording:path.join(cal,'tagged.nut'),trace:path.join(cal,'trace.json'),frameReview:path.join(cal,'review.json'),independentReference,independentReview},observations,vocal:{recording:rec,trace:tracePath,review:vp,clockReference:independentReference},display:{recording:rec,trace:tracePath,review:dp,clockReference:independentReference}};
const mp=file('manifest.json');write(mp,manifest);
const result=scoreRecordingManifest(mp);
console.log(JSON.stringify({test:'qualified synthetic 15 rows',state:result.state,reason:result.reason,formalMeasurement:result.formalMeasurement,observedCount:result.observedCount,uncertainty:result.observationUncertaintySec,mae:result.meanAbsoluteError,max:result.maxAbsoluteError}));
assert.equal(result.state,'pass');assert.equal(result.formalMeasurement,false);assert.equal(result.observedCount,15);assert.ok(Math.abs(result.meanAbsoluteError-.1)<1e-9);assert.ok(Math.abs(result.observationUncertaintySec-.072)<1e-9);
write(file('score-result.json'),result);
const cases=[
 ['missing independent reference approval',independentReview,external,x=>{x.physicalReferenceIndependent=false},'INDEPENDENT_AV_BOUND_REQUIRED'],
 ['external AV bound over budget',independentReview,external,x=>{x.avSkewUpperSec=.025},'METHOD_UNVERIFIED'],
 ['frame PTS not present',vp,vocal,x=>{x.anchors[0].framePts+=1},'ANCHOR_NOT_ACTUAL_FRAME_PTS'],
 ['mismatched visible tag',vp,vocal,x=>{x.anchors[0].tag='0000-0000-0000-0000'},'CAPTURE_ANCHOR_CORRESPONDENCE_FAILED'],
 ['wrong independent time mapping',vp,vocal,x=>{x.recordingToTraceOffsetSec=.2},'ANCHOR_OUTSIDE_REVIEWED_MAPPING'],
 ['nonadjacent display frames',dp,display,x=>{x.eventBrackets[0].lowerSec-=.01;x.eventBrackets[0].lowerFramePts=ptsAt(x.eventBrackets[0].lowerSec)},'DISPLAY_BRACKET_NOT_ADJACENT_ACTUAL_FRAMES'],
 ['unrelated vocal PTS bracket',vp,vocal,x=>{x.eventBrackets[0].lowerSec+=.5;x.eventBrackets[0].upperSec+=.5},'OBSERVATION_OUTSIDE_EVENT_BRACKET'],
 ['too-small display resolution',dp,display,x=>{x.eventResolutionSec=.001},'EVENT_RESOLUTION_BOUND_TOO_SMALL'],
 ['synthetic as authorized recording',mp,manifest,x=>{x.sourceKind='authorized_recording';x.environment='iphone_safari'},'INDEPENDENT_AV_BOUND_REQUIRED']
];
for(const [name,p,original,change,reason] of cases){
 const x=structuredClone(original);change(x);write(p,x);const r=scoreRecordingManifest(mp);write(p,original);
 assert.equal(r.state,'not_measured',name);assert.equal(r.reason,reason,name);assert.equal(r.formalMeasurement,false,name);
 console.log(JSON.stringify({test:name,state:r.state,reason:r.reason,formalMeasurement:r.formalMeasurement}));
}
