import "../analysis.js";
import "../guest-analysis.js";
import "../dashboard-core.js";
import "../guest-projection.js";
import "../owner-projection.js";
import "../server/guest-api.js";
import "../server/owner-api.js";
const g=globalThis as any;
Deno.test("Deno runtime loads both dashboard handlers and computes synthetic data",async()=>{
 const rows=Array.from({length:5000},(_,i)=>({id:String(i),registration_no:i+1,is_visible:i%11!==0,artist:"Artist",title:"Song "+i%31,score:80+i%20,date_precision:"date",sung_date:"2026-12-01"}));
 const core=g.KaraokeDashboardCore,analysis=g.KaraokeAnalysis;
 const guest=g.KaraokeGuestApi.createHandler({core,analysis:g.KaraokeGuestAnalysis,projection:g.KaraokeGuestProjection,origin:"https://example.test",readInput:async()=>({display_name:"Test",records:rows})});
 const owner=g.KaraokeOwnerApi.createOwnerHandler({core,analysis,projection:g.KaraokeOwnerProjection,origin:"https://example.test",readRecords:async()=>rows});
 for(const [handler,request] of [[guest,new Request("https://example.test",{method:"POST",body:JSON.stringify({token:"12345678-1234-4234-8234-123456789abc",projectionVersion:3})})],[owner,new Request("https://example.test",{method:"POST",headers:{authorization:"Bearer synthetic"}})]]){
  const start=performance.now(),response=await handler(request),body=await response.text();
  if(response.status!==200)throw Error("Unexpected status "+response.status);
  console.log("Synthetic runtime response bytes",new TextEncoder().encode(body).length,"elapsed ms",performance.now()-start);
 }
});
