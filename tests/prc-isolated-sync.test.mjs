
import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateIsolatedSyncCandidates,selectWithContext} from '../prc-video-context.js';
import {createRegistrationEvaluation} from '../prc-registration-evaluation.js';
const id='abcdefghijk',context={videoId:id,generation:1,trackName:'Example',artistName:'Artist',duration:342};
const item=(id=1,extra={})=>({id,trackName:'Example',artistName:'Artist',albumName:'Example Album',duration:342,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true,...extra});
const video=(extra={})=>({id,status:{privacyStatus:'public',embeddable:true},snippet:{title:'Example',channelId:'synthetic',channelTitle:'Artist - Topic',liveBroadcastContent:'none'},recordingDeclarations:{source:'uploader_description',artist:'Artist',album:'Example Album',conflict:false},contentDetails:{duration:'PT5M42S'},...extra});
const evalWith=(o={})=>evaluateIsolatedSyncCandidates({context,response:{state:'ok',generation:1,videoId:id,video:video()},items:[item()],isolated:true,authorized:true,rightsApproved:true,quotaAvailable:true,newRegistration:true,...o});
test('unconfirmed provider may yield advisory leads but never product selection',()=>{
 const result=evalWith();
 assert.equal(result.state,'advisory');assert.equal(result.selectedId,null);assert.equal(result.productSelectionAllowed,false);
 assert.equal(result.candidates[0].providerTrust,'unconfirmed');assert.equal(result.candidates[0].canMeasure,false);
 assert.equal(result.candidates[0].requiresPlayerVerification,true);assert.equal(result.candidates[0].requiresUsableRowsVerification,true);
});
test('actual player and usable rows required independently before measurement',()=>{
 const result=evalWith({playerDurationVerified:true,usableSyncedIds:[1]});
 assert.equal(result.candidates[0].canMeasure,true);
 assert.equal(evalWith({playerDurationVerified:true}).candidates[0].canMeasure,false);
 assert.equal(evalWith({usableSyncedIds:[1]}).candidates[0].canMeasure,false);
});
test('isolation and authorization individually fail closed',()=>{
 for(const k of ['isolated','authorized','rightsApproved','quotaAvailable','newRegistration'])assert.equal(evalWith({[k]:false}).state,'blocked');
});
test('duration missing, invalid or inconsistent never qualifies',()=>{
 for(const duration of [undefined,'PT0S','bad']){
  const r=evalWith({response:{state:'ok',generation:1,videoId:id,video:video({contentDetails:{duration}})}});
  assert.equal(r.state,'hold');
 }
 assert.equal(evalWith({playerDurationVerified:true,context:{...context,duration:345}}).state,'excluded');
 assert.equal(evalWith({items:[item(1,{duration:345})]}).candidates.length,0);
});
test('unknown recording and candidate competition are comparison only',()=>{
 const v=video({recordingDeclarations:null});
 const r=evalWith({response:{state:'ok',generation:1,videoId:id,video:v}});
 assert.equal(r.candidates[0].mode,'comparison_only');
 const c=evalWith({items:[item(),item(2)]});assert.equal(c.candidates.length,2);assert.ok(c.candidates.every(x=>x.mode==='comparison_only'));
});
test('explicit version contradiction and artist mismatch excluded',()=>{
 const v=video({recordingDeclarations:{artist:'Artist',album:'Example Album',version:'Live',conflict:false}});
 assert.equal(evalWith({response:{state:'ok',generation:1,videoId:id,video:v},expectedKind:'studio'}).state,'excluded');
 const r=evalWith({response:{state:'ok',generation:1,videoId:id,video:v},items:[item(1,{albumName:'Example Remix'})]});
 assert.equal(r.candidates.length,0);assert.equal(r.excluded.at(-1).reason,'VERSION_LABEL_CONFLICT');
 assert.equal(evalWith({response:{state:'ok',generation:1,videoId:id,video:video({recordingDeclarations:{artist:'Other'}})}}).state,'excluded');
});
test('private or live material, stale and incomplete search cannot qualify',()=>{
 for(const v of [video({status:{privacyStatus:'private',embeddable:true}}),video({snippet:{...video().snippet,liveBroadcastContent:'live'}})])assert.equal(evalWith({response:{state:'ok',generation:1,videoId:id,video:v}}).state,'excluded');
 assert.equal(evalWith({response:{state:'ok',generation:2,videoId:id,video:video()}}).state,'hold');
 assert.equal(evalWith({items:Array.from({length:20},(_,i)=>item(i+1))}).state,'hold');
});
test('product selector still holds untrusted bare title',()=>{
 const r=selectWithContext({context,response:{state:'ok',generation:1,videoId:id,video:video()},items:[item()]});assert.equal(r.selectedId,null);
});
test('registration adapter default blocks; allowed isolated advisory reuses metadata request',async()=>{
 let calls=0;const options={trackName:'Example',artistName:'Artist',provider:{search:async()=>{calls++;return [item()];},getById:()=>assert.fail('body retrieval')},allowed:()=>true,rightsApproved:()=>true};
 const defaultAdapter=createRegistrationEvaluation(options);
 assert.deepEqual(await defaultAdapter.evaluateIsolatedCandidates([video()],{quotaAvailable:true,newRegistration:true}),[]);assert.equal(calls,0);
 const adapter=createRegistrationEvaluation({...options,isolatedTrialAllowed:()=>true});
 assert.equal(await adapter.evaluateCandidates([video()]),null);
 assert.equal((await adapter.evaluateIsolatedCandidates([video()],{quotaAvailable:true,newRegistration:true}))[0].state,'advisory');assert.equal(calls,1);
});

test('multiple video leads remain comparison only; no product selection',async()=>{
 const adapter=createRegistrationEvaluation({trackName:'Example',artistName:'Artist',provider:{search:async()=>[item()]},allowed:()=>true,rightsApproved:()=>true,isolatedTrialAllowed:()=>true});
 const results=await adapter.evaluateIsolatedCandidates([video(),video({id:'zyxwvutsrqp'})],{quotaAvailable:true,newRegistration:true});
 assert.equal(results.length,2);assert.ok(results.every(r=>r.productSelectionAllowed===false&&r.candidates.every(c=>c.mode==='comparison_only')));
});
