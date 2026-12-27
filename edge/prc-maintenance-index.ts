import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {createRepository} from "./prc-video-repository.js";
import {refreshVideos} from "./prc-youtube-api.js";
import {runMaintenanceAll} from "./prc-video-maintenance.js";
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const apiKey=Deno.env.get("YOUTUBE_API_KEY");
const repository=createRepository(createClient(Deno.env.get("SUPABASE_URL")!,key,{auth:{persistSession:false,autoRefreshToken:false}}));
function reply(status:number,body:object){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});}
Deno.serve(async (request:Request)=>{
 // JWT gateway plus exact server credential; a normal authenticated JWT is insufficient.
 if(!key||request.headers.get("Authorization")!=="Bearer "+key)return reply(403,{error:"forbidden"});
 if(request.method!=="POST")return reply(405,{error:"method_not_allowed"});
 try{
  const raw=await request.text();
  if(raw.length>256)return reply(413,{error:"request_too_large"});
  const body=raw?JSON.parse(raw):{};
  if(body.action==="health")return reply(200,{youtubeConfigured:!!apiKey?.trim()});
  if(body.action!=="maintain")return reply(400,{error:"invalid_action"});
  const result=await runMaintenanceAll({repository,refreshBatch:ids=>refreshVideos(ids,{apiKey})});
  return reply(result.complete?200:503,result);
 }catch{return reply(503,{error:"maintenance_unavailable"});}
});
