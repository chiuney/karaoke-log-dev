// v4 isolated comparison only. Inputs are supplied observations and authorized
// local candidate records. No network, player, persistence or production selection.
import {parseSyncedLyrics} from './prc-practice-core.js';
import {decision} from './prc-lyrics-selector.js';
import {syncedRowIdentityKey} from './prc-lyrics-identity.js';

const SECTIONS=['early','middle','late'];
const MAX_LINES=500;
const normalized=s=>typeof s==='string'?s.normalize('NFC').trim():'';
const validTime=(n,d)=>Number.isFinite(n)&&n>=0&&n<=d;
const validDuration=d=>Number.isFinite(d)&&d>0&&d<=3600;
function checkedReference(reference,duration){
 if(!validDuration(duration)||!Array.isArray(reference)||reference.length<15||reference.length>MAX_LINES)throw Error('INVALID_REFERENCE');
 const ids=new Set();let prev=-1;
 return reference.map(r=>{
  if(typeof r?.lineId!=='string'||!r.lineId.trim()||ids.has(r.lineId)||!normalized(r.text)||!validTime(r.vocalStartSec,duration)||r.vocalStartSec<prev)throw Error('INVALID_REFERENCE_ROW');
  ids.add(r.lineId);prev=r.vocalStartSec;
  return {lineId:r.lineId,text:normalized(r.text),vocalStartSec:r.vocalStartSec,section:SECTIONS[Math.min(2,Math.floor(r.vocalStartSec/duration*3))]};
 });
}
// Freeze the first five independently observed sung lines in each time third,
// before opening or inspecting any candidate's timings. A short third is a blocker.
export function planIndependentSample({reference,duration,perSection=5}={}){
 if(!Number.isSafeInteger(perSection)||perSection<5||perSection>Math.floor(MAX_LINES/3))throw Error('INVALID_SAMPLE_SIZE');
 const rows=checkedReference(reference,duration);
 const sample=SECTIONS.flatMap(section=>rows.filter(r=>r.section===section).slice(0,perSection).map(({lineId,vocalStartSec})=>({lineId,section,vocalStartSec})));
 if(sample.length!==3*perSection)throw Error('INSUFFICIENT_SECTION_OBSERVATIONS');
 return sample;
}
// Identify only mandatory, unambiguous matches across ALL optimal monotone
// exact-text alignments. Repeated phrases cannot be matched by nearest time.
function align(ref,lines){
 const n=ref.length,m=lines.length;
 const f=Array.from({length:n+1},()=>new Uint16Array(m+1));
 const b=Array.from({length:n+1},()=>new Uint16Array(m+1));
 for(let i=0;i<n;i++)for(let j=0;j<m;j++)f[i+1][j+1]=ref[i].text===lines[j].text?f[i][j]+1:Math.max(f[i+1][j],f[i][j+1]);
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)b[i][j]=ref[i].text===lines[j].text?b[i+1][j+1]+1:Math.max(b[i+1][j],b[i][j+1]);
 const lcs=f[n][m];
 const rows=ref.map((r,i)=>{
  const possible=[];
  for(let j=0;j<m;j++)if(r.text===lines[j].text&&f[i][j]+1+b[i+1][j+1]===lcs)possible.push(j);
  const canSkip=Array.from({length:m+1},(_,j)=>f[i][j]+b[i+1][j]===lcs).some(Boolean);
  const state=possible.length===0?'missing':possible.length!==1||canSkip?'ambiguous':'matched';
  const candidateStartSec=state==='matched'?lines[possible[0]].timeMs/1000:null;
  return {lineId:r.lineId,section:r.section,vocalStartSec:r.vocalStartSec,state,candidateStartSec,signedDataErrorSec:candidateStartSec===null?null:candidateStartSec-r.vocalStartSec};
 });
 return {rows,lcs,missingLineCount:n-lcs,extraLineCount:m-lcs,ambiguousLineCount:rows.filter(r=>r.state==='ambiguous').length};
}
const summarize=rows=>{
 const errors=rows.filter(r=>r.state==='matched').map(r=>Math.abs(r.signedDataErrorSec));
 return {observed:errors.length,missing:rows.filter(r=>r.state==='missing').length,ambiguous:rows.filter(r=>r.state==='ambiguous').length,
  meanAbsoluteDataErrorSec:errors.length?errors.reduce((a,v)=>a+v,0)/errors.length:null,
  maxAbsoluteDataErrorSec:errors.length?Math.max(...errors):null,complete:errors.length===rows.length};
};
function candidateRows(record,duration){
 if(typeof record?.instrumental!=='boolean'||record.instrumental||!validDuration(record.duration))throw Error('INVALID_CANDIDATE');
 const parsed=parseSyncedLyrics(record.syncedLyrics);
 const lines=parsed.flatMap(r=>r.lines.map(text=>({timeMs:r.timeMs,text:normalized(text)})));
 if(!lines.length||lines.length>MAX_LINES||parsed.some(r=>!validTime(r.timeMs/1000,duration)))throw Error('CANDIDATE_TIME_OR_SIZE_INVALID');
 // Preserve all display boundaries including timed empty rows. Only equal
 // normalized ordered text AND equal millisecond timestamps are duplicates.
 const key=syncedRowIdentityKey(parsed,duration);
 if(key===null)throw Error('CANDIDATE_TIME_OR_SIZE_INVALID');
 return {key,lines};
}
function metadata(record,trackName,artistName,duration){
 const item={id:record.id,trackName:record.trackName,artistName:record.artistName,albumName:record.albumName,duration:record.duration,
  instrumental:record.instrumental,hasSyncedLyrics:typeof record.syncedLyrics==='string'&&!!record.syncedLyrics.trim(),hasPlainLyrics:typeof record.plainLyrics==='string'&&!!record.plainLyrics.trim()};
 // Reuse existing metadata/version rules. The placeholder id identifies only
 // this isolated comparison context, not a real video or a product choice.
 const result=decision({trackName,artistName,video:{id:'comparison',duration,kind:'unknown'},items:[item],retainFarForManual:true});
 const match=result.candidates[0];
 return {trackName:typeof record.trackName==='string'?record.trackName:null,artistName:typeof record.artistName==='string'?record.artistName:null,albumName:typeof record.albumName==='string'?record.albumName:null,
  duration:validDuration(record.duration)?record.duration:null,durationDeltaSec:validDuration(record.duration)?record.duration-duration:null,
  versionHint:match?.versionHint??null,metadataStatus:match?'comparable':result.excluded[0]?.reason??result.reason};
}
export function compareIndependentCandidates({reference,duration,trackName,artistName,sampleIds,candidates,perSection=5}={}){
 const ref=checkedReference(reference,duration);
 const expected=planIndependentSample({reference,duration,perSection});
 if(!Array.isArray(sampleIds)||sampleIds.length!==expected.length||expected.some((r,i)=>sampleIds[i]!==r.lineId))throw Error('SAMPLE_NOT_PRECOMMITTED');
 if(!normalized(trackName)||!normalized(artistName)||!Array.isArray(candidates)||!candidates.length||candidates.length>20)throw Error('INVALID_COMPARISON');
 const ids=new Set(),groups=new Map(),results=[];
 for(const record of candidates){
  if(!Number.isSafeInteger(record?.id)||record.id<1||ids.has(record.id))throw Error('INVALID_OR_DUPLICATE_CANDIDATE_ID');
  ids.add(record.id);
  const meta=metadata(record,trackName,artistName,duration);
  let parsed;
  try{parsed=candidateRows(record,duration);}catch(e){
   results.push({id:record.id,...meta,state:'unusable',reason:e.message,lyricLineCount:null,groupId:null});
   continue;
  }
  let group=groups.get(parsed.key);
  if(!group){
   const a=align(ref,parsed.lines);
   const byId=new Map(a.rows.map(r=>[r.lineId,r]));
   const observed=sampleIds.map(id=>byId.get(id));
   group={groupId:'g'+(groups.size+1),ids:[],lyricLineCount:parsed.lines.length,rows:a.rows,
    missingLineCount:a.missingLineCount,extraLineCount:a.extraLineCount,ambiguousLineCount:a.ambiguousLineCount,
    sample:observed,summary:summarize(observed),sections:Object.fromEntries(SECTIONS.map(section=>[section,summarize(observed.filter(r=>r.section===section))]))};
   groups.set(parsed.key,group);
  }
  group.ids.push(record.id);
  results.push({id:record.id,...meta,state:'comparison_only',lyricLineCount:group.lyricLineCount,groupId:group.groupId});
 }
 const unique=[...groups.values()];
 const differences=[];
 for(let i=0;i<unique.length;i++)for(let j=i+1;j<unique.length;j++){
  const a=unique[i],b=unique[j];
  const rows=a.rows.flatMap((r,k)=>r.state==='matched'&&b.rows[k].state==='matched'?[{lineId:r.lineId,deltaSec:b.rows[k].candidateStartSec-r.candidateStartSec}]:[]);
  differences.push({from:a.groupId,to:b.groupId,matchedCount:rows.length,rows});
 }
 // Never emit lyric text or assert playback/display timing, formal pass, or selection.
 return {state:'comparison_only',productSelectionAllowed:false,formalMeasurement:false,sample:expected,candidates:results,groups:unique,differences};
}

