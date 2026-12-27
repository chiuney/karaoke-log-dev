"use strict";
// Pure candidate selection; no network, credentials or persistence.
function normalize(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu,"");
}
function selectCandidate(song, artist, items) {
  const s=normalize(song), a=normalize(artist);
  if(!s||!a||!Array.isArray(items)) return null;
  return items.map((item,index)=>{
    const id=item?.id?.videoId, title=normalize(item?.snippet?.title), channel=normalize(item?.snippet?.channelTitle);
    if(typeof id!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(id)||!(title===s||title===s+a||title===a+s)||!(title.includes(a)||channel.includes(a))) return null;
    return {videoId:id,score:(title.includes(a)?2:0)+(channel.includes(a)?1:0),index};
  }).filter(Boolean).sort((x,y)=>y.score-x.score||x.index-y.index)[0]?.videoId??null;
}
module.exports={selectCandidate};
