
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
 const results=await adapter.evaluateIsolatedCandidates([video(),video({id:'zyxwvutsrqp'})],{quotaAvailable:true,newRegistration:true,playerDurations:{[id]:342,zyxwvutsrqp:342},usableSyncedIdsByVideo:{[id]:[1],zyxwvutsrqp:[1]}});
 assert.equal(results.length,2);assert.ok(results.every(r=>r.productSelectionAllowed===false&&r.candidates.length===1&&r.candidates.every(c=>c.mode==='comparison_only'&&c.canMeasure===false)));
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

// UNI-33 captured video inputs; lyric provider input was not captured.
const a22Observed=[{"trackName":"Run Away","artistName":"[Alexandros]","results":[{"video":{"id":"hWiki8UOImY","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"[Alexandros] - Run Away (MV) @ALEXANDROSchannel","channelId":"UCtujx899kMGXfznLufWhfJQ","liveBroadcastContent":"none","channelTitle":"UK.PROJECT official"},"recordingDeclarations":{"source":"uploader_description","artist":null,"album":null,"distributor":null,"publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT5M27S"}},"evaluation":{"state":"excluded","reason":"SONG_IDENTITY_UNESTABLISHED","selectedId":null,"productSelectionAllowed":false,"candidates":[],"excluded":[],"identityDiagnostics":{"titleMatched":false,"artistSupported":false,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false},"identityReason":"TRACK_TITLE_UNESTABLISHED"}},{"video":{"id":"bhaSkKcesL4","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"[Alexandros] Run Away","channelId":"UCq49MOs02O74e7m3aOr2GMA","liveBroadcastContent":"none","channelTitle":"0101 K"},"recordingDeclarations":{"source":"uploader_description","artist":null,"album":null,"distributor":null,"publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT4M23S"}},"evaluation":{"state":"excluded","reason":"SONG_IDENTITY_UNESTABLISHED","selectedId":null,"productSelectionAllowed":false,"candidates":[],"excluded":[],"identityDiagnostics":{"titleMatched":false,"artistSupported":false,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false},"identityReason":"TRACK_TITLE_UNESTABLISHED"}}]},{"trackName":"ネタンデルタール人","artistName":"back number","results":[{"video":{"id":"a8rWWGdg2pw","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"Netanderthal Jin","channelId":"UCLaXRRveiqGTmGJOsd7qpSw","liveBroadcastContent":"none","channelTitle":"back number - Topic"},"recordingDeclarations":{"source":"uploader_description","artist":"back number","album":"Love Story","distributor":"Universal Music Group","publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT3M56S"}},"evaluation":{"state":"excluded","reason":"SONG_IDENTITY_UNESTABLISHED","selectedId":null,"productSelectionAllowed":false,"candidates":[],"excluded":[],"identityDiagnostics":{"titleMatched":false,"artistSupported":true,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false},"identityReason":"TRACK_TITLE_UNESTABLISHED"}},{"video":{"id":"eQZRuAlGW6g","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"Summer Wonderland","channelId":"UCLaXRRveiqGTmGJOsd7qpSw","liveBroadcastContent":"none","channelTitle":"back number - Topic"},"recordingDeclarations":{"source":"uploader_description","artist":"back number","album":"Magic","distributor":"Universal Music Group","publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT3M39S"}},"evaluation":{"state":"excluded","reason":"SONG_IDENTITY_UNESTABLISHED","selectedId":null,"productSelectionAllowed":false,"candidates":[],"excluded":[],"identityDiagnostics":{"titleMatched":false,"artistSupported":true,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false},"identityReason":"TRACK_TITLE_UNESTABLISHED"}},{"video":{"id":"HlDhfHTaxMo","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"Yumenanodeareba","channelId":"UCLaXRRveiqGTmGJOsd7qpSw","liveBroadcastContent":"none","channelTitle":"back number - Topic"},"recordingDeclarations":{"source":"uploader_description","artist":"back number","album":"Mabataki","distributor":"Universal Music Group","publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT4M17S"}},"evaluation":{"state":"excluded","reason":"SONG_IDENTITY_UNESTABLISHED","selectedId":null,"productSelectionAllowed":false,"candidates":[],"excluded":[],"identityDiagnostics":{"titleMatched":false,"artistSupported":true,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false},"identityReason":"TRACK_TITLE_UNESTABLISHED"}},{"video":{"id":"3XnYdMkV9X8","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"Map of Paradise","channelId":"UCLaXRRveiqGTmGJOsd7qpSw","liveBroadcastContent":"none","channelTitle":"back number - Topic"},"recordingDeclarations":{"source":"uploader_description","artist":"back number","album":"to new lovers","distributor":"Universal Music Group","publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT4M24S"}},"evaluation":{"state":"excluded","reason":"SONG_IDENTITY_UNESTABLISHED","selectedId":null,"productSelectionAllowed":false,"candidates":[],"excluded":[],"identityDiagnostics":{"titleMatched":false,"artistSupported":true,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false},"identityReason":"TRACK_TITLE_UNESTABLISHED"}},{"video":{"id":"T0jZGhaaYYk","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"Super Star Ni Nattara","channelId":"UCLaXRRveiqGTmGJOsd7qpSw","liveBroadcastContent":"none","channelTitle":"back number - Topic"},"recordingDeclarations":{"source":"uploader_description","artist":"back number","album":"Super Star","distributor":"Universal Music Group","publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT4M25S"}},"evaluation":{"state":"excluded","reason":"SONG_IDENTITY_UNESTABLISHED","selectedId":null,"productSelectionAllowed":false,"candidates":[],"excluded":[],"identityDiagnostics":{"titleMatched":false,"artistSupported":true,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false},"identityReason":"TRACK_TITLE_UNESTABLISHED"}}]},{"trackName":"スパークル [original ver.]","artistName":"RADWIMPS","results":[{"video":{"id":"ng203_KW-6s","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"Sparkle","channelId":"UCT418-ChE6rgGuQlqzFsKZA","liveBroadcastContent":"none","channelTitle":"Radwimps - Topic"},"recordingDeclarations":{"source":"uploader_description","artist":"Radwimps","album":"Human Bloom","distributor":"Universal Music Group","publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT6M51S"}},"evaluation":{"state":"hold","reason":"NO_COMPATIBLE_CANDIDATE","selectedId":null,"productSelectionAllowed":false,"searchCapReached":false,"candidates":[],"excluded":[{"id":42718420,"reason":"SONG_MISMATCH"}],"identityDiagnostics":{"titleMatched":true,"artistSupported":true,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":true}}}]},{"trackName":"ミュージック","artistName":"サカナクション","results":[{"video":{"id":"z2TNnnQbGJs","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"サカナクション / ミュージック　-Music Video-","channelId":"UCli_j3KPGhsF1Mv1AK17UPA","liveBroadcastContent":"none","channelTitle":"サカナクション sakanaction"},"recordingDeclarations":{"source":"uploader_description","artist":null,"album":null,"distributor":null,"publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT5M42S"}},"evaluation":{"state":"hold","reason":"NO_COMPATIBLE_CANDIDATE","selectedId":null,"productSelectionAllowed":false,"searchCapReached":true,"candidates":[],"excluded":[{"id":30194398,"reason":"DURATION_FAR"},{"id":31829032,"reason":"SUSPECT_ALBUM"},{"id":35911605,"reason":"DURATION_FAR"},{"id":2860205,"reason":"VERSION_LABEL_CONFLICT"},{"id":31509819,"reason":"VERSION_LABEL_CONFLICT"}],"identityDiagnostics":{"titleMatched":true,"artistSupported":false,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false}}},{"video":{"id":"IsZAevIfvM0","status":{"privacyStatus":"public","embeddable":true},"snippet":{"title":"ミュージック","channelId":"UCtHYsFMAI733Qy6Es3wDU6g","liveBroadcastContent":"none","channelTitle":"sakanaction - Topic"},"recordingDeclarations":{"source":"uploader_description","artist":null,"album":null,"distributor":"Victor Entertainment, Inc.","publisher":null,"label":null,"provider":null,"version":null,"conflict":false},"contentDetails":{"duration":"PT5M23S"}},"evaluation":{"state":"advisory","reason":"ISOLATED_LEADS_ONLY","selectedId":null,"productSelectionAllowed":false,"searchCapReached":true,"candidates":[{"id":1883831,"videoId":"IsZAevIfvM0","band":"near","apiDuration":323,"playerDuration":null,"lyricDuration":323,"versionHint":"unmarked","albumMatch":false,"versionMatch":false,"providerTrust":"unconfirmed","evidenceSource":"bilingual_topic_search","mode":"comparison_only","canMeasure":false,"requiresPlayerVerification":true,"requiresUsableRowsVerification":true},{"id":11373028,"videoId":"IsZAevIfvM0","band":"near","apiDuration":323,"playerDuration":null,"lyricDuration":323,"versionHint":"unmarked","albumMatch":false,"versionMatch":false,"providerTrust":"unconfirmed","evidenceSource":"bilingual_topic_search","mode":"comparison_only","canMeasure":false,"requiresPlayerVerification":true,"requiresUsableRowsVerification":true},{"id":14530535,"videoId":"IsZAevIfvM0","band":"near","apiDuration":323,"playerDuration":null,"lyricDuration":323,"versionHint":"unmarked","albumMatch":false,"versionMatch":false,"providerTrust":"unconfirmed","evidenceSource":"bilingual_topic_search","mode":"comparison_only","canMeasure":false,"requiresPlayerVerification":true,"requiresUsableRowsVerification":true},{"id":25784345,"videoId":"IsZAevIfvM0","band":"near","apiDuration":323,"playerDuration":null,"lyricDuration":323,"versionHint":"unmarked","albumMatch":false,"versionMatch":false,"providerTrust":"unconfirmed","evidenceSource":"bilingual_topic_search","mode":"comparison_only","canMeasure":false,"requiresPlayerVerification":true,"requiresUsableRowsVerification":true},{"id":41808421,"videoId":"IsZAevIfvM0","band":"near","apiDuration":323,"playerDuration":null,"lyricDuration":323,"versionHint":"unmarked","albumMatch":false,"versionMatch":false,"providerTrust":"unconfirmed","evidenceSource":"bilingual_topic_search","mode":"comparison_only","canMeasure":false,"requiresPlayerVerification":true,"requiresUsableRowsVerification":true},{"id":19489681,"videoId":"IsZAevIfvM0","band":"near","apiDuration":323,"playerDuration":null,"lyricDuration":323.0000128,"versionHint":"unmarked","albumMatch":false,"versionMatch":false,"providerTrust":"unconfirmed","evidenceSource":"bilingual_topic_search","mode":"comparison_only","canMeasure":false,"requiresPlayerVerification":true,"requiresUsableRowsVerification":true},{"id":24933622,"videoId":"IsZAevIfvM0","band":"near","apiDuration":323,"playerDuration":null,"lyricDuration":323.733333,"versionHint":"unmarked","albumMatch":false,"versionMatch":false,"providerTrust":"unconfirmed","evidenceSource":"bilingual_topic_search","mode":"comparison_only","canMeasure":false,"requiresPlayerVerification":true,"requiresUsableRowsVerification":true},{"id":39829737,"videoId":"IsZAevIfvM0","band":"near","apiDuration":323,"playerDuration":null,"lyricDuration":322,"versionHint":"unmarked","albumMatch":false,"versionMatch":false,"providerTrust":"unconfirmed","evidenceSource":"bilingual_topic_search","mode":"comparison_only","canMeasure":false,"requiresPlayerVerification":true,"requiresUsableRowsVerification":true}],"excluded":[{"id":30194398,"reason":"DURATION_FAR"},{"id":31829032,"reason":"SUSPECT_ALBUM"},{"id":35911605,"reason":"DURATION_FAR"},{"id":26997986,"reason":"DURATION_FAR"}],"identityDiagnostics":{"titleMatched":true,"artistSupported":true,"artistConflict":false,"aliasArtistSupported":false,"recordingIdentityVerified":false,"reviewedAliasTitleMatched":false}},"topicExplorationEvidence":{"source":"bilingual_topic_search","mode":"comparison_only","identityVerified":false,"song":{"id":"66b38838-1ba7-40f5-a42d-48b73af54a84","title":"ミュージック","artist":"サカナクション"},"videoId":"IsZAevIfvM0","channelId":"UCtHYsFMAI733Qy6Es3wDU6g","alias":"sakanaction","searchStatus":"review_only","seed":{"videoId":"z2TNnnQbGJs","channelId":"UCli_j3KPGhsF1Mv1AK17UPA","title":"サカナクション / ミュージック　-Music Video-","channelTitle":"サカナクション sakanaction"},"witness":{"videoId":"WWNYtiEsnLs","channelId":"UCtHYsFMAI733Qy6Es3wDU6g","title":"ミュージック（Cornelius Remix）","channelTitle":"sakanaction - Topic"}}}]}];
test('A22 UNI33 observed Run Away titles parse without proving recording identity',()=>{
 const f=a22Observed.find(x=>x.trackName==='Run Away');
 for(const x of f.results){const out=evalWith({context:{...context,videoId:x.video.id,trackName:f.trackName,artistName:f.artistName},response:{state:'ok',generation:1,videoId:x.video.id,video:x.video},items:[]});assert.equal(out.identityDiagnostics.titleMatched,true);assert.equal(out.productSelectionAllowed,false);assert.equal(out.selectedId,null);assert.equal(out.identityDiagnostics.recordingIdentityVerified,false);}
});
test('A22 UNI33 unrelated same artist titles stay excluded',()=>{
 const f=a22Observed.find(x=>x.artistName==='back number');for(const x of f.results.slice(1)){const out=evalWith({context:{...context,videoId:x.video.id,trackName:f.trackName,artistName:f.artistName},response:{state:'ok',generation:1,videoId:x.video.id,video:x.video},items:[]});assert.equal(out.identityReason,'TRACK_TITLE_UNESTABLISHED');assert.equal(out.productSelectionAllowed,false);}
});

