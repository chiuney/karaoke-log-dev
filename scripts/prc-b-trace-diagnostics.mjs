// B-16 offline clock-receipt diagnostics, no formal synchronization inference.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {auditSyncClockTrace} from '../prc-sync-evidence.js';
const percentile=(a,q)=>a.length?a.slice().sort((x,y)=>x-y)[Math.max(0,Math.ceil(q*a.length)-1)]:null;
const distribution=a=>({count:a.length,minMs:a.length?Math.min(...a):null,medianMs:percentile(a,.5),p95Ms:percentile(a,.95),maxMs:a.length?Math.max(...a):null});
export function summarizeBTrace(trace){
 const clock=auditSyncClockTrace({trace,videoId:trace?.videoId,durationSec:trace?.durationSec});
 if(clock.state!=='clock_only')return {...clock,formalMeasurement:false};
 const gaps=[],forward=[],duplicates=[];let regressions=0,nonPlaying=0,interruptions=0,discontinuous=0;
 for(let i=1;i<trace.samples.length;i++){
  const a=trace.samples[i-1],b=trace.samples[i],dt=b.elapsedMs-a.elapsedMs,dm=b.mediaSec-a.mediaSec;
  gaps.push(dt);
  if(a.state!==1||b.state!==1||a.rate!==1||b.rate!==1){nonPlaying++;continue}
  if(b.discontinuity){discontinuous++;continue}
  if(dm===0)duplicates.push(dt);else if(dm<0)regressions++;else forward.push(dt);
 }
 interruptions=trace.interruptions?.length??null;
 return {state:'diagnostic_only',sampleCount:clock.sampleCount,receiptGap:distribution(gaps),forwardChangedMediaGap:distribution(forward),repeatedMediaGap:distribution(duplicates),regressions,nonPlaying,discontinuous,interruptions,validPairCount:clock.validPairCount,excludedPairCount:clock.excludedPairCount,maxValidGapMs:clock.maxValidGapMs,coverageRatio:clock.coverageRatio,sampleLimitReached:trace.reason==='sample_limit',serializedTraceBytes:Buffer.byteLength(JSON.stringify(trace)),independentClockVerified:false,formalMeasurement:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));console.log(JSON.stringify(summarizeBTrace(data.clockTrace??data),null,2));
}
