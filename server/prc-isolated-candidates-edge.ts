import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {createRpcVideoServer} from "./prc-video-server.js";
import {createHandler} from "./prc-video-http.js";
const isolatedUrl="https://mpewcakridmkfwefcilm.supabase.co";
const url=Deno.env.get("SUPABASE_URL");
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const anon=Deno.env.get("SUPABASE_ANON_KEY");
const apiKey=Deno.env.get("YOUTUBE_API_KEY");
// Same existing API key; no new external service or production origin.
// Server environment checks fail closed before constructing any client.
Deno.serve(async (request:Request)=>{
 if(url!==isolatedUrl||!key||!anon||!apiKey)return new Response(JSON.stringify({error:"isolated_configuration_unavailable"}),{status:503,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 const auth={persistSession:false,autoRefreshToken:false};
 const client=createClient(url,key,{auth});
 // Even an accidental future confirm invocation cannot mutate a mapping.
 const readOnlyClient={auth:client.auth,rpc:(name:string,args:Record<string,unknown>)=>{
  if(name!=="prc_video_mapping"||!["mapping","retired"].includes(String(args?.p_action)))throw Error("diagnostic_read_only");
  return client.rpc(name,args);
 }};
 const featureClient=(token:string)=>createClient(url,anon,{auth,global:{headers:{Authorization:"Bearer "+token}}});
 // One search page plus at most one metadata-derived Topic channel search.
 // Same bounded detail lookups, no retries.
 // No retries. This is an invocation guard, not a substitute for Google quota.
 let searchCount=0,detailCount=0;
 const boundedFetch:typeof fetch=async(input,init)=>{
  const target=new URL(String(input));
  if(target.origin!=="https://youtube.googleapis.com"||(init?.method&&init.method!=="GET"))throw Error("forbidden");
  if(target.pathname==="/youtube/v3/search"){if(++searchCount>2||(searchCount===2&&!/^UC[A-Za-z0-9_-]{22}$/.test(target.searchParams.get("channelId")??"")))throw Error("diagnostic_request_limit");}
  else if(target.pathname==="/youtube/v3/videos"){if(++detailCount>11)throw Error("diagnostic_request_limit");}
  else throw Error("forbidden");
  return fetch(input,init);
 };
 const service=createRpcVideoServer({client:readOnlyClient,featureClient,apiKey,reviewKey:undefined,fetchImpl:boundedFetch});
 return createHandler(service,{metadataEnabled:true,diagnosticLookupOnly:true})(request);
});
