import test from 'node:test';
import assert from 'node:assert/strict';
import {planIndependentSample,compareIndependentCandidates} from '../prc-sync-comparison.js';
const duration=90;
const reference=Array.from({length:18},(_,i)=>({lineId:'x'+i,text:'synthetic line '+i,vocalStartSec:i*5+1}));
const trackName='Synthetic track',artistName='Synthetic artist';
const sample=planIndependentSample({reference,duration});
const lrc=(rows,shift=0)=>rows.map(r=>{const ms=Math.round((r.vocalStartSec+shift)*1000);return '['+String(Math.floor(ms/60000)).padStart(2,'0')+':'+((ms%60000)/1000).toFixed(3).padStart(6,'0')+']'+r.text;}).join('\n');
const candidate=(id,rows=reference,shift=0,overrides={})=>({id,trackName,artistName,albumName:'Synthetic album',duration,instrumental:false,syncedLyrics:lrc(rows,shift),plainLyrics:null,...overrides});
const compare=(candidates,extra={})=>compareIndependentCandidates({reference,duration,trackName,artistName,sampleIds:sample.map(r=>r.lineId),candidates,...extra});
test('sample fixed before comparison; five first independent lines per actual time third',()=>{
 assert.deepEqual(sample.map(r=>r.lineId),['x0','x1','x2','x3','x4','x6','x7','x8','x9','x10','x12','x13','x14','x15','x16']);
 assert.throws(()=>compare([candidate(1)],{sampleIds:sample.map((r,i)=>i===0?'x5':r.lineId)}),/SAMPLE_NOT_PRECOMMITTED/);
 assert.throws(()=>planIndependentSample({reference:reference.slice(0,15),duration}),/INSUFFICIENT_SECTION/);
});
test('exact content plus timestamps deduplicate; metadata still separate; differences measured',()=>{
 const o=compare([candidate(1),candidate(2,reference,0,{albumName:'Other album'}),candidate(3,reference,0.25)]);
 assert.equal(o.groups.length,2);assert.deepEqual(o.groups[0].ids,[1,2]);
 assert.equal(o.candidates[1].albumName,'Other album');
 assert.equal(o.groups[1].summary.observed,15);assert.equal(o.groups[1].summary.meanAbsoluteDataErrorSec,0.25);
 assert.equal(o.differences[0].matchedCount,18);assert.equal(o.differences[0].rows[0].deltaSec,0.25);
 assert.equal(o.formalMeasurement,false);assert.equal(o.productSelectionAllowed,false);
 assert.ok(!JSON.stringify(o).includes('synthetic line'));
});
test('missing lyrics never contribute zero; marks partial sample',()=>{
 const o=compare([candidate(1,reference.filter((_,i)=>i!==0),0.5)]);
 const g=o.groups[0];assert.equal(g.missingLineCount,1);assert.equal(g.summary.missing,1);assert.equal(g.summary.observed,14);assert.equal(g.summary.complete,false);
 assert.equal(g.sample[0].candidateStartSec,null);assert.equal(g.summary.meanAbsoluteDataErrorSec,0.5);
});
test('identical repeated verse with extra candidate occurrence is ambiguous; no nearest-time guess',()=>{
 const r=reference.map((v,i)=>i===0||i===1?{...v,text:'repeated synthetic'}:v);
 const dup=[r[0],{...r[0],vocalStartSec:3},...r.slice(1)];
 const o=compare([candidate(1,dup)],{reference:r});
 assert.equal(o.groups[0].extraLineCount,1);assert.ok(o.groups[0].summary.ambiguous>=1);assert.equal(o.groups[0].summary.complete,false);
});
test('invalid LRC, instrumental, out-of-bounds or nonzero offset is unusable',()=>{
 const o=compare([candidate(1,reference,0,{syncedLyrics:'bad'}),candidate(2,reference,0,{instrumental:true}),candidate(3,reference,10),candidate(4,reference,0,{syncedLyrics:'[offset:200]\n'+lrc(reference)})]);
 assert.equal(o.groups.length,0);assert.ok(o.candidates.every(c=>c.state==='unusable'));
});
test('metadata version conflict and same-text differing boundaries remain distinct',()=>{
 const o=compare([candidate(1),candidate(2,reference,0,{albumName:'Synthetic Live',syncedLyrics:lrc(reference)+'\n[01:29.000]'})]);
 assert.equal(o.groups.length,2);assert.equal(o.candidates[1].versionHint,'live');
});
test('all unmatched rows yield null metrics, not zero',()=>{
 const o=compare([candidate(1,reference.map(r=>({...r,text:'unrelated'})))]);
 assert.equal(o.groups[0].summary.observed,0);assert.equal(o.groups[0].summary.meanAbsoluteDataErrorSec,null);
});


import {auditOpaqueCandidateDisagreement} from '../prc-sync-comparison.js';
import {inspectSuppliedCandidateIds} from '../prc-sync-observation.js';
test('candidate disagreement uses forced exact line matches and cannot choose a majority or establish truth',async()=>{
 const m=(id)=>({id,trackName,artistName,albumName:'Synthetic album',duration,instrumental:false,rows:[
  {timeMs:1000+(id===3?250:0),lines:['synthetic a']},{timeMs:2000+(id===3?750:0),lines:['synthetic b']},
  ...(id===3?[{timeMs:3000,lines:['synthetic c']}]:[])]});
 const inspection=await inspectSuppliedCandidateIds({ids:[1,2,3],trackName,artistName,allowed:()=>true,getById:async id=>m(id)});
 const result=auditOpaqueCandidateDisagreement({inspection,duration});
 assert.deepEqual(result.groupSizes,[2,1]);assert.equal(result.truthKnown,false);assert.equal(result.formalMeasurement,false);assert.equal(result.productSelectionAllowed,false);
 assert.deepEqual(result.pairs[0],{groupA:1,groupB:2,leftLines:2,rightLines:3,maximumOrderedMatches:2,unambiguousMatches:2,leftUnmatchedCount:0,rightUnmatchedCount:1,ambiguousLeftCount:0,meanAbsoluteDifferenceSec:.5,maxAbsoluteDifferenceSec:.75,sameEmptyBoundaries:true});
 assert.ok(!JSON.stringify(result).includes('synthetic'));assert.equal(auditOpaqueCandidateDisagreement({inspection:{...inspection,state:'stopped'},duration}).state,'unavailable');
});
