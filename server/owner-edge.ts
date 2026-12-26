import "../analysis.js";
import "../dashboard-core.js";
import "../owner-projection.js";
import "./owner-api.js";
const runtime=globalThis as any;
const url=Deno.env.get("SUPABASE_URL");
const key=Deno.env.get("SUPABASE_ANON_KEY");
if(!url||!key)throw Error("SERVER_CONFIGURATION");
const handler=runtime.KaraokeOwnerApi.createOwnerHandler({
 core:runtime.KaraokeDashboardCore,analysis:runtime.KaraokeAnalysis,projection:runtime.KaraokeOwnerProjection,
 origin:"https://chiuney.github.io",
 async readSnapshot(authorization:string){
  const response=await fetch(url+"/rest/v1/rpc/list_my_analysis_snapshot",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:authorization},body:"{}",signal:AbortSignal.timeout(20000)});
  if(response.status===401)throw Error("AUTH_REQUIRED");
  if(response.status===403)throw Error("MEMBERSHIP_REQUIRED");
  const reader=response.body?.getReader();
  if(!reader)throw Error("INVALID_INPUT");
  const decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,body="";
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1100000){await reader.cancel();throw Error("SNAPSHOT_TOO_LARGE")}body+=decoder.decode(value,{stream:true})}body+=decoder.decode()}finally{reader.releaseLock()}
  const value=JSON.parse(body);
  if(!response.ok){if(value.message==="MEMBERSHIP_REQUIRED"||value.message==="AUTH_REQUIRED")throw Error(value.message);throw Error("DATABASE_REQUEST_FAILED")}
  return value;
 },
 async readRecords(authorization:string){
  const rows=[];let after=0;
  const signal=AbortSignal.timeout(20000);
  for(;;){
   const response=await fetch(url+"/rest/v1/rpc/list_my_records",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:authorization},body:JSON.stringify({after_no:after,page_size:500}),signal});
   if(response.status===401)throw Error("AUTH_REQUIRED");
   const page=await response.json();
   if(!response.ok){if(page.message==="MEMBERSHIP_REQUIRED")throw Error("MEMBERSHIP_REQUIRED");if(page.message==="AUTH_REQUIRED")throw Error("AUTH_REQUIRED");throw Error("DATABASE_REQUEST_FAILED")}
   if(!Array.isArray(page))throw Error("INVALID_INPUT");
   rows.push(...page);
   if(page.length<500)return rows;
   const next=Number(page.at(-1).registration_no);
   if(!Number.isSafeInteger(next)||next<=after)throw Error("INVALID_CURSOR");
   after=next;
  }
 }
});
Deno.serve(handler);
