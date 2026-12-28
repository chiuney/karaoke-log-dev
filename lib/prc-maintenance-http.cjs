"use strict";
// Dedicated scheduler credential only: never expose or queue a service_role key.
function createMaintenanceHandler({token,run,configured,checkYoutube}){
 function reply(status,body){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});}
 function equal(a,b){
  if(typeof a!=="string"||typeof b!=="string"||b.length<32||a.length!==b.length)return false;
  let difference=0;for(let i=0;i<a.length;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);
  return difference===0;
 }
 return async request=>{
  if(!equal(request.headers.get("X-PRC-Maintenance-Token"),token))return reply(403,{error:"forbidden"});
  if(request.method!=="POST")return reply(405,{error:"method_not_allowed"});
  let body;
  try{const raw=await request.text();if(raw.length>256)return reply(413,{error:"request_too_large"});body=JSON.parse(raw);}catch{return reply(400,{error:"invalid_request"});}
  if(body?.action==="health")return reply(200,{youtubeConfigured:configured()});
  if(body?.action==="check_youtube"){
   if(!configured())return reply(503,{youtubeConfigured:false,youtubeReachable:false});
   try{await checkYoutube();return reply(200,{youtubeConfigured:true,youtubeReachable:true});}
   catch{return reply(503,{youtubeConfigured:true,youtubeReachable:false});}
  }
  if(body?.action!=="maintain")return reply(400,{error:"invalid_action"});
  try{const result=await run();return reply(result.complete?200:503,result);}catch{return reply(503,{error:"maintenance_unavailable"});}
 };
}
module.exports={createMaintenanceHandler};
