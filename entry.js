const startup=window.KaraokeStartup;
try{
 const {configureTargets}=await import('./target-menu.js?v=log-heading1');
 if(!startup?.failed()){
  const params=new URLSearchParams(location.hash.slice(1));
  let saved=null;try{saved=sessionStorage.getItem('karaokeActiveShareV1')}catch{}
  let deleting=false;try{deleting=!!localStorage.getItem('karaokeAccountDeletionV1')}catch{}
  if(!deleting&&(params.has('share')||(!params.has('invite')&&saved))){
   const token=params.has('share')?params.get('share'):saved;
   const {openGuest,clearGuest}=await import('./guest-entry.js?v=startup-splash-v12');
   if(!startup?.failed()){
    // Persist the explicit target before removing the hash; retain it if storage
    // is unavailable or empty, so reloading after a failed import cannot switch targets.
    if(params.has('share')&&token){
     try{sessionStorage.setItem('karaokeActiveShareV1',token);history.replaceState(null,'',location.pathname+location.search)}catch{}
    }
    configureTargets({guestMode:true,canOwn:false,openGuest,clearGuest});
    // Membership only; never fetch the owner's dashboard in guest mode.
    try{
     const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
     if(!startup?.failed()){
      const client=createClient('https://hwvjkzxjxkxuyhhetbfl.supabase.co','sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu',{auth:{flowType:'pkce',autoRefreshToken:false,detectSessionInUrl:false}});
      const {data}=await client.auth.getSession();
      if(!startup?.failed()&&data.session){const {error}=await client.rpc('get_my_profile');if(!error&&!startup?.failed())configureTargets({guestMode:true,canOwn:true,openGuest,clearGuest});}
     }
    }catch{}
    if(!startup?.failed())await openGuest(token);
   }
  }else{
   configureTargets({guestMode:false,canOwn:true});
   await import('./auth.js?v=startup-splash-v12');
  }
 }
}catch{startup?.fail()}
