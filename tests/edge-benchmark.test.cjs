const test=require('node:test'),assert=require('node:assert/strict');
const {benchmark}=require('../experiments/edge-benchmark.js');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),projection=require('../guest-projection.js');
test('bounded synthetic benchmark returns only measurements',()=>{for(const n of [0,150,1000,5000]){const result=benchmark(n,core,analysis,projection);assert.deepEqual(Object.keys(result),['records','bytes','elapsedMs']);assert.equal(result.records,n);assert.ok(result.bytes>0);assert.ok(result.elapsedMs>=0)}assert.throws(()=>benchmark(5001,core,analysis,projection),RangeError)});
