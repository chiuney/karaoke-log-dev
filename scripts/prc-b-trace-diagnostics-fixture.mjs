import assert from 'node:assert/strict';
import {createSyncClockTrace} from '../prc-sync-observation.js';
import {summarizeBTrace} from './prc-b-trace-diagnostics.mjs';
let t=0;const tr=createSyncClockTrace({now:()=>t,minGapMs:0,maxSamples:30000});
for(const [at,media] of [[0,0],[30,0],[60,.06],[90,.06],[120,.12],[200,.2]]){t=at;tr.add({videoId:'abcdefghijk',duration:1,time:media,state:1,rate:1})}
tr.stop();const r=summarizeBTrace(tr.exportTrace());
assert.equal(r.receiptGap.count,5);assert.equal(r.receiptGap.medianMs,30);assert.equal(r.receiptGap.maxMs,80);assert.equal(r.forwardChangedMediaGap.count,3);assert.equal(r.repeatedMediaGap.count,2);assert.equal(r.validPairCount,3);assert.equal(r.formalMeasurement,false);assert.equal(r.independentClockVerified,false);
console.log(JSON.stringify(r));console.log('PASS duplicate media and received gaps separated from valid pairs; not independent precision');
