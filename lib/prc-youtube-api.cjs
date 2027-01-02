"use strict";
// Server-side only. Inject fetch and secret; never expose credentials to clients.
async function request(path,params,{apiKey,fetchImpl=fetch}={}){
  if(typeof apiKey!=="string"||!apiKey.trim())throw new Error("youtube_not_configured");
  const url=new URL("https://youtube.googleapis.com/youtube/v3/"+path);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  let response;
  try{response=await fetchImpl(url,{headers:{"X-Goog-Api-Key":apiKey},redirect:"error",signal:AbortSignal.timeout(12000)});}catch{throw new Error("youtube_unavailable");}
  if(!response.ok)throw new Error("youtube_request_failed");
  const data=await response.json();
  if(!Array.isArray(data?.items))throw new Error("youtube_invalid_response");
  return data.items;
}
async function searchVideos(song,artist,options,{recordingSearch=false,topicChannelId=null}={}){
  if(typeof song!=="string"||typeof artist!=="string"||!song.trim()||!artist.trim()||song.length>300||artist.length>300)throw new Error("invalid_song");
  if(topicChannelId!==null&&(recordingSearch!==true||typeof topicChannelId!=="string"||!/^UC[A-Za-z0-9_-]{22}$/.test(topicChannelId)))throw Error("invalid_channel");
  return request("search",{...(topicChannelId?{channelId:topicChannelId}:{}),part:"snippet",type:"video",videoEmbeddable:"true",q:topicChannelId?song:song+" "+artist+(recordingSearch===true?" Topic":""),maxResults:"10",regionCode:"JP"},options);
}
async function refreshVideo(id,options){
  if(typeof id!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(id))throw new Error("invalid_video");
  const items=await request("videos",{part:"status,snippet,contentDetails",id},options);
  return items.find(v=>v.id===id&&v.status?.embeddable===true&&v.status?.privacyStatus==="public")??null;
}
async function refreshVideos(ids,options){
 const unique=[...new Set(ids)];
 if(!unique.length||unique.length>50||unique.some(id=>typeof id!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(id)))throw Error("invalid_video");
 const items=await request("videos",{part:"status,snippet,contentDetails",id:unique.join(",")},options);
 return new Map(items.filter(v=>unique.includes(v.id)&&v.status?.embeddable===true&&v.status?.privacyStatus==="public").map(v=>[v.id,v]));
}
module.exports={searchVideos,refreshVideo,refreshVideos};
