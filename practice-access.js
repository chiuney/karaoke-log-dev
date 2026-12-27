import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const client=createClient('https://hwvjkzxjxkxuyhhetbfl.supabase.co','sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu',{auth:{flowType:'pkce'}});
const host=document.getElementById('prc-preview'), gate=document.getElementById('practice-access-status');
let revision=0;
function deny(){host.hidden=true;document.getElementById('practice-header').hidden=true;window.KaraokeSynthetic?.close();gate.hidden=false;gate.textContent='この機能は現在利用できません。';}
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
 }catch{if(id===revision)deny();}
}
document.getElementById('preview-open').addEventListener('click',()=>{if(!host.hidden)check();});
client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){revision++;deny();}else if(event==='SIGNED_IN'||event==='USER_UPDATED')setTimeout(check,0);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();});
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
check();