test('A23 observed bilingual title is comparison evidence only',()=>{
 const f=a22Observed.find(x=>x.artistName==='back number'),songId='a23-fixture';
 const alias={songId,trackName:f.trackName,artistName:f.artistName,titleAlias:'Netanderthal Jin',reviewed:true,source:'fixture reviewed listing'};
 for(const [i,x] of f.results.entries()){
 const out=evalWith({songId,reviewedSongAliases:[alias],context:{...context,videoId:x.video.id,trackName:f.trackName,artistName:f.artistName},response:{state:'ok',generation:1,videoId:x.video.id,video:x.video},items:[]});
 assert.equal(out.identityDiagnostics.titleMatched,i===0);assert.equal(out.identityDiagnostics.recordingIdentityVerified,false);assert.equal(out.productSelectionAllowed,false);assert.equal(out.selectedId,null);
 }
});


test('TEST-02 single eligible lead stays comparison-only at the active adapter',async()=>{
 const adapter=createRegistrationEvaluation({trackName:'Example',artistName:'Artist',provider:{search:async()=>[item()]},allowed:()=>true,rightsApproved:()=>true,isolatedTrialAllowed:()=>true});
 const [r]=await adapter.evaluateIsolatedCandidates([video()],{quotaAvailable:true,newRegistration:true,playerDurations:{[id]:342},usableSyncedIdsByVideo:{[id]:[1]}});
 assert.equal(r.candidates.length,1);assert.equal(r.candidates[0].mode,'comparison_only');assert.equal(r.candidates[0].canMeasure,false);
 assert.equal(r.productSelectionAllowed,false);assert.equal(r.selectedId,null);
});

