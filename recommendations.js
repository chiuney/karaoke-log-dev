(function(root){
"use strict";
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v?v:null;
const mean=a=>a.reduce((s,x)=>s+x.score,0)/a.length;
const name=(a,b)=>a.title.localeCompare(b.title,"ja")||a.artist.localeCompare(b.artist,"ja")||a.songId.localeCompare(b.songId);
function recommendations(input,complete,isKnownArtist){
 if(complete!==true||!Array.isArray(input)||typeof isKnownArtist!=="function")return null;
 const seen=new Set(),groups=new Map();
 for(const r of input){
  if(!r||!uuid(r.id)||!uuid(r.song_id)||seen.has(r.id)||typeof r.is_visible!=="boolean")return null;
  seen.add(r.id);
  if(!r.is_visible||r.scoring_method!=="分析採点マスター"||r.scoring_version!==null||typeof r.score!=="number"||!Number.isFinite(r.score)||r.score<0||r.score>100||typeof r.artist!=="string"||typeof r.title!=="string"||isKnownArtist(r.artist)!==true)continue;
  const date=["date","datetime"].includes(r.date_precision)?day(r.sung_date):null;
  const time=r.date_precision==="datetime"&&date&&typeof r.sung_at==="string"&&/(Z|[+-]\d\d:\d\d)$/.test(r.sung_at)?Date.parse(r.sung_at):NaN;
  const row={score:r.score,date,time:Number.isFinite(time)?time:null,title:r.title,artist:r.artist};
  if(!groups.has(r.song_id))groups.set(r.song_id,[]);
  groups.get(r.song_id).push(row);
 }
 const songs=[...groups].map(([songId,rows])=>{
  const display=rows.slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))||(b.time??-Infinity)-(a.time??-Infinity)||a.title.localeCompare(b.title,"ja")||a.artist.localeCompare(b.artist,"ja"))[0];
  return {songId,title:display.title,artist:display.artist,rows,count:rows.length,average:mean(rows)};
 });
 const stable=[];
 for(const s of songs){
  if(s.count<5)continue;
  if(s.count>5&&s.rows.some(r=>!r.date))continue;
  const sorted=s.rows.slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))||(b.time??-Infinity)-(a.time??-Infinity));
  if(sorted.length>5){
   const boundary=sorted[4],next=sorted[5];
   if(boundary.date===next.date&&(boundary.time===null||next.time===null||boundary.time===next.time||sorted.some(r=>r.date===boundary.date&&r.time===null)))continue;
  }
  const recent=sorted.slice(0,5);
  stable.push({...summary(s),minimum:Math.min(...recent.map(r=>r.score)),recentAverage:mean(recent)});
 }
 stable.sort((a,b)=>b.minimum-a.minimum||b.recentAverage-a.recentAverage||name(a,b));
 const averages=songs.map(s=>s.average).sort((a,b)=>a-b),n=averages.length;
 const median=n?(averages[Math.floor((n-1)/2)]+averages[Math.floor(n/2)])/2:null;
 const again=n<5?null:songs.filter(s=>s.count<=2&&s.average>=median).map(summary).sort((a,b)=>b.average-a.average||name(a,b));
 const all=songs.flatMap(s=>s.rows),days=[...new Set(all.map(r=>r.date).filter(Boolean))].sort();
 let longTime=null;
 if(days.length>=4&&all.every(r=>r.date)){
  longTime=songs.map(s=>({...summary(s),lastDate:s.rows.map(r=>r.date).sort().at(-1)})).filter(s=>s.lastDate<days.at(-3)).map(s=>({...s,missedDays:days.filter(d=>d>s.lastDate).length}));
  const rank=(s,k)=>1+longTime.filter(t=>t[k]>s[k]).length;
  longTime=longTime.map(s=>({...s,rankSum:rank(s,"average")+rank(s,"missedDays")})).sort((a,b)=>a.rankSum-b.rankSum||b.average-a.average||b.missedDays-a.missedDays||name(a,b));
 }
 return {reference:true,songCount:n,median,stable,again,longTime};
}
function summary(s){return {songId:s.songId,title:s.title,artist:s.artist,count:s.count,average:s.average}}
const api={recommendations};if(typeof module!=="undefined")module.exports=api;else root.KaraokeRecommendations=api;
})(globalThis);
