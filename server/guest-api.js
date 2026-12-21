// Guest API handler; dependency injection keeps privileged access server-side.
(function(root){
"use strict";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function createHandler({readInput,core,analysis,projection,origin}){
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type, authorization, apikey","Vary":"Origin"};
 const reply=(status,value)=>new Response(JSON.stringify(value),{status,headers});
 return async request=>{
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST")return reply(405,{error:"METHOD_NOT_ALLOWED"});
  let token;
  try{const body=await request.text();if(body.length>256)return reply(400,{error:"INVALID_INPUT"});token=JSON.parse(body).token;}catch{return reply(400,{error:"INVALID_INPUT"})}
  if(typeof token!=="string"||!uuid.test(token))return reply(400,{error:"INVALID_INPUT"});
  try{
   const input=await readInput(token);
   if(!input)return reply(404,{error:"SHARE_UNAVAILABLE"});
   if(typeof input.display_name!=="string"||!Array.isArray(input.records))throw new Error("INVALID_SERVER_INPUT");
   const model=core.computeRecords(core.adaptRecords(input.records),analysis);
   return reply(200,{displayName:input.display_name,dashboard:projection.guestProjection(model)});
  }catch{return reply(500,{error:"SERVER_ERROR"})}
 };
}
const api={createHandler};
if(typeof module!=="undefined")module.exports=api;else root.KaraokeGuestApi=api;
})(globalThis);
