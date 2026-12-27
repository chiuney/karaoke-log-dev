"use strict";
const {createService}=require("./prc-shared-video.cjs");
const {createRepository}=require("./prc-video-repository.cjs");
const {searchVideos,refreshVideo}=require("./prc-youtube-api.cjs");
// Only invoke from a server endpoint; token must come from the Authorization header.
function createVideoServer({client,featureClient,apiKey,fetchImpl,clock=Date.now}){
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
 return createService({authorize,repository,search:(song,artist)=>searchVideos(song,artist,options),verify:id=>refreshVideo(id,options),clock});
}
module.exports={createVideoServer};
