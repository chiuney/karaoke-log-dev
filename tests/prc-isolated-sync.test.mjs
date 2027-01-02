
import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateIsolatedSyncCandidates,selectWithContext,deriveVideoContext} from '../prc-video-context.js';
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
 const capped=Array.from({length:20},(_,i)=>item(i+1));
 const cap=evalWith({items:capped});assert.equal(cap.state,'advisory');assert.equal(cap.searchCapReached,true);assert.ok(cap.candidates.every(x=>x.mode==='comparison_only'&&!x.canMeasure));assert.equal(cap.productSelectionAllowed,false);
 const suspect=evalWith({items:[item(),item(2,{id:0})]});assert.equal(suspect.state,'hold');
 const product=selectWithContext({context,response:{state:'ok',generation:1,videoId:id,video:video({snippet:{...video().snippet,title:'Artist / Example (Original Version) (Official Audio)'}})},verifiedChannels:[{channelId:'synthetic',artistName:'Artist',reviewed:true}],items:capped});assert.equal(product.selectedId,null);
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

test('paired-hyphen presentation suffix fixes identity without asserting studio/trust',()=>{
 const v=video({snippet:{...video().snippet,title:'Artist / Example -Music Video-',channelTitle:'Artist Other'},recordingDeclarations:null});
 const response={state:'ok',generation:1,videoId:id,video:v};
 const out=deriveVideoContext({context,response});assert.equal(out.titleMatched,true);assert.equal(out.format,'mv');assert.equal(out.recordingKind,'unknown');
 const r=evalWith({response,items:[item(1,{duration:323}),item(2,{albumName:'Example Remix',duration:344})]});
 assert.equal(r.candidates.length,1);assert.equal(r.candidates[0].versionHint,'remix');assert.equal(r.candidates[0].mode,'comparison_only');assert.equal(r.productSelectionAllowed,false);assert.equal(r.candidates[0].canMeasure,false);
 assert.equal(evalWith({response:{...response,video:{...v,snippet:{...v.snippet,title:'Artist / Example -Unrelated-'}}}}).reason,'SONG_IDENTITY_UNESTABLISHED');
 assert.equal(evalWith({response,expectedKind:'studio',items:[item(2,{albumName:'Example Remix',duration:344})]}).candidates.length,0);
});

test('reviewed release hints propagate through isolated adapter and reject incompatible version',async()=>{
 const hint={trackName:'Example',artistName:'Artist',albumName:'Example Album',kind:'remix',reviewed:true,source:'synthetic review'};
 const options={trackName:'Example',artistName:'Artist',provider:{search:async()=>[item()]},allowed:()=>true,rightsApproved:()=>true,isolatedTrialAllowed:()=>true};
 const args={quotaAvailable:true,newRegistration:true,expectedKind:'studio'};
 const baseline=await createRegistrationEvaluation(options).evaluateIsolatedCandidates([video()],args);
 assert.equal(baseline[0].candidates.length,1);
 const reviewed=await createRegistrationEvaluation({...options,releaseHints:[hint]}).evaluateIsolatedCandidates([video()],args);
 assert.equal(reviewed[0].candidates.length,0);
 assert.equal(reviewed[0].selectedId,null);
 const unreviewed=await createRegistrationEvaluation({...options,releaseHints:[{...hint,reviewed:false}]}).evaluateIsolatedCandidates([video()],args);
 assert.equal(unreviewed[0].candidates.length,1);
});

test('A15 bilingual exploration only enables comparison, never measurement or selection',()=>{
 const artistName='架空歌手',channelId='UC'+'a'.repeat(22),songId='synthetic-song';
 const v=video({snippet:{title:'Example',channelId,channelTitle:'Exampleartist - Topic',liveBroadcastContent:'none'},recordingDeclarations:{album:'Example Album',conflict:false}});
 const evidence={source:'bilingual_topic_search',mode:'comparison_only',identityVerified:false,song:{id:songId,title:'Example',artist:artistName},videoId:id,channelId,alias:'exampleartist',searchStatus:'review_only',seed:{videoId:'bbbbbbbbbbb',channelId:'UC'+'b'.repeat(22),title:'架空歌手 / Example - Music Video -',channelTitle:'架空歌手 Exampleartist'},witness:{videoId:id,channelId,title:'Example',channelTitle:'Exampleartist - Topic'}};
 const run=(es)=>evalWith({context:{...context,artistName},response:{state:'ok',generation:1,videoId:id,video:v},items:[item(1,{artistName})],songId,topicExplorationEvidence:es,playerDurationVerified:true,usableSyncedIds:[1]});
 const r=run([evidence]);assert.equal(r.state,'advisory');assert.equal(r.candidates[0].mode,'comparison_only');assert.equal(r.candidates[0].canMeasure,false);assert.equal(r.selectedId,null);assert.equal(r.productSelectionAllowed,false);
 for(const es of [[],[evidence,evidence],[{...evidence,identityVerified:true}],[{...evidence,channelId:'wrong'}],[{...evidence,song:{...evidence.song,id:'other'}}],[{...evidence,alias:'wrong'}]])assert.equal(run(es).reason,'SONG_IDENTITY_UNESTABLISHED');
});

