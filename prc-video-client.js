// Caller supplies the already authenticated client and explicit matching endpoint.
export function createPracticeVideoClient(client, endpoint, projectOrigin){
 const url=new URL(endpoint);
 if(url.protocol!=="https:"||url.origin!==projectOrigin||url.pathname!=="/functions/v1/prc-shared-video-test"||url.search||url.hash)throw Error("invalid_endpoint");
 async function call(action,songId,videoId){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(songId))throw Error("invalid_song");
  const {data,error}=await client.auth.getSession();
  if(error||!data.session?.access_token)throw Error("unauthorized");
  const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({action,songId,videoId}),cache:"no-store",redirect:"error",credentials:"omit"});
  if(!response.ok)throw Error("video_unavailable");
  const result=await response.json();
  if(result.kind==="not_found")return result;
  if(!["candidate","registered"].includes(result.kind)||!/^[A-Za-z0-9_-]{11}$/.test(result.videoId))throw Error("invalid_response");
  return result;
 }
 return {lookup:id=>call("lookup",id),confirm:(id,video)=>call("confirm",id,video)};
}
