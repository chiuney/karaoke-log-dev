import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

const startup=window.KaraokeStartup;
if(startup?.failed())throw Error('STARTUP_EXPIRED');
const oauthParams=new URL(location.href).searchParams;
const oauthReturning=oauthParams.has('code')||oauthParams.has('error');
const client=createClient('https://hwvjkzxjxkxuyhhetbfl.supabase.co','sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu',{auth:{flowType:'pkce'}});
const el=id=>document.getElementById(id), gate=el('gate'), app=el('app'), dialog=el('account');
const appUrl=new URL('./',location.href).href;
const inviteKey='karaokeInviteV13';
const invitePendingKey='karaokeInviteStartupPendingV1';
const deletionKey='karaokeAccountDeletionV1';
let deletionBusy=false,deletionResumeBusy=false,deletionRevision=0;
const incoming=new URLSearchParams(location.hash.slice(1)).get('invite');
if(incoming){if(startup&&sessionStorage.getItem(inviteKey)!==incoming)sessionStorage.removeItem(invitePendingKey);sessionStorage.setItem(inviteKey,incoming);history.replaceState(null,'',location.pathname+location.search)}
let currentUser=null, generation=0, ready=false, refreshRunning=false, sessionRevision=0;
let loadingUser=null, observedMarker=null, visibilityWriting=false;
let enabledFeatures=new Set();
window.KaraokeCanUseFeature=key=>enabledFeatures.has(key);
window.KaraokeCanOpenSynthetic=()=>Boolean(ready&&currentUser&&!loadingUser&&!previewActive&&!settingsOpen&&!app.hidden&&enabledFeatures.has('singing_practice'));
function invalidateSession(uid){
  enabledFeatures.clear();
  window.KaraokeSynthetic?.close();
  sessionRevision++;
  generation++;
  currentUser=uid;
  loadingUser=null;
}
startup?.onFailure(()=>{invalidateSession(null);ready=false;window.KaraokeDashboard.clearRecords()});
const markerKey=uid=>'karaokeDataChangeV1:'+uid;
function dataMarker(uid){try{return localStorage.getItem(markerKey(uid))}catch{return null}}
function checkDirty(){
  if(ready&&!settingsOpen&&currentUser&&document.visibilityState==='visible'&&!visibilityWriting&&!loadingUser&&dataMarker(currentUser)!==observedMarker)resume();
}

