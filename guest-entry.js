const endpoint='https://hwvjkzxjxkxuyhhetbfl.supabase.co/functions/v1/guest-dashboard';
const key='sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu';
const valid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let requestVersion=0;
export async function openGuest(token){
 const version=++requestVersion;
 try{sessionStorage.setItem('karaokeActiveShareV1',token??'')}catch{}
 document.getElementById('gate-targets').hidden=false;
 document.getElementById('gate-targets').onclick=()=>window.KaraokeOpenTargets();
 const gate=document.getElementById('gate'),app=document.getElementById('app'),status=document.getElementById('auth-status'),retry=document.getElementById('retry');
 document.getElementById('auth-heading').textContent='カラオケログの共有';
 document.getElementById('login').hidden=true;
 retry.hidden=true;status.textContent='共有データを取得中…';
 gate.hidden=false;app.hidden=true;window.KaraokeDashboard.clearRecords();
 try{
  if(!valid.test(token??''))throw Error('UNAVAILABLE');
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:key},body:JSON.stringify({token}),cache:'no-store',referrerPolicy:'no-referrer'});
  if(response.status===404||response.status===400)throw Error('UNAVAILABLE');
  if(!response.ok)throw Error('NETWORK');
  const payload=await response.json();
  if(version!==requestVersion)return;
  if(typeof payload.displayName!=='string'||!payload.dashboard)throw Error('NETWORK');
  try{window.KaraokeSaveTarget?.(token,payload.displayName)}catch{}
  window.KaraokeDashboard.setGuestDashboard(payload);
  gate.hidden=true;app.hidden=false;
 }catch(e){
  if(version!==requestVersion)return;
  window.KaraokeDashboard.clearRecords();
  status.textContent=e.message==='UNAVAILABLE'?'この共有リンクは利用できません。':'共有データを取得できませんでした。';
  retry.hidden=e.message==='UNAVAILABLE';retry.onclick=()=>openGuest(token);
 }
}
