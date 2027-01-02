// PRC73 research supplement. Pure functions only; no API calls or persistence.
// Input is an isolated, trusted adapter response for a registered video, never raw UI text.
import {decision,suspectSearch,collapseVerifiedCandidates} from './prc-lyrics-selector.js?v=prc-unified-v5';
const norm=v=>typeof v==='string'&&v.length<=300&&!/[\x00-\x1f\x7f]/.test(v)?v.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase():'';
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v);
const kinds=new Set(['studio','live','remix','acoustic','karaoke','cover','edit','remaster','rerecording','alternate']);
const hasDuration=v=>Number.isFinite(v)&&v>0&&v<=3600;
const labels=[
 ['studio',/^(?:studio(?: ver\.?| version| recording)|original(?: ver\.?| version| recording)|スタジオ(?:版|音源)|オリジナル(?:版|音源))$/iu],
 ['live',/^(?:live(?: at .+| version| recording)?|ライブ(?:版|音源)?|.+公演)$/iu],
 ['remix',/^(?:(?:[\p{L}\p{N} ._-]+ )?remix(?: version)?|リミックス(?:版)?|リアレンジ(?:版)?)$/iu],
 ['acoustic',/^(?:acoustic(?: version)?|アコースティック(?:版)?)$/iu],
 ['karaoke',/^(?:karaoke|instrumental|off vocal|カラオケ|インスト)$/iu],
 ['cover',/^(?:cover(?: version)?|カバー(?:版)?)$/iu],
 ['edit',/^(?:radio edit|short version|demo|ショート版|デモ)$/iu],
 ['rerecording',/^(?:re[- ]?record(?:ed|ing)(?: version)?|再録(?:音|版)?)$/iu],
 ['alternate',/^(?:movie (?:ver\.?|version)|alternate (?:version|take)|映画版|別バージョン)$/iu],
 ['remaster',/^(?:remaster(?:ed)?(?: version)?|リマスター(?:版)?)$/iu],
];
const formats=[
 ['live_video',/^(?:live video|ライブ映像)$/iu],
 ['lyric_video',/^(?:official lyric video|lyric video|歌詞付き動画)$/iu],
 ['mv',/^(?:official music video|music video|official mv|mv|ミュージックビデオ)$/iu],
 ['audio',/^(?:official audio|audio|オフィシャル音源|音源)$/iu],
];
// Exact canonical title match, optionally with a known artist separated by punctuation.
// Only strip structured recognized suffixes. Never scan an entire description for variant words.
function titleSignals(raw, track, artist, trustedChannel, isolatedSyntax=false) {
 let t=norm(raw), s=norm(track), a=norm(artist), variants=[], visual=[];
 if(!t||!s||!a)return {match:false,variants:[],formats:[]};
 if(isolatedSyntax)t=t.replace(/\s+(?:\(mv\)|\(music video\))\s+@[a-z0-9_.-]+$/u,' (mv)');
 const direct=()=>t===s || [' - ',' / ',' : ',' – ',' — '].some(d=>t===a+d+s||t===s+d+a)||Boolean(isolatedSyntax&&/^\[[^\[\]]+\]$/u.test(a)&&t===a+' '+s);
 const match=()=>direct()&&(t!==s||trustedChannel);
 for(let i=0;i<=4;i++){
  if(match())return {match:true,variants:[...new Set(variants)],formats:[...new Set(visual)]};
  if(i===4)break;
  const suffix=t.match(/^(.*?)\s*(?:\(([^()]+)\)|\[([^\[\]]+)\])$/u) || t.match(/^(.*?)\s+[-‐–—−]\s*(.+?)\s*[-‐–—−]$/u) || t.match(/^(.*)\s[-–—]\s(.+)$/u);
  if(!suffix)break;
  const tag=norm(suffix[2]||suffix[3]);
  const k=labels.find(([,re])=>re.test(tag)),f=formats.find(([,re])=>re.test(tag));
  if(!k&&!f)break;
  if(k)variants.push(k[0]);if(f)visual.push(f[0]);
  t=norm(suffix[1]);
 }
 return {match:false,variants:[],formats:[]};
}
const blank=(metadataState,reason,format='unknown')=>({metadataState,reason,format,recordingKind:'unknown',versionEvidence:'none',titleMatched:false,selectorKind:'unknown'});
// The caller must establish authenticated registration, exact ID, and a fresh generation.
export function deriveVideoContext({context,response,verifiedChannels=[],reviewedVideoEvidence=[]}={}){
 if(!validId(context?.videoId)||!Number.isSafeInteger(context.generation)||context.generation<1||
    !hasDuration(context.duration)||!norm(context.trackName)||!norm(context.artistName))return blank('invalid','INVALID_CONTEXT');
 if(!response)return blank('missing','METADATA_NOT_AVAILABLE');
 if(response.generation!==context.generation||response.videoId!==context.videoId)return blank('stale','RESPONSE_CONTEXT_MISMATCH');
 if(response.state!=='ok')return blank('unavailable','METADATA_FETCH_FAILED');
 const v=response.video;
 if(v?.id!==context.videoId)return blank('stale','VIDEO_ID_MISMATCH');
 if(v?.status?.privacyStatus!=='public'||v.status.embeddable!==true)return blank('invalid','VIDEO_NOT_PUBLIC_EMBEDDABLE');
 const apiDuration=v.contentDetails?.duration;
 if(apiDuration!=null){
  const m=typeof apiDuration==='string'&&apiDuration.length<=32?apiDuration.match(/^PT(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/):null;
  const seconds=m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):NaN;
  if(!hasDuration(seconds)||Math.abs(seconds-context.duration)>2)return blank('invalid','VIDEO_DURATION_MISMATCH');
 }
 const sn=v.snippet;
 if(sn?.liveBroadcastContent==='live'||sn?.liveBroadcastContent==='upcoming')return blank('broadcast','ACTIVE_OR_UPCOMING_BROADCAST','broadcast');
 // 'none' means not currently live/upcoming; does not distinguish archived live recordings.
 if(sn?.liveBroadcastContent!=='none'||!norm(sn?.title)||typeof sn.channelId!=='string'||!sn.channelId)
  return blank('missing','INCOMPLETE_VIDEO_METADATA');
 const trusted=verifiedChannels.some(c=>c.channelId===sn.channelId&&norm(c.artistName)===norm(context.artistName)&&c.reviewed===true);
 const t=titleSignals(sn.title,context.trackName,context.artistName,trusted);
 const channelName=norm(sn.channelTitle), artistName=norm(context.artistName);
 const channelNameRelation=!channelName?'unknown':[artistName,artistName+' - topic',artistName+' official',artistName+' official channel',artistName+'公式',artistName+'公式チャンネル'].includes(channelName)?'name_matches':'name_not_matched';
 // Review evidence is an in-memory, independently adjudicated input. No new mapping is assumed.
 const reviewed=reviewedVideoEvidence.filter(e=>e.reviewed===true&&e.videoId===context.videoId&&
  norm(e.trackName)===norm(context.trackName)&&norm(e.artistName)===norm(context.artistName)&&kinds.has(e.kind)&&
  typeof e.source==='string'&&e.source.trim().length>0);
 const reviewKinds=[...new Set(reviewed.map(e=>e.kind))];
 if(t.variants.length>1||t.formats.length>1||reviewKinds.length>1||
  (reviewKinds.length===1&&t.variants.length===1&&reviewKinds[0]!==t.variants[0]))
  return blank('conflict','CONFLICTING_VIDEO_EVIDENCE');
 if(!t.match&&!reviewKinds.length)return blank('available','TITLE_IDENTITY_UNESTABLISHED');
 const format=t.formats[0]||'unknown';
 // Trusted channel + explicit recording suffix is still metadata evidence, not waveform identity.
 // Bare title, topic name, 'official audio' and MV by themselves never assert a studio recording.
 const explicit=reviewKinds[0]||(trusted&&t.match?t.variants[0]:null);
 const recordingKind=explicit||'unknown';
 const versionEvidence=reviewKinds.length?'reviewed_release':explicit?'trusted_title_marker':t.variants.length?'unverified_title_marker':'none';
 const declarations=v.recordingDeclarations;
 const declaredArtist=norm(declarations?.artist);
 const declaredAlbum=norm(declarations?.album);
 const declaredVersion=norm(declarations?.version);
 const declaredKind=labels.find(([,re])=>re.test(declaredVersion))?.[0]||'unknown';
 const declarationConflict=declarations?.conflict===true||
  Boolean(declaredArtist&&declaredArtist!==artistName)||
  Boolean(declaredKind!=='unknown'&&t.variants.some(k=>k!==declaredKind));
 const recordingDiagnostics={trustedChannel:trusted,artistRelation:!declaredArtist?'unknown':declaredArtist===artistName?'match':'conflict',
  album:declaredAlbum||null,declaredKind,conflict:declarationConflict};
 const selectorKind=recordingKind==='studio'&&format==='audio'?'studio':'unknown';
 return {metadataState:'available',reason:explicit?'VERSION_HINT_AVAILABLE':'VERSION_UNESTABLISHED',format,recordingKind,
  versionEvidence,titleMatched:t.match,selectorKind,channelNameRelation,recordingDiagnostics,declaredRecordingKind:t.match&&t.variants.length===1?t.variants[0]:'unknown'};
}
// Shadow comparison only. No authorization or selection is granted by these flags.
export function compareRecordingApproaches(video,candidate,{durationVerified=false,unique=false,trackName,artistName}={}){
 const d=video?.recordingDiagnostics;
 const albumMatch=Boolean(d?.album&&d.album===norm(candidate?.albumName));
 const versionMatch=Boolean(kinds.has(d?.declaredKind)&&d.declaredKind===candidate?.versionHint);
 const conflict=d?.conflict===true||Boolean(kinds.has(d?.declaredKind)&&kinds.has(candidate?.versionHint)&&!versionMatch);
 const common=Boolean(video?.metadataState==='available'&&video.titleMatched&&durationVerified&&unique&&candidate?.band==='near'&&candidate.hasSyncedLyrics===true&&norm(trackName)&&norm(candidate.trackName)===norm(trackName)&&norm(artistName)&&norm(candidate.artistName)===norm(artistName)&&!conflict);
 return {A:common&&d?.trustedChannel===true&&versionMatch,
  B:common&&d?.trustedChannel===true&&albumMatch&&d.artistRelation==='match',
  C:common&&d?.artistRelation==='match'&&albumMatch&&versionMatch,
  conflict,albumMatch,versionMatch,diagnosticOnly:true};
}
// An explicit mismatch here is between metadata labels, not verified audio identities.
export function compareVersion(video, candidate) {
 const k=video?.recordingKind, c=candidate?.versionHint;
 if(!kinds.has(k)||!kinds.has(c))return 'information_insufficient';
 return k===c?'compatible_kind':'version_label_conflict';
}
export function selectWithContext({context,response,verifiedChannels,reviewedVideoEvidence,items,artistAliases=[],reviewedAliases=[],releaseHints=[],verifiedRecords=[],retainFarForManual=false}={}){
 const v=deriveVideoContext({context,response,verifiedChannels,reviewedVideoEvidence});
 const fail=(reason)=>({state:'awaiting_metadata',reason,selectedId:null,confidence:'none',videoContext:v,candidates:[],excluded:[]});
 if(['stale','invalid','broadcast'].includes(v.metadataState))return fail(v.reason);
 const input={trackName:context.trackName,artistName:context.artistName,artistAliases,reviewedAliases,releaseHints,
  video:{id:context.videoId,duration:context.duration,kind:'unknown'},items,retainFarForManual};
 // Reuse the approved ranking/filtering implementation, do not duplicate its threshold/dedup logic.
 const base=decision(input);
 const durationVerified=response?.video?.contentDetails?.duration!=null&&v.metadataState==='available';
 const studio=v.selectorKind==='studio'&&durationVerified&&v.recordingDiagnostics?.conflict!==true;
 const strict=studio?decision({...input,video:{...input.video,kind:'studio'}}):null;
 const provisional=studio?decision({...input,verifiedRecords,video:{...input.video,kind:'studio'}}):null;
 let candidates=[];const excluded=[...base.excluded];
 for(const c of base.candidates){
  const versionRelation=compareVersion(v,c);
  if(versionRelation==='version_label_conflict'){excluded.push({id:c.id,reason:'VERSION_LABEL_CONFLICT'});continue;}
  const declaredVersionRelation=compareVersion({recordingKind:v.declaredRecordingKind},c);
  candidates.push({...c,recordingApproaches:compareRecordingApproaches(v,c,{durationVerified,unique:base.candidates.filter(x=>x.band==="near"&&x.hasSyncedLyrics).length===1&&base.reason!=="INCOMPLETE_OR_SUSPECT_SEARCH",trackName:context.trackName,artistName:context.artistName}),declaredVersionRelation,autoEligible:strict?.candidates.find(x=>x.id===c.id)?.autoEligible===true,versionRelation});
 }
 // A positive matching metadata label ranks above unknown in the variant-specific shortlist.
 candidates.sort((a,b)=>Number(b.autoEligible)-Number(a.autoEligible)||Number(b.versionRelation==='compatible_kind')-Number(a.versionRelation==='compatible_kind'));
 // Apply identical evidence grouping only after incompatible candidates have
 // been removed. Choose the eligible representative first, never a hidden ID.
 candidates=collapseVerifiedCandidates(candidates,verifiedRecords,context.duration);
 const selectedId=provisional?.state==='auto_provisional'&&candidates.some(c=>c.id===provisional.selectedId&&c.autoEligible)?provisional.selectedId:null;
 if(selectedId)candidates.sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId));
 const remaining=new Set(candidates.map(c=>c.id));
 for(const c of candidates){c.similarIds=c.similarIds.filter(id=>remaining.has(id));c.durationClusterIds=c.durationClusterIds.filter(id=>remaining.has(id));}
 const state=selectedId?'auto_provisional':candidates.length?'needs_review':base.state==='awaiting_metadata'?'awaiting_metadata':'unavailable';
 const reason=selectedId?'UNIQUE_METADATA_MATCH':!candidates.length?(base.state==='unavailable'?base.reason:'NO_COMPATIBLE_CANDIDATE'):
  studio?(provisional?.reason||'INSUFFICIENT_RECORDING_EVIDENCE'):!durationVerified?'VIDEO_DURATION_UNVERIFIED':v.reason==='VERSION_HINT_AVAILABLE'?'REQUIRES_RECORDING_IDENTITY':v.reason;
 const uncertainSearch=items?.length===20||suspectSearch(Array.isArray(items)?items:[],excluded,context.duration);
 const competing=reason==='AMBIGUOUS_NEAR_MATCH';
 candidates=candidates.map(c=>({...c,classification:c.autoEligible&&!uncertainSearch&&!competing&&c.declaredVersionRelation!=='version_label_conflict'?'compatible':'needs_review',
   reviewReason:uncertainSearch?'SEARCH_INCOMPLETE':c.declaredVersionRelation==='version_label_conflict'?'DECLARED_VERSION_CONFLICT':c.band!=='near'?'DURATION_UNCERTAIN':!c.hasSyncedLyrics?'PLAIN_ONLY':competing&&c.autoEligible?'COMPETING_CANDIDATES':c.autoEligible?null:'RECORDING_UNCONFIRMED'}));
 return {state,reason,selectedId,confidence:selectedId?'metadata_high':candidates.length?'uncertain':'none',videoContext:v,candidates,excluded,searchCapReached:items?.length===20};
}
// Pre-registration evaluation is advisory; API duration is not player duration.
export function evaluateBeforeRegistration({context,response,items,verifiedChannels,reviewedVideoEvidence,artistAliases,reviewedAliases,releaseHints,verifiedRecords}={}){
 const hold=reason=>({state:'hold',reason,selectedId:null,requiresPlayerVerification:true,candidates:[]});
 const raw=response?.video?.contentDetails?.duration;
 const m=typeof raw==='string'&&raw.length<=32?raw.match(/^PT(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/):null;
 const duration=m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):NaN;
 if(!context||!hasDuration(duration))return hold('API_DURATION_UNVERIFIED');
 const result=selectWithContext({context:{...context,duration},response,items,verifiedChannels,reviewedVideoEvidence,artistAliases,reviewedAliases,releaseHints,verifiedRecords});
 return {state:'advisory',reason:result.reason,selectedId:null,requiresPlayerVerification:true,
  candidates:result.candidates.map(c=>({id:c.id,recordingApproaches:{...c.recordingApproaches,diagnosticOnly:true,requiresPlayerVerification:true},band:c.band}))};
}
// This only plans a request. No external network, auth change, or quota purchase.
export function planMetadataRequest({context,cachedResponse,authorized=false,isolated=false,quotaAvailable=false}={}){
 if(!authorized||!isolated||!validId(context?.videoId)||!Number.isSafeInteger(context.generation)||context.generation<1)
  return 'blocked';
 if(cachedResponse?.videoId===context.videoId&&cachedResponse?.generation===context.generation){
  const sn=cachedResponse.video?.snippet;
  if(cachedResponse.state==='ok'&&cachedResponse.video?.id===context.videoId&&cachedResponse.video.status?.privacyStatus==='public'&&cachedResponse.video.status.embeddable===true&&
    norm(sn?.title)&&typeof sn.channelId==='string'&&sn.channelId&&['none','live','upcoming'].includes(sn.liveBroadcastContent))return 'reuse';
  // Pending, failed or malformed current-generation replies are held, not retried automatically.
  return 'hold';
 }
 return quotaAvailable===true?'request_once':'hold';
}
// Evaluation uses an independent adjudication, never treats ranking or duration as ground truth.
export function evaluate(rows){
 const n=rows.length;
 const automatically=rows.filter(r=>r.state==='auto_provisional'&&Number.isSafeInteger(r.selectedId));
 const classified=automatically.filter(r=>r.truth==='correct'||r.truth==='wrong');
 const wrong=classified.filter(r=>r.truth==='wrong').length;
 const correct=classified.length-wrong, unjudged=automatically.length-classified.length;
 return {total:n,autoSelected:automatically.length,correct,wrong,unjudged,abstained:n-automatically.length,
  automaticRate:n?automatically.length/n:null,errorRateAmongAdjudicated:classified.length?wrong/classified.length:null};
}

