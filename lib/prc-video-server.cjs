"use strict";
const {createService}=require("./prc-shared-video.cjs");
const {createRepository}=require("./prc-video-repository.cjs");
const {createRpcRepository}=require("./prc-video-rpc-repository.cjs");
const {searchVideos,refreshVideo,refreshVideos}=require("./prc-youtube-api.cjs");
// Only invoke from a server endpoint; token must come from the Authorization header.
function createVideoServer({client,featureClient,apiKey,reviewKey,fetchImpl,clock=Date.now}){
 const repository=createRepository(client);
 async function authorize(token){
  if(typeof token!=="string"||!token)return false;
  const {data,error}=await client.auth.getUser(token);
  if(error||!data?.user?.id||data.user.is_anonymous)return false;
  const result=await client.schema("karaoke_v13").from("memberships").select("user_id").eq("user_id",data.user.id).eq("is_active",true).is("revoked_at",null).is("deletion_requested_at",null).maybeSingle();
  if(result.error||result.data?.user_id!==data.user.id||typeof featureClient!=="function")return false;
  const features=await featureClient(token).rpc("get_my_features");
  return !features.error&&Array.isArray(features.data)&&features.data.includes("singing_practice");
 }
 const options={apiKey,fetchImpl};
 const service=createService({authorize,repository,search:(song,artist)=>searchVideos(song,artist,options),verify:id=>refreshVideo(id,options),reviewKey,clock});
 async function resolve(token,recordId){
  if(!await authorize(token))throw Error('forbidden');
  if(typeof recordId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recordId))throw Error('invalid_song');
  const {data,error}=await client.auth.getUser(token);
  if(error||!data?.user?.id)throw Error('forbidden');
  const row=await client.schema('karaoke_v13').from('singing_records').select('song_id').eq('id',recordId).eq('user_id',data.user.id).eq('is_visible',true).maybeSingle();
  if(row.error||!row.data?.song_id)throw Error('song_not_found');
  return row.data.song_id;
 }
 return {metadata:async(token,id,video)=>service.metadata(token,await resolve(token,id),video),lookup:async(token,id)=>service.lookup(token,await resolve(token,id)),confirm:async(token,id,video,review)=>service.confirm(token,await resolve(token,id),video,review)};
}
// The isolated Data API deliberately does not expose karaoke_v13. Resolve
// the owner record through an authenticated, feature-gated RPC; only mapping
// operations use the service role. The returned song is trusted server data.
function createRpcVideoServer({client,featureClient,apiKey,reviewKey,fetchImpl,clock=Date.now}){
 const repository=createRpcRepository(client),options={apiKey,fetchImpl};
 async function context(token,recordId){
  if(typeof token!=="string"||!token)throw Error("forbidden");
  if(typeof recordId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recordId))throw Error("invalid_song");
  const {data,error}=await client.auth.getUser(token);
  if(error||!data?.user?.id||data.user.is_anonymous)throw Error("forbidden");
  const result=await featureClient(token).rpc("prc_video_record_context",{p_record_id:recordId});
  if(result.error)throw Error(result.error.code==="P0002"?"song_not_found":result.error.code==="42501"?"forbidden":"repository_unavailable");
  const song=result.data;if(!song?.id||typeof song.title!=="string"||typeof song.artist!=="string")throw Error("song_not_found");
  const service=createService({authorize:async()=>true,repository:{...repository,getSong:async id=>id===song.id?song:null},search:(title,artist,searchOptions)=>searchVideos(title,artist,options,searchOptions),verify:id=>refreshVideo(id,options),verifyBatch:ids=>refreshVideos(ids,options),reviewKey,clock});
  return {service,id:song.id};
 }
 return {
  async metadata(token,recordId,videoId){const {service,id}=await context(token,recordId);return service.metadata(token,id,videoId);},
  async lookup(token,recordId,options){const {service,id}=await context(token,recordId);return service.lookup(token,id,options);},
  async confirm(token,recordId,videoId,review){const {service,id}=await context(token,recordId);return service.confirm(token,id,videoId,review);}
 };
}
module.exports={createVideoServer,createRpcVideoServer};