async function rpc(name,args){
  let request=client.rpc(name,args);
  if(startup?.pending()&&['get_my_profile','list_invitations','get_my_features'].includes(name)&&request.abortSignal)request=request.abortSignal(startup.signal);
  const {data,error}=await request;
  if(error)throw error;
  return data;
}
let settingsPage='menu', settingsScroll=0, settingsOpen=false;
let previewActive=false,previewScroll=0,settingsSession=null;
if(history.state?.karaokeGuestPreview)history.replaceState(null,'');
function closeAccount(){
  if(el('settings-confirm').open)el('settings-confirm').close();
  for(const [id,timer] of feedbackTimers){clearTimeout(timer);el(id).textContent=feedbackLabels[id]}feedbackTimers.clear();
  el('invite-issued').hidden=true;el('invite-terms').hidden=true;el('issue').textContent='招待リンクを発行';el('issue').classList.remove('invite-secondary');
  el('settings-features').hidden=true;el('feature-settings-list').textContent='';
  el('settings-development').hidden=true;el('settings-development').querySelectorAll('details[open]').forEach(d=>d.open=false);
  shareRevision++;previewActive=false;settingsSession=null;settingsOpen=false;dialog.hidden=true;savedShare=null;composing=false;
  el('invite-link').value='';el('share-link').value='';el('share-name').value='';
  el('invite-label').hidden=true;el('copy').hidden=true;el('invite-native').hidden=true;
  el('account-status').textContent='';
}
function showGate(message,{login=false,redeem=false,retry=false,logout=false}={}){
  enabledFeatures.clear();
  ready=false;observedMarker=null;el('onboarding').hidden=true;el('onboarding-name').value='';closeAccount();window.KaraokeDashboard.clearRecords();
  app.hidden=true;gate.hidden=!!(startup?.pending()||startup?.failed());
  const registering=login&&!!sessionStorage.getItem(inviteKey);
  const heading=el('auth-heading');
  if(heading)heading.textContent=registering?'新規登録':'ログイン';
  el('login').textContent=registering?'Googleで登録':'Googleでログイン';
  el('auth-status').textContent=registering&&message==='Googleアカウントでログインしてください'?'Googleアカウントで利用を開始できます。':message;
  el('auth-service-description').hidden=!login;
  el('login').hidden=!login;el('login').disabled=!login;
  el('redeem').hidden=!redeem;el('retry').hidden=!retry;el('gate-logout').hidden=!logout;
  el('issue').hidden=true;
}
function finishGate(){
  if(startup?.failed())return;
  gate.hidden=false;startup?.complete();
}
function currentGeneration(g){return !startup?.failed()&&g===generation}
async function loadOwnerDashboard(expectedGeneration=generation){
 const {data,error}=await client.auth.getSession();
 if(error){if(startup?.pending())throw error;throw Error('AUTH_REQUIRED')}
 if(!data.session)throw Error('AUTH_REQUIRED');
 if(!currentGeneration(expectedGeneration))throw Error('SESSION_CHANGED');
 const response=await fetch('https://hwvjkzxjxkxuyhhetbfl.supabase.co/functions/v1/owner-dashboard',{
  method:'POST',headers:{authorization:'Bearer '+data.session.access_token,apikey:'sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu'},cache:'no-store',...(startup?.pending()?{signal:startup.signal}:{})
 });
 const payload=await response.json();
 if(!currentGeneration(expectedGeneration))throw Error('SESSION_CHANGED');
 if(!response.ok)throw Error(payload.error||'SERVER_ERROR');
 return payload;
}
async function refresh(session){
  if(startup?.failed())return;
  const uid=session?.user?.id??null;
  if(uid&&loadingUser===uid)return;
  const g=++generation;
  if(uid!==currentUser){
    currentUser=uid;
    showGate(uid?'利用権限を確認中…':'Googleアカウントでログインしてください',{login:!uid,logout:!!uid});
  }
  if(!uid){showGate('Googleアカウントでログインしてください',{login:true});finishGate();return}
  const wasReady=ready;
  if(!wasReady)showGate('利用権限を確認中…',{logout:true});
  window.KaraokeSynthetic?.close();
  loadingUser=uid;
  const marker=dataMarker(uid);
  try{
    // Successful execution confirms formal membership; null is valid for no profile yet.
    if(!wasReady){
      let profile,newMember=false;
      try{profile=await rpc('get_my_profile')}
      catch(e){
        const token=sessionStorage.getItem(inviteKey);
        if(e.message!=='MEMBERSHIP_REQUIRED'||!token)throw e;
        if(!currentGeneration(g))return;
        // An interrupted initial redemption may have committed. Never resend
        // automatically unless a different invite has been explicitly opened.
        if(startup&&sessionStorage.getItem(invitePendingKey)){
          showGate('登録状況を確認できません。再試行して登録状況を確認してください。',{retry:true,logout:true});finishGate();return;
        }
        showGate('招待を確認中…',{logout:true});
        if(startup?.pending())sessionStorage.setItem(invitePendingKey,'1');
        try{await rpc('redeem_invite',{token})}
        catch(inviteError){
          if(!currentGeneration(g))return;
          if(startup&&inviteError.message==='INVITE_INVALID')sessionStorage.removeItem(invitePendingKey);
          showGate(inviteError.message==='INVITE_INVALID'?'招待リンクが無効か、有効期限が切れています。':'登録できませんでした。再試行してください。',{retry:inviteError.message!=='INVITE_INVALID',logout:true});finishGate();
          return;
        }
        if(!currentGeneration(g))return;
        sessionStorage.removeItem(inviteKey);
        profile=await rpc('get_my_profile');newMember=true;
      }
      if(!currentGeneration(g))return;
      if(startup)sessionStorage.removeItem(invitePendingKey);
      if(sessionStorage.getItem(inviteKey))sessionStorage.removeItem(inviteKey);
      if(!profile?.display_name?.trim()){showOnboarding(newMember);return;}
    }
    if(!currentGeneration(g))return;
    const payload=await loadOwnerDashboard(g);
    if(!currentGeneration(g))return;
    if(!wasReady){
      // A successful admin-only read is a permission check; do not retain the result.
      el('issue').hidden=true;
      try{await rpc('list_invitations',{page_size:1});if(currentGeneration(g))el('issue').hidden=false}catch(e){if(e.message!=='FORBIDDEN'&&currentGeneration(g))console.warn('招待権限を確認できませんでした')}
    }
    if(!currentGeneration(g))return;
    let features=[];
    try{const result=await rpc('get_my_features');if(Array.isArray(result))features=result;}catch{ /* Unavailable feature configuration fails closed. */ }
    if(!currentGeneration(g))return;
    enabledFeatures=new Set(features);
    window.KaraokeDashboard.setOwnerDashboard(payload,uid);
    gate.hidden=true;app.hidden=false;ready=true;observedMarker=marker;startup?.complete();
  }catch(e){
    if(!currentGeneration(g))return;
    if(e.message==='MEMBERSHIP_REQUIRED'){
      const haveInvite=!!sessionStorage.getItem(inviteKey);
      showGate(haveInvite?'登録できませんでした。再試行してください。':'利用には招待リンクが必要です',{retry:haveInvite,logout:true});finishGate();
    }else if(startup?.pending()){startup.fail();
    }else if(e.message==='AUTH_REQUIRED'){
      showGate('ログイン状態を確認できません',{login:true,logout:true,retry:true});
    }else{
      showGate('データを取得できません。再試行してください。',{retry:true,logout:true});
      console.error('Dashboard load failed:',e.message);
    }
  }finally{
    if(currentGeneration(g)){loadingUser=null;window.KaraokeSyncSyntheticEntry?.();setTimeout(checkDirty,0)}
  }
}
window.KaraokeSetRecordVisibility=async(id,visible,version)=>{
  if(!ready||!currentUser||loadingUser||visibilityWriting||previewActive)throw Error('AUTH_REQUIRED');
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
let shareRevision=0, shareBusy=false, savedShare=null, composing=false;
const status=message=>{el('account-status').textContent=message};
function nameError(n){return !n?'表示名を入力してください':Array.from(n).length>10?'10文字以内で入力してください':/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3\ufe0f]/u.test(n)?'絵文字は使用できません':''}
function updateShareCount(){
 const input=el('share-name'),n=input.value.trim(),error=nameError(n);
 el('share-count').textContent=Array.from(n).length+'/10';
 el('share-name-error').textContent=error;el('share-name-error').hidden=composing||!error||!input.value;
 input.setAttribute('aria-invalid',String(!composing&&!!error&&!!input.value));
 el('share-save').disabled=shareBusy||composing||!savedShare||!!error||n===savedShare.display_name;
}
function showShare(p){
 savedShare=p;el('share-name').value=p.display_name??'';updateShareCount();
 const published=p.is_public===true,token=p.share_token;
 el('settings-name-state').textContent=p.display_name||'未設定';el('settings-public-state').textContent=published?'公開中':'非公開';
 el('share-public').checked=published;el('share-state').textContent=published?'公開中':'非公開';
 el('share-help').textContent=published?'リンクを知っている人が閲覧できます。':'他の人は閲覧できません。';
 el('share-link').value=token?appUrl+'#share='+encodeURIComponent(token):'';
 el('share-link-card').hidden=!published;el('share-link-label').hidden=true;el('share-private-note').hidden=true;
 el('share-native').hidden=!published||!token||!navigator.share;
 el('share-copy').hidden=!published||!token;el('share-rotate').hidden=!published||!token||!enabledFeatures.has('guest_share');
}
function controls(){for(const id of ['share-public','share-rotate','share-copy','share-native','share-name','share-preview'])el(id).disabled=shareBusy||!savedShare;el('share-public').disabled=shareBusy||!savedShare||(!enabledFeatures.has('guest_share')&&!savedShare.is_public);el('share-rotate').disabled=shareBusy||!savedShare||!enabledFeatures.has('guest_share');updateShareCount()}
async function loadShare(){
 const rev=++shareRevision,g=generation;savedShare=null;controls();el('settings-retry').hidden=true;
 el('settings-name-state').textContent='確認中…';el('settings-public-state').textContent='確認中…';
 el('share-state').textContent='確認中…';el('share-help').textContent='';status('読み込み中…');
 for(const id of ['share-native','share-copy','share-rotate','share-link-label','share-private-note','share-link-card'])el(id).hidden=true;
 try{const p=await rpc('get_my_share');if(rev!==shareRevision||g!==generation||!settingsOpen)return;showShare(p??{display_name:'',is_public:false});status('')}
 catch{if(rev===shareRevision&&g===generation&&settingsOpen){status('設定を取得できませんでした。');el('settings-retry').hidden=false;el('settings-name-state').textContent='取得失敗';el('settings-public-state').textContent='取得失敗';el('share-state').textContent='確認できません'}}
 finally{if(rev===shareRevision&&g===generation)controls()}
}
function developmentAllowed(){return Boolean(ready&&currentUser&&settingsOpen&&!loadingUser&&!previewActive&&!dialog.hidden&&!el('issue').hidden)}
function renderSettings(page){
 if((page==='development'||page==='features')&&!developmentAllowed())page='menu';
 settingsPage=page;el('settings-title').textContent=({menu:'設定',name:'表示名',share:'共有設定',invite:'招待リンクを発行',development:'開発管理',features:'機能公開設定',deletion:'アカウント削除'})[page];
 for(const [p,id] of Object.entries({menu:'settings-menu',name:'settings-name',share:'share-settings',invite:'settings-invite',development:'settings-development',features:'settings-features',deletion:'settings-deletion'}))el(id).hidden=p!==page;
 el('admin-menu').hidden=el('issue').hidden;el('settings-development-entry').hidden=!developmentAllowed();el('settings-features-entry').hidden=!developmentAllowed();status('');window.scrollTo(0,0);if(page==='deletion')loadDeletion();if(page==='features')loadFeatureSettings();
}
let confirmationPending=false;
function confirmSetting(title,message,action){
 if(confirmationPending)return Promise.resolve(false);
 const modal=el('settings-confirm');confirmationPending=true;
 el('settings-confirm-title').textContent=title;el('settings-confirm-message').textContent=message;el('settings-confirm-ok').textContent=action;
 return new Promise(resolve=>{
 let accepted=false;
 modal.onclose=()=>{confirmationPending=false;resolve(accepted)};
 el('settings-confirm-cancel').onclick=()=>modal.close();
 el('settings-confirm-ok').onclick=()=>{accepted=true;modal.close()};
 modal.showModal();
 });
}
const feedbackTimers=new Map(),feedbackLabels={'share-save':'保存','share-rotate':'リンクを再発行','share-copy':'リンクをコピー',copy:'リンクをコピー'};
function feedback(id,message,normal){
 const b=el(id);clearTimeout(feedbackTimers.get(id));b.textContent='✓ '+message;
 feedbackTimers.set(id,setTimeout(()=>{b.textContent=normal;feedbackTimers.delete(id)},2000));
}
function dirtyName(){return settingsPage==='name'&&savedShare&&el('share-name').value.trim()!==(savedShare.display_name??'')}
function leaveSettings(){closeAccount();app.hidden=false;window.scrollTo(0,settingsScroll);setTimeout(checkDirty,0)}
window.KaraokeOpenSettings=()=>{if(!ready||settingsOpen)return;window.KaraokeSynthetic?.close();settingsScroll=window.scrollY;settingsOpen=true;settingsSession=String(Date.now())+Math.random();app.hidden=true;dialog.hidden=false;renderSettings('menu');history.pushState({karaokeSettings:'menu'},'');loadShare()};
for(const button of dialog.querySelectorAll('[data-settings-page]'))button.onclick=()=>{if(shareBusy||confirmationPending)return;const page=button.dataset.settingsPage;if(page==='invite'&&el('issue').hidden)return;if((page==='development'||page==='features')&&!developmentAllowed())return;renderSettings(page);history.pushState({karaokeSettings:page},'');if(page!=='invite'&&page!=='deletion'&&page!=='development'&&!savedShare)loadShare()};
function enterPreview(push=true){
 if(!ready||!currentUser||!settingsOpen||settingsPage!=='share'||!savedShare||previewActive||loadingUser||visibilityWriting||shareBusy||confirmationPending||deletionBusy)return;
 previewScroll=window.scrollY;
 app.hidden=false;dialog.hidden=true;
 try{
  if(!window.KaraokeDashboard.openGuestPreview(savedShare.display_name,savedShare.is_public===true))throw Error('PREVIEW_UNAVAILABLE');
  previewActive=true;
  if(push)history.pushState({karaokeSettings:'share',karaokeGuestPreview:settingsSession},'');
  app.querySelector?.('.guest-preview-label')?.focus?.({preventScroll:true});
 }catch{window.KaraokeDashboard.closeGuestPreview?.();previewActive=false;app.hidden=true;dialog.hidden=false;status('ゲスト表示を確認できませんでした。')}
}
el('share-preview').onclick=()=>enterPreview();
window.KaraokeCloseGuestPreview=()=>{if(previewActive)history.back()};
el('close-account').onclick=()=>{if(!shareBusy&&!deletionBusy&&!confirmationPending){if(settingsPage==='features'&&featureBack){featureBack();return}history.back()}};
window.addEventListener('popstate',async event=>{
 if(!settingsOpen)return;
 const previewTarget=event.state?.karaokeGuestPreview===settingsSession&&!!settingsSession;
 if(previewTarget){if(!previewActive)enterPreview(false);return}
 if(previewActive){
  previewActive=false;app.hidden=true;dialog.hidden=false;window.KaraokeDashboard.closeGuestPreview();
  if(event.state?.karaokeSettings==='share'){renderSettings('share');el('share-preview').focus?.({preventScroll:true});window.scrollTo(0,previewScroll);return}
 }
 if(deletionBusy){history.pushState({karaokeSettings:'deletion'},'');return}
 if(shareBusy||confirmationPending){history.pushState({karaokeSettings:settingsPage},'');return}
 if(dirtyName()){
 const g=generation,rev=shareRevision;
 const discard=await confirmSetting('変更を破棄しますか？','保存していない変更は失われます。','破棄する');
 if(g!==generation||rev!==shareRevision||!settingsOpen)return;
 if(!discard){history.pushState({karaokeSettings:settingsPage},'');return}
 }
 if(savedShare)el('share-name').value=savedShare.display_name??'';
 updateShareCount();
 const page=event.state?.karaokeSettings;
 if(page)renderSettings(page);else leaveSettings();
});
el('settings-retry').onclick=loadShare;
el('share-name').oninput=updateShareCount;el('share-name').oncompositionstart=()=>{composing=true;updateShareCount()};el('share-name').oncompositionend=()=>{composing=false;updateShareCount()};
async function saveSetting(kind){
 if(shareBusy||confirmationPending||!ready||!settingsOpen||!savedShare)return;
 const old=savedShare,n=el('share-name').value.trim(),p=el('share-public').checked;
 if(kind==='name'&&nameError(n))return;
 const g=generation,rev=shareRevision;
 if(kind==='public'){el('share-public').checked=old.is_public===true;if(p&&!await confirmSetting('カラオケログを公開しますか？','共有リンクを知っている人が閲覧できるようになります。','公開する'))return}
 if(kind==='rotate'&&!await confirmSetting('共有リンクを再発行しますか？','現在の共有リンクは無効になります。','再発行する'))return;
 if(g!==generation||rev!==shareRevision||!settingsOpen||savedShare!==old)return;
 shareBusy=true;controls();status('保存中…');
 try{
 const result=await rpc(kind==='name'?'set_my_display_name':'set_my_share_state',kind==='name'?{n}:{p:kind==='rotate'?old.is_public:p,rotate:kind==='rotate'});
 if(g!==generation||rev!==shareRevision||!settingsOpen)return;showShare(result);status('');if(kind==='name')feedback('share-save','保存しました','保存');else if(kind==='rotate')feedback('share-rotate','再発行しました','リンクを再発行');
 }catch{if(g===generation&&rev===shareRevision&&settingsOpen){await loadShare();if(g!==generation||!settingsOpen)return;if(kind==='name')el('share-name').value=n;status('保存できませんでした。設定を確認してください。')}}
 finally{shareBusy=false;controls()}
}
el('share-save').onclick=()=>saveSetting('name');el('share-public').onchange=()=>saveSetting('public');el('share-rotate').onclick=()=>saveSetting('rotate');
async function copyLink(input,label){const g=generation,rev=shareRevision,page=settingsPage;try{await navigator.clipboard.writeText(el(input).value);if(settingsOpen&&g===generation&&rev===shareRevision&&page===settingsPage){status('');feedback(input==='share-link'?'share-copy':'copy','コピーしました','リンクをコピー')}}catch{if(settingsOpen&&g===generation&&rev===shareRevision&&page===settingsPage){el(label).hidden=false;el(input).select();status('リンクを手動でコピーしてください')}}}
async function nativeShare(input){try{await navigator.share({url:el(input).value})}catch(e){if(e.name!=='AbortError'&&settingsOpen)status('共有できませんでした。コピーをお試しください。')}}
el('share-copy').onclick=()=>copyLink('share-link','share-link-label');el('share-native').onclick=()=>nativeShare('share-link');
el('invite-native').onclick=()=>nativeShare('invite-link');
let onboardingBusy=false,onboardingComposing=false;
function showOnboarding(newMember){
 showGate('カラオケログで使用する名前を設定してください。あとから変更できます。',{logout:true});
 el('auth-heading').textContent='表示名を設定';el('onboarding').hidden=false;
 el('onboarding-private').hidden=!newMember;el('onboarding-save').textContent=newMember?'はじめる':'保存';updateOnboarding();finishGate();
}
function updateOnboarding(){
 const n=el('onboarding-name').value.trim(),error=nameError(n);
 el('onboarding-count').textContent=Array.from(n).length+'/10';
 el('onboarding-error').textContent=onboardingComposing||!el('onboarding-name').value?'':error;
 el('onboarding-save').disabled=onboardingBusy||onboardingComposing||!!error;
}
el('onboarding-name').oninput=updateOnboarding;
el('onboarding-name').oncompositionstart=()=>{onboardingComposing=true;updateOnboarding()};
el('onboarding-name').oncompositionend=()=>{onboardingComposing=false;updateOnboarding()};
el('onboarding-save').onclick=async()=>{
 const n=el('onboarding-name').value.trim(),g=generation;
 if(onboardingBusy||nameError(n)||!currentUser||el('onboarding').hidden)return;
 onboardingBusy=true;updateOnboarding();el('onboarding-name').disabled=true;
 try{await rpc('set_my_display_name',{n});if(g===generation)await resume()}
 catch{if(g===generation)el('onboarding-error').textContent='保存できませんでした。再試行してください。'}
 finally{onboardingBusy=false;el('onboarding-name').disabled=false;el('onboarding-save').disabled=!!nameError(el('onboarding-name').value.trim())}
};
el('login').onclick=async()=>{
  el('login').disabled=true;
  try{
    const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:appUrl}});
    if(error)throw error;
  }catch(e){el('auth-service-description').hidden=true;el('auth-status').textContent='ログインできませんでした。再試行してください。';el('login').disabled=false}
};
async function logout(){
  const button=ready?el('logout'):el('gate-logout');
  button.disabled=true;
  try{
    const {error}=await client.auth.signOut();
    if(error)throw error;
    invalidateSession(null);
    showGate('Googleアカウントでログインしてください',{login:true});
  }catch(e){if(!ready)el('auth-service-description').hidden=true;(ready?el('account-status'):el('auth-status')).textContent='ログアウトできませんでした。再試行してください。'}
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
  }catch(e){if(g===generation){el('auth-service-description').hidden=true;el('auth-status').textContent=e.message==='INVITE_INVALID'?'招待リンクが無効か、有効期限が切れています。':'招待を使用できませんでした。'}}
  finally{el('redeem').disabled=false}
};
el('issue').onclick=async()=>{
  if(!ready||!settingsOpen||settingsPage!=='invite'||el('issue').hidden||el('issue').disabled)return;
  const g=generation,rev=shareRevision;
  el('issue').disabled=true;
  try{
    const token=await rpc('issue_invite');
    if(g!==generation||rev!==shareRevision||!ready||!settingsOpen)return;
    el('invite-link').value=appUrl+'#invite='+encodeURIComponent(token);
    el('invite-label').hidden=true;el('copy').hidden=false;el('invite-native').hidden=!navigator.share;
    el('invite-issued').hidden=false;el('invite-terms').hidden=false;el('issue').textContent='新しい招待リンクを発行';el('issue').classList.add('invite-secondary');status('');
  }catch(e){if(g===generation&&rev===shareRevision&&settingsOpen)el('account-status').textContent='招待リンクを発行できませんでした'}
  finally{el('issue').disabled=false}
};
el('copy').onclick=()=>copyLink('invite-link','invite-label');
async function resume(){
  if(startup?.failed()||refreshRunning||loadingUser||visibilityWriting||document.visibilityState!=='visible')return;
  refreshRunning=true;
  const revision=sessionRevision;
  try{
    const {data,error}=await client.auth.getSession();
    if(startup?.failed()||revision!==sessionRevision)return;
    if(error)throw error;
    if(startup?.pending()&&oauthReturning&&!data.session){startup.fail();return;}
    if(readDeletion()){await resumeDeletion(data.session);return}await refresh(data.session);
  }catch(e){if(!startup?.failed()&&revision===sessionRevision){if(startup?.pending())startup.fail();else showGate('ログイン状態を確認できません。再試行してください。',{retry:true,login:true,logout:true})}}
  finally{refreshRunning=false;if(!startup?.failed())setTimeout(checkDirty,0)}
}
el('retry').onclick=resume;
let initialSessionNotified=false;
client.auth.onAuthStateChange((event,session)=>{
  // Do not await another Supabase operation inside this synchronous callback.
  if(startup?.failed())return;
  // INITIAL_SESSION(null) alone does not distinguish an SDK lookup error.
  if(startup?.pending()&&event==='INITIAL_SESSION'){initialSessionNotified=true;setTimeout(resume,0);return;}
  if(readDeletion()){if(!deletionBusy&&!deletionResumeBusy)setTimeout(()=>{if(!startup?.failed())resumeDeletion(session)},0);return;}
  const uid=session?.user?.id??null;
  if(uid!==currentUser||!uid){invalidateSession(uid);showGate(uid?'利用権限を確認中…':'Googleアカウントでログインしてください',{login:!uid,logout:!!uid})}
  const revision=sessionRevision;
  if(uid&&(ready||loadingUser===uid||!el('onboarding').hidden)){setTimeout(checkDirty,0);return;}
  setTimeout(()=>{if(revision===sessionRevision&&!startup?.failed())refresh(session)},0);
});
document.addEventListener('visibilitychange',()=>{if(startup?.pending()&&initialSessionNotified)resume();else checkDirty()});
window.addEventListener('pageshow',e=>{if(e.persisted)checkDirty()});
window.addEventListener('storage',e=>{if(currentUser&&e.key===markerKey(currentUser))checkDirty()});


