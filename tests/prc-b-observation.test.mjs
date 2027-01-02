import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSyncClockTrace} from '../prc-sync-observation.js';
const sample=(time,state=1)=>({videoId:'abcdefghijk',duration:900,time,state,rate:1});
test('unthrottled receive path retains duplicates, gaps and interruption without formal inference',()=>{
 let t=0;const tr=createSyncClockTrace({now:()=>t,minGapMs:0,maxSamples:30000});
 for(const [at,media] of [[0,0],[10,0],[20,.02],[20,.02],[40,.04],[120,.12]]){t=at;assert.equal(tr.add(sample(media)),true)}
 t=130;tr.interrupt('stale');t=140;tr.add(sample(.14));tr.stop();
 const r=tr.exportTrace();assert.equal(r.samples.length,7);assert.deepEqual(r.samples.map(s=>s.gapMs),[null,10,10,0,20,80,20]);
 assert.equal(r.samples[1].mediaSec,r.samples[0].mediaSec);assert.equal(r.samples.at(-1).discontinuity,true);assert.equal(r.interruptions.length,1);assert.equal(r.formalMeasurement,false);
 console.log(JSON.stringify({samples:r.samples.length,gaps:r.samples.map(s=>s.gapMs),duplicateMedia:r.samples[1].mediaSec===r.samples[0].mediaSec,formalMeasurement:r.formalMeasurement}));
});
test('30,000 samples preserve first and last saved observation; overflow stops without replacement',()=>{
 let t=0;const tr=createSyncClockTrace({now:()=>t,minGapMs:0,maxSamples:30000});
 for(let i=0;i<30000;i++){t=i*10;assert.equal(tr.add(sample(t/1000)),true)}
 t+=10;assert.equal(tr.add(sample(t/1000)),false);
 const r=tr.exportTrace();assert.equal(r.samples.length,30000);assert.equal(r.samples[0].elapsedMs,0);assert.equal(r.samples.at(-1).elapsedMs,299990);assert.equal(r.reason,'sample_limit');assert.equal(r.stopped,true);assert.equal(r.formalMeasurement,false);
 console.log(JSON.stringify({samples:r.samples.length,firstMs:r.samples[0].elapsedMs,lastMs:r.samples.at(-1).elapsedMs,bytes:Buffer.byteLength(JSON.stringify(r)),reason:r.reason}));
});
