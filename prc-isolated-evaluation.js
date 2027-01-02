// Explicitly requested, read-only metadata evaluation. Not a product practice session.
import {createPracticeVideoClient,getIsolatedCandidateEndpoint} from './prc-video-client.js';
import {createLyricsClient} from './prc-lyrics-client.js?v=prc-unified-v5';
import {createRegistrationEvaluation} from './prc-registration-evaluation.js?v=prc-unified-v5';

const RECORD=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validName=v=>typeof v==='string'&&v.trim()&&v.length<=300&&!/[\x00-\x1f\x7f]/.test(v);
const sameSong=(a,b)=>a.id===b.id&&a.title===b.title&&a.artist===b.artist;
// Reviewed A-18/A-19 official bilingual track listings. Scope to the authorized
// canonical record; title aliases do not establish recording identity.
const reviewedCatalogAliases=[
 {trackName:'スパークル [original ver.]',artistName:'RADWIMPS',titleAlias:'Sparkle',preferredMetadataQuery:true,reviewed:true,source:'https://radwimps.jp/en/music/12795/'},
 {trackName:'ネタンデルタール人',artistName:'back number',titleAlias:'Netanderthal Jin',reviewed:true,source:'https://record-day.jp/item/umjk-9179-80/'}
];
const catalogNorm=v=>v.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
const catalogAliasesFor=song=>reviewedCatalogAliases.filter(a=>catalogNorm(a.trackName)===catalogNorm(song.title)&&catalogNorm(a.artistName)===catalogNorm(song.artist)).map(a=>({...a,trackName:song.title,artistName:song.artist,songId:song.id}));

const hold=(reason,extra={})=>({state:'hold',reason,selectedId:null,productSelectionAllowed:false,...extra});
export function isIsolatedEvaluationRoute(pathname,hash){
 if(typeof pathname!=='string'||!pathname.endsWith('/practice-isolated.html')||typeof hash!=='string'||!hash.startsWith('#'))return false;
 const modes=new URLSearchParams(hash.slice(1)).getAll('isolatedEvaluation');
 return modes.length===1&&modes[0]==='1';
}

