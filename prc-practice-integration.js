import {createPracticeBridgeFrame,createPracticeBridge} from "./prc-practice-bridge.js?v=prc-origin-v4";
import {createYoutubePracticeSession} from "./prc-youtube-session.js?v=prc-repair1";
import {mountPracticePanel} from "./prc-practice-panel.js?v=prc-repair1";
import {mountPracticeStorage} from "./prc-practice-storage-view.js";
import {createOwnerTrialPolicy} from "./prc-practice-owner-trial.js";
import {mountPracticeLyricsFlow} from "./prc-practice-lyrics-flow.js?v=ux15-cache1";

// Isolated candidate or server-confirmed production owner trial.
// Lyrics rights policy remains closed; commands start only on explicit confirmation.
export function mountRegisteredPractice({card,preview,videoId,trackName,artistName,allowed,signal,restoreNative,
 contentControlAllowed=()=>false,rightsApproved=()=>false,lyricsProvider,storage,ownerTrial=false}={}){
 if(!card?.ownerDocument||!preview||typeof allowed!=="function"||typeof restoreNative!=="function"||!signal||signal.aborted||allowed()!==true)return null;
 const doc=card.ownerDocument,frame=createPracticeBridgeFrame(doc),host=doc.createElement("div"),fallback=doc.createElement("button"),connectionNote=doc.createElement("p");
 host.className="prc-session-host";fallback.type="button";fallback.className="prc-session-button prc-session-fallback";fallback.textContent="標準プレーヤーに戻す";
 connectionNote.className="prc-simple-status prc-connection-status";connectionNote.setAttribute("role","status");
 let disposed=false,bridge=null,session=null,panel=null,lyrics=null,savedView=null,selectedLyricId=null;
 const trial=ownerTrial===true?createOwnerTrialPolicy({videoId,now:()=>doc.defaultView.performance.now()}):null;
 let trialButton=null,trialNote=null,connectionStage="FRAME_LOADING";
 const active=()=>!disposed&&!signal.aborted&&card.isConnected&&allowed()===true;
 const control=()=>active()&&(trial?trial.allows(bridge?.read()):contentControlAllowed()===true);
 const statusLabels={FRAME_LOADING:"練習プレーヤーを読み込んでいます。",INIT_SENT:"プレーヤー接続を確認しています。",API_LOADING:"YouTube APIを読み込んでいます。",API_SCRIPT_LOADED:"YouTube APIの起動を待っています。",API_READY:"動画プレーヤーを準備しています。",PLAYER_CREATED:"動画プレーヤーの準備を待っています。",PLAYER_READY:"動画の情報を確認しています。",WAIT_VIDEO_ID:"動画の識別情報を確認しています。",WAIT_DURATION:"動画の長さを確認しています。",WAIT_CLOCK:"動画の再生位置を確認しています。",WAIT_RATE:"動画の再生速度を確認しています。",SNAPSHOT_SENT:"再生情報の受信を確認しています。",CLOCK_STALE:"動画との接続を確認しています。"};
 function connectionStatus(stage){
  connectionStage=stage;connectionNote.hidden=stage==="SNAPSHOT_READY";
  const label=statusLabels[stage]??"動画との接続を確認しています。";
  if(connectionNote.textContent!==label)connectionNote.textContent=label;
  connectionNote.dataset.stage=stage;
 }
 function updateTrial(){
  if(!trialButton)return;
  const enabled=trial.active(),label=enabled?"練習操作を無効にする":"練習を開始";
  if(trialButton.textContent!==label)trialButton.textContent=label;
  if(trialButton.getAttribute("aria-pressed")!==String(enabled))trialButton.setAttribute("aria-pressed",String(enabled));
  trialButton.disabled=!enabled&&!trial.canActivate(bridge?.read());
  const note=enabled?"試験中：広告や読み込みで本編が中断された場合は解除してください。":"動画を再生し、曲が始まったら練習を開始してください。";
  if(trialNote.textContent!==note)trialNote.textContent=note;
 }
 function close(restore=false,reason=null){
  if(disposed)return;disposed=true;signal.removeEventListener("abort",abort);
  trial?.stop();bridge?.destroy();session?.destroy();savedView?.destroy();storage?.destroy();lyrics?.destroy();panel?.destroy();host.remove();frame.remove();
  if(restore&&!signal.aborted&&card.isConnected&&allowed()===true)restoreNative(reason,connectionStage);
 }
 function abort(){close(false);}
 function update(){
  if(!active()){close(false);return;}
  trial?.observe(bridge.read());
  const result=session.tick();
  if(trial&&result.action?.type==="disabled"&&result.action.reason!=="manual")trial.stop();
  panel.feed(result);lyrics.update(result.snapshot);updateTrial();
 }
 try{
  bridge=createPracticeBridge({frame,videoId,allowed:active,commandAllowed:control,onSnapshot:update,onStale:update,onStatus:connectionStatus,onError:reason=>close(true,reason),onCommand:(op,value)=>trial?.command(op,value)});
  session=createYoutubePracticeSession({player:bridge.player,videoId,allowed:active,visible:()=>!doc.hidden,contentControlAllowed:control});
  card.append(host);connectionStatus("FRAME_LOADING");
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
  panel=mountPracticePanel({host,session,allowed:active,controlAllowed:control,onRangeEdit:()=>lyrics?.clearSelection(),uiActions:{togglePlayback:()=>session.togglePlayback()}});
  lyrics=mountPracticeLyricsFlow({host:panel.lyricsHost,trackName,artistName,allowed:active,rightsApproved,provider:lyricsProvider,onSection:interval=>panel.setSection(interval,{fromLyrics:true}),onReference:id=>{selectedLyricId=id;}});
  // v1.5 does not expose saved practice settings or ranges. Existing stored data is retained.
  fallback.addEventListener("click",()=>close(true));host.append(connectionNote,fallback);
  signal.addEventListener("abort",abort,{once:true});
  preview.replaceChildren(frame);
  return ()=>close(false);
 }catch{
  close(true,"PRACTICE_INIT");return null;
 }
}
