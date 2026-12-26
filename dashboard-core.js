// Runtime-neutral dashboard calculations. No DOM, network or storage access.
(function(root){
"use strict";
function bestDate(r){return r.records.filter(x=>x.score===r.max&&/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||""))).map(x=>x.date).sort().at(-1)||""}
const hasExactDate=r=>/^\d{4}-\d{2}-\d{2}$/.test(String(r.date||"")), compareRecordDate=(a,b)=>String(a.date||"").localeCompare(String(b.date||""))||a.id-b.id, averageScore=rs=>rs.reduce((a,r)=>a+r.score,0)/rs.length;
const compareHomeSongNames=(a,b)=>{const cmp=(x,y)=>Number(!/^[a-z]/i.test(x))-Number(!/^[a-z]/i.test(y))||x.localeCompare(y,"ja");return cmp(a.artist,b.artist)||cmp(a.song||"",b.song||"")};
function groupBy(items,key){const map=new Map();for(const item of items){const k=key(item);if(!map.has(k))map.set(k,[]);map.get(k).push(item)}return map}
function homeData(input){
 const valid=input.filter(r=>Number.isFinite(r.score)&&r.score>=0&&r.score<=100&&!["0","false"].includes(String(r.displayFlag??r.display_flag??r.visible??r.show??r["表示フラグ"]??1)));
 const date=valid.filter(hasExactDate).map(r=>r.date).sort().at(-1)||"",map=groupBy(valid,analysisKey),fresh=[],best=[],growth=[],stable=[];
 const all=[...map.values()].map(rs=>{rs.sort(compareRecordDate);return {song:rs[0].song,artist:rs[0].artist,rs,count:rs.length,max:Math.max(...rs.map(r=>r.score)),avg:averageScore(rs)}});
 all.forEach(s=>{const today=s.rs.filter(r=>hasExactDate(r)&&r.date===date),prior=s.rs.filter(r=>hasExactDate(r)&&r.date<date);
 if(today.length){if(!prior.length){if(s.rs.every(hasExactDate))fresh.push({...s,first:today[0]})}else{const old=Math.max(...prior.map(r=>r.score)),now=Math.max(...today.map(r=>r.score));if(now>old)best.push({...s,old,now,delta:now-old})}}
 const last=s.rs.slice(-5);if(s.count>=10){const recent=averageScore(last),before=averageScore(s.rs.slice(-10,-5));if(recent>before)growth.push({...s,recent,before,delta:recent-before,ten:s.rs.slice(-10)})}
 if(s.count>=5){const min=Math.min(...last.map(r=>r.score)),max5=Math.max(...last.map(r=>r.score));stable.push({...s,min,max5,recent:averageScore(last),range:max5-min})}});
 fresh.sort((a,b)=>compareRecordDate(a.first,b.first)||compareHomeSongNames(a,b));best.sort((a,b)=>b.delta-a.delta||compareHomeSongNames(a,b));growth.sort((a,b)=>b.delta-a.delta||compareHomeSongNames(a,b));stable.sort((a,b)=>b.min-a.min||b.recent-a.recent||compareHomeSongNames(a,b));
 return {all,date,fresh,best,growth,stable,plays:valid.filter(r=>hasExactDate(r)&&r.date===date).length};
}
function rankStats(r){return {...r,avg:averageScore(r.records),count:r.records.length,unique:new Set(r.records.map(x=>x.song)).size,date:bestDate(r)}}
function rankItems(items,sort){return items.slice().sort((a,b)=>b[sort]-a[sort]||String(a.song||a.artist).localeCompare(String(b.song||b.artist),"ja")||a.artist.localeCompare(b.artist,"ja"))}
function adaptRecords(input){
  const dateOf=r=>["datetime","date"].includes(r.date_precision)?String(r.sung_date||""):r.date_precision==="month"?String(r.sung_month||"").slice(0,7):"";
  const timeOf=r=>r.sung_at?Date.parse(r.sung_at):NaN;
  const rows=input.filter(r=>r.score!==null&&r.score!==""&&Number.isFinite(Number(r.score))&&Number(r.score)>=0&&Number(r.score)<=100)
    .slice().sort((a,b)=>dateOf(a).localeCompare(dateOf(b))||
      (Number.isFinite(timeOf(a))&&Number.isFinite(timeOf(b))?timeOf(a)-timeOf(b):0)||
      (a.source_order!=null&&b.source_order!=null?Number(b.source_order)-Number(a.source_order):0)||
      Number(a.registration_no)-Number(b.registration_no));
  return rows.map((r,i)=>({id:i+1,recordId:String(r.id),isVisible:r.is_visible===true,version:Number(r.version),date:dateOf(r),artist:String(r.artist??""),song:String(r.title??""),score:Number(r.score),importDate:r.legacy_import_date||"",sungAt:r.date_precision==="datetime"&&Number.isFinite(timeOf(r))?r.sung_at:null,scoringMethod:r.scoring_method??null,scoringDetails:r.scoring_details??null}));
}

function computeRecords(records,analysis){records=records.filter(r=>r.isVisible);const songs=[...groupBy(records,analysisKey).values()].map(rs=>rankStats({artist:rs[0].artist,song:rs[0].song,records:rs,max:Math.max(...rs.map(r=>r.score))}));return {home:homeData(records),songs:songs.map(s=>({...s,analysisModel:analysis.songModel(s.records)})),artists:[...groupBy(records,r=>r.artist).values()].map(rs=>rankStats({artist:rs[0].artist,records:rs,max:Math.max(...rs.map(r=>r.score))}))};}
const analysisKey=s=>JSON.stringify([s.artist,s.song]);

// Separate owner-only input; never attach to legacy records or guest models.
function ownerAnalysisInput(rows){
 const keys=["id","song_id","is_visible","title","artist","score","scoring_method","detail_status","date_precision","sung_at","sung_date","sung_month","source_order","order_confidence","registration_no"];
 return rows.map(r=>({...Object.fromEntries(keys.filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]])),...(Object.hasOwn(r,"scoring_details")?{scoring_details:r.scoring_details==null?r.scoring_details:typeof r.scoring_details==="object"&&!Array.isArray(r.scoring_details)?Object.fromEntries(["pitch","stability","long_tone","dynamics","technique"].filter(k=>Object.hasOwn(r.scoring_details,k)).map(k=>[k,r.scoring_details[k]])):Array.isArray(r.scoring_details)?[]:r.scoring_details}:{}),scoring_version:null,detail_compatibility:null}));
}
const api={ownerAnalysisInput,adaptRecords,computeRecords,homeData,rankStats,rankItems,groupBy,bestDate,hasExactDate,compareRecordDate,averageScore,compareHomeSongNames,analysisKey};
if(typeof module!=="undefined")module.exports=api;else root.KaraokeDashboardCore=api;
})(globalThis);
