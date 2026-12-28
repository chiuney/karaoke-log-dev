import test from "node:test";
import assert from "node:assert/strict";
import {convertPitchFrames} from "../prc-pitch-conversion.mjs";
test("merges pitch and preserves rest and timing",()=>{
 assert.deepEqual(convertPitchFrames([[[440,0],2],[[0,0],3],[[440,0],2]],{radius:0}),{lengthMs:70,records:[{start:0,duration:20,pitch:69},{start:50,duration:20,pitch:69}]});
});
test("median suppresses isolated excursion",()=>{
 assert.deepEqual(convertPitchFrames([[[440,0],6],[[880,0],1],[[440,0],6]]).records,[{start:0,duration:130,pitch:69}]);
});
test("rejects malformed and oversized input",()=>{
 for(const input of [[],[[[440],0]],[[[-1],1]],[[[440],360001]],[[[NaN],1]]])assert.throws(()=>convertPitchFrames(input));
});
