import {configureTargets} from './target-menu.js?v=log-heading1';
const params=new URLSearchParams(location.hash.slice(1));
let saved=null;try{saved=sessionStorage.getItem('karaokeActiveShareV1')}catch{}
let deleting=false;try{deleting=!!localStorage.getItem('karaokeAccountDeletionV1')}catch{}
if(!deleting&&(params.has('share')||(!params.has('invite')&&saved))){
 const token=params.has('share')?params.get('share'):saved;
 history.replaceState(null,'',location.pathname+location.search);
 const {openGuest,clearGuest}=await import('./guest-entry.js?v=guest-preview-v04');
 configureTargets({guestMode:true,canOwn:false,openGuest,clearGuest});
 // Check membership only; do not start the owner's dashboard or fetch owner records.
 try{
  const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
  const client=createClient('https://hwvjkzxjxkxuyhhetbfl.supabase.co','sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu',{auth:{flowType:'pkce',autoRefreshToken:false,detectSessionInUrl:false}});
  const {data}=await client.auth.getSession();
  if(data.session){const {error}=await client.rpc('get_my_profile');if(!error)configureTargets({guestMode:true,canOwn:true,openGuest,clearGuest});}
 }catch{}
 await openGuest(token);
}else{
 configureTargets({guestMode:false,canOwn:true});
 await import('./auth.js?v=guest-preview-v04');
}