test('TEST-02 original ver. catalog title accepts structured aliases for comparison but excludes alternate versions',()=>{
 const trackName='架空曲 [original ver.]',songId='synthetic-original';
 const alias={songId,trackName,artistName:'Artist',titleAlias:'Example',reviewed:true,source:'synthetic reviewed listing'};
 const run=(title,items)=>evalWith({context:{...context,trackName},songId,reviewedSongAliases:[alias],response:{state:'ok',generation:1,videoId:id,video:video({snippet:{...video().snippet,title}})},expectedKind:'studio',items});
 const rows=[item(1,{trackName:'Example (original ver.)'}),item(2,{trackName:'架空曲 (original ver.)'}),item(3,{trackName:'Example (movie ver.)'}),item(4,{trackName:'Example',albumName:'Example Remix'}),item(5,{trackName:'Other'}),item(6,{trackName:'Example',artistName:'Other'}),item(7,{trackName:'Example',hasSyncedLyrics:false})];
 const r=run('Example',rows);
 assert.deepEqual(r.candidates.map(c=>c.id).sort((a,b)=>a-b),[1,2]);assert.ok(r.candidates.every(c=>c.mode==='comparison_only'&&!c.canMeasure));assert.equal(r.productSelectionAllowed,false);
 assert.equal(run('Example (movie ver.)',rows).state,'excluded');
 assert.equal(run('Other',rows).state,'excluded');
});

test('TEST-02 observed Run Away video metadata with synthetic duration leads never selects a recording',()=>{
 const f=a22Observed.find(x=>x.trackName==='Run Away');
 const rows=[item(1,{trackName:'Run Away',artistName:'Alexandros',duration:263}),item(2,{trackName:'Other',artistName:'Alexandros',duration:327})];
 const result=f.results.map(x=>evalWith({context:{...context,videoId:x.video.id,trackName:f.trackName,artistName:f.artistName},response:{state:'ok',generation:1,videoId:x.video.id,video:x.video},items:rows,expectedKind:'studio'}));
 assert.equal(result[0].candidates.length,0);assert.equal(result[1].candidates.length,1);
 assert.ok(result.every(r=>r.selectedId===null&&r.productSelectionAllowed===false));
 assert.equal(result[1].candidates[0].mode,'comparison_only');
});