export async function runIsolatedEvaluation({client,projectOrigin,pathname,hash,recordId,sessionUserId,signal,
 allowed=()=>false,rightsApproved=()=>false,quotaAvailable=()=>false,reviewedSongAliases=[]}={}){
 const endpoint=getIsolatedCandidateEndpoint(projectOrigin);
 // Deliberately refuse production and ordinary isolated practice, including direct calls.
 if(!endpoint||client?.supabaseUrl!==projectOrigin||!isIsolatedEvaluationRoute(pathname,hash)||new URLSearchParams(hash.slice(1)).getAll('recordId').length!==1||new URLSearchParams(hash.slice(1)).get('recordId')!==recordId||
    !RECORD.test(recordId??'')||typeof sessionUserId!=='string'||!sessionUserId||!signal)return hold('ISOLATION_OR_CONTEXT_UNCONFIRMED');
 const active=()=>!signal.aborted&&allowed()===true&&rightsApproved()===true&&quotaAvailable()===true;
 const requireActive=()=>{if(!active())throw Error('EVALUATION_NOT_AUTHORIZED');};
 const session=async()=>{
  requireActive();
  const {data,error}=await client.auth.getSession();
  requireActive();
  const s=data?.session;
  if(error||s?.user?.id!==sessionUserId||s.user.is_anonymous===true||!s.access_token)throw Error('EVALUATION_NOT_AUTHORIZED');
  return s;
 };
 // The isolated DB has no prc_practice_v2_enabled RPC. Use its existing
 // server-side admin-only read gate, active singing_practice grant, and
 // owner/visible record gate. Do not grant eligibility from URL/fixture data.
 async function authorize(){
  await session();
  const {data:features,error:featureError}=await client.rpc('get_my_features');
  requireActive();
  if(featureError||!Array.isArray(features)||!features.includes('singing_practice'))throw Error('EVALUATION_NOT_AUTHORIZED');
  const {data:flags,error:adminError}=await client.rpc('list_feature_flags');
  requireActive();
  if(adminError||!Array.isArray(flags)||!flags.some(f=>f?.feature_key==='singing_practice'&&typeof f.release_status==='string'&&f.release_status!=='off'))throw Error('EVALUATION_NOT_AUTHORIZED');
  const {data:record,error:recordError}=await client.rpc('prc_video_record_context',{p_record_id:recordId});
  requireActive();
  if(recordError||!RECORD.test(record?.id??'')||!validName(record.title)||!validName(record.artist))throw Error('RECORD_NOT_AUTHORIZED');
  await session();
  return {id:record.id,title:record.title,artist:record.artist};
 }
 if(!active())return hold('EVALUATION_NOT_AUTHORIZED');
 const song=await authorize();
 const context={trackName:song.title,artistName:song.artist};
 // The restricted client only has lookup; no confirm/metadata/storage methods.
 const api=createPracticeVideoClient({supabaseUrl:projectOrigin,auth:{getSession:async()=>({data:{session:await session()}})}},
   endpoint,projectOrigin,{diagnosticOnly:true,signal});
 const lookup=await api.lookup(recordId,{recordingSearch:true,expectedSong:song});
 requireActive();
 // Revalidate owner/feature/admin/session even if the lookup succeeded.
 if(!sameSong(song,await authorize()))throw Error('RECORD_CHANGED');
 const discovery={kind:lookup.kind,topicSearchStatus:lookup.topicSearchStatus??null,searchDiagnostics:lookup.searchDiagnostics??[],topicExplorationEvidence:lookup.topicExplorationEvidence??[]};
 if(lookup.kind==='registered')return hold('ALREADY_REGISTERED',{...context,discovery});
 if(!['candidate','not_found'].includes(lookup.kind))return hold('UNSUPPORTED_LOOKUP_RESULT',{...context,discovery});
 const exact=lookup.candidateMetadata??[],review=lookup.reviewMetadata??[];
 const videos=[...exact,...review];
 if(!videos.length)return hold('NO_VIDEO_METADATA',{...context,discovery});
 if(videos.length>10||new Set(videos.map(v=>v.id)).size!==videos.length)return hold('INVALID_VIDEO_METADATA',{...context,discovery});
 // Only metadata search is enabled. No lyric text/timing download or playback.
 const provider=createLyricsClient({rightsApproved:active});
 // TEST-03 actual Sparkle search returned only a one-second trailer with no
 // synced lyrics. Use the audited catalog alias as a single alternate query,
 // never as the canonical requested version, and never add an automatic retry.
 const catalogAliases=catalogAliasesFor(song);
 const queryAlias=catalogAliases.find(a=>a.preferredMetadataQuery===true);
 const lyricsQuery={trackName:queryAlias?.titleAlias??song.title,artistName:song.artist,basis:queryAlias?'reviewed_catalog_alias':'canonical'};
 const evaluation=createRegistrationEvaluation({...context,provider:{search:({signal})=>provider.search({trackName:lyricsQuery.trackName,artistName:lyricsQuery.artistName,signal})},
   allowed:active,rightsApproved:active,isolatedTrialAllowed:active,signal});
 const results=await evaluation.evaluateIsolatedCandidates(videos,{quotaAvailable:true,newRegistration:true,expectedKind:'studio',songId:song.id,reviewedSongAliases:[...catalogAliases,...reviewedSongAliases],topicExplorationEvidence:discovery.topicExplorationEvidence.filter(e=>review.some(v=>v.id===e.videoId))});
 // TEST-03: retain only the metadata from the SAME in-memory search. This
 // explains rejected IDs without a second request or acquiring lyric text.
 const items=await evaluation.search();
 const lyricsMetadata=items.map(({id,trackName,artistName,albumName,duration,instrumental,hasSyncedLyrics,hasPlainLyrics})=>({id,trackName,artistName,albumName,duration,instrumental,hasSyncedLyrics,hasPlainLyrics}));
 requireActive();
 if(!sameSong(song,await authorize()))throw Error('RECORD_CHANGED');
 // Keep the server search classification separate: review leads never become exact
 // or product candidates. API duration is not actual player-duration evidence.
 return {state:results.some(r=>r.candidates.length)?'advisory':'hold',reason:results.some(r=>r.candidates.length)?'METADATA_EVALUATION_ONLY':'NO_COMPATIBLE_CANDIDATE',selectedId:null,productSelectionAllowed:false,
   ...context,discovery,lyricsQuery,lyricsMetadata,practicalSyncStatus:'unconfirmed',results:results.map((result,i)=>({videoId:videos[i].id,
    searchClass:i<exact.length?'exact':'review',video:videos[i],
    ...(i>=exact.length&&discovery.topicExplorationEvidence.some(e=>e.videoId===videos[i].id)?{topicExplorationEvidence:discovery.topicExplorationEvidence.find(e=>e.videoId===videos[i].id)}:{}),evaluation:result}))};
}

