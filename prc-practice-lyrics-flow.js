import {selectWithContext} from "./prc-video-context.js?v=prc-unified-v5";
import {verifyFetchedMeta,verifyFetchedRows} from "./prc-lyrics-selector.js?v=prc-unified-v5";
import {icon} from "./prc-ui-icons.js";
import {diag} from "./prc-diagnostic.js?v=diag3";
import {createLyricsClient} from "./prc-lyrics-client.js?v=prc-unified-v5";
import {mountPracticeLyrics} from "./prc-practice-lyrics-view.js?v=prc-uiux02";

const name=v=>typeof v==="string"&&v.length<=300&&v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
const normalize=s=>s.normalize("NFKC").trim().toLowerCase();
const matching=(a,b)=>name(a)&&name(b)&&normalize(a)===normalize(b);
const near=(m,duration)=>Math.abs(m.duration-duration)<=2;
// Only an eligible, selected video can start this flow. Rights policy is
// fail-closed; even a search is forbidden until application access is explicitly authorized.
export function mountPracticeLyricsFlow({host,settingsHost=null,trackName,artistName,videoId,getVideoMetadata,verifiedChannels=[],reviewedVideoEvidence=[],reviewedAliases=[],releaseHints=[],allowed,rightsApproved=()=>false,provider,automatic=false,onSection,onSeekPhrase=null,canSeekPhrase=()=>false,onReference=()=>{},onUiChange=()=>{},onSelectionCancel=()=>{}}={}){
 if(!host?.ownerDocument||typeof allowed!=="function"||typeof rightsApproved!=="function"||typeof onSection!=="function")throw Error("INVALID_LYRICS_FLOW");
 const doc=host.ownerDocument,section=doc.createElement("section"),heading=doc.createElement("h3"),status=doc.createElement("p"),choices=doc.createElement("div"),display=doc.createElement("div");
 section.className="prc-v16-lyrics-flow";heading.textContent="歌詞";status.className="prc-simple-status";status.setAttribute("role","status");choices.className="prc-lyrics-choices";
 const settings=doc.createElement("button");settings.type="button";settings.className="prc-lyrics-settings-trigger";settings.append(icon(doc,"gear"));settings.setAttribute("aria-label","歌詞の設定");settings.title="歌詞の設定";
 const displayControls=doc.createElement("div"),settingsBody=doc.createElement("dialog"),settingsHeader=doc.createElement("div"),settingsTitle=doc.createElement("strong"),close=doc.createElement("button");
 settingsBody.className="prc-settings-body";settingsBody.id="prc-lyrics-settings-panel";settingsBody.setAttribute("role","dialog");settingsBody.setAttribute("aria-label","歌詞設定");
 settings.setAttribute("aria-controls",settingsBody.id);settingsHeader.className="prc-settings-header";settingsTitle.textContent="歌詞設定";close.type="button";close.textContent="×";close.setAttribute("aria-label","歌詞設定を閉じる");settingsHeader.append(settingsTitle,close);settingsBody.append(settingsHeader,choices,displayControls);
 const timing=doc.createElement("div");timing.className="prc-uiux-timing";timing.hidden=true;
 settings.hidden=true;section.append(heading,display,status,settings,timing);host.append(section);(settingsHost??section).append(settingsBody);
 const settingsEvents=new AbortController();let settingsOpen=false,timingOpen=false;
 function setSettingsOpen(open){
  settingsOpen=!!open&&!settings.hidden;settingsBody.hidden=!settingsOpen;settings.setAttribute("aria-expanded",String(settingsOpen));
  if(settingsOpen&&!settingsBody.open&&typeof settingsBody.showModal==="function")settingsBody.showModal();
  else if(!settingsOpen&&settingsBody.open&&typeof settingsBody.close==="function")settingsBody.close();
 }
 function closeSettings(){setSettingsOpen(false);settings.focus?.({preventScroll:true});}
 setSettingsOpen(false);
 settings.addEventListener("click",()=>setSettingsOpen(!settingsOpen),{signal:settingsEvents.signal});
 close.addEventListener("click",closeSettings,{signal:settingsEvents.signal});
 settingsBody.addEventListener("cancel",event=>{event.preventDefault();closeSettings();},{signal:settingsEvents.signal});
 settingsBody.addEventListener("click",event=>{if(event.target===settingsBody&&typeof settingsBody.getBoundingClientRect==="function"){const r=settingsBody.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeSettings();}},{signal:settingsEvents.signal});
 let decisionResult=null,selectionState="idle",generation=0,pendingCandidates=null,pendingChoice=null,cachedSearch=null,deferredReview=false,autoDuration=null;
 const verifiedRecords=new Map(),invalidFetchedSync=new Set();
 let disposed=false,started=false,controller=null,view=null,record=null,confirmed=false,last=null,client=provider,preferredId=null,choiceMetadata=[],renderedDuration=null,choosing=false,offsetMs=0,trialSync=false,uiCanSelect=false;
 const active=()=>{try{return !disposed&&allowed()===true;}catch{return false;}};
 const permitted=()=>{try{return active()&&rightsApproved()===true;}catch{return false;}};
 function clear(){view?.cancelSelection();timingOpen=false;timing.hidden=true;timing.replaceChildren();generation++;pendingCandidates=null;pendingChoice=null;cachedSearch=null;verifiedRecords.clear();invalidFetchedSync.clear();autoDuration=null;deferredReview=false;decisionResult=null;selectionState="idle";heading.hidden=false;controller?.abort();controller=null;view?.destroy();view=null;renderedDuration=null;record=null;confirmed=false;offsetMs=0;trialSync=false;choosing=false;choiceMetadata=[];choices.replaceChildren();display.replaceChildren();settings.hidden=true;setSettingsOpen(false);onReference(null);refreshAvailability();}
 function button(label,fn,parent=choices){const b=doc.createElement("button");b.type="button";b.className="prc-session-button";b.style.minHeight="44px";b.textContent=label;b.addEventListener("click",fn);parent.append(b);return b;}
 function canSelectSection(){return !!(record&&confirmed&&canSync(record)&&permitted());}
 function refreshAvailability(){const next=canSelectSection();if(next!==uiCanSelect){uiCanSelect=next;onUiChange();}}
 function renderRecord(){
  const follow=view?.getFollow()??true;view?.cancelSelection();view?.destroy();view=null;renderedDuration=null;display.replaceChildren();
  if(!permitted()||!record||!last)return;
  const value=record;
  const rows=canSync(value)||(trialSync||autoTrial(value)||near(value,last.duration))&&hasUsableRows(value)?value.rows:null;
  const exact=canSync(value);
  diag('lyrics_alignment',{duration:value.duration,delta:value.duration-last.duration,hasRows:!!value.rows?.length,code:value.syncIssue,rowsFit:fits(value),synced:!!rows,offsetMs});
  if(!choosing)status.textContent=rows?(exact?(confirmed?"":"同期は目安"):"仮同期"):(value.rows?.length?"歌詞のみ":"歌詞のみ");
  const preview=value.plain??value.rows?.map(r=>r.lines.join("\n")).join("\n")??null;
  view=mountPracticeLyrics({host:display,rows,plain:preview,duration:last.duration,offsetMs,
   controlsHost:displayControls,initialFollow:follow,allowed:permitted,canSelectSection,onSelectionCancel,canSeekPhrase:()=>permitted()&&canSeekPhrase(),onSeekPhrase:typeof onSeekPhrase==="function"?onSeekPhrase:null,onSection:interval=>{if(!confirmed||!canSync(value)||!permitted()||onSection(interval)===false)throw Error("LYRIC_SECTION_REJECTED");return true;}});
  heading.hidden=false;renderedDuration=last.duration;view.setPosition(last.time);refreshAvailability();
 }
 function fits(value){return !!(last&&value?.rows?.length&&value.rows.every(r=>r.timeMs+offsetMs>=0&&r.timeMs+offsetMs<=last.duration*1000));}
 function hasUsableRows(value){return !!(last&&value?.rows?.filter(r=>r.lines.length&&r.timeMs+offsetMs>=0&&r.timeMs+offsetMs<=last.duration*1000).length>=2);}
 function canSync(value){return !!(last&&near(value,last.duration)&&fits(value));}
 function autoTrial(value){return !!(last&&Math.abs(value.duration-last.duration)<=10&&hasUsableRows(value));}
 function renderActions(){
  choices.replaceChildren();timing.replaceChildren();timing.hidden=true;settings.hidden=!permitted()||!last;setSettingsOpen(settingsOpen);
  if(!last)return;
  if(!record&&!choiceMetadata.length&&!controller&&!pendingChoice&&selectionState!=="loading"&&started)button("歌詞を取得",()=>{if(!permitted()||!last||controller||pendingChoice)return;started=false;setSettingsOpen(false);void search();});
  if(record&&canSync(record)&&!confirmed)button("歌詞から区間指定を有効にする",()=>{
   if(!permitted()||!canSync(record))return;
   confirmed=true;renderRecord();renderActions();
  });
  if(record&&hasUsableRows(record)&&!near(record,last.duration)&&!autoTrial(record)){
   button(trialSync?"同期なしで表示":"仮同期を試す",()=>{if(!permitted())return;trialSync=!trialSync;confirmed=false;renderRecord();renderActions();});
  }
  if(record&&(near(record,last.duration)||trialSync||autoTrial(record))&&hasUsableRows(record)){
   const stepper=doc.createElement("div");stepper.className="prc-offset-stepper";
   const label=doc.createElement("span");label.className="prc-offset-title";label.textContent="表示タイミング";
   button("表示タイミング調整",()=>{if(!permitted())return;timingOpen=true;setSettingsOpen(false);renderActions();});
   timing.append(label,stepper);timing.hidden=!timingOpen;
   button("完了",()=>{timingOpen=false;timing.hidden=true;settings.focus?.({preventScroll:true});},timing);
   for(const delta of [-500,500]){
    const b=doc.createElement("button");b.type="button";b.className="prc-offset-control";b.setAttribute("aria-label",delta<0?"歌詞を0.5秒早める":"歌詞を0.5秒遅らせる");
    const sign=doc.createElement("strong"),caption=doc.createElement("small");sign.textContent=delta<0?"−":"+";caption.textContent=delta<0?"早める":"遅らせる";b.append(sign,caption);
    b.addEventListener("click",()=>{if(!permitted())return;const old=offsetMs;offsetMs=Math.max(-30000,Math.min(30000,offsetMs+delta));if(!hasUsableRows(record)){offsetMs=old;return;}confirmed=false;renderRecord();renderActions();});
    stepper.append(b);
   }
   const reset=doc.createElement("button");reset.type="button";reset.className="prc-offset-value";reset.setAttribute("aria-label","同期調整をリセット");
   const offset=doc.createElement("strong"),resetLabel=doc.createElement("small");offset.textContent=(offsetMs>=0?"+":"")+(offsetMs/1000).toFixed(1)+"秒";resetLabel.textContent="リセット";reset.append(offset,resetLabel);
   reset.addEventListener("click",()=>{if(!permitted())return;offsetMs=0;confirmed=false;renderRecord();renderActions();});stepper.insertBefore(reset,stepper.lastChild);
  }
  if(choiceMetadata.length)button(record?"歌詞を変更":"別の歌詞を選ぶ",()=>{
   if(!permitted()||controller||pendingChoice||!last)return;timingOpen=false;timing.hidden=true;view?.cancelSelection();choosing=true;renderChoices();
  });
  refreshAvailability();
 }
 // A selected body may arrive while the player bridge has no reliable clock.
 // Keep it only in this authorized mount until the same duration is observed
 // again; never retry the GET or promote it without the original decision.
 function choiceFailed(request){
  if(!permitted()||pendingChoice!==request)return;
  pendingChoice=null;selectionState=record?request.previousState:"failed";
  status.textContent="歌詞を取得できませんでした。";renderActions();
 }
 function invalidateChoice(request){
  if(pendingChoice!==request)return;
  pendingChoice=null;
  if(controller===request.controller){controller=null;request.controller.abort();}
  selectionState=record?request.previousState:"needs_review";
  choosing=true;renderChoices();
 }
 function applyChoice(){
  const request=pendingChoice;
  if(!request?.ready||!last||!permitted()||controller)return;
  if(request.generation!==generation||last.duration!==request.expectedDuration||
     (request.auto&&(decisionResult?.state!=="auto_provisional"||decisionResult.selectedId!==request.meta.id))){
   invalidateChoice(request);return;
  }
  const {meta,value,auto,expectedDuration}=request;
  try{
   if(!verifyFetchedMeta(meta,value))throw Error("LYRIC_METADATA_MISMATCH");
   const usable=verifyFetchedRows(meta,value,auto?last.duration:value.duration);
   const plain=typeof value.plain==="string"&&!!value.plain.trim();
   if(meta.hasSyncedLyrics&&!usable){invalidFetchedSync.add(meta.id);verifiedRecords.delete(meta.id);evaluateCached();}
   else if(usable)invalidFetchedSync.delete(meta.id);
   if(auto&&!usable&&!plain){pendingChoice=null;selectionState="needs_review";status.textContent="同期に使える歌詞を確認できませんでした。";renderActions();return;}
   if(!usable&&!plain)throw Error("LYRIC_METADATA_MISMATCH");
   pendingChoice=null;record=usable?value:{...value,rows:null};selectionState=auto?(usable?"auto_provisional":"needs_review"):"manual";autoDuration=auto?expectedDuration:null;
   if(usable){
    // Reuse only already selected and validated records, in the mounted
    // authorized session. Do not retrieve any unselected candidate body.
    verifiedRecords.set(meta.id,{id:value.id,trackName:value.trackName,artistName:value.artistName,albumName:value.albumName,duration:value.duration,instrumental:false,rows:value.rows,syncIssue:null});
    evaluateCached();
   }
   confirmed=false;offsetMs=0;trialSync=false;timingOpen=false;diag('lyrics_flow',{result:'ready',synced:canSync(record)||autoTrial(record)});onReference(value.id);
   renderRecord();renderActions();
  }catch(e){diag('lyrics_flow',{result:'error',code:'LYRIC_REQUEST_FAILED'});if(pendingChoice===request)choiceFailed(request);}
 }
 async function choose(meta,{auto=false}={}){
  if(!permitted()||controller||pendingChoice||!last||!choiceMetadata.includes(meta))return;
  const current=new AbortController(),request={meta,auto,expectedDuration:last.duration,generation,previousState:selectionState,controller:current,ready:false,value:null};
  pendingChoice=request;controller=current;choices.replaceChildren();choosing=false;
  selectionState="loading";status.textContent="歌詞を読み込み中…";
  try{
   const value=await client.getById(meta.id,{signal:current.signal});
   if(!permitted()||pendingChoice!==request||controller!==current||current.signal.aborted||generation!==request.generation)return;
   if(!verifyFetchedMeta(meta,value))throw Error("LYRIC_METADATA_MISMATCH");
   request.value=value;request.ready=true;
  }catch(e){diag('lyrics_flow',{result:'error',code:'LYRIC_REQUEST_FAILED'});choiceFailed(request);}
  finally{if(controller===current)controller=null;}
  if(pendingChoice!==request||!permitted())return;
  if(!last){selectionState="waiting_clock";status.textContent="再生位置の確認を待っています。";return;}
  applyChoice();
 }
 function renderChoices(){
  choices.replaceChildren();settings.hidden=false;setSettingsOpen(settingsOpen);
  if(!last){deferredReview=true;return;}
  deferredReview=false;
  status.textContent=decisionResult?.state==="needs_review"?"音源との一致を確認できない候補があります。歌詞の設定から選択できます。":"歌詞の設定から候補を選択できます。";
  const versionLabels={studio:"通常版",unmarked:"版未確認",live:"ライブ",remix:"リミックス",acoustic:"アコースティック",karaoke:"カラオケ",cover:"カバー",edit:"編集版",rerecording:"再録",alternate:"別バージョン",remaster:"リマスター"};
  const reviewLabels={INVALID_FETCHED_SYNC:"取得後に有効な同期行を確認できませんでした",COMPETING_CANDIDATES:"同期候補が複数あり、同一性未確認",SEARCH_INCOMPLETE:"検索結果に上限または不確実な情報あり",DECLARED_VERSION_CONFLICT:"参考動画の版との相違の可能性",DURATION_UNCERTAIN:"再生時間に差があります",PLAIN_ONLY:"同期なし",RECORDING_UNCONFIRMED:"音源の一致を確認できていません"};
  const selected=m=>m.id===record?.id||m.duplicateIds?.includes(record?.id);
  const appendChoice=(m,parent)=>{
   const delta=Math.round((m.duration-last.duration)*10)/10,seconds=Math.round(m.duration);
   const label=(selected(m)?"✓ ":"")+(m.albumName||m.trackName);
   const b=button(label,()=>{if(selected(m)){choosing=false;renderRecord();renderActions();}else void choose(m);},parent);b.className+=" prc-lyric-choice";
   const sub=doc.createElement("small");sub.textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+" · "+(delta>0?"+":"")+delta.toFixed(1)+"秒 · "+(m.reviewReason==="INVALID_FETCHED_SYNC"?"同期無効":m.hasSyncedLyrics?"同期あり":"同期なし")+" · "+(versionLabels[m.versionHint]||"版未確認");
   b.append(sub);
   if(m.duplicateIds?.length>1){const same=doc.createElement("small");same.textContent="確認済み同一同期データ "+m.duplicateIds.length+"件";b.append(same);}
   if(selected(m)){const state=doc.createElement("small");state.textContent=autoDuration!==null?"自動選定中（仮同期）":"選択中";b.append(state);}
   if(m.reviewReason){const reason=doc.createElement("small");reason.textContent=reviewLabels[m.reviewReason]||"要確認";b.append(reason);}
   b.setAttribute("aria-pressed",String(selected(m)));
  };
  for(const type of ["compatible","needs_review"]){
   const ranked=choiceMetadata.filter(m=>m.classification===type);
   if(!ranked.length)continue;
   const group=doc.createElement("div"),label=doc.createElement("strong");group.className="prc-lyrics-choice-group";label.textContent=type==="compatible"?"適合候補（同期精度未確認）":"要確認の候補";group.append(label);choices.append(group);
   const shown=new Set();
   for(const m of ranked){
    if(shown.has(m.id))continue;
    const related=ranked.filter(c=>m.similarIds?.includes(c.id));
    if(related.length>1){
     const details=doc.createElement("details"),summary=doc.createElement("summary");summary.textContent=(m.albumName||m.trackName)+" · 類似候補 "+related.length+"件（同一性未確認）";summary.style.minHeight="44px";details.open=related.some(selected);details.append(summary);group.append(details);
     for(const c of related){shown.add(c.id);appendChoice(c,details);}
    }else{shown.add(m.id);appendChoice(m,group);}
   }
  }
  button("設定に戻る",()=>{choosing=false;if(record)renderRecord();else status.textContent="歌詞を選択できます。";renderActions();});
 }
 async function search(){
  if(started||!permitted()||!last)return;
  started=true;selectionState="loading";const requestGeneration=++generation;
  if(!name(trackName)||!name(artistName)){status.textContent="曲名・アーティスト名を確認できません。";return;}
  const initialDuration=last.duration;const current=new AbortController();controller=current;status.textContent="歌詞を読み込み中…";
  try{
   client??=createLyricsClient({rightsApproved:permitted});
   // Metadata uses only the authenticated, registered-video adapter. It is
   // absent in legacy/prod and remains a safe manual-selection case.
   let detail=null;
   try{detail=await getVideoMetadata?.();}catch{detail={id:videoId,metadataFailed:true};}
   if(!permitted()||controller!==current||current.signal.aborted||generation!==requestGeneration)return;
   const items=await client.search({trackName,artistName,signal:current.signal});
   if(!permitted()||controller!==current||current.signal.aborted||generation!==requestGeneration)return;
   pendingCandidates={detail,items,requestGeneration};
  }catch(e){diag('lyrics_flow',{result:'error',code:'LYRIC_REQUEST_FAILED'});if(permitted()&&controller===current){selectionState="failed";status.textContent="歌詞を取得できませんでした。";}return;}
  finally{if(controller===current)controller=null;if(permitted()&&selectionState==="failed")renderActions();}
  applyPending();
 }
 function applyPending(){
  if(!pendingCandidates||!last||!permitted()||controller)return;
  const {detail,items,requestGeneration}=pendingCandidates;pendingCandidates=null;
  if(generation!==requestGeneration)return;
  cachedSearch={detail,items,requestGeneration};evaluateCached();
  selectionState=choiceMetadata.length?"needs_review":decisionResult.state;
  diag('lyrics_search',{count:items.length,matches:choiceMetadata.length,durationMatches:choiceMetadata.filter(m=>near(m,last.duration)).length});
  for(const [index,m] of choiceMetadata.entries())diag('lyrics_candidate',{index,duration:m.duration,delta:m.deltaSec,hasSynced:m.hasSyncedLyrics,hasPlain:m.hasPlainLyrics});
  if(!choiceMetadata.length){status.textContent="歌詞表示に未対応";renderActions();return;}
  const autoMeta=automatic&&decisionResult.state==="auto_provisional"?choiceMetadata.find(x=>x.id===decisionResult.selectedId):null;
  if(autoMeta&&near(autoMeta,last.duration))void choose(autoMeta,{auto:true});else{choosing=true;renderChoices();}
 }
 function evaluateCached(){
  if(!cachedSearch||!last||cachedSearch.requestGeneration!==generation)return;
  const {detail,items,requestGeneration}=cachedSearch;
  decisionResult=selectWithContext({context:{videoId,generation:requestGeneration,duration:last.duration,trackName,artistName},
   response:detail?{state:detail.metadataFailed?"failed":"ok",generation:requestGeneration,videoId:detail.id,video:detail}:null,verifiedChannels,reviewedVideoEvidence,reviewedAliases,releaseHints,items,verifiedRecords:[...verifiedRecords.values()],retainFarForManual:true});
  if(invalidFetchedSync.size){
   decisionResult={...decisionResult,candidates:decisionResult.candidates.map(c=>invalidFetchedSync.has(c.id)?{...c,autoEligible:false,classification:"needs_review",reviewReason:"INVALID_FETCHED_SYNC"}:c)};
   if(invalidFetchedSync.has(decisionResult.selectedId))decisionResult={...decisionResult,state:"needs_review",selectedId:null,confidence:"uncertain",reason:"INVALID_FETCHED_SYNC"};
  }
  choiceMetadata=decisionResult.candidates;
 }
 function update(snapshot){
  if(!active()){destroy();return;}
  if(!permitted()){if(started||controller||view||record)clear();heading.hidden=true;last=null;started=false;diag('lyrics_flow',{result:'denied'});status.textContent="歌詞表示は利用できません";return;}
  if(snapshot?.videoId!=null&&snapshot.videoId!==videoId){clear();started=true;last=null;status.textContent="参考動画が変わったため歌詞を停止しました。";return;}
  const previousDuration=last?.duration;
  last=snapshot&&snapshot.allowed!==false&&Number.isFinite(snapshot.duration)&&snapshot.duration>0&&snapshot.duration<=3600&&Number.isFinite(snapshot.time)&&snapshot.time>=0&&snapshot.time<=snapshot.duration?snapshot:null;
  if(!last){view?.setPosition(null);refreshAvailability();return;}
  if(record&&autoDuration!==null&&autoDuration!==last.duration){
   view?.cancelSelection();view?.destroy();view=null;record=null;confirmed=false;timingOpen=false;timing.hidden=true;autoDuration=null;heading.hidden=false;onReference(null);display.replaceChildren();
   selectionState="needs_review";status.textContent="参考動画の時刻が変化したため自動同期を停止しました。";
  }
  if(previousDuration!==last.duration&&cachedSearch)evaluateCached();
  if(pendingChoice&&pendingChoice.expectedDuration!==last.duration)invalidateChoice(pendingChoice);
  if(pendingChoice?.ready&&!controller)applyChoice();
  if(previousDuration!==last.duration&&cachedSearch&&!pendingChoice&&!controller){
   if(choosing)renderChoices();else renderActions();
  }
  if(record&&(!view||renderedDuration!==last.duration)){if(!canSync(record))confirmed=false;renderRecord();if(!choosing&&!controller&&!pendingChoice)renderActions();}else if(view)view.setPosition(last.time);
  if(!started)void search();else applyPending();
  if(deferredReview&&!controller&&!pendingChoice)renderChoices();
  refreshAvailability();
 }
 function destroy(){if(disposed)return;disposed=true;settingsEvents.abort();clear();settingsBody.remove();section.remove();}
 update(null);
 return Object.freeze({update,destroy,canSelectSection,beginSelection(){if(!canSelectSection())return false;setSettingsOpen(false);timingOpen=false;timing.hidden=true;return view?.beginSelection()===true;},cancelSelection(){view?.cancelSelection();},getDecision(){return {selectionState,selectedId:record?.id??null,decision:decisionResult?structuredClone(decisionResult):null,
  syncState:!record?.rows?.length?"none":hasUsableRows(record)&&(canSync(record)||trialSync||autoTrial(record))?"provisional":"unverified",
  canOperateLyrics:!!(record&&permitted()&&hasUsableRows(record)&&(canSync(record)||trialSync||autoTrial(record))&&canSeekPhrase()),canSelectSection:canSelectSection()};},clearSelection(){view?.clearSelection();},setPreferredId(id){
  preferredId=Number.isSafeInteger(id)&&id>0?id:null;
  if(permitted()&&choosing&&!controller&&!pendingChoice&&choiceMetadata.length)renderChoices();
 }});
}

