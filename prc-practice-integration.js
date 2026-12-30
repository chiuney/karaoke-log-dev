import {createPracticeBridgeFrame,createPracticeBridge} from "./prc-practice-bridge.js?v=prc-oneplay-v5";
import {createYoutubePracticeSession} from "./prc-youtube-session.js?v=prc-repair1";
import {mountPracticePanel} from "./prc-practice-panel.js?v=prc-oneplay-v5";
import {mountPracticeStorage} from "./prc-practice-storage-view.js";
import {createPracticeControlPolicy} from "./prc-practice-control-policy.js";
import {mountLocalPracticeLyrics} from "./prc-practice-local-lyrics.js?v=prc-oneplay-v5";
import {mountPracticeLyricsFlow} from "./prc-practice-lyrics-flow.js?v=ux15-cache1";

// Isolated candidate or server-confirmed production owner trial.
// Lyrics rights policy remains closed; transport is a direct user action; practice controls require fresh stable observations.
export function mountRegisteredPractice({card,preview,videoId,trackName,artistName,allowed,signal,restoreNative,
 contentControlAllowed=()=>false,rightsApproved=()=>false,lyricsProvider,storage,ownerTrial=false}={}){
 if(!card?.ownerDocument||!preview||typeof allowed!=="function"||typeof restoreNative!=="function"||!signal||signal.aborted||allowed()!==true)return null;
 const doc=card.ownerDocument,frame=createPracticeBridgeFrame(doc),host=doc.createElement("div"),fallback=doc.createElement("button"),connectionNote=doc.createElement("p");
 host.className="prc-session-host";fallback.type="button";fallback.className="prc-session-button prc-session-fallback";fallback.textContent="標準プレーヤーに戻す";
 connectionNote.className="prc-simple-status prc-connection-status";connectionNote.setAttribute("role","status");
 let disposed=false,bridge=null,session=null,panel=null,lyrics=null,savedView=null,selectedLyricId=null;
 const trial=ownerTrial===true?createPracticeControlPolicy({videoId,now:()=>doc.defaultView.performance.now()}):null;
 let connectionStage="FRAME_LOADING",blocked=false;
 const active=()=>!disposed&&!signal.aborted&&card.isConnected&&allowed()===true;
 const control=()=>active()&&!doc.hidden&&(trial?trial.allows(bridge?.read()):contentControlAllowed()===true);
 const statusLabels={FRAME_LOADING:"練習プレーヤーを読み込んでいます。",INIT_SENT:"プレーヤー接続を確認しています。",API_LOADING:"YouTube APIを読み込んでいます。",API_SCRIPT_LOADED:"YouTube APIの起動を待っています。",API_READY:"動画プレーヤーを準備しています。",PLAYER_CREATED:"動画プレーヤーの準備を待っています。",PLAYER_READY:"動画の情報を確認しています。",WAIT_VIDEO_ID:"動画の識別情報を確認しています。",WAIT_DURATION:"動画の長さを確認しています。",WAIT_CLOCK:"動画の再生位置を確認しています。",WAIT_RATE:"動画の再生速度を確認しています。",SNAPSHOT_SENT:"再生情報の受信を確認しています。",CLOCK_STALE:"動画との接続を確認しています。"};
 function connectionStatus(stage){
  connectionStage=stage;connectionNote.hidden=stage==="SNAPSHOT_READY"&&!blocked;
  const label=blocked?"再生がブラウザーに制限されました。動画内の再生ボタンを押してください。":statusLabels[stage]??"動画との接続を確認しています。";
  if(connectionNote.textContent!==label)connectionNote.textContent=label;
  connectionNote.dataset.stage=stage;
 }
 function close(restore=false,reason=null){
  if(disposed)return;disposed=true;signal.removeEventListener("abort",abort);
  trial?.stop();bridge?.destroy();session?.destroy();savedView?.destroy();storage?.destroy();lyrics?.destroy();panel?.destroy();host.remove();frame.remove();
  if(restore&&!signal.aborted&&card.isConnected&&allowed()===true)restoreNative(reason,connectionStage);
 }
 function abort(){close(false);}
 function update(){
  if(!active()){close(false);return;}
  const observation=bridge.read();if(doc.hidden)trial?.stop();else trial?.observe(observation);
  if(observation?.state===1&&blocked){blocked=false;connectionStatus("SNAPSHOT_READY");}
  const result=session.tick();
  if(trial&&result.action?.type==="disabled"&&result.action.reason!=="manual")trial.stop();
  if(!control()&&session.getState().enabled)session.toggle(false);
  panel.feed(result);lyrics.update(result.snapshot);
 }
 try{
  bridge=createPracticeBridge({frame,videoId,allowed:active,commandAllowed:control,transportAllowed:()=>active()&&ownerTrial===true&&!doc.hidden,onPlaybackBlocked:()=>{blocked=true;connectionStatus(connectionStage);},onReady:update,onSnapshot:update,onStale:update,onStatus:connectionStatus,onError:reason=>close(true,reason),onCommand:(op,value)=>trial?.command(op,value)});
  session=createYoutubePracticeSession({player:bridge.player,videoId,allowed:active,visible:()=>!doc.hidden,contentControlAllowed:control});
  card.append(host);connectionStatus("FRAME_LOADING");
  panel=mountPracticePanel({host,session,allowed:active,controlAllowed:control,onRangeEdit:()=>lyrics?.clearSelection(),uiActions:trial?{playbackReady:()=>bridge.canTransport(),togglePlayback:()=>bridge.transport()}:{togglePlayback:()=>session.togglePlayback()}});
  lyrics=(trial&&rightsApproved()!==true?mountLocalPracticeLyrics:mountPracticeLyricsFlow)({host:panel.lyricsHost,trackName,artistName,allowed:active,rightsApproved,provider:lyricsProvider,onSection:interval=>panel.setSection(interval,{fromLyrics:true}),onReference:id=>{selectedLyricId=id;}});
  // v1.5 does not expose saved practice settings or ranges. Existing stored data is retained.
  fallback.addEventListener("click",()=>close(true));host.append(connectionNote,fallback);
  signal.addEventListener("abort",abort,{once:true});
  preview.replaceChildren(frame);
  return ()=>close(false);
 }catch{
  close(true,"PRACTICE_INIT");return null;
 }
}
