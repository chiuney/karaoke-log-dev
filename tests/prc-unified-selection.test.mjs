import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decision,verifyFetchedRows} from '../prc-lyrics-selector.js';
import {selectWithContext} from '../prc-video-context.js';
import {syncedRowIdentityKey} from '../prc-lyrics-identity.js';
import {heldOut,score,candidate,context} from './prc-unified-fixtures.mjs';
test('PM-approved G1 synthetic holdout; not real-provider retrieval or real-song alignment',()=>{
 const result=score(heldOut,c=>selectWithContext({...c,retainFarForManual:true}));
 console.log('G1_SYNTHETIC',JSON.stringify(result));
 assert.equal(result.retrieved,result.positiveCases);
 assert.equal(result.retained,result.positiveCases);
 assert.equal(result.sufficientCorrect,result.sufficient);
 assert.equal(result.wrong,0);assert.equal(result.auto,result.adjudicatedAuto);
 for(const d of result.details.filter(d=>['V05','V07','V09','V10','V11','V12'].includes(d.case)))assert.equal(d.id,null,d.case);
});
const input={...context,video:{id:context.videoId,kind:'studio',duration:200}};
const one=candidate(1),two=candidate(2,{albumName:one.albumName});
const rows=[{timeMs:1000,lines:['架空 A']},{timeMs:2000,lines:['架空 B']}];
const actual=(m,r=rows)=>({...m,rows:r,syncIssue:null});
test('only verified exact parsed rows collapse; metadata-only rivals never disappear',()=>{
 const cases=[one,two],base=decision({...input,items:cases});
 assert.equal(base.selectedId,null);assert.equal(base.candidates.length,2);
 assert.equal(decision({...input,items:cases,verifiedRecords:[actual(one)]}).selectedId,null);
 const good=decision({...input,items:cases,verifiedRecords:[actual(one),actual(two)]});
 assert.deepEqual(good.candidates.map(c=>c.duplicateIds),[[1,2]]);assert.equal(good.selectedId,1);
 for(const divergent of [[...rows.slice(0,1),{...rows[1],timeMs:2001}],[...rows.slice(0,1),{...rows[1],lines:['架空 C']}],[...rows,{timeMs:3000,lines:[]}],[rows[0]],[...rows].reverse()]){
  const r=decision({...input,items:cases,verifiedRecords:[actual(one),actual(two,divergent)]});assert.equal(r.candidates.length,2);assert.equal(r.selectedId,null);
 }
 const conflict=decision({...input,items:[one,two],verifiedRecords:[actual(one),actual(two),actual(two)]});assert.equal(conflict.candidates.length,2);assert.equal(conflict.selectedId,null);
 const unknown={...input,video:{...input.video,kind:'unknown'}},variant=candidate(2,{albumName:'架空 Live'});
 assert.equal(decision({...unknown,items:[one,variant],verifiedRecords:[actual(one),actual(variant)]}).candidates.length,2);
});
test('actual rows and metadata must be valid; exact text normalization only',()=>{
 assert.ok(verifyFetchedRows(one,actual(one),200));assert.ok(!verifyFetchedRows(one,actual(one,[rows[0]]),200));
 assert.ok(!verifyFetchedRows(one,actual(one,[rows[0],{timeMs:200001,lines:['架空 B']}]),200));
 assert.ok(!verifyFetchedRows(one,{...actual(one),syncIssue:'INVALID_LRC_LINE'},200));
 assert.ok(!verifyFetchedRows(one,{...actual(one),albumName:'different'},200));
 assert.equal(syncedRowIdentityKey([{timeMs:1,lines:[' e\u0301 ']}],200),syncedRowIdentityKey([{timeMs:1,lines:['é']}],200));
 assert.notEqual(syncedRowIdentityKey(rows,200),syncedRowIdentityKey([...rows,{timeMs:3000,lines:[]}],200));
});

test('release hints require explicit review and nonblank provenance',()=>{
 const hint={trackName:one.trackName,artistName:one.artistName,albumName:one.albumName,kind:'remix',source:'synthetic release evidence'};
 const base=decision({...input,items:[one]});
 assert.equal(base.selectedId,one.id);
 for(const releaseHints of [[hint],[{...hint,reviewed:false}],[{...hint,reviewed:true,source:'   '}],[null],null]){
  assert.deepEqual(decision({...input,items:[one],releaseHints}),base);
 }
 const reviewed=decision({...input,items:[one],releaseHints:[{...hint,reviewed:true}]});
 assert.equal(reviewed.selectedId,null);
 assert.equal(reviewed.excluded[0].reason,'OTHER_VERSION');
});
