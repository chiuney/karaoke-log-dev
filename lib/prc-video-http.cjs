"use strict";
// Framework-independent endpoint; deployment supplies the trusted server service.
function createHandler(service,{origin="https://chiuney.github.io",metadataEnabled=false,diagnosticLookupOnly=false}={}){
 return async function handle(request){
  const headers={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
  if(request.headers.get("Origin")===origin)headers["Access-Control-Allow-Origin"]=origin;
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  if(request.headers.get("Origin")!==origin)return reply(403,{error:"forbidden"});
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{...headers,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type"}});
  if(request.method!=="POST")return reply(405,{error:"method_not_allowed"});
  const token=/^Bearer ([^\s]+)$/.exec(request.headers.get("Authorization")||"")?.[1];
  if(!token)return reply(401,{error:"unauthorized"});
  let body;
  try{const raw=await request.text();if(raw.length>2048)return reply(413,{error:"request_too_large"});body=JSON.parse(raw);}catch{return reply(400,{error:"invalid_request"});}
  if(!body||!(diagnosticLookupOnly?["lookup"]:["lookup","confirm",...(metadataEnabled?["metadata"]:[])]).includes(body.action))return reply(400,{error:"invalid_request"});
  if(body.recordingSearch!==undefined&&(!(diagnosticLookupOnly&&metadataEnabled&&body.action==="lookup")||body.recordingSearch!==true))return reply(400,{error:"invalid_request"});
  try{
   const result=body.action==="metadata"?await service.metadata(token,body.recordId,body.videoId):body.action==="lookup"?await (metadataEnabled&&(diagnosticLookupOnly||body.includeCandidateMetadata===true)?service.lookup(token,body.recordId,{includeCandidateMetadata:true,...(diagnosticLookupOnly?{diagnosticDiscovery:true,...(body.recordingSearch===true?{recordingSearch:true}:{})}:{})}):service.lookup(token,body.recordId)):await (body.review===undefined?service.confirm(token,body.recordId,body.videoId):service.confirm(token,body.recordId,body.videoId,body.review));
   return reply(200,result);
  }catch(e){
   const code=e?.message;
   if(code==="forbidden")return reply(403,{error:code});
   if(["invalid_song","invalid_video","invalid_candidate"].includes(code))return reply(400,{error:code});
   if(code==="song_not_found")return reply(404,{error:code});
   if(["mapping_expired","mapping_retired"].includes(code))return reply(409,{error:code});
   return reply(503,{error:"service_unavailable"});
  }
 };
}
module.exports={createHandler};
