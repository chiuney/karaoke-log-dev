import {diag} from "./prc-diagnostic.js?v=diag3";
import {createPracticeBridgeFrame,createPracticeBridge} from "./prc-practice-bridge.js?v=prc-functionfix1";
import {createYoutubePracticeSession} from "./prc-youtube-session.js?v=prc-resumefix1";
import {mountPracticePanel} from "./prc-practice-panel.js?v=prc-uiux02";
import {mountPracticeStorage} from "./prc-practice-storage-view.js";
import {createPracticeControlPolicy} from "./prc-practice-control-policy.js";
import {mountPracticeLyricsFlow} from "./prc-practice-lyrics-flow.js?v=prc-uiux02";

// Isolated candidate or server-confirmed production owner trial.
// Lyrics access is limited by the caller’s owner-trial policy; no claim of third-party rights. Transport is a direct user action.
export function mountRegisteredPractice({card,preview,videoId,trackName,artistName,allowed,signal,restoreNative,
 contentControlAllowed=()=>false,rightsApproved=()=>false,lyricsProvider,getVideoMetadata,releaseHints=[],reviewedVideoEvidence=[],verifiedChannels=[],storage,ownerTrial=false}={}){
 if(!card?.ownerDocument||!preview||typeof allowed!=="function"||typeof restoreNative!=="function"||!signal||signal.aborted||allowed()!==true)return null;
 const doc=card.ownerDocument,frame=createPracticeBridgeFrame(doc),host=doc.createElement("div"),fallback=doc.createElement("button"),connectionNote=doc.createElement("p");
 host.className="prc-session-host";fallback.type="button";fallback.className="prc-session-button prc-session-fallback";fallback.textContent="標準プレーヤーに戻す";
 connectionNote.className="prc-simple-status prc-connection-status";connectionNote.setAttribute("role","status");
 let disposed=false,bridge=null,session=null,panel=null,lyrics=null,savedView=null,selectedLyricId=null;
 const trial=ownerTrial===true?createPracticeControlPolicy({videoId,now:()=>doc.defaultView.performance.now()}):null;
 let connectionStage="FRAME_LOADING",blocked=false,seeking=null;
 const now=()=>doc.defaultView.performance.now();
 const active=()=>!disposed&&!signal.aborted&&card.isConnected&&allowed()===true;
 const control=()=>active()&&!doc.hidden&&(trial?trial.allows(bridge?.read()):contentControlAllowed()===true);
 const statusLabels={FRAME_LOADING:"練習プレーヤーを読み込んでいます。",INIT_SENT:"プレーヤー接続を確認しています。",API_LOADING:"YouTube APIを読み込んでいます。",API_SCRIPT_LOADED:"YouTube APIの起動を待っています。",API_READY:"動画プレーヤーを準備しています。",PLAYER_CREATED:"動画プレーヤーの準備を待っています。",PLAYER_READY:"動画の情報を確認しています。",WAIT_VIDEO_ID:"動画の識別情報を確認しています。",WAIT_DURATION:"動画の長さを確認しています。",WAIT_CLOCK:"動画の再生位置を確認しています。",WAIT_RATE:"動画の再生速度を確認しています。",SNAPSHOT_SENT:"再生情報の受信を確認しています。",CLOCK_STALE:"動画との接続を確認しています。"};
 function connectionStatus(stage){
  diag('connection',{stage});connectionStage=stage;connectionNote.hidden=stage==="SNAPSHOT_READY"&&!blocked;
  const label=blocked?"再生がブラウザーに制限されました。動画内の再生ボタンを押してください。":statusLabels[stage]??"動画との接続を確認しています。";
  if(connectionNote.textContent!==label)connectionNote.textContent=label;
  connectionNote.dataset.stage=stage;
 }
 function close(restore=false,reason=null){
  if(disposed)return;disposed=true;signal.removeEventListener("abort",abort);
  seeking=null;trial?.stop();bridge?.destroy();session?.destroy();savedView?.destroy();storage?.destroy();lyrics?.destroy();panel?.destroy();fallback.remove();host.remove();frame.remove();
  if(restore&&!signal.aborted&&card.isConnected&&allowed()===true)restoreNative(reason,connectionStage);
 }
 function abort(){close(false);}
 function update(){
  if(!active()){close(false);return;}
  const observation=bridge.read();
  const recovering=seeking!==null;
  if(seeking){
   const elapsed=now()-seeking.at,s=observation;
   if(doc.hidden||elapsed<0||elapsed>2000||!trial.allows(s)||![seeking.state,3].includes(s.state)){
    close(true,"SEEK_CLOCK_UNAVAILABLE");return;
   }
   // Same bounded manual-seek recovery as SYNC-02. Old samples and buffering
   // must not reach the repeat controller or the lyric renderer.
   const slack=.35+(seeking.state===1?s.rate*elapsed/1000:0);
   if(s.state===3||s.time<seeking.target-.35||s.time>seeking.target+slack){
    if(s.state===3&&!trial.observe(s)){close(true,"SEEK_CLOCK_UNAVAILABLE");return;}
    return;
   }
   seeking=null;
  }
  if(doc.hidden)trial?.stop();else if(trial&&!trial.observe(observation)&&recovering){close(true,"SEEK_CLOCK_UNAVAILABLE");return;}
  if(observation?.state===1&&blocked){blocked=false;connectionStatus("SNAPSHOT_READY");}
  const result=session.tick();
  if(trial&&result.action?.type==="disabled"&&result.action.reason!=="manual")trial.stop();
  diag('control',{allowed:control(),enabled:session.getState().enabled});
  if(result.action?.type==="suspended"||result.action?.type==="disabled"||result.action?.type==="seek")diag("repeat_action",{action:result.action.type,reason:result.action.reason});
  if(!control()&&session.getState().enabled&&result.action?.type!=="suspended")session.toggle(false);
  panel.feed(result);lyrics.update(result.snapshot);
 }
 try{
  bridge=createPracticeBridge({frame,videoId,allowed:active,commandAllowed:control,transportAllowed:()=>active()&&ownerTrial===true&&!doc.hidden,onPlaybackBlocked:()=>{diag('transport',{result:'blocked'});blocked=true;connectionStatus(connectionStage);},onReady:update,onSnapshot:update,onStale:()=>{if(seeking)close(true,"SEEK_CLOCK_UNAVAILABLE");else update();},onStatus:connectionStatus,onError:reason=>close(true,reason),onCommand:(op,value)=>trial?.command(op,value)});
  session=createYoutubePracticeSession({player:bridge.player,videoId,allowed:active,visible:()=>!doc.hidden,contentControlAllowed:control,sampledBridge:!!trial});
  card.append(host);connectionStatus("FRAME_LOADING");
  // Wrap only explicit panel seeks (slider, phrase, +/- and range start).
  // Automatic repeat commands retain their existing session controller.
  const panelSession=trial?Object.freeze({...session,seek(target){
   const s=bridge.read();
   if(seeking||!control()||![1,2].includes(s?.state))throw Error("SEEK_CONTROL_UNAVAILABLE");
   if(!Number.isFinite(target)||target<0||target>s.duration)throw Error("INVALID_SEEK");
   const action=session.seek(target);
   seeking={target,state:s.state,at:now()};
   return action;
  }}):session;
  panel=mountPracticePanel({host,session:panelSession,allowed:active,controlAllowed:()=>!seeking&&control(),isSeekRecovering:()=>seeking!==null,onRangeEdit:()=>lyrics?.clearSelection(),canSelectLyrics:()=>lyrics?.canSelectSection()===true,onSelectLyrics:()=>lyrics?.beginSelection()===true,onCancelLyrics:()=>lyrics?.cancelSelection(),uiActions:trial?{playbackReady:()=>!seeking&&bridge.canTransport(),togglePlayback:()=>{try{bridge.transport();session.noteResume();diag('transport',{result:'allowed'});}catch(e){diag('transport',{result:'error'});throw e;}}}:{togglePlayback:()=>session.togglePlayback()}});
  lyrics=mountPracticeLyricsFlow({automatic:true,host:panel.lyricsHost,settingsHost:panel.lyricsSettingsHost,trackName,artistName,videoId,getVideoMetadata,releaseHints,reviewedVideoEvidence,verifiedChannels,allowed:active,rightsApproved,provider:lyricsProvider,onSection:interval=>panel.acceptLyricSection(interval),onUiChange:()=>panel?.refresh(),onSelectionCancel:()=>panel?.cancelLyricsSelection(),canSeekPhrase:()=>panel.canSeek(),onSeekPhrase:({timeMs})=>panel.seekPhrase(timeMs/1000),onReference:id=>{selectedLyricId=id;}});
  // v1.5 does not expose saved practice settings or ranges. Existing stored data is retained.
  // Automatic error fallback remains in close(true, reason); no normal manual switch.
  host.append(connectionNote);
  signal.addEventListener("abort",abort,{once:true});
  preview.replaceChildren(frame);
  return ()=>close(false);
 }catch{
  close(true,"PRACTICE_INIT");return null;
 }
}


