"use strict";
// Server-side only. Inject fetch and secret; never expose credentials to clients.
async function request(path,params,{apiKey,fetchImpl=fetch}={}){
  if(typeof apiKey!=="string"||!apiKey.trim())throw new Error("youtube_not_configured");
  const url=new URL("https://youtube.googleapis.com/youtube/v3/"+path);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  let response;
  try{response=await fetchImpl(url,{headers:{"X-Goog-Api-Key":apiKey},redirect:"error"});}catch{throw new Error("youtube_unavailable");}
  if(!response.ok)throw new Error("youtube_request_failed");
  const data=await response.json();
  if(!Array.isArray(data?.items))throw new Error("youtube_invalid_response");
  return data.items;
}
async function searchVideos(song,artist,options){
  if(typeof song!=="string"||typeof artist!=="string"||!song.trim()||!artist.trim()||song.length>300||artist.length>300)throw new Error("invalid_song");
  return request("search",{part:"snippet",type:"video",videoEmbeddable:"true",q:song+" "+artist,maxResults:"10",regionCode:"JP"},options);
}
async function refreshVideo(id,options){
  if(typeof id!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(id))throw new Error("invalid_video");
  const items=await request("videos",{part:"status,snippet",id},options);
  return items.find(v=>v.id===id&&v.status?.embeddable===true&&v.status?.privacyStatus==="public")??null;
}
module.exports={searchVideos,refreshVideo};
