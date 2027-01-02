import test from 'node:test';
import assert from 'node:assert/strict';
import {compare} from '../scripts/prc-b19-relative-budget.mjs';
const m={audio:[100,110],display:[120,153],avUpper:20,residual:0,legacyTerms:[70,70,3,3,10,33]};
test('full width includes both signed error tails',()=>assert.equal(compare(m).conservativeWidth,83));
test('exact 100ms boundary',()=>assert.equal(compare({...m,avUpper:28.5}).relativeWithin100,true));
test('comparison budget cannot pass full width gate',()=>{const r=compare({...m,avUpper:29});assert.equal(r.comparisonWithin100,true);assert.equal(r.relativeWithin100,false);assert.equal(r.formalMeasurement,false)});
test('residual uncertainty also applies to both tails',()=>assert.equal(compare({...m,residual:9}).relativeWithin100,false));
test('nonfinite and overflow fail closed',()=>{assert.equal(compare({...m,avUpper:Infinity}).state,'not_measured');assert.equal(compare({...m,avUpper:Number.MAX_VALUE}).state,'not_measured')});
