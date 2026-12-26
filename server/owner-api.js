(function(root){
"use strict";
function createOwnerHandler({readRecords,core,analysis,projection,origin}){
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type","Vary":"Origin"};
 const reply=(status,value)=>new Response(JSON.stringify(value),{status,headers});
 return async request=>{
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST")return reply(405,{error:"METHOD_NOT_ALLOWED"});
  const auth=request.headers.get("authorization");
  if(!auth||!/^Bearer [^\s]+$/i.test(auth))return reply(401,{error:"AUTH_REQUIRED"});
  try{
   const rows=await readRecords(auth);
   if(!Array.isArray(rows))throw Error("INVALID_INPUT");
   const records=core.adaptRecords(rows);
   return reply(200,projection.ownerProjection(records,core.computeRecords(records,analysis),core.ownerAnalysisInput(rows)));
  }catch(e){
   if(e.message==="AUTH_REQUIRED")return reply(401,{error:"AUTH_REQUIRED"});
   if(e.message==="MEMBERSHIP_REQUIRED")return reply(403,{error:"MEMBERSHIP_REQUIRED"});
   return reply(500,{error:"SERVER_ERROR"});
  }
 };
}
const api={createOwnerHandler};
if(typeof module!=="undefined")module.exports=api;else root.KaraokeOwnerApi=api;
})(globalThis);
