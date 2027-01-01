// Pure shared candidate decision; no fetch, UI, storage or diagnostics.
import {syncedRowIdentityKey} from "./prc-lyrics-identity.js";
const text = (v) => typeof v === 'string' && v.length <= 300 && !/[\x00-\x1f\x7f]/.test(v);
const clean = v => text(v) ? v.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase() : '';
const durationOk = n => Number.isFinite(n) && n > 0 && n <= 3600;
const markerRules = [
  ['remix', /(?:\b(?:remix|re[- ]?arrange(?:d)?|rework)\b|リミックス|リアレンジ)/iu],
  ['live', /(?:\b(?:live|concert)\b|ライブ|公演)/iu],
  ['acoustic', /(?:\bacoustic\b|アコースティック)/iu],
  ['karaoke', /(?:\b(?:karaoke|instrumental|off vocal)\b|カラオケ|インスト)/iu],
  ['cover', /(?:\bcover\b|カバー)/iu],
  ['edit', /(?:\b(?:radio edit|short (?:version|ver)|tv (?:size|version)|edit|demo)\b|ショート版|テレビサイズ|デモ)/iu],
  ['rerecording', /(?:\bre[- ]?record(?:ed|ing)\b|再録音|再録版|再録)/iu],
  ['alternate', /(?:\b(?:movie|film) (?:ver\.?|version)\b|\balternate (?:version|take)\b|映画版|別バージョン)/iu],
  ['remaster', /(?:\bremaster(?:ed)?\b|リマスター)/iu],
];
const variantKinds = new Set(markerRules.map(r => r[0]));
const validClass = new Set(['studio','mv','unknown',...variantKinds]);
const markers = s => markerRules.filter(([,re])=>re.test(s)).map(([k])=>k);
const suspectAlbum = s => !s || /^(?:[\d.,]+\s*(?:万|億|千|k|m|b)?\s*(?:回視聴|回再生|views?)|https?:\/\/\S+|unknown|不明|n\/a)$/iu.test(s);
function trackMatch(candidate, expected, aliases) {
  if (!candidate || !expected) return null;
  const matches=s=>s===expected?'exact':aliases.has(s)?'alias':null;
  let current=candidate,qualifiers=[];
  for(let i=0;i<=4;i++){
    const kind=matches(current);if(kind)return {kind:qualifiers.length?'qualified':kind,qualifiers:[...new Set(qualifiers)],alias:kind==='alias'};
    if(i===4)break;
    const match=current.match(/^(.*?)\s*(?:\(([^()]+)\)|\[([^\[\]]+)\]|\s[-‐–—−]\s(.+))$/u);
    if(!match)break;
    const tag=match[2]||match[3]||match[4]||'';
    const recognized=markers(tag);
    if(!recognized.length&&/^(?:original (?:version|recording)|studio (?:version|recording)|オリジナル(?:版|音源)|スタジオ(?:版|音源))$/iu.test(tag))recognized.push('studio');
    if(!recognized.length)break;
    qualifiers.push(...recognized);current=clean(match[1]);
  }
  return null;
}
// Only independently reviewed, song/artist-bound aliases can enlarge the
// candidate shortlist. Alias-only evidence never upgrades the auto gate.
function verifiedAliasSets(reviewedAliases,base,artist){
 const titles=new Set(),artists=new Set();
 for(const a of Array.isArray(reviewedAliases)?reviewedAliases:[]){
  if(a?.reviewed!==true||clean(a.trackName)!==base||clean(a.artistName)!==artist||!text(a.source)||!a.source.trim())continue;
  if(clean(a.aliasTitle))titles.add(clean(a.aliasTitle));
  if(clean(a.aliasArtist))artists.add(clean(a.aliasArtist));
 }
 return {titles,artists};
}
const signature = m => JSON.stringify([clean(m.trackName),clean(m.artistName),clean(m.albumName),m.duration,m.instrumental,m.hasSyncedLyrics,m.hasPlainLyrics]);
export function suspectSearch(items, excluded, duration) {
  return excluded.some(x=>['INVALID_ID','INVALID_METADATA','CONFLICTING_ID'].includes(x.reason)
    || (x.reason==='SUSPECT_ALBUM'&&items.some(m=>m?.id===x.id&&Math.abs(m.duration-duration)<=2)));
}
function decision({trackName,artistName,artistAliases=[],reviewedAliases=[],video,releaseHints=[],items=[],verifiedRecords=[],retainFarForManual=false}={}) {
  const base=clean(trackName), artist=clean(artistName);
  const vk=validClass.has(video?.kind)?video.kind:'unknown';
  const empty=(state,reason)=>({state,reason,selectedId:null,confidence:'none',candidates:[],excluded:[]});
  if (!base||!artist||!text(video?.id)||!video.id||!durationOk(video.duration)) return empty('awaiting_metadata','INVALID_CONTEXT');
  // Search cap is a provider contract; do not hide a schema failure or assume 20 means complete.
  if (!Array.isArray(items)||items.length>20) return empty('unavailable','INVALID_SEARCH');
  const aliases=verifiedAliasSets(reviewedAliases,base,artist);
  const acceptedArtists=new Set([artist,...(Array.isArray(artistAliases)?artistAliases:[]).filter(text).map(clean).filter(Boolean),...aliases.artists]);
  const counts=new Map();
  for (const m of items) if(Number.isSafeInteger(m?.id)&&m.id>0) {
    const prev=counts.get(m.id);
    const key=signature(m);
    counts.set(m.id,prev===undefined?key:(prev===key?prev:null));
  }
  const accepted=[],excluded=[],seen=new Set();
  for(const m of items) {
    if (!Number.isSafeInteger(m?.id)||m.id<1) {excluded.push({id:null,reason:'INVALID_ID'});continue;}
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    const reject=reason=>excluded.push({id:m.id,reason});
    if (counts.get(m.id)===null){reject('CONFLICTING_ID');continue;}
    if(!text(m.trackName)||!text(m.artistName)||!text(m.albumName)||!durationOk(m.duration)
      ||typeof m.instrumental!=='boolean'||typeof m.hasSyncedLyrics!=='boolean'||typeof m.hasPlainLyrics!=='boolean'){reject('INVALID_METADATA');continue;}
    const tm=trackMatch(clean(m.trackName),base,aliases.titles);
    if(!tm||!acceptedArtists.has(clean(m.artistName))){reject('SONG_MISMATCH');continue;}
    if(m.instrumental||(!m.hasSyncedLyrics&&!m.hasPlainLyrics)){reject('NO_LYRICS');continue;}
    const album=clean(m.albumName);
    // Only explicitly reviewed release facts for this exact song/artist/album.
    const hints=(Array.isArray(releaseHints)?releaseHints:[]).filter(h=>h?.reviewed===true&&clean(h.trackName)===base&&clean(h.artistName)===artist&&clean(h.albumName)===album
      && (h.kind==='studio'||variantKinds.has(h.kind)) && typeof h.source==='string'&&h.source.trim().length>0);
    const kinds=[...new Set([...tm.qualifiers,...markers(album),...hints.map(h=>h.kind)])];
    const kind=kinds.length===1?kinds[0]:kinds.length>1?'conflict':'unmarked';
    const delta=m.duration-video.duration, distance=Math.abs(delta);
    const extendedLimit=Math.min(30,video.duration*0.10);
    const band=distance<=2?'near':distance<=extendedLimit?'extended':'far';
    const bad=!!album&&suspectAlbum(album);
    if(bad){reject('SUSPECT_ALBUM');continue;}
    if(band==='far'&&!retainFarForManual){reject('DURATION_FAR');continue;}
    // "MV" is not a recording identity; default to studio-family candidates as leads only.
    const ordinary=kind==='studio'||kind==='unmarked';
    const incompatible=(vk==='studio'||vk==='mv')&& !ordinary
      ||variantKinds.has(vk)&&kind!==vk;
    if(incompatible){reject(kind==='conflict'?'CONFLICTING_VERSION':'OTHER_VERSION');continue;}
    if(kind==='conflict'){reject('CONFLICTING_VERSION');continue;}
    const reasons=[];
    if(!album)reasons.push('MISSING_ALBUM');
    if(kind==='unmarked')reasons.push('VERSION_UNMARKED');
    if(tm.kind==='qualified')reasons.push('QUALIFIED_TITLE');
    if(tm.alias||clean(m.artistName)!==artist)reasons.push('REVIEWED_ALIAS_MANUAL_ONLY');
    if(band!=='near')reasons.push(band==='far'?'DURATION_FAR_MANUAL_ONLY':'DURATION_EXTENDED');
    if(vk==='unknown'||vk==='mv')reasons.push('VIDEO_VERSION_UNVERIFIED');
    if(variantKinds.has(kind))reasons.push('VARIANT_IDENTITY_UNVERIFIED');
    if(!m.hasSyncedLyrics)reasons.push('PLAIN_ONLY');
    const autoEligible=vk==='studio'&&ordinary&&band==='near'&&!!album&&m.hasSyncedLyrics&&tm.kind==='exact'&&clean(m.artistName)===artist;
    accepted.push({id:m.id,trackName:m.trackName,artistName:m.artistName,albumName:m.albumName,
      duration:m.duration,deltaSec:delta,hasSyncedLyrics:m.hasSyncedLyrics,hasPlainLyrics:m.hasPlainLyrics,
      versionHint:kind,band,autoEligible,reasons,groupKey:JSON.stringify([album,kind,m.duration,m.hasSyncedLyrics,m.hasPlainLyrics])});
  }
  accepted.sort((a,b)=>Number(b.autoEligible)-Number(a.autoEligible)
      || Number(a.band==='far')-Number(b.band==='far')
      || Number(variantKinds.has(a.versionHint))-Number(variantKinds.has(b.versionHint))
      || Number(b.hasSyncedLyrics)-Number(a.hasSyncedLyrics)
      || Number(b.versionHint==='studio')-Number(a.versionHint==='studio')
      || Math.abs(a.deltaSec)-Math.abs(b.deltaSec)||a.id-b.id);
  // Metadata coincidence is only a presentation group, not proof of duplicate lyric timing.
  const groups=new Map();
  for(const a of accepted) {
    if(!groups.has(a.groupKey))groups.set(a.groupKey,[]);
    groups.get(a.groupKey).push(a.id);
  }
  const durationGroups=new Map();
  const clusterKey=a=>JSON.stringify([a.versionHint==='studio'||a.versionHint==='unmarked'?'ordinary':a.versionHint,a.duration,a.hasSyncedLyrics]);
  for(const a of accepted){
    const k=clusterKey(a);
    if(!durationGroups.has(k))durationGroups.set(k,[]);
    durationGroups.get(k).push(a.id);
  }
  const all=accepted.map(({groupKey, ...a})=>({...a,similarIds:groups.get(groupKey),durationClusterIds:durationGroups.get(clusterKey(a)),duplicateIds:[a.id]}));
  const candidates=collapseVerifiedCandidates(all,verifiedRecords,video.duration);
  const auto=candidates.filter(a=>a.autoEligible);
  // Unverified similarities never remove a rival; confirmed identical rows
  // are one competing unit. Still require the existing studio/near/cap gate.
  const rivals=candidates.filter(a=>a.band==='near'&&a.hasSyncedLyrics&&!variantKinds.has(a.versionHint));
  // A cap hit, conflicting ID, malformed row, or far/suspect near metadata may hide real alternatives.
  const selectionBlocked=items.length===20||suspectSearch(items,excluded,video.duration);
  if(!candidates.length) return {state:'unavailable',reason:'NO_ELIGIBLE_CANDIDATE',selectedId:null,confidence:'none',candidates,excluded};
  if(auto.length===1&&rivals.length===1&&!selectionBlocked) return {state:'auto_provisional',reason:'UNIQUE_METADATA_MATCH',selectedId:auto[0].id,confidence:'metadata_high',candidates,excluded};
  return {state:'needs_review',reason:selectionBlocked?'INCOMPLETE_OR_SUSPECT_SEARCH':rivals.length>1?'AMBIGUOUS_NEAR_MATCH':'INSUFFICIENT_RECORDING_EVIDENCE',selectedId:null,confidence:'uncertain',candidates,excluded};
}
// Input candidates have already passed the same identity and version checks.
export function collapseVerifiedCandidates(all,verifiedRecords,duration){
  const recordMap=new Map();
  for(const r of Array.isArray(verifiedRecords)&&verifiedRecords.length<=20?verifiedRecords:[]){
    if(!r||!Number.isSafeInteger(r.id))continue;
    if(recordMap.has(r.id)){recordMap.set(r.id,null);continue;}
    recordMap.set(r.id,r);
  }
  const confirmed=new Map(),representatives=[];
  for(const raw of all){
    const c={...raw,duplicateIds:[raw.id]};
    const r=recordMap.get(c.id);
    const k=verifyFetchedRows(c,r,duration)?syncedRowIdentityKey(r.rows,Math.min(c.duration,duration)):null;
    // A declared variant cannot be collapsed into a different version. Unknown
    // ordinary vs studio is not contradictory, but all other kinds stay separate.
    const family=c.versionHint==='studio'||c.versionHint==='unmarked'?'ordinary':c.versionHint;
    const proof=k===null?null:JSON.stringify([family,k]);
    const representative=proof===null?null:confirmed.get(proof);
    if(representative){representative.duplicateIds.push(c.id);continue;}
    representatives.push(c);if(proof!==null)confirmed.set(proof,c);
  }
  return representatives;
}
export {decision};
// Revalidate the chosen response before handing it to the existing parser/view.
// No raw lyric strings are accepted or returned by this function.
export function verifyFetchedMeta(candidate, actual) {
  if(!candidate||!actual||candidate.id!==actual.id||actual.instrumental!==false
    ||!text(actual.trackName)||!text(actual.artistName)||!text(actual.albumName)
    ||!durationOk(actual.duration)||actual.duration!==candidate.duration) return false;
  return clean(candidate.trackName)===clean(actual.trackName)
    && clean(candidate.artistName)===clean(actual.artistName)
    && clean(candidate.albumName)===clean(actual.albumName);
}
// Authorization and trusted alignment verification belong to the existing caller.
// This gate never upgrades metadata or a user confirmation into verified alignment.
// A positive metadata flag is not evidence of valid fetched rows. Manual
// display may fall back to existing plain lyrics; automatic sync needs at least
// two actual nonempty timed rows within the target clock, no parser issue.
export function verifyFetchedRows(candidate,actual,targetDuration){
 if(!verifyFetchedMeta(candidate,actual)||actual.syncIssue||candidate.hasSyncedLyrics!==true)return false;
 return syncedRowIdentityKey(actual.rows,Math.min(actual.duration,targetDuration))!==null&&actual.rows.filter(r=>r.lines.length).length>=2;
}
export function alignmentMode({selection,record,verifiedAlignment=false,manualTrial=false}={}) {
  if (!selection||!record||record.id!==selection.selectedId) return 'none';
  if (!record.hasUsableRows) return record.hasPlainLyrics?'plain':'none';
  if (verifiedAlignment===true) return 'verified';
  if (selection.state==='auto_provisional'||manualTrial===true) return 'provisional';
  return 'plain';
}

