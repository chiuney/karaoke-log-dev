import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const isolated=location.pathname.endsWith('/practice-isolated.html');
const client=createClient(isolated?'https://mpewcakridmkfwefcilm.supabase.co':'https://hwvjkzxjxkxuyhhetbfl.supabase.co',isolated?'sb_publishable_6RS2uJrk9yi5CL-dT1Ddgw_TxKoONtt':'sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu',{auth:{flowType:'pkce'}});
import {connectPracticeVideo} from './practice-video-integration.js';
import {getPracticeVideoEndpoint} from './prc-video-client.js';
let videoController;
const host=document.getElementById('prc-preview'), gate=document.getElementById('practice-access-status');
let revision=0;
function deny(){videoController?.abort();host.hidden=true;document.getElementById('practice-header').hidden=true;window.KaraokeSynthetic?.close();gate.hidden=false;gate.textContent='この機能は現在利用できません。';}
async function check(){
 const id=++revision;
 deny();
 try{
  const {data,error}=await client.auth.getSession();
  if(error||!data.session)return;
  const {data:features,error:rpcError}=await client.rpc('get_my_features');
  if(id!==revision||rpcError||!Array.isArray(features)||!features.includes('singing_practice'))return;
  gate.hidden=true;host.hidden=false;document.getElementById('practice-header').hidden=false;
  window.KaraokeSynthetic.open(host);
  const recordId=new URLSearchParams(location.hash.slice(1)).get('recordId');
  // Only an explicitly enabled, project-bound endpoint can change the player UI.
  const projectOrigin=new URL(client.supabaseUrl).origin;
  if(recordId&&getPracticeVideoEndpoint(projectOrigin)){
   document.getElementById('practice-youtube-search')?.remove();
   videoController=new AbortController();
   connectPracticeVideo({client,projectOrigin,host,recordId,allowed:()=>id===revision&&!host.hidden,signal:videoController.signal});
  }
 }catch{if(id===revision)deny();}
}
document.getElementById('preview-open').addEventListener('click',()=>{if(!host.hidden)check();});
client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){revision++;deny();}else if(event==='SIGNED_IN'||event==='USER_UPDATED')setTimeout(check,0);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();});
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
check();