// Accept the isolated preflight's lyric-free fingerprints. A reference observer
// supplies NFC/trim SHA-256 line fingerprints in text (not candidate timings).
// This route reuses the same conservative sequence alignment and never
// exposes playback, product selection or formal-display measurement.
export function compareOpaqueCandidateGroups({reference,duration,sampleIds,inspection,perSection=5}={}){
 const ref=checkedReference(reference,duration),expected=planIndependentSample({reference,duration,perSection});
 const hash=/^[a-f0-9]{64}$/;
 if(ref.some(r=>!hash.test(r.text))||!Array.isArray(sampleIds)||sampleIds.length!==expected.length||expected.some((r,i)=>sampleIds[i]!==r.lineId))throw Error('INVALID_FINGERPRINT_REFERENCE_OR_SAMPLE');
 if(inspection?.schema!=='prc-sync-opaque-candidates-v1'||!Array.isArray(inspection.groups)||inspection.groups.length>8||
    !Array.isArray(inspection.candidates)||inspection.candidates.length>8)throw Error('INVALID_FINGERPRINT_INSPECTION');
 const groupIds=new Set(),ids=new Set(),groups=[];
 for(const g of inspection.groups){
  if(typeof g?.groupId!=='string'||groupIds.has(g.groupId)||!Array.isArray(g.ids)||!g.ids.length||g.ids.some(id=>!Number.isSafeInteger(id)||id<1||ids.has(id))||
     new Set(g.ids).size!==g.ids.length||!Array.isArray(g.rows)||!g.rows.length||g.rows.length>MAX_LINES)throw Error('INVALID_FINGERPRINT_GROUP');
  groupIds.add(g.groupId);g.ids.forEach(id=>ids.add(id));let prev=-1;const lines=[];
  for(const r of g.rows){
   if(!Number.isSafeInteger(r?.timeMs)||r.timeMs<=prev||!validTime(r.timeMs/1000,duration)||!Array.isArray(r.lineHashes)||r.lineHashes.some(h=>typeof h!=='string'||!hash.test(h)))throw Error('INVALID_FINGERPRINT_ROW');
   prev=r.timeMs;for(const text of r.lineHashes)lines.push({timeMs:r.timeMs,text});
   if(lines.length>MAX_LINES)throw Error('INVALID_FINGERPRINT_ROW');
  }
  if(!lines.length)throw Error('INVALID_FINGERPRINT_ROW');
  const a=align(ref,lines),byId=new Map(a.rows.map(r=>[r.lineId,r])),sample=sampleIds.map(id=>byId.get(id));
  groups.push({groupId:g.groupId,ids:[...g.ids],lyricLineCount:lines.length,rows:a.rows,missingLineCount:a.missingLineCount,extraLineCount:a.extraLineCount,ambiguousLineCount:a.ambiguousLineCount,sample,summary:summarize(sample),sections:Object.fromEntries(SECTIONS.map(section=>[section,summarize(sample.filter(r=>r.section===section))]))});
 }
 const candidates=inspection.candidates.map(c=>{const group=groups.find(g=>g.ids.includes(c?.id));if(!Number.isSafeInteger(c?.id)||c.id<1||(c.state==='usable_comparison_only'&&group?.groupId!==c.groupId)||(c.state!=='usable_comparison_only'&&group))throw Error('INVALID_FINGERPRINT_CANDIDATE');return {id:c.id,groupId:c.groupId,state:c.state};});
 if(new Set(candidates.map(c=>c.id)).size!==candidates.length||[...ids].some(id=>!candidates.some(c=>c.id===id)))throw Error('INVALID_FINGERPRINT_CANDIDATE');
 const differences=[];
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
  const a=groups[i],b=groups[j],rows=a.rows.flatMap((r,k)=>r.state==='matched'&&b.rows[k].state==='matched'?[{lineId:r.lineId,deltaSec:b.rows[k].candidateStartSec-r.candidateStartSec}]:[]);
  differences.push({from:a.groupId,to:b.groupId,matchedCount:rows.length,rows});
 }
 return {state:'comparison_only',productSelectionAllowed:false,formalMeasurement:false,inspectionComplete:inspection.state==='complete',sample:expected,candidates,groups,differences};
}