/**
 * v3 isolated diagnostic only. No selectedId, persistence, playback or lyric
 * retrieval. The trusted caller supplies actual player duration and usable-row
 * evidence separately; API duration alone is only an advisory lead.
 */
export function evaluateIsolatedSyncCandidates({context,response,items,verifiedChannels=[],reviewedVideoEvidence=[],releaseHints=[],expectedKind,isolated=false,authorized=false,rightsApproved=false,quotaAvailable=false,newRegistration=false,playerDurationVerified=false,usableSyncedIds=[],topicExplorationEvidence=[],songId,reviewedSongAliases=[]}={}){
 const empty=(state,reason)=>({state,reason,selectedId:null,productSelectionAllowed:false,candidates:[],excluded:[]});
 if([isolated,authorized,rightsApproved,quotaAvailable,newRegistration].some(v=>v!==true))return empty('blocked','ISOLATION_OR_AUTHORIZATION_UNCONFIRMED');
 if(!context||!validId(context.videoId)||!Number.isSafeInteger(context.generation)||context.generation<1||!norm(context.trackName)||!norm(context.artistName))return empty('hold','INVALID_CONTEXT');
 const video=response?.video, sn=video?.snippet;
 if(response?.state!=='ok'||response.videoId!==context.videoId||response.generation!==context.generation||video?.id!==context.videoId)return empty('hold','METADATA_UNVERIFIED');
 if(video.status?.privacyStatus!=='public'||video.status.embeddable!==true||sn?.liveBroadcastContent==='live'||sn?.liveBroadcastContent==='upcoming')return empty('excluded','VIDEO_INELIGIBLE');
 if(sn?.liveBroadcastContent!=='none'||!sn.channelId)return empty('hold','INCOMPLETE_VIDEO_METADATA');
 const raw=video.contentDetails?.duration;
 const m=typeof raw==='string'&&raw.length<=32?raw.match(/^PT(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/):null;
 const apiDuration=m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):NaN;
 if(!hasDuration(apiDuration))return empty('hold','API_DURATION_UNVERIFIED');
 if(playerDurationVerified===true&&(!hasDuration(context.duration)||Math.abs(context.duration-apiDuration)>2))return empty('excluded','VIDEO_DURATION_MISMATCH');
 const duration=playerDurationVerified===true?context.duration:apiDuration;
 const artist=norm(context.artistName), declaredArtist=norm(video.recordingDeclarations?.artist);
 const channel=norm(sn.channelTitle);
 const channelNameMatches=[artist,artist+' - topic',artist+' official',artist+' official channel',artist+'公式',artist+'公式チャンネル'].includes(channel);
 const trusted=verifiedChannels.some(c=>c.channelId===sn.channelId&&norm(c.artistName)===artist&&c.reviewed===true);
 // Exact artist declarations/channel-name relation may support isolation only.
 // They are from the same uploader source and do not establish provider trust.
 const compact=v=>norm(v).replace(/[^\p{L}\p{N}]/gu,'');
 const evidence=Array.isArray(topicExplorationEvidence)?topicExplorationEvidence.filter(e=>e?.videoId===context.videoId):[];
 const e=evidence.length===1?evidence[0]:null;
 const alias=compact(e?.alias);
 const seedLabel=norm(e?.seed?.channelTitle);
 const topicComparison=Boolean(e&&e.source==='bilingual_topic_search'&&e.mode==='comparison_only'&&e.identityVerified===false&&songId&&e.song?.id===songId&&norm(e.song.title)===norm(context.trackName)&&norm(e.song.artist)===artist&&e.channelId===sn.channelId&&/^UC[A-Za-z0-9_-]{22}$/.test(e.channelId)&&alias&&alias!==compact(artist)&&compact(channel)===alias+'topic'&&norm(sn.title)===norm(context.trackName)&&['first_page_review','review_only'].includes(e.searchStatus)&&validId(e.seed?.videoId)&&e.seed.videoId!==context.videoId&&/^UC[A-Za-z0-9_-]{22}$/.test(e.seed.channelId)&&e.seed.channelId!==e.channelId&&seedLabel.startsWith(artist+' ')&&compact(seedLabel.slice(artist.length))===alias&&titleSignals(e.seed.title,context.trackName,context.artistName,false).match&&validId(e.witness?.videoId)&&e.witness.channelId===e.channelId&&compact(e.witness.channelTitle)===alias+'topic');
 // A-21: distinguish title evidence from artist evidence; metadata remains advisory.
 // Reviewed aliases are scoped to the canonical song and artist, not inferred translations.
 const aliasRows=Array.isArray(reviewedSongAliases)?reviewedSongAliases.filter(a=>a?.reviewed===true&&a.songId===songId&&songId&&norm(a.trackName)===norm(context.trackName)&&norm(a.artistName)===artist&&typeof a.source==='string'&&a.source.trim()):[];
 // Only remove an explicit catalog presentation suffix; never remove recording qualifiers.
 const catalogTitle=norm(context.trackName).replace(/\s*《本人映像》$/u,'');
 // An explicit studio/original qualifier belongs to the requested recording,
 // but Japanese/English catalogues can spell its brackets and "ver." differently.
 // Expand only the structured studio suffix and only in this isolated path.
 const studioSuffix=catalogTitle.match(/^(.*?)\s*(?:\(([^()]+)\)|\[([^\[\]]+)\])$/u);
 const studioBase=studioSuffix&&labels[0][1].test(norm(studioSuffix[2]||studioSuffix[3]))?norm(studioSuffix[1]):'';
 const titles=[...new Set([context.trackName,catalogTitle,...(studioBase?[studioBase]:[]),...aliasRows.map(a=>a.titleAlias).filter(a=>norm(a))])];
 const bracketedArtist=artist.match(/^\[([^\[\]]+)\]$/u)?.[1];
 const artists=[...new Set([context.artistName,...(bracketedArtist?[bracketedArtist]:[]),...aliasRows.map(a=>a.artistAlias).filter(a=>norm(a))])];
 const titleOnly= titles.flatMap(t=>artists.map(a=>titleSignals(sn.title,t,a,true,true))).find(t=>t.match)||titleSignals(sn.title,context.trackName,context.artistName,true,true);
 const artistAliasNames=artists.map(norm).filter(a=>a&&a!==artist);
 const aliasArtistSupported=artistAliasNames.some(a=>declaredArtist===a||[a,a+' - topic',a+' official',a+' official channel',a+'公式',a+'公式チャンネル'].includes(channel));
 const artistSupported=trusted||declaredArtist===artist||channelNameMatches||topicComparison||aliasArtistSupported;
 const artistConflict=Boolean(declaredArtist&&declaredArtist!==artist&&!artistAliasNames.includes(declaredArtist));
 const canonicalTitle=titleSignals(sn.title,context.trackName,context.artistName,artistSupported,true);
 const aliasTitle=artistSupported&&titleOnly.match&&!canonicalTitle.match?titleOnly:null;
 const title=aliasTitle||canonicalTitle;
 const aliasComparison=Boolean(aliasTitle)||aliasArtistSupported;
 const identityDiagnostics={titleMatched:titleOnly.match,artistSupported,artistConflict,aliasArtistSupported,recordingIdentityVerified:false,reviewedAliasTitleMatched:titleOnly.match&&!titleSignals(sn.title,context.trackName,context.artistName,true,true).match};
 if(!title.match)return {...empty('excluded','SONG_IDENTITY_UNESTABLISHED'),identityDiagnostics,identityReason:!titleOnly.match?'TRACK_TITLE_UNESTABLISHED':'ARTIST_IDENTITY_UNESTABLISHED'};

 const declaredKind=labels.find(([,re])=>re.test(norm(video.recordingDeclarations?.version)))?.[0];
 const reviewedKinds=reviewedVideoEvidence.filter(e=>e.reviewed===true&&e.videoId===context.videoId&&norm(e.trackName)===norm(context.trackName)&&norm(e.artistName)===artist&&kinds.has(e.kind)&&typeof e.source==='string'&&e.source.trim()).map(e=>e.kind);
 const knownKinds=[...new Set([...title.variants,...reviewedKinds,...(declaredKind?[declaredKind]:[])])];
 if(video.recordingDeclarations?.conflict===true||artistConflict||knownKinds.length>1||title.formats.length>1||(kinds.has(expectedKind)&&knownKinds.some(k=>k!==expectedKind)))return {...empty('excluded','CONFLICTING_VIDEO_EVIDENCE'),identityDiagnostics,identityReason:artistConflict?'ARTIST_DECLARATION_CONFLICT':'RECORDING_OR_METADATA_CONFLICT'};
 // Canonical catalog suffix is independent of video duration or presentation.
 const requestedSuffix=catalogTitle.match(/(?:\(([^()]+)\)|\[([^\[\]]+)\])$/u);
 const requestedKind=requestedSuffix?labels.find(([,re])=>re.test(norm(requestedSuffix[1]||requestedSuffix[2])))?.[0]:null;
 if(requestedKind&&knownKinds.some(k=>k!==requestedKind))return {...empty('excluded','CONFLICTING_VIDEO_EVIDENCE'),identityDiagnostics,identityReason:'REQUESTED_RECORDING_VERSION_CONFLICT'};
 const kind=knownKinds[0]||null;
 // Existing selector owns matching, duration bands, schema validation and version hints.
 const reviewedAliases=aliasRows.map(a=>({...a,aliasTitle:a.titleAlias,aliasArtist:a.artistAlias}));
 if(catalogTitle!==norm(context.trackName))reviewedAliases.push({trackName:context.trackName,artistName:context.artistName,aliasTitle:catalogTitle,reviewed:true,source:'structured catalog presentation suffix'});
 if(studioBase){
  // Preserve the requested recording restriction below. Unmarked titles are
  // comparison leads only; explicit movie/live/remix labels still conflict.
  const bases=[studioBase,...aliasRows.map(a=>a.titleAlias).filter(a=>norm(a))];
  for(const base of bases){
   for(const aliasTitle of [base,...['original ver.','original ver','original version','studio ver.','studio ver','studio version'].flatMap(tag=>[base+' ('+tag+')',base+' ['+tag+']'])]){
    reviewedAliases.push({trackName:context.trackName,artistName:context.artistName,aliasTitle,reviewed:true,source:'structured studio qualifier or reviewed catalog alias'});
   }
  }
 }
 if(bracketedArtist)reviewedAliases.push({trackName:context.trackName,artistName:context.artistName,aliasArtist:bracketedArtist,reviewed:true,source:'balanced outer artist brackets'});
 const base=decision({trackName:context.trackName,artistName:context.artistName,video:{id:context.videoId,duration,kind:'unknown'},items,releaseHints,reviewedAliases});
 if(['INVALID_SEARCH','INVALID_CONTEXT'].includes(base.reason))return empty('hold',base.reason);
 // A complete search is required for product selection, not for comparing returned leads.
 // Malformed or conflicting metadata remains blocked even in isolation.
 if(suspectSearch(items,base.excluded,duration))return empty('hold','INCOMPLETE_OR_SUSPECT_SEARCH');
 const searchCapReached=Array.isArray(items)&&items.length===20;
 const excluded=[...base.excluded];
 const leads=base.candidates.filter(c=>{
  if(c.band!=='near'||Math.abs(c.duration-apiDuration)>2||!c.hasSyncedLyrics)return false;
  if(norm(c.artistName)!==artist&&!artistAliasNames.includes(norm(c.artistName)))return false;
  if(kinds.has(c.versionHint)&&((kind&&c.versionHint!==kind)||(kinds.has(expectedKind)&&c.versionHint!==expectedKind)||(requestedKind&&c.versionHint!==requestedKind))){
   excluded.push({id:c.id,reason:'VERSION_LABEL_CONFLICT'});return false;
  }
  return true;
 });
 const album=norm(video.recordingDeclarations?.album);
 const candidates=leads.map(c=>{
  const albumMatch=Boolean(album&&album===norm(c.albumName));
  const versionMatch=Boolean(kind&&kind===c.versionHint);
  const comparableOnly=!artistSupported||c.reasons.includes('REVIEWED_ALIAS_MANUAL_ONLY')||aliasComparison||topicComparison||searchCapReached||leads.length!==1||(!albumMatch&&!versionMatch);
  const usableRowsVerified=Array.isArray(usableSyncedIds)&&usableSyncedIds.includes(c.id);
  const canMeasure=!comparableOnly&&playerDurationVerified===true&&usableRowsVerified;
  return {id:c.id,videoId:context.videoId,band:c.band,apiDuration,playerDuration:playerDurationVerified===true?duration:null,
   lyricDuration:c.duration,versionHint:c.versionHint,albumMatch,versionMatch,providerTrust:trusted?'reviewed_channel':'unconfirmed',
   evidenceSource:aliasComparison?'reviewed_song_alias':topicComparison?'bilingual_topic_search':'uploader_metadata',mode:comparableOnly?'comparison_only':'isolated_measurement',
   canMeasure,requiresPlayerVerification:playerDurationVerified!==true,requiresUsableRowsVerification:!usableRowsVerified};
 });
 return {state:candidates.length?'advisory':'hold',reason:candidates.length?'ISOLATED_LEADS_ONLY':'NO_COMPATIBLE_CANDIDATE',selectedId:null,productSelectionAllowed:false,searchCapReached,candidates,excluded,identityDiagnostics};
}