export function mountIsolatedEvaluation({host,recordId,signal,allowed,...options}){
 const doc=host.ownerDocument,section=doc.createElement('section');
 section.className='prc-synthetic';section.dataset.prcIsolatedEvaluation='';
 const card=doc.createElement('div');card.className='prc-card';
 function element(tag,label){const el=doc.createElement(tag);el.textContent=label;return el;}
 const title=element('h2','隔離候補評価（読み取り専用）');
 const note=element('p','許可済みの隔離管理者・本人の可視履歴のみ。通常音源の候補メタデータを評価します。登録・歌詞本文取得・再生・同期測定は行いません。');
 const status=element('p','利用権限と既存の試験用曲を確認してください。');status.setAttribute('role','status');
 const record=element('p',RECORD.test(recordId??'')?'対象履歴IDを指定済みです。':'対象履歴IDが未指定または不正です。');
 const rights=doc.createElement('input');rights.type='checkbox';
 const rightsLabel=element('label','隔離評価でのメタデータ検索が許可されていることを確認');rightsLabel.prepend(rights);
 const quota=doc.createElement('input');quota.type='checkbox';
 const quotaLabel=element('label','既存の無償API利用枠を確認');quotaLabel.prepend(quota);
 const button=element('button','評価を1回実行');button.type='button';button.disabled=true;
 const output=doc.createElement('pre');output.style.whiteSpace='pre-wrap';output.style.overflowWrap='anywhere';output.hidden=true;
 let started=false;
 const request=new AbortController();
 const active=()=>!signal.aborted&&!request.signal.aborted&&allowed()===true&&section.isConnected;
 const enabled=()=>active()&&!started&&rights.checked&&quota.checked&&RECORD.test(recordId??'');
 function refresh(){button.disabled=!enabled();if(started&&(!rights.checked||!quota.checked)){request.abort();output.hidden=true;output.textContent='';status.textContent='許可を取り消しました。';}}
 rights.addEventListener('change',refresh,{signal});quota.addEventListener('change',refresh,{signal});
 button.addEventListener('click',async()=>{
  if(!enabled())return;
  started=true;refresh();status.textContent='認可確認・候補評価中…';
  try{
   const result=await runIsolatedEvaluation({...options,recordId,signal:request.signal,allowed:active,
     rightsApproved:()=>rights.checked,quotaAvailable:()=>quota.checked});
   if(!active()||!rights.checked||!quota.checked)return;
   output.textContent=JSON.stringify(result,null,2);output.hidden=false;
   status.textContent=result.state==='advisory'?'候補評価完了（正式測定・自動選定ではありません）。':'評価保留：'+result.reason;
  }catch(e){
   if(!active()||!rights.checked||!quota.checked)return;
   const code=typeof e?.message==='string'&&/^[A-Z_]{1,80}$/.test(e.message)?e.message:'EVALUATION_UNAVAILABLE';
   status.textContent='評価中止：'+code+'。自動再試行しません。';
  }
 },{signal});
 card.append(title,note,record,rightsLabel,quotaLabel,button,status,output);section.append(card);host.append(section);
 signal.addEventListener('abort',()=>{request.abort();output.textContent='';section.remove();},{once:true});
 return section;
}

