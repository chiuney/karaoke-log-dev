const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const origin='https://mpewcakridmkfwefcilm.supabase.co';
const rid='12345678-1234-4234-8234-123456789012',sid='12345678-1234-4234-8234-123456789013';
const pathname='/practice-isolated.html',hash='#isolatedEvaluation=1&recordId='+rid;
const first='abcdefghijk',second='zyxwvutsrqp';
const video=id=>({id,status:{privacyStatus:'public',embeddable:true},snippet:{title:'Example',channelId:'synthetic',channelTitle:'Artist - Topic',liveBroadcastContent:'none'},recordingDeclarations:{source:'uploader_description',artist:'Artist',album:'Example Album',conflict:false},contentDetails:{duration:'PT5M42S'}});
const item={id:1,trackName:'Example',artistName:'Artist',albumName:'Example Album',duration:342,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true};
async function fixture(t,changes={}){
 const {runIsolatedEvaluation,isIsolatedEvaluationRoute}=await import('../prc-isolated-evaluation.js');
 const logs=[],controller=new AbortController(),state={allowed:true,rights:true,quota:true,admin:true,feature:true,owner:true,uid:'synthetic-user',...changes};
 const session={user:{id:'synthetic-user'},access_token:'synthetic-only'};
 const client={supabaseUrl:origin,auth:{getSession:async()=>({data:{session:{...session,user:{id:state.uid}}}})},rpc:async(name,args)=>{
  logs.push({rpc:name,args});
  if(name==='get_my_features')return {data:state.feature?['singing_practice']:[]};
  if(name==='list_feature_flags')return state.admin?{data:[{feature_key:'singing_practice',release_status:'beta'}]}:{error:{}};
  if(name==='prc_video_record_context')return state.owner?{data:{id:sid,title:state.title??'Example',artist:state.artist??'Artist'}}:{error:{}};
  assert.fail('unexpected RPC '+name);
 }};
 const original=global.fetch;t.after(()=>{global.fetch=original;});
 global.fetch=async(input,options)=>{
  const u=new URL(input),headers=new Headers(options.headers);
  logs.push({url:u.origin+u.pathname,method:options.method,body:options.body?JSON.parse(options.body):null});
  if(u.origin===origin){
   assert.equal(u.pathname,'/functions/v1/prc-sync-v3-candidates-test');assert.equal(options.method,'POST');
   assert.deepEqual(JSON.parse(options.body),{action:'lookup',recordId:rid,includeCandidateMetadata:true,recordingSearch:true});
   assert.equal(headers.get('authorization'),'Bearer synthetic-only');assert.equal(options.signal,controller.signal);
   state.afterLookup?.(state,controller);
   return Response.json(state.lookup??{kind:'candidate',videoId:first,candidateIds:[first],candidateMetadata:[video(first)],searchDiagnostics:[{videoId:first,classification:'exact'},{videoId:second,classification:'review'}],reviewMetadata:[video(second)]});
  }
  assert.equal(u.origin,'https://lrclib.net');assert.equal(u.pathname,'/api/v2/search');assert.equal(options.method,'GET');
  assert.equal(headers.has('authorization'),false);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  const canonical=v=>v.normalize('NFKC').trim().replace(/\s+/gu,' ');
  assert.deepEqual(Object.fromEntries(u.searchParams),{track_name:canonical(state.expectedQuery??state.title??'Example'),artist_name:canonical(state.artist??'Artist')});
  state.afterSearch?.(state,controller);return Response.json(state.items??[item]);
 };
 const opts={client,projectOrigin:origin,pathname,hash,recordId:rid,sessionUserId:'synthetic-user',signal:controller.signal,allowed:()=>state.allowed,rightsApproved:()=>state.rights,quotaAvailable:()=>state.quota};
 return {run:(overrides={})=>runIsolatedEvaluation({...opts,...overrides}),isIsolatedEvaluationRoute,state,logs,controller,requests:()=>logs.filter(x=>x.url)};
}
test('explicit isolated route and lookup-only metadata path reuse selector; review remains advisory',async t=>{
 const f=await fixture(t);
 assert.equal(f.isIsolatedEvaluationRoute(pathname,hash),true);
 const result=await f.run();
 assert.equal(result.state,'advisory');assert.equal(result.productSelectionAllowed,false);assert.equal(result.selectedId,null);
 assert.deepEqual(result.results.map(r=>r.searchClass),['exact','review']);
 for(const {evaluation} of result.results){
  assert.equal(evaluation.selectedId,null);assert.equal(evaluation.productSelectionAllowed,false);
  assert.equal(evaluation.candidates.length,1);
  assert.equal(evaluation.candidates[0].mode,'comparison_only');
  assert.equal(evaluation.candidates[0].canMeasure,false);
  assert.equal(evaluation.candidates[0].requiresPlayerVerification,true);
  assert.equal(evaluation.candidates[0].requiresUsableRowsVerification,true);
 }
 assert.equal(f.requests().length,2);
 assert.ok(f.logs.filter(x=>x.rpc==='prc_video_record_context').length>=3);
 assert.ok(!JSON.stringify(result).includes('synthetic-user'));
});
test('production, ordinary, duplicate mode and invalid record are refused before any RPC',async t=>{
 const f=await fixture(t);
 for(const x of [{projectOrigin:'https://hwvjkzxjxkxuyhhetbfl.supabase.co'},{pathname:'/practice-preview.html'},{hash:'#recordId='+rid},{hash:hash+'&isolatedEvaluation=1'},{hash:hash+'&recordId='+rid},{recordId:'invalid'},{hash:hash.replace(rid,sid)}])assert.equal((await f.run(x)).state,'hold');
 assert.deepEqual(f.logs,[]);
});
test('missing explicit permission or quota aborts before communicating',async t=>{
 const f=await fixture(t);
 for(const k of ['allowed','rights','quota']){f.state[k]=false;assert.equal((await f.run()).state,'hold');f.state[k]=true;}
 assert.deepEqual(f.logs,[]);
});
test('non-admin, feature denial, another owner and changed session never reach lookup',async t=>{
 const f=await fixture(t);
 for(const k of ['admin','feature','owner']){f.state[k]=false;await assert.rejects(f.run(),/NOT_AUTHORIZED/);f.state[k]=true;}
 f.state.uid='other';await assert.rejects(f.run(),/NOT_AUTHORIZED/);
 assert.deepEqual(f.requests(),[]);
});
test('registered video is not re-evaluated or written',async t=>{
 const f=await fixture(t,{lookup:{kind:'registered',videoId:first}});
 assert.equal((await f.run()).reason,'ALREADY_REGISTERED');assert.equal(f.requests().length,1);
});
test('no metadata means no lyric query',async t=>{
 const f=await fixture(t,{lookup:{kind:'not_found'}});
 assert.equal((await f.run()).reason,'NO_VIDEO_METADATA');assert.equal(f.requests().length,1);
});
test('review-only discovery can be compared but never selected',async t=>{
 const f=await fixture(t,{lookup:{kind:'not_found',searchDiagnostics:[{videoId:second,classification:'review'}],reviewMetadata:[video(second)]}});
 const r=await f.run();assert.equal(r.results[0].searchClass,'review');assert.equal(r.selectedId,null);assert.equal(r.productSelectionAllowed,false);
 assert.equal(f.requests().length,2);
});
test('feature revoked during lookup prevents metadata search',async t=>{
 const f=await fixture(t,{afterLookup:state=>{state.feature=false;}});
 await assert.rejects(f.run(),/NOT_AUTHORIZED/);assert.equal(f.requests().length,1);
});
test('abort during lookup prevents results and any subsequent search',async t=>{
 const f=await fixture(t,{afterLookup:(_state,controller)=>controller.abort()});
 await assert.rejects(f.run(),{name:'AbortError'});assert.equal(f.requests().length,1);
});
test('authorization lost during metadata request prevents result publication',async t=>{
 const f=await fixture(t,{afterSearch:state=>{state.admin=false;}});
 await assert.rejects(f.run(),/NOT_AUTHORIZED/);assert.equal(f.requests().length,2);
});
test('incompatible version never silently becomes a selection',async t=>{
 const f=await fixture(t,{items:[{...item,albumName:'Example Remix'}]});
 const r=await f.run();assert.equal(r.state,'hold');assert.equal(r.selectedId,null);assert.equal(r.productSelectionAllowed,false);
});
test('entry branches before registration; only isolated page CSP allows precise search endpoint',()=>{
 const read=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
 const access=read('practice-access.js'),start=access.indexOf("if(isolated&&params.has('isolatedEvaluation'))"),end=access.indexOf('let options=[],catalogFailed=false;',start);
 assert.ok(start>0&&end>start);assert.match(access.slice(start,end),/mountIsolatedEvaluation\([\s\S]*?return;/);
 assert.match(access,/lyricsTrial:!isolated&&ownerV2&&!!selected/);
 assert.match(read('practice-isolated.html'),/connect-src https:\/\/mpewcakridmkfwefcilm\.supabase\.co https:\/\/lrclib\.net\/api\/v2\/search;/);
 assert.doesNotMatch(read('practice-isolated.html').match(/connect-src[^;]+;/)[0],/hwvjkzxjxkxuyhhetbfl|api\/get/);
});
test('validated Topic provenance reaches the matching review result, never selection or recording identity',async t=>{
 const title='架空曲',artist='架空作家',topic='UC'+'a'.repeat(22),seedChannel='UC'+'b'.repeat(22);
 const seed={videoId:first,title:artist+' / '+title+' -Music Video-',channelTitle:artist+' Example Artist',channelId:seedChannel};
 const witness={videoId:'abcdefghij1',title:title+' (Remix)',channelTitle:'Example Artist - Topic',channelId:topic};
 const lead={videoId:second,title,channelTitle:witness.channelTitle,channelId:topic};
 const evidence={source:'bilingual_topic_search',mode:'comparison_only',identityVerified:false,song:{id:sid,title,artist},videoId:second,channelId:topic,alias:'exampleartist',searchStatus:'review_only',seed,witness};
 const metadata=(id,sn)=>({...video(id),snippet:{...video(id).snippet,title:sn.title,channelTitle:sn.channelTitle,channelId:sn.channelId}});
 const lookup={kind:'candidate',videoId:first,candidateIds:[first],candidateMetadata:[metadata(first,seed)],reviewMetadata:[metadata(second,lead)],
  topicSearchStatus:'review_only',searchDiagnostics:[{...seed,classification:'exact'},{...lead,classification:'review'},{...witness,classification:'excluded'}],topicExplorationEvidence:[evidence]};
 const f=await fixture(t,{title,artist,lookup,items:[{...item,trackName:title,artistName:artist}]});
 const result=await f.run();
 assert.deepEqual(result.discovery.topicExplorationEvidence,[evidence]);
 assert.equal(result.results[0].topicExplorationEvidence,undefined);
 assert.deepEqual(result.results[1].topicExplorationEvidence,evidence);
 assert.equal(result.results[1].searchClass,'review');
 assert.equal(result.selectedId,null);assert.equal(result.productSelectionAllowed,false);
 const without=structuredClone(lookup);delete without.topicExplorationEvidence;f.state.lookup=without;
 const baseline=await f.run();assert.deepEqual(result.results[0].evaluation,baseline.results[0].evaluation);
 assert.equal(baseline.results[1].evaluation.reason,'SONG_IDENTITY_UNESTABLISHED');
 assert.equal(result.results[1].evaluation.reason,'CONFLICTING_VIDEO_EVIDENCE');
 assert.deepEqual(result.results[1].evaluation.candidates,[]);
 assert.equal(result.results[1].evaluation.productSelectionAllowed,false);
});


test('TEST-02 reviewed catalog alias stays scoped despite artist case/width differences',async t=>{
 const artist='ＢＡＣＫ NUMBER',title='ネタンデルタール人';
 // All lyrics metadata here is synthetic, not fetched from the provider.
 const v={...video(first),snippet:{...video(first).snippet,title:'Netanderthal Jin',channelTitle:'back number - Topic'},recordingDeclarations:{artist:'back number',album:'Example Album',conflict:false}};
 const f=await fixture(t,{title,artist,lookup:{kind:'candidate',videoId:first,candidateIds:[first],candidateMetadata:[v]},items:[{...item,trackName:'Netanderthal Jin',artistName:'back number'}]});
 const r=await f.run();assert.equal(r.state,'advisory');assert.equal(r.results[0].evaluation.candidates[0].mode,'comparison_only');assert.equal(r.productSelectionAllowed,false);
});

test('TEST-03 rejected lyric candidate metadata is visible without extra requests or lyric text',async t=>{
 const f=await fixture(t,{items:[{...item,id:9,trackName:'Unrelated',syncedLyrics:'fixture-not-returned',plainLyrics:'fixture-not-returned'}]});
 const r=await f.run();
 assert.equal(r.state,'hold');assert.equal(r.practicalSyncStatus,'unconfirmed');
 assert.deepEqual(r.lyricsMetadata,[{...item,id:9,trackName:'Unrelated'}]);
 assert.equal(r.results[0].evaluation.excluded.find(x=>x.id===9).reason,'SONG_MISMATCH');
 assert.equal(f.requests().length,2);
 assert.equal(JSON.stringify(r).includes('fixture-not-returned'),false);
 assert.equal(r.selectedId,null);assert.equal(r.productSelectionAllowed,false);
});

test('TEST-03 Sparkle alternate metadata query preserves requested original version and one-search limit',async t=>{
 const title='スパークル [original ver.]',artist='RADWIMPS';
 const v={...video(first),snippet:{...video(first).snippet,title:'Sparkle',channelTitle:'Radwimps - Topic'},recordingDeclarations:{artist:'RADWIMPS',album:'Human Bloom',conflict:false},contentDetails:{duration:'PT6M51S'}};
 const lookup={kind:'candidate',videoId:first,candidateIds:[first],candidateMetadata:[v]};
 // Synthetic lyric metadata; no lyric body or provider request.
 const rows=[{...item,id:1,trackName:'Sparkle [original ver.]',artistName:artist,albumName:'Human Bloom',duration:411},{...item,id:2,trackName:'Sparkle (movie ver.)',artistName:artist,duration:411},{...item,id:3,trackName:'Sparkle',artistName:'Other',duration:411},{...item,id:4,trackName:'Sparkle',artistName:artist,duration:1,hasSyncedLyrics:false}];
 const f=await fixture(t,{title,artist,lookup,items:rows,expectedQuery:'Sparkle'});
 const r=await f.run();
 assert.equal(r.trackName,title);assert.deepEqual(r.lyricsQuery,{trackName:'Sparkle',artistName:artist,basis:'reviewed_catalog_alias'});
 assert.equal(r.state,'advisory');assert.deepEqual(r.results[0].evaluation.candidates.map(c=>c.id),[1]);
 assert.equal(r.results[0].evaluation.candidates[0].mode,'comparison_only');assert.equal(r.results[0].evaluation.candidates[0].canMeasure,false);
 assert.equal(r.selectedId,null);assert.equal(r.productSelectionAllowed,false);assert.equal(f.requests().length,2);
});
test('TEST-03 alias search no candidates does not perform more requests',async t=>{
 const title='スパークル [original ver.]',artist='RADWIMPS';
 const v={...video(first),snippet:{...video(first).snippet,title:'Sparkle',channelTitle:'Radwimps - Topic'},recordingDeclarations:{artist:'RADWIMPS',album:'Human Bloom',conflict:false},contentDetails:{duration:'PT6M51S'}};
 const f=await fixture(t,{title,artist,lookup:{kind:'candidate',videoId:first,candidateIds:[first],candidateMetadata:[v]},items:[],expectedQuery:'Sparkle'});
 const r=await f.run();assert.equal(r.state,'hold');assert.equal(r.productSelectionAllowed,false);assert.equal(f.requests().length,2);
});
