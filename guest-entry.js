const endpoint='https://hwvjkzxjxkxuyhhetbfl.supabase.co/functions/v1/guest-dashboard';
const key='sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu';
const valid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let requestVersion=0;
const startup=window.KaraokeStartup;
startup?.onFailure(()=>{++requestVersion;window.KaraokeDashboard.clearRecords()});
export function clearGuest(){document.getElementById('auth-service-description').hidden=true;++requestVersion;try{sessionStorage.removeItem('karaokeActiveShareV1')}catch{};window.KaraokeDashboard.clearRecords();document.getElementById('app').hidden=true;document.getElementById('gate').hidden=false;document.getElementById('auth-heading').textContent='カラオケログの共有';document.getElementById('auth-status').textContent='カラオケログを選択してください。';document.getElementById('retry').hidden=true;}

export async function openGuest(token){
 if(startup?.failed())return;
 const initial=!!startup?.pending();
 const version=++requestVersion;
 const current=()=>version===requestVersion&&!startup?.failed();
 let name;try{name=window.KaraokeTargetName?.(token)}catch{}
 const heading=document.getElementById('auth-heading');
 try{sessionStorage.setItem('karaokeActiveShareV1',token??'')}catch{}
 document.getElementById('gate-targets').hidden=false;
 document.getElementById('gate-targets').onclick=()=>window.KaraokeOpenTargets();
 const gate=document.getElementById('gate'),app=document.getElementById('app'),status=document.getElementById('auth-status'),retry=document.getElementById('retry');
 heading.textContent=name?name+'のカラオケログ':'カラオケログの共有';
 document.getElementById('auth-service-description').hidden=true;
 document.getElementById('login').hidden=true;
 retry.hidden=true;status.textContent='共有データを取得中…';
 gate.hidden=initial;app.hidden=true;window.KaraokeDashboard.clearRecords();
 try{
  if(!valid.test(token??''))throw Error('UNAVAILABLE');
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:key},body:JSON.stringify({token,projectionVersion:3}),cache:'no-store',referrerPolicy:'no-referrer',...(initial?{signal:startup.signal}:{})});
  if(response.status===403){const error=await response.json();if(error.error==='SHARE_PRIVATE')throw Error('PRIVATE');}
  if(response.status===404){const error=await response.json();if(error.error==='SHARE_EXPIRED')throw Error('EXPIRED');throw Error('UNAVAILABLE');}
  if(response.status===400)throw Error('UNAVAILABLE');
  if(!response.ok)throw Error('NETWORK');
  const payload=await response.json();
  if(!current())return;
  if(typeof payload.displayName!=='string'||!payload.dashboard)throw Error('NETWORK');
  try{window.KaraokeSaveTarget?.(token,payload.displayName)}catch{}
  window.KaraokeDashboard.setGuestDashboard(payload);
  gate.hidden=true;app.hidden=false;if(initial)startup.complete();
 }catch(e){
  if(!current())return;
  window.KaraokeDashboard.clearRecords();
  if(initial&&!['PRIVATE','EXPIRED','UNAVAILABLE'].includes(e.message)){startup.fail();return;}
  if(e.message==='EXPIRED'){try{window.KaraokeRemoveTarget?.(token);sessionStorage.removeItem('karaokeActiveShareV1')}catch{}}
  if(e.message==='PRIVATE'){try{window.KaraokeMarkPrivate?.(token)}catch{}}
  status.textContent=({PRIVATE:name?'現在非公開です。公開されるまでお待ちください。':'このカラオケログは現在非公開です。公開されるまでお待ちください。',EXPIRED:'この共有リンクは無効になりました。共有元に新しいリンクをご確認ください。',UNAVAILABLE:'この共有リンクは利用できません。共有元にリンクをご確認ください。'})[e.message]??(name?'読み込めませんでした。再試行してください。':'カラオケログを読み込めませんでした。再試行してください。');
  retry.hidden=['UNAVAILABLE','EXPIRED'].includes(e.message);retry.onclick=()=>openGuest(token);
  gate.hidden=false;if(initial)startup.complete();
 }
}
