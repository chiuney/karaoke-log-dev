import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {createRpcVideoServer} from "./prc-video-server.js";
import {createHandler} from "./prc-video-http.js";
const url=Deno.env.get("SUPABASE_URL")!;
const auth={persistSession:false,autoRefreshToken:false};
const client=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth});
const featureClient=(token:string)=>createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{auth,global:{headers:{Authorization:"Bearer "+token}}});
Deno.serve(createHandler(createRpcVideoServer({client,featureClient,apiKey:Deno.env.get("YOUTUBE_API_KEY"),reviewKey:Deno.env.get("PRC_REVIEW_SIGNING_KEY")}),{metadataEnabled:url==="https://mpewcakridmkfwefcilm.supabase.co"}));
