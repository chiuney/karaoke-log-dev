import {createPracticeBridgeFrame,createPracticeBridge} from "./prc-practice-bridge.js";
import {createDirectPracticeFrame,createDirectPracticePlayer} from "./prc-practice-direct-player.js";
import {createYoutubePracticeSession} from "./prc-youtube-session.js";
import {mountPracticePanel} from "./prc-practice-panel.js";
import {mountPracticeStorage} from "./prc-practice-storage-view.js";
import {createOwnerTrialPolicy} from "./prc-practice-owner-trial.js";
import {mountPracticeLyricsFlow} from "./prc-practice-lyrics-flow.js";

// Isolated candidate or server-confirmed production owner trial.
// Lyrics rights policy remains closed; commands start only on explicit confirmation.
export function mountRegisteredPractice({card,preview,videoId,trackName,artistName,allowed,signal,restoreNative,
 contentControlAllowed=()=>false,rightsApproved=()=>false,lyricsProvider,storage,ownerTrial=false}={}){
 if(!card?.ownerDocument||!preview||typeof allowed!=="function"||typeof restoreNative!=="function"||!signal||signal.aborted||allowed()!==true)return null;
 const doc=card.ownerDocument,frame=ownerTrial===true?createDirectPracticeFrame(doc,videoId):createPracticeBridgeFrame(doc),host=doc.createElement("div"),fallback=doc.createElement("button");
 host.className="prc-session-host";fallback.type="button";fallback.className="prc-session-button prc-session-fallback";fallback.textContent="標準プレーヤーに戻す";
 let disposed=false,bridge=null,session=null,panel=null,lyrics=null,savedView=null,selectedLyricId=null;
 const trial=ownerTrial===true?createOwnerTrialPolicy({videoId,now:()=>doc.defaultView.performance.now()}):null;
 let trialButton=null,trialNote=null;
 const active=()=>!disposed&&!signal.aborted&&card.isConnected&&allowed()===true;
 const control=()=>active()&&(trial?trial.allows(bridge?.read()):contentControlAllowed()===true);
 function updateTrial(){
  if(!trialButton)return;
  const enabled=trial.active(),label=enabled?"練習操作を無効にする":"本編を確認して練習操作を有効にする";
  if(trialButton.textContent!==label)trialButton.textContent=label;
  if(trialButton.getAttribute("aria-pressed")!==String(enabled))trialButton.setAttribute("aria-pressed",String(enabled));
  trialButton.disabled=!enabled&&!trial.canActivate(bridge?.read());
  const note=enabled?"試験中：広告や読み込みで本編が中断された場合は解除してください。":"反復・速度変更は本編再生を確認してから有効にできます（試験）。";
  if(trialNote.textContent!==note)trialNote.textContent=note;
 }
 function close(restore=false){
  if(disposed)return;disposed=true;signal.removeEventListener("abort",abort);
  trial?.stop();bridge?.destroy();session?.destroy();savedView?.destroy();storage?.destroy();lyrics?.destroy();panel?.destroy();host.remove();frame.remove();
  if(restore&&!signal.aborted&&card.isConnected&&allowed()===true)restoreNative();
 }
 function activeAfterClose(){return !signal.aborted&&card.isConnected&&allowed()===true;}
 function abort(){close(false);}
 function update(){
  if(!active()){close(false);return;}
  trial?.observe(bridge.read());
  const result=session.tick();
  if(trial&&result.action?.type==="disabled"&&result.action.reason!=="manual")trial.stop();
  panel.feed(result);lyrics.update(result.snapshot);updateTrial();
 }
 try{
  bridge=(ownerTrial===true?createDirectPracticePlayer:createPracticeBridge)({frame,videoId,allowed:active,commandAllowed:control,onSnapshot:update,onStale:update,onError:()=>{close(true);if(activeAfterClose()){const notice=doc.createElement("p");notice.className="prc-simple-status";notice.setAttribute("role","status");notice.textContent="練習用プレイヤーを初期化できなかったため、標準プレイヤーを表示しています。";card.append(notice);}},onCommand:(op,value)=>trial?.command(op,value)});
  session=createYoutubePracticeSession({player:bridge.player,videoId,allowed:active,visible:()=>!doc.hidden,contentControlAllowed:control});
  card.append(host);
  if(trial){
   const trialHost=doc.createElement("div");trialHost.className="prc-owner-trial";
   trialButton=doc.createElement("button");trialButton.type="button";trialButton.className="prc-session-button";trialButton.setAttribute("aria-pressed","false");
   trialNote=doc.createElement("p");trialNote.className="prc-simple-status";trialHost.append(trialButton,trialNote);host.append(trialHost);
   trialButton.addEventListener("click",()=>{
    if(!active())return;
    if(trial.active()){trial.stop();session.toggle(false);}
    else trial.activate(bridge.read());
    update();
   },{signal});
   updateTrial();
  }
  panel=mountPracticePanel({host,session,allowed:active,controlAllowed:control,onRangeEdit:()=>lyrics?.clearSelection()});
  lyrics=mountPracticeLyricsFlow({host:panel.lyricsHost,trackName,artistName,allowed:active,rightsApproved,provider:lyricsProvider,onSection:interval=>panel.setSection(interval,{fromLyrics:true}),onReference:id=>{selectedLyricId=id;}});
  if(storage)savedView=mountPracticeStorage({host,storage,panel,allowed:active,signal,
   getLyricId:()=>rightsApproved()===true?selectedLyricId:null,onSavedLyricId:id=>lyrics.setPreferredId(id)});
  fallback.addEventListener("click",()=>close(true));host.append(fallback);
  signal.addEventListener("abort",abort,{once:true});
  preview.replaceChildren(frame);
  return ()=>close(false);
 }catch{
  close(true);return null;
 }
}