// Candidate-to-candidate disagreement without an independent reference.
// Reuse conservative ordered exact-fingerprint alignment; never select the
// most common group, nearest timestamp, or infer which candidate is correct.
export function auditOpaqueCandidateDisagreement({inspection,duration}={}){
 const fail=reason=>({state:'unavailable',reason,formalMeasurement:false,productSelectionAllowed:false});
 if(!validDuration(duration)||inspection?.schema!=='prc-sync-opaque-candidates-v1'||
    inspection.state!=='complete'||!Number.isSafeInteger(inspection.requestedCount)||inspection.requestedCount<1||
    inspection.requestedCount>8||inspection.inspectedCount!==inspection.requestedCount||
    !Array.isArray(inspection.candidates)||inspection.candidates.length!==inspection.inspectedCount||
    !Array.isArray(inspection.groups)||inspection.groups.length>8)return fail('INCOMPLETE_INSPECTION');
 const ids=new Map(),seen=new Set(),groupIds=new Set(),groups=[],keys=new Set(),hash=/^[a-f0-9]{64}$/;
 for(const c of inspection.candidates){
  if(!Number.isSafeInteger(c?.id)||c.id<1||ids.has(c.id)||!['usable_comparison_only','unusable'].includes(c.state))return fail('INVALID_CANDIDATE');
  ids.set(c.id,c);
 }
 for(const g of inspection.groups){
  if(typeof g?.groupId!=='string'||!g.groupId||groupIds.has(g.groupId)||!Array.isArray(g.ids)||!g.ids.length||
    !Array.isArray(g.rows)||!g.rows.length||g.rows.length>MAX_LINES)return fail('INVALID_GROUP');
  groupIds.add(g.groupId);const lines=[],empty=[];let prev=-1;
  for(const r of g.rows){
   if(!Number.isSafeInteger(r?.timeMs)||r.timeMs<=prev||!validTime(r.timeMs/1000,duration)||
      !Array.isArray(r.lineHashes)||r.lineHashes.some(h=>typeof h!=='string'||!hash.test(h)))return fail('INVALID_GROUP_ROWS');
   prev=r.timeMs;if(!r.lineHashes.length)empty.push(r.timeMs);
   for(const text of r.lineHashes)lines.push({timeMs:r.timeMs,text});
   if(lines.length>MAX_LINES)return fail('INVALID_GROUP_ROWS');
  }
  if(!lines.length)return fail('INVALID_GROUP_ROWS');
  const key=JSON.stringify(g.rows.map(r=>[r.timeMs,r.lineHashes]));if(keys.has(key))return fail('DUPLICATE_GROUP');keys.add(key);
  for(const id of g.ids){
   const c=ids.get(id);
   if(seen.has(id)||c?.state!=='usable_comparison_only'||c.groupId!==g.groupId||c.rowCount!==g.rows.length||c.lineCount!==lines.length)return fail('INVALID_GROUP_MEMBERSHIP');
   seen.add(id);
  }
  groups.push({lines,empty,count:g.ids.length});
 }
 if([...ids].some(([id,c])=>c.state==='usable_comparison_only'&&!seen.has(id)))return fail('INVALID_GROUP_MEMBERSHIP');
 const pairs=[];
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
  const a=groups[i],b=groups[j];
  const ref=a.lines.map((r,k)=>({lineId:String(k),text:r.text,vocalStartSec:r.timeMs/1000,section:'candidate_only'}));
  const alignment=align(ref,b.lines);
  const deltas=alignment.rows.filter(r=>r.state==='matched').map(r=>r.signedDataErrorSec);
  const abs=deltas.map(Math.abs);
  // All timestamps and fingerprints remain local. Only aggregate
  // disagreement is returned, not a reconstructed song sequence.
  pairs.push({groupA:i+1,groupB:j+1,leftLines:a.lines.length,rightLines:b.lines.length,
   maximumOrderedMatches:alignment.lcs,unambiguousMatches:deltas.length,
   leftUnmatchedCount:alignment.missingLineCount,rightUnmatchedCount:alignment.extraLineCount,
   ambiguousLeftCount:alignment.ambiguousLineCount,meanAbsoluteDifferenceSec:abs.length?abs.reduce((s,v)=>s+v,0)/abs.length:null,
   maxAbsoluteDifferenceSec:abs.length?Math.max(...abs):null,
   sameEmptyBoundaries:JSON.stringify(a.empty)===JSON.stringify(b.empty)});
 }
 return {state:'comparison_only',formalMeasurement:false,productSelectionAllowed:false,truthKnown:false,
  candidateCount:ids.size,groupCount:groups.length,groupSizes:groups.map(g=>g.count),pairs};
}
