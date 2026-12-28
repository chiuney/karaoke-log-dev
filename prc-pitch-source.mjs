import {convertPitchFrames,correctIsolatedPitch} from "./prc-pitch-conversion.mjs";
// Transport is injected. No production endpoint or automatic network access.
// The caller must independently establish acquisition permission.
export async function loadPracticePitch(videoId,{authorized=false,transport,signal,method="C"}={}){
 if(!authorized)throw new Error("acquisition not authorized");
 if(typeof videoId!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(videoId))throw new Error("invalid video ID");
 if(typeof transport!=="function"||!["C","D"].includes(method))throw new Error("invalid options");
 const read=async(path)=>{
  if(signal?.aborted)throw new Error("aborted");
  const response=await transport(path,{credentials:"omit",signal});
  if(!response.ok)throw new Error("HTTP "+response.status);
  return response.json();
 };
 const {song,status}=await read("/songs/"+encodeURIComponent("www.youtube.com/watch?v="+videoId)+"?format=json");
 if(!song||typeof song.code!=="string"||!/^[a-f0-9]{9}$/.test(song.code)||status?.melody!==true)throw new Error("melody unavailable");
 const url=new URL(song.permalink);
 if(!["www.youtube.com","youtube.com"].includes(url.hostname)||url.pathname!=="/watch"||url.searchParams.get("v")!==videoId)throw new Error("video mismatch");
 if(!Number.isFinite(song.length)||song.length<=0)throw new Error("invalid duration");
 const data=await read("/songs/"+song.code+"/info.json");
 const converted=convertPitchFrames(data.analysis?.voice?.[0]);
 if(!converted.records.length)throw new Error("melody empty");
 return {videoId,title:song.name,metadataDurationMs:Math.round(song.length*1000),... (method==="D"?correctIsolatedPitch(converted):converted)};
}
