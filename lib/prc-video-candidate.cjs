"use strict";
// Pure selection; retain only exact normalized song/artist combinations with
// a small allowlist of presentation suffixes (never arbitrary partial titles).
function normalize(value) {
 return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu,"");
}
const suffix=/(?:\s*[（(\[【「]\s*(?:official\s+(?:music\s+video|video|mv|audio|lyric\s+video)|music\s+video|mv|ミュージックビデオ|公式(?:mv|動画))\s*[）)\]】」]|\s+(?:official\s+(?:music\s+video|video|mv|audio|lyric\s+video)|music\s+video|mv|ミュージックビデオ|公式(?:mv|動画)))\s*$/i;
function stripSuffix(value) {
 let title=String(value??"").normalize("NFKC").trim(),previous;
 do {previous=title;title=title.replace(suffix,"").trim();} while(title!==previous);
 return title;
}
function selectCandidates(song, artist, items) {
 const s=normalize(song),a=normalize(artist);
 if(!s||!a||!Array.isArray(items))return [];
 const ranked=items.map((item,index)=>{
  const id=item?.id?.videoId,raw=item?.snippet?.title,channel=normalize(item?.snippet?.channelTitle);
  const titles=[normalize(raw),normalize(stripSuffix(raw))];
  const artistInTitle=titles.some(t=>t===s+a||t===a+s);
  // Match channel identity, not a substring in an unrelated channel name.
  const artistChannel=[a,a+"topic",a+"official",a+"officialchannel",a+"公式",a+"公式チャンネル"].includes(channel);
  if(typeof id!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(id)||(!artistInTitle&&!(titles.includes(s)&&artistChannel)))return null;
  return {videoId:id,score:(artistInTitle?2:0)+(artistChannel?3:0),index};
 }).filter(Boolean).sort((x,y)=>y.score-x.score||x.index-y.index);
 return [...new Set(ranked.map(v=>v.videoId))];
}
function selectCandidate(song,artist,items){return selectCandidates(song,artist,items)[0]??null;}
module.exports={selectCandidate,selectCandidates};
