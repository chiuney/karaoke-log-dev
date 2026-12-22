import "../guest-analysis.js";
import "../dashboard-core.js";
import "../guest-projection.js";
import "./guest-api.js";
const runtime=globalThis as any;
const url=Deno.env.get("SUPABASE_URL");
const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if(!url||!secret)throw Error("SERVER_CONFIGURATION");
const handler=runtime.KaraokeGuestApi.createHandler({
 core:runtime.KaraokeDashboardCore,
 analysis:runtime.KaraokeGuestAnalysis,
 projection:runtime.KaraokeGuestProjection,
 origin:"https://chiuney.github.io",
 async readInput(token:string){
  const response=await fetch(url+"/rest/v1/rpc/read_shared_analysis_input",{
   method:"POST",
   headers:{"Content-Type":"application/json",apikey:secret,Authorization:"Bearer "+secret},
   body:JSON.stringify({token}),
   signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw Error("DATABASE_REQUEST_FAILED");
  return await response.json();
 }
});
Deno.serve(handler);