test('A21 reviewed title alias is scoped and comparison only',()=>{
 const songId='synthetic-song';
 const alias={songId,trackName:'Example',artistName:'Artist',titleAlias:'別名',reviewed:true,source:'synthetic official listing'};
 const response={state:'ok',generation:1,videoId:id,video:video({snippet:{...video().snippet,title:'別名'}})};
 const run=(reviewedSongAliases)=>evalWith({response,songId,reviewedSongAliases,playerDurationVerified:true,usableSyncedIds:[1]});
 const out=run([alias]);assert.equal(out.state,'advisory');assert.equal(out.candidates[0].mode,'comparison_only');assert.equal(out.candidates[0].canMeasure,false);assert.equal(out.selectedId,null);assert.equal(out.productSelectionAllowed,false);
 for(const rows of [[],[{...alias,reviewed:false}],[{...alias,songId:'other'}],[{...alias,source:''}]])assert.equal(run(rows).reason,'SONG_IDENTITY_UNESTABLISHED');
});
test('A21 same artist different title and same title unknown artist remain excluded',()=>{
 const run=(snippet)=>evalWith({response:{state:'ok',generation:1,videoId:id,video:video({snippet:{...video().snippet,...snippet},recordingDeclarations:null})}});
 assert.equal(run({title:'Different Song'}).identityReason,'TRACK_TITLE_UNESTABLISHED');
 assert.equal(run({channelTitle:'Other - Topic'}).identityReason,'ARTIST_IDENTITY_UNESTABLISHED');
});

test('A21 reviewed artist alias cannot authorize measurement or override contradictory artist',()=>{
 const songId='synthetic-song',alias={songId,trackName:'Example',artistName:'Artist',artistAlias:'別名歌手',reviewed:true,source:'synthetic official listing'};
 const run=(declared,rows=[alias])=>evalWith({songId,reviewedSongAliases:rows,response:{state:'ok',generation:1,videoId:id,video:video({snippet:{...video().snippet,channelTitle:'別名歌手 - Topic'},recordingDeclarations:{artist:declared,album:'Example Album'}})},playerDurationVerified:true,usableSyncedIds:[1]});
 const out=run('別名歌手');assert.equal(out.state,'advisory');assert.equal(out.candidates[0].mode,'comparison_only');assert.equal(out.candidates[0].canMeasure,false);
 assert.equal(run('Other').reason,'CONFLICTING_VIDEO_EVIDENCE');
 assert.equal(run('別名歌手',[]).reason,'SONG_IDENTITY_UNESTABLISHED');
});
test('A21 cap and competing leads cannot measure even with player and rows verified',()=>{
 for(const items of [[item(),item(2)],Array.from({length:20},(_,i)=>item(i+1))]){
  const out=evalWith({items,playerDurationVerified:true,usableSyncedIds:items.map(i=>i.id)});
  assert.ok(out.candidates.length>0);assert.ok(out.candidates.every(c=>c.mode==='comparison_only'&&!c.canMeasure));assert.equal(out.productSelectionAllowed,false);
 }
});

test('A21 canonical original version rejects explicit movie version even without expectedKind',()=>{
 const trackName='Example [original ver.]',songId='synthetic-version';
 const alias={songId,trackName,artistName:'Artist',titleAlias:'Example',reviewed:true,source:'synthetic official listing'};
 const v=video({snippet:{...video().snippet,title:'Example (movie ver.)'}});
 const out=evalWith({context:{...context,trackName},songId,reviewedSongAliases:[alias],response:{state:'ok',generation:1,videoId:id,video:v},items:[item(1,{trackName})]});
 assert.equal(out.reason,'CONFLICTING_VIDEO_EVIDENCE');assert.equal(out.identityReason,'REQUESTED_RECORDING_VERSION_CONFLICT');assert.equal(out.productSelectionAllowed,false);
});

test('A22 reviewed lyric alias propagates and remains comparison only',()=>{
 const songId='synthetic-lyrics',alias={songId,trackName:'Example',artistName:'Artist',titleAlias:'別名',reviewed:true,source:'synthetic listing'};
 const args={songId,items:[item(1,{trackName:'別名'})],playerDurationVerified:true,usableSyncedIds:[1]};
 assert.equal(evalWith(args).excluded[0].reason,'SONG_MISMATCH');
 const out=evalWith({...args,reviewedSongAliases:[alias]});
 assert.equal(out.candidates.length,1);assert.equal(out.candidates[0].mode,'comparison_only');assert.equal(out.candidates[0].canMeasure,false);
 assert.equal(evalWith({...args,reviewedSongAliases:[alias],items:[item(1,{trackName:'別名 (movie ver.)'})],expectedKind:'studio'}).candidates.length,0);
});
test('A22 catalog presentation and balanced artist brackets are comparison only',()=>{
 const trackName='Example《本人映像》',artistName='[Artist]';
 const out=evalWith({context:{...context,trackName,artistName},items:[item()],playerDurationVerified:true,usableSyncedIds:[1]});
 assert.equal(out.candidates.length,1);assert.equal(out.candidates[0].mode,'comparison_only');assert.equal(out.candidates[0].canMeasure,false);assert.equal(out.productSelectionAllowed,false);
});