function readDeletion(){try{return JSON.parse(localStorage.getItem(deletionKey)||'null')}catch{return null}}
function writeDeletion(v){localStorage.setItem(deletionKey,JSON.stringify(v))}
function clearDeletion(){localStorage.removeItem(deletionKey)}
function deletionView(kind,heading='',message='',iconKind=''){
 for(const [id,k] of [['deletion-info','info'],['deletion-blocked','blocked'],['deletion-progress','progress']])el(id).hidden=kind!==k;
 el('deletion-heading').textContent=heading;el('deletion-message').textContent=message;
 el('deletion-check').hidden=true;el('deletion-recover').hidden=true;el('deletion-done').hidden=true;el('deletion-done').textContent='ログイン画面へ';
 const icon=el('deletion-icon');icon.dataset.kind=iconKind;icon.hidden=!iconKind;icon.textContent=iconKind==='success'?'✓':iconKind==='error'?'ⓘ':'';
 el('deletion-check').textContent=readDeletion()?.phase==='submitted'?'削除状況を再確認':'再試行';
}
async function loadDeletion(){
 const rev=++deletionRevision;deletionView('progress','確認しています','削除できるか確認しています。','loading');
 try{const allowed=await rpc('account_deletion_eligibility');if(rev!==deletionRevision||settingsPage!=='deletion'||!settingsOpen)return;deletionView(allowed?'info':'blocked')}
 catch{if(rev===deletionRevision&&settingsPage==='deletion'){deletionView('progress','確認できませんでした','通信状況を確認して再試行してください。');el('deletion-check').hidden=false}}
}
function openDeletionOnly(){
 generation++;ready=false;window.KaraokeDashboard.clearRecords();app.hidden=true;gate.hidden=true;dialog.hidden=false;settingsOpen=true;
 settingsPage='deletion';el('settings-title').textContent='アカウント削除';
 for(const id of ['settings-menu','settings-name','share-settings','settings-invite','settings-development','settings-features'])el(id).hidden=true;
 el('settings-deletion').hidden=false;status('');
}
el('deletion-reauth').onclick=async()=>{
 if(deletionBusy||!currentUser)return;
 const displayName=savedShare?.display_name;
 if(typeof displayName!=='string'||!displayName.trim()){status('表示名を確認できませんでした。設定画面に戻って再試行してください。');return;}
 const uid=currentUser;
 deletionBusy=true;el('deletion-reauth').disabled=true;
 try{
 const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 await rpc('begin_account_deletion',{token});if(currentUser!==uid)throw Error('SESSION_CHANGED');writeDeletion({token,uid,displayName,phase:'reauth'});
 const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:appUrl,queryParams:{prompt:'select_account'}}});if(error)throw error;
 }catch{clearDeletion();status('本人確認を開始できませんでした。再試行してください。')}
 finally{deletionBusy=false;el('deletion-reauth').disabled=false}
};
async function resumeDeletion(session){
 if(startup?.failed()||deletionResumeBusy)return;const d=readDeletion();if(!d)return;
 deletionResumeBusy=true;openDeletionOnly();
 if(startup?.pending()){deletionView('progress','確認しています','削除手続きの状況を確認しています。','loading');startup.complete();}
 try{
 if(d.phase==='submitted'){await checkDeletion();return}
 if(d.phase==='recovered'){showRecoveredDeletion();return}
 if(session?.user?.id!==d.uid||!(await rpc('verify_account_deletion',{token:d.token}))){
 clearDeletion();await client.auth.signOut({scope:'local'}).catch(()=>{});deletionView('progress','本人確認できませんでした','同じGoogleアカウントで本人確認を行ってください。');el('deletion-done').hidden=false;return;
 }
 if(typeof d.displayName!=='string'||!d.displayName.trim())throw Error('DISPLAY_NAME_REQUIRED');
 currentUser=d.uid;el('deletion-target-name').textContent=d.displayName;deletionView('info');if(!el('deletion-confirm').open)el('deletion-confirm').showModal();
 }catch{clearDeletion();deletionView('progress','本人確認できませんでした','再度ログインしてお試しください。');el('deletion-done').hidden=false}
 finally{deletionResumeBusy=false}
}
async function checkDeletion(){
 const d=readDeletion();if(!d)return;
 deletionBusy=true;el('close-account').hidden=true;deletionView('progress','削除状況を確認しています','削除が完了したか確認しています。','loading');
 try{
 const response=await fetch('https://hwvjkzxjxkxuyhhetbfl.supabase.co/rest/v1/rpc/account_deletion_status',{method:'POST',headers:{apikey:'sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu','Content-Type':'application/json'},body:JSON.stringify({token:d.token}),cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('STATUS_FAILED');const result=await response.json();
 if(result==='completed'){
 localStorage.removeItem(markerKey(d.uid));sessionStorage.removeItem(inviteKey);sessionStorage.removeItem('karaokeActiveShareV1');
 await client.auth.signOut({scope:'local'}).catch(()=>{});
 invalidateSession(null);window.KaraokeDashboard.clearRecords();
 deletionView('progress','アカウントを削除しました','登録データの削除も完了しました。','success');el('deletion-done').hidden=false;
 }else if(result==='pending'){deletionView('progress','削除状況を確認しています','時間をおいて、もう一度ご確認ください。');el('deletion-check').hidden=false;}else{deletionView('progress','削除状況を確認できませんでした','時間をおいて再確認するか、削除要求の取り消しを試みてください。','error');el('deletion-check').hidden=false;el('deletion-recover').hidden=false}
 }catch{deletionView('progress','削除状況を確認できませんでした','時間をおいて再確認するか、削除要求の取り消しを試みてください。','error');el('deletion-check').hidden=false;el('deletion-recover').hidden=false}
 finally{deletionBusy=false}
}
el('deletion-submit').onclick=async()=>{
 const d=readDeletion();if(!d||d.phase!=='reauth'||deletionBusy)return;
 deletionBusy=true;writeDeletion({...d,phase:'submitted'});el('deletion-confirm').close();el('close-account').hidden=true;
 deletionView('progress','削除しています','アカウントと登録データを削除しています。','loading');
 try{await rpc('confirm_account_deletion',{token:d.token})}catch{}
 await checkDeletion();
};
el('deletion-cancel').onclick=()=>{el('deletion-confirm').close();clearDeletion();deletionView('info');el('close-account').onclick=()=>location.replace(appUrl)};
el('deletion-confirm').oncancel=e=>{e.preventDefault();el('deletion-cancel').click()};
async function recoverDeletion(){
 if(deletionBusy)return;
 const d=readDeletion();if(d?.phase!=='submitted')return;
 deletionBusy=true;
 deletionView('progress','復旧を確認しています','削除要求を安全に取り消せるか確認しています。','loading');
 try{
 const {data}=await client.auth.getSession();
 if(data.session?.user?.id!==d.uid)throw Error('SESSION_CHANGED');
 const {data:result,error}=await client.rpc('recover_account_deletion',{token:d.token}).abortSignal(AbortSignal.timeout(15000));
 if(error)throw error;
 if(result==='pending'){
 deletionView('progress','削除状況を確認しています','時間をおいて、もう一度ご確認ください。');el('deletion-check').hidden=false;return;
 }
 if(result==='not_deleted'){
 writeDeletion({...d,phase:'recovered'});showRecoveredDeletion();return;
 }
 }catch{}
 finally{deletionBusy=false}
 await checkDeletion();
}
el('deletion-check').onclick=()=>readDeletion()?.phase==='submitted'?(deletionBusy?undefined:checkDeletion()):loadDeletion();
el('deletion-recover').onclick=recoverDeletion;
function showRecoveredDeletion(){
 deletionView('progress','アカウントは削除されていません','以前の削除要求は取り消されました。','success');
 el('deletion-done').textContent='削除画面に戻る';el('deletion-done').hidden=false;
}
el('deletion-done').onclick=async()=>{
 const d=readDeletion();if(d?.phase!=='recovered'){clearDeletion();location.replace(appUrl);return}
 if(deletionBusy)return;deletionBusy=true;
 try{const {data}=await client.auth.getSession();if(data.session?.user?.id!==d.uid)throw Error('SESSION_CHANGED');const profile=await rpc('get_my_profile');if(typeof profile?.display_name!=='string'||!profile.display_name.trim())throw Error('DISPLAY_NAME_REQUIRED');currentUser=d.uid;savedShare=profile;clearDeletion();await loadDeletion();el('close-account').hidden=false;el('close-account').onclick=()=>location.replace(appUrl)}catch{showRecoveredDeletion();status('ログイン状態を確認できませんでした。再試行してください。')}finally{deletionBusy=false}
};

const featureLabels={dev:'開発中',beta:'限定公開',public:'正式公開',off:'停止中'};
const featureDescriptions={dev:'管理者のみ利用可能',beta:'管理者と指定した会員が利用可能',public:'すべての有効会員が利用可能',off:'管理者を含め、誰も利用できない'};
let featureSettingsRevision=0,featureBack=null;
async function loadFeatureSettings(){
 const rev=++featureSettingsRevision,uid=currentUser,host=el('feature-settings-list'),msg=el('feature-settings-status');
 const valid=()=>rev===featureSettingsRevision&&uid===currentUser&&settingsPage==='features'&&developmentAllowed();
 const node=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
 const button=(text,fn,cls='settings-row')=>{const b=node('button',text,cls);b.type='button';b.onclick=fn;return b};
 const title=t=>{el('settings-title').textContent=t};
 featureBack=null;host.replaceChildren();msg.textContent='確認中…';title('機能公開設定');
 try{
  const rows=await rpc('list_feature_flags');
  if(!valid())return;
  if(!Array.isArray(rows))throw Error('INVALID_RESPONSE');
  msg.textContent='';
  const list=()=>{if(!valid())return;featureBack=null;title('機能公開設定');host.replaceChildren();for(const row of rows){const b=button(row.display_name,()=>detail(row));b.append(node('span',featureLabels[row.release_status]),node('span','›'));host.append(b)}};
  async function detail(row){
   if(!valid())return;
   featureBack=list;title(row.display_name);host.replaceChildren();msg.textContent='確認中…';
   let next=row.release_status, selected=new Set(), original=new Set(), members=[];
   try{
    const [grants,available]=await Promise.all([rpc('list_feature_grants',{p_key:row.feature_key}),rpc('list_feature_members')]);
    if(!valid())return;
    original=new Set(grants.map(g=>g.user_id));selected=new Set(original);members=available;
   }catch{if(valid()){msg.textContent='対象者を取得できませんでした。';host.append(button('一覧に戻る',list))}return}
   const changed=()=>next!==row.release_status||selected.size!==original.size||[...selected].some(x=>!original.has(x));
   const render=()=>{
    if(!valid())return;featureBack=async()=>{if(!changed()||await confirmSetting('変更を破棄しますか？','保存していない変更は失われます。','破棄する'))list()};title(row.display_name);host.replaceChildren();msg.textContent='';
    host.append(node('h2','公開状態'));
    for(const [key,label] of Object.entries(featureLabels)){
     const b=button(label,()=>{next=key;render()});b.setAttribute('aria-pressed',String(next===key));b.append(node('span',featureDescriptions[key]),node('span',next===key?'✓':''));host.append(b)
    }
    if(next==='beta'){host.append(node('h2','限定公開対象者'));const b=button('ユーザーを選択',choose);b.append(node('span',selected.size+'人'),node('span','›'));host.append(b)}
    const save=button('保存',async()=>{
     if(!valid()||save.disabled)return;save.disabled=true;
     try{
      if(next!==row.release_status&&['public','off'].includes(next)&&!await confirmSetting('公開状態の変更',row.display_name+'を'+featureLabels[next]+'に変更します。','変更する'))return;
      if(!valid())return;
      await rpc('save_feature_settings',{p_key:row.feature_key,p_status:next,p_users:[...selected]});
      if(!valid())return;
      enabledFeatures.clear();try{const f=await rpc('get_my_features');if(valid()&&Array.isArray(f))enabledFeatures=new Set(f)}catch{}
      if(valid())await loadFeatureSettings();
     }catch{if(valid())msg.textContent='変更できませんでした。再試行してください。'}finally{save.disabled=!changed()}
    },'auth-action');save.disabled=!changed();host.append(save)
   };
   function choose(){
    if(!valid())return;featureBack=render;title('限定公開対象者');host.replaceChildren();
    for(const member of members){const label=node('label','','settings-row');const check=node('input','');check.type='checkbox';check.checked=selected.has(member.user_id);check.onchange=()=>{if(check.checked)selected.add(member.user_id);else selected.delete(member.user_id)};label.append(node('span',member.display_name),check);host.append(label)}
    host.append(button('選択完了',render,'auth-action'))
   }
   render()
  }
  list();
 }catch{if(valid())msg.textContent='公開設定を取得できませんでした。'}
}
