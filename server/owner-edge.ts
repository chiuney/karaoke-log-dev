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
