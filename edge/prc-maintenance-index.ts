import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {createRpcRepository} from "./prc-video-rpc-repository.js";
import {refreshVideos} from "./prc-youtube-api.js";
import {runMaintenanceAll} from "./prc-video-maintenance.js";
import {createMaintenanceHandler} from "./prc-maintenance-http.js";
const apiKey=Deno.env.get("YOUTUBE_API_KEY");
const repository=createRpcRepository(createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}}));
// Gateway JWT verification remains on. A normal user JWT or anon JWT alone cannot run maintenance.
Deno.serve(createMaintenanceHandler({
 token:Deno.env.get("PRC_MAINTENANCE_TOKEN"),
 configured:()=>!!apiKey?.trim(),
 run:()=>runMaintenanceAll({repository,refreshBatch:ids=>refreshVideos(ids,{apiKey})})
}));
