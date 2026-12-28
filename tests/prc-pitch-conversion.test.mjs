import test from "node:test";
import assert from "node:assert/strict";
import {convertPitchFrames,correctIsolatedPitch,correctOctavePitch} from "../prc-pitch-conversion.mjs";
test("merges pitch and preserves rest and timing",()=>{
 assert.deepEqual(convertPitchFrames([[[440,0],2],[[0,0],3],[[440,0],2]],{radius:0}),{lengthMs:70,records:[{start:0,duration:20,pitch:69},{start:50,duration:20,pitch:69}]});
});
test("median suppresses isolated excursion",()=>{
 assert.deepEqual(convertPitchFrames([[[440,0],6],[[880,0],1],[[440,0],6]]).records,[{start:0,duration:130,pitch:69}]);
});
test("rejects malformed and oversized input",()=>{
 for(const input of [[],[[[440],0]],[[[-1],1]],[[[440],360001]],[[[NaN],1]]])assert.throws(()=>convertPitchFrames(input));
});

test("D corrects isolated jump but never bridges rests",()=>{
 const a={start:0,duration:200,pitch:60},b={start:200,duration:80,pitch:72},c={start:280,duration:200,pitch:60};
 const result=correctIsolatedPitch({lengthMs:480,records:[a,b,c]});
 assert.deepEqual(result,{lengthMs:480,records:[{start:0,duration:480,pitch:60}],corrected:1,correctedDurationMs:80});
 assert.equal(correctIsolatedPitch({lengthMs:490,records:[a,b,{...c,start:290}]}).corrected,0);
 assert.equal(correctIsolatedPitch({lengthMs:480,records:[a,b,{...c,pitch:61}]}).corrected,0);
 assert.equal(b.pitch,72);
});

test("E folds octave excursions while preserving timing and neighboring steps",()=>{
 const a={start:0,duration:200,pitch:60},n={start:200,duration:150,pitch:73},b={start:350,duration:200,pitch:62};
 const run=(records)=>correctOctavePitch({lengthMs:550,records});
 assert.deepEqual(run([a,n,b]),{lengthMs:550,records:[a,{...n,pitch:61},b],corrected:1,correctedDurationMs:150});
 assert.equal(run([a,{...n,pitch:49},b]).records[1].pitch,61);
 assert.equal(run([a,{...n,pitch:85},b]).records[1].pitch,61);
 assert.equal(run([a,{...n,pitch:68},b]).corrected,0);
 assert.equal(run([a,n,{...b,start:360}]).corrected,0);
 assert.equal(run([a,n,{...b,duration:190}]).corrected,0);
 assert.equal(run([a,{...n,duration:210},{...b,start:410}]).corrected,0);
 assert.equal(n.pitch,73);
});
