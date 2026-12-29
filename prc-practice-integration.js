import {createPracticeBridgeFrame,createPracticeBridge} from "./prc-practice-bridge.js";
import {createYoutubePracticeSession} from "./prc-youtube-session.js";
import {mountPracticePanel} from "./prc-practice-panel.js";
import {mountPracticeStorage} from "./prc-practice-storage-view.js";
import {mountPracticeLyricsFlow} from "./prc-practice-lyrics-flow.js";

// Isolated candidate only. Production feature gates and CSP stay unchanged.
// Both independent release policies remain closed in the actual caller.
export function mountRegisteredPractice({card,preview,videoId,trackName,artistName,allowed,signal,restoreNative,
 contentControlAllowed=()=>false,rightsApproved=()=>false,lyricsProvider,storage}={}){
 if(!card?.ownerDocument||!preview||typeof allowed!=="function"||typeof restoreNative!=="function"||!signal||signal.aborted||allowed()!==true)return null;
 const doc=card.ownerDocument,frame=createPracticeBridgeFrame(doc),host=doc.createElement("div"),fallback=doc.createElement("button");
 host.className="prc-session-host";fallback.type="button";fallback.className="prc-session-button prc-session-fallback";fallback.textContent="標準プレーヤーに戻す";
 let disposed=false,bridge=null,session=null,panel=null,lyrics=null,savedView=null,selectedLyricId=null;
 const active=()=>!disposed&&!signal.aborted&&card.isConnected&&allowed()===true;
 const control=()=>active()&&contentControlAllowed()===true;
 function close(restore=false){
  if(disposed)return;disposed=true;signal.removeEventListener("abort",abort);
  bridge?.destroy();session?.destroy();savedView?.destroy();storage?.destroy();lyrics?.destroy();panel?.destroy();host.remove();frame.remove();
  if(restore&&!signal.aborted&&card.isConnected&&allowed()===true)restoreNative();
 }
 function abort(){close(false);}
 function update(){
  if(!active()){close(false);return;}
  const result=session.tick();panel.feed(result);lyrics.update(result.snapshot);
 }
 try{
  bridge=createPracticeBridge({frame,videoId,allowed:active,commandAllowed:control,onSnapshot:update,onStale:update,onError:()=>close(true)});
  session=createYoutubePracticeSession({player:bridge.player,videoId,allowed:active,visible:()=>!doc.hidden,contentControlAllowed:control});
  card.append(host);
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
