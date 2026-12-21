import "../dashboard-core.js";
import "../analysis.js";
import "../guest-projection.js";
import "./guest-api.js";
const url=Deno.env.get("SUPABASE_URL");
const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
if(!url||!key)throw Error("SERVER_CONFIGURATION");
const readInput=async token=>{
 const response=await fetch(url+"/rest/v1/rpc/read_shared_analysis_input",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({token})});
 if(!response.ok)throw Error("DATABASE_ERROR");
 return response.json();
};
Deno.serve(globalThis.KaraokeGuestApi.createHandler({readInput,core:globalThis.KaraokeDashboardCore,analysis:globalThis.KaraokeAnalysis,projection:globalThis.KaraokeGuestProjection,origin:"https://chiuney.github.io"}));
