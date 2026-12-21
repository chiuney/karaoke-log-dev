import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

const client=createClient('https://hwvjkzxjxkxuyhhetbfl.supabase.co','sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu',{auth:{flowType:'pkce'}});
const el=id=>document.getElementById(id), gate=el('gate'), app=el('app'), dialog=el('account');
const appUrl=new URL('./',location.href).href;
const inviteKey='karaokeInviteV13';
const incoming=new URLSearchParams(location.hash.slice(1)).get('invite');
if(incoming){sessionStorage.setItem(inviteKey,incoming);history.replaceState(null,'',location.pathname+location.search)}
let currentUser=null, generation=0, ready=false, refreshRunning=false, sessionRevision=0;
let loadingUser=null, observedMarker=null, visibilityWriting=false;
function invalidateSession(uid){
  sessionRevision++;
  generation++;
  currentUser=uid;
  loadingUser=null;
}
const markerKey=uid=>'karaokeDataChangeV1:'+uid;
function dataMarker(uid){try{return localStorage.getItem(markerKey(uid))}catch{return null}}
function checkDirty(){
  if(ready&&currentUser&&document.visibilityState==='visible'&&!visibilityWriting&&!loadingUser&&dataMarker(currentUser)!==observedMarker)resume();
}

async function rpc(name,args){
  const {data,error}=await client.rpc(name,args);
  if(error)throw error;
  return data;
}
function closeAccount(){
  clearShareFeedback();
  if(el('share-settings')){shareRevision++;el('share-settings').hidden=true;el('share-link').value='';el('share-name').value='';}
  if(dialog.open)dialog.close();
  el('invite-link').value='';
  el('invite-label').hidden=true;el('copy').hidden=true;el('account-status').textContent='';
}
function showGate(message,{login=false,redeem=false,retry=false,logout=false}={}){
  ready=false;observedMarker=null;closeAccount();window.KaraokeDashboard.clearRecords();
  app.hidden=true;gate.hidden=false;
  const registering=login&&!!sessionStorage.getItem(inviteKey);
  const heading=el('auth-heading');
  if(heading)heading.textContent=registering?'新規登録':'ログイン';
  el('login').textContent=registering?'Googleで登録':'Googleでログイン';
  el('auth-status').textContent=registering&&message==='Googleアカウントでログインしてください'?'Googleアカウントで利用を開始できます。':message;
  el('login').hidden=!login;el('login').disabled=!login;
  el('redeem').hidden=!redeem;el('retry').hidden=!retry;el('gate-logout').hidden=!logout;
  el('issue').hidden=true;
}
async function loadOwnerDashboard(expectedGeneration=generation){
 const {data,error}=await client.auth.getSession();
 if(error||!data.session)throw Error('AUTH_REQUIRED');
 if(expectedGeneration!==generation)throw Error('SESSION_CHANGED');
 const response=await fetch('https://hwvjkzxjxkxuyhhetbfl.supabase.co/functions/v1/owner-dashboard',{
  method:'POST',headers:{authorization:'Bearer '+data.session.access_token,apikey:'sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu'},cache:'no-store'
 });
 const payload=await response.json();
 if(expectedGeneration!==generation)throw Error('SESSION_CHANGED');
 if(!response.ok)throw Error(payload.error||'SERVER_ERROR');
 return payload;
}
async function refresh(session){
  const uid=session?.user?.id??null;
  if(uid&&loadingUser===uid)return;
  const g=++generation;
  if(uid!==currentUser){
    currentUser=uid;
    showGate(uid?'利用権限を確認中…':'Googleアカウントでログインしてください',{login:!uid,logout:!!uid});
  }
  if(!uid){showGate('Googleアカウントでログインしてください',{login:true});return}
  const wasReady=ready;
  if(!wasReady)showGate('利用権限を確認中…',{logout:true});
  loadingUser=uid;
  const marker=dataMarker(uid);
  try{
    // Successful execution confirms formal membership; null is valid for no profile yet.
    if(!wasReady){
      try{await rpc('get_my_profile')}
      catch(e){
        const token=sessionStorage.getItem(inviteKey);
        if(e.message!=='MEMBERSHIP_REQUIRED'||!token)throw e;
        if(g!==generation)return;
        showGate('招待を確認中…',{logout:true});
        try{await rpc('redeem_invite',{token})}
        catch(inviteError){
          if(g!==generation)return;
          showGate(inviteError.message==='INVITE_INVALID'?'招待リンクが無効か、有効期限が切れています。':'登録できませんでした。再試行してください。',{retry:inviteError.message!=='INVITE_INVALID',logout:true});
          return;
        }
        if(g!==generation)return;
        sessionStorage.removeItem(inviteKey);
        await rpc('get_my_profile');
      }
      if(g!==generation)return;
      if(sessionStorage.getItem(inviteKey))sessionStorage.removeItem(inviteKey);
    }
    if(g!==generation)return;
    const payload=await loadOwnerDashboard(g);
    if(g!==generation)return;
    if(!wasReady){
      // A successful admin-only read is a permission check; do not retain the result.
      el('issue').hidden=true;
      try{await rpc('list_invitations',{page_size:1});if(g===generation)el('issue').hidden=false}catch(e){if(e.message!=='FORBIDDEN'&&g===generation)console.warn('招待権限を確認できませんでした')}
    }
    if(g!==generation)return;
    window.KaraokeDashboard.setOwnerDashboard(payload);
    gate.hidden=true;app.hidden=false;ready=true;observedMarker=marker;
  }catch(e){
    if(g!==generation)return;
    if(e.message==='MEMBERSHIP_REQUIRED'){
      const haveInvite=!!sessionStorage.getItem(inviteKey);
      showGate(haveInvite?'登録できませんでした。再試行してください。':'利用には招待リンクが必要です',{retry:haveInvite,logout:true});
    }else if(e.message==='AUTH_REQUIRED'){
      showGate('ログイン状態を確認できません',{login:true,logout:true,retry:true});
    }else{
      showGate('データを取得できません。再試行してください。',{retry:true,logout:true});
      console.error('Dashboard load failed:',e.message);
    }
  }finally{
    if(g===generation){loadingUser=null;setTimeout(checkDirty,0)}
  }
}
window.KaraokeSetRecordVisibility=async(id,visible,version)=>{
  if(!ready||!currentUser||loadingUser||visibilityWriting)throw Error('AUTH_REQUIRED');
  const g=generation,uid=currentUser;
  visibilityWriting=true;
  let committed=false;
  try{
    const versionResult=await rpc('set_record_visibility',{rid:id,visible,expected_version:version});
    committed=true;
    if(g!==generation||uid!==currentUser||!ready)throw Error('SESSION_CHANGED');
    const payload=await loadOwnerDashboard(g);
    if(g!==generation||uid!==currentUser||!ready)throw Error('SESSION_CHANGED');
    return {version:versionResult,payload};
  }catch(e){
    if(g===generation&&['MEMBERSHIP_REQUIRED','AUTH_REQUIRED'].includes(e.message)){
      generation++;showGate(e.message==='MEMBERSHIP_REQUIRED'?'利用には招待リンクが必要です':'ログイン状態を確認できません',{login:e.message==='AUTH_REQUIRED',logout:true,retry:true});
    }
    if(committed&&g===generation&&uid===currentUser&&ready){
      generation++;showGate('履歴の変更は保存されました。最新の集計を取得できなかったため、再試行してください。',{logout:true,retry:true});
    }
    throw e;
  }finally{
    visibilityWriting=false;setTimeout(checkDirty,0);
  }
};
let shareRevision=0;
let shareBusy=false;
const shareLabels={'share-save':'保存','share-copy':'共有リンクをコピー','share-rotate':'共有リンクを再発行'};
const shareFeedbackTimers=new Map();
function resetShareFeedback(id){clearTimeout(shareFeedbackTimers.get(id));shareFeedbackTimers.delete(id);const button=el(id);if(button){button.textContent=shareLabels[id];button.classList.toggle('share-feedback-error',false);button.setAttribute('aria-label',shareLabels[id]);}}
function clearShareFeedback(){for(const id of Object.keys(shareLabels))resetShareFeedback(id);}
function shareFeedback(id,message,error=false){if(!dialog.open)return;resetShareFeedback(id);const button=el(id);button.textContent=(error?'':'✓ ')+message;button.classList.toggle('share-feedback-error',error);button.setAttribute('aria-label',message);shareFeedbackTimers.set(id,setTimeout(()=>resetShareFeedback(id),2000));}
function updateShareCount(){
 const input=el('share-name'),count=el('share-count'),error=el('share-name-error');
 if(!count||!error)return;
 const length=Array.from(input.value.trim()).length,invalid=length>10;
 count.textContent=length+'/10';count.classList.toggle('share-invalid',invalid);
 input.setAttribute('aria-invalid',String(invalid));error.hidden=!invalid;
 el('share-save').disabled=shareBusy||invalid;el('share-rotate').disabled=shareBusy||invalid;
}
function showShare(p){
  el('share-name').value=p?.display_name??'';updateShareCount();
  el('share-public').checked=p?.is_public===true;
  const token=p?.share_token;
  el('share-link').value=token?appUrl+'#share='+encodeURIComponent(token):'';
  el('share-link-label').hidden=!token;
  el('share-copy').hidden=!token||!p.is_public;
  el('share-rotate').hidden=!token;
}
async function loadShare(){
  const rev=++shareRevision,g=generation;
  el('share-settings').hidden=true;
  try{const p=await rpc('get_my_share');if(rev!==shareRevision||g!==generation||!dialog.open)return;showShare(p);el('share-settings').hidden=false;}
  catch{if(rev===shareRevision&&g===generation&&dialog.open)el('account-status').textContent='共有設定を取得できませんでした。'}
}
async function saveShare(rotate=false){
  if(shareBusy||!ready||!dialog.open)return;
  const n=el('share-name').value.trim(),p=el('share-public').checked;
  if(Array.from(n).length>10){updateShareCount();return}
  if(!n){shareFeedback(rotate?'share-rotate':'share-save','表示名を入力してください',true);return}
  if(rotate&&!confirm('現在の共有リンクは無効になります。再発行しますか？'))return;
  const rev=shareRevision,g=generation,id=rotate?'share-rotate':'share-save';resetShareFeedback(id);shareBusy=true;
  for(const id of ['share-save','share-rotate','share-name','share-public'])el(id).disabled=true;
  try{const result=await rpc('manage_my_share',{n,p,rotate});if(rev!==shareRevision||g!==generation||!dialog.open)return;showShare(result);shareFeedback(id,rotate?'再発行しました':'保存しました')}
  catch{if(rev===shareRevision&&g===generation&&dialog.open)shareFeedback(id,rotate?'再発行できませんでした':'保存できませんでした',true)}
  finally{shareBusy=false;for(const id of ['share-save','share-rotate','share-name','share-public'])el(id).disabled=false;updateShareCount();}
}
if(el('share-save')){
 el('share-name').oninput=updateShareCount;
 el('share-save').onclick=()=>saveShare();
 el('share-rotate').onclick=()=>saveShare(true);
 el('share-copy').onclick=async()=>{const rev=shareRevision;resetShareFeedback('share-copy');try{await navigator.clipboard.writeText(el('share-link').value);if(rev===shareRevision)shareFeedback('share-copy','コピーしました')}catch{if(rev===shareRevision&&dialog.open){el('share-link').select();shareFeedback('share-copy','コピーできませんでした',true)}}};
}
window.KaraokeOpenSettings=()=>{if(ready&&!dialog.open){dialog.showModal();if(el('share-settings'))loadShare()}};
el('close-account').onclick=closeAccount;
dialog.addEventListener('close',closeAccount);
el('login').onclick=async()=>{
  el('login').disabled=true;
  try{
    const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:appUrl}});
    if(error)throw error;
  }catch(e){el('auth-status').textContent='ログインできませんでした。再試行してください。';el('login').disabled=false}
};
async function logout(){
  const button=ready?el('logout'):el('gate-logout');
  button.disabled=true;
  try{
    const {error}=await client.auth.signOut();
    if(error)throw error;
    invalidateSession(null);
    showGate('Googleアカウントでログインしてください',{login:true});
  }catch(e){(ready?el('account-status'):el('auth-status')).textContent='ログアウトできませんでした。再試行してください。'}
  finally{button.disabled=false}
}
el('logout').onclick=logout;el('gate-logout').onclick=logout;
el('redeem').onclick=async()=>{
  const token=sessionStorage.getItem(inviteKey);
  if(!token)return;
  const g=generation;
  el('redeem').disabled=true;
  try{
    await rpc('redeem_invite',{token});
    if(g!==generation)return;
    sessionStorage.removeItem(inviteKey);
    await resume();
  }catch(e){if(g===generation)el('auth-status').textContent=e.message==='INVITE_INVALID'?'招待リンクが無効か、有効期限が切れています。':'招待を使用できませんでした。'}
  finally{el('redeem').disabled=false}
};
el('issue').onclick=async()=>{
  const g=generation;
  el('issue').disabled=true;
  try{
    const token=await rpc('issue_invite');
    if(g!==generation||!ready||!dialog.open)return;
    el('invite-link').value=appUrl+'#invite='+encodeURIComponent(token);
    el('invite-label').hidden=false;el('copy').hidden=false;
    el('account-status').textContent='招待リンクを発行しました';
  }catch(e){if(g===generation&&dialog.open)el('account-status').textContent='招待リンクを発行できませんでした'}
  finally{el('issue').disabled=false}
};
el('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(el('invite-link').value);el('account-status').textContent='コピーしました'}
  catch{el('invite-link').select();el('account-status').textContent='リンクをコピーしてください'}
};
async function resume(){
  if(refreshRunning||loadingUser||visibilityWriting||document.visibilityState!=='visible')return;
  refreshRunning=true;
  const revision=sessionRevision;
  try{
    const {data,error}=await client.auth.getSession();
    if(revision!==sessionRevision)return;
    if(error)throw error;
    await refresh(data.session);
  }catch(e){if(revision===sessionRevision)showGate('ログイン状態を確認できません。再試行してください。',{retry:true,login:true,logout:true})}
  finally{refreshRunning=false;setTimeout(checkDirty,0)}
}
el('retry').onclick=resume;
client.auth.onAuthStateChange((event,session)=>{
  // Do not await another Supabase operation inside this synchronous callback.
  const uid=session?.user?.id??null;
  if(uid!==currentUser||!uid){invalidateSession(uid);showGate(uid?'利用権限を確認中…':'Googleアカウントでログインしてください',{login:!uid,logout:!!uid})}
  const revision=sessionRevision;
  if(uid&&(ready||loadingUser===uid)){setTimeout(checkDirty,0);return;}
  setTimeout(()=>{if(revision===sessionRevision)refresh(session)},0);
});
document.addEventListener('visibilitychange',checkDirty);
window.addEventListener('pageshow',e=>{if(e.persisted)checkDirty()});
window.addEventListener('storage',e=>{if(currentUser&&e.key===markerKey(currentUser))checkDirty()});
