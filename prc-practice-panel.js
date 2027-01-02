import {icon} from "./prc-ui-icons.js";
// Candidate panel mounted only after the existing video-registration gate.
// The separately mounted storage candidate owns persistence.
const time=s=>Number.isFinite(s)&&s>=0;
const fmt=s=>time(s)?Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0"):"--:--";
const precise=s=>{if(!time(s))return "--:--";const ms=Math.round(s*1000),fraction=ms%1000;return fmt(ms/1000)+(fraction?"."+String(fraction).padStart(3,"0").replace(/0+$/,""):"");};
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
function create(doc,tag,txt,className){const e=doc.createElement(tag);if(txt!==undefined)e.textContent=txt;if(className)e.className=className;return e;}
function button(doc,label){const e=create(doc,"button",label,"prc-session-button");e.type="button";return e;}

export function mountPracticePanel({host,session,allowed,controlAllowed,onPosition=()=>{},onRangeEdit=()=>{},canSelectLyrics=()=>false,onSelectLyrics=()=>false,onCancelLyrics=()=>{},isSeekRecovering=()=>false,now=()=>performance.now(),leadOptions=[0,1,2],uiActions={}}={}){
 if(!host?.ownerDocument||!session||typeof allowed!=="function"||typeof controlAllowed!=="function"||!Array.isArray(leadOptions)||!leadOptions.includes(0)||leadOptions.some(n=>!time(n)))throw Error("INVALID_PANEL");
 const doc=host.ownerDocument,ctrl=new AbortController();
 const panel=create(doc,"section",undefined,"prc-session-panel");panel.dataset.prcSessionPanel="";panel.setAttribute("aria-label","繰り返し練習");
 const heading=create(doc,"h3","繰り返し練習"),timeText=create(doc,"p",undefined,"prc-session-clock"),elapsed=create(doc,"span","--:--"),total=create(doc,"span","--:--");timeText.append(elapsed,total);
 const repeat=button(doc,"繰り返し開始"),clear=button(doc,"範囲をリセット"),change=button(doc,"範囲を変更");
 repeat.dataset.prcRepeat="";repeat.setAttribute("aria-pressed","false");
 clear.className+=" prc-session-clear";
 const rangeStatus=create(doc,"p","","prc-session-range-status");
 const methods=button(doc,"練習範囲を選ぶ");methods.setAttribute("aria-expanded","false");
 const methodsBox=create(doc,"div",undefined,"prc-uiux-methods");
 const recent=button(doc,"今のところをもう一度（直前10秒）"),fromLyrics=button(doc,"歌詞から選ぶ"),fromTime=button(doc,"範囲を指定する");
 const methodHint=create(doc,"p","同期条件を満たした歌詞のみ選択できます。","prc-session-hint");methodsBox.append(recent,fromLyrics,methodHint,fromTime);
 const options=create(doc,"div",undefined,"prc-session-options"),rateGroup=create(doc,"div",undefined,"prc-uiux-rates"),leadLabel=create(doc,"label","助走"),lead=create(doc,"select");
 rateGroup.setAttribute("role","group");rateGroup.setAttribute("aria-label","再生速度");lead.setAttribute("aria-label","助走");
 const practiceRates=[.5,.75,1],rateButtons=practiceRates.map(value=>{
  const btn=button(doc,value.toFixed(value===.75?2:1)+"×");btn.dataset.rate=String(value);btn.setAttribute("aria-pressed","false");rateGroup.append(btn);return {btn,value};
 });
 leadLabel.append(lead);leadLabel.hidden=true;options.append(rateGroup,leadLabel);
 for(const n of [...new Set(leadOptions)]){const o=create(doc,"option",n===0?"なし":n+"秒");o.value=String(n);lead.append(o);}
 lead.value="0";
 const status=create(doc,"p","動画の再生位置を確認しています。","prc-simple-status");status.setAttribute("role","status");
 const seek=create(doc,"input");seek.type="range";seek.min="0";seek.step="0.1";seek.setAttribute("aria-label","再生位置");seek.className="prc-v15-seek";
 const seekWrap=create(doc,"div",undefined,"prc-v15-seek-wrap"),markers=create(doc,"div",undefined,"prc-v15-markers");markers.setAttribute("aria-hidden","true");const band=create(doc,"span",undefined,"prc-v15-band"),markA=create(doc,"span",undefined,"prc-v15-marker"),markB=create(doc,"span",undefined,"prc-v15-marker");markers.append(band,markA,markB);seekWrap.append(seek,markers);
 const back=button(doc,"5秒戻す"),forward=button(doc,"5秒進む");const transport=create(doc,"div",undefined,"prc-v15-transport");const play=button(doc,"再生");play.className+=" prc-v15-play";for(const [btn,key,label] of [[back,"back","5秒戻す"],[forward,"forward","5秒進む"]]){
  btn.setAttribute("aria-label",label);const graphic=create(doc,"span",undefined,"prc-skip-icon");graphic.append(icon(doc,key),create(doc,"span","5"));btn.replaceChildren(graphic);
 }
 play.setAttribute("aria-label","再生");play.replaceChildren(icon(doc,"play"));transport.append(back,play,forward);
 // Separate draft-only dual-thumb range. No player commands until repeat starts.
 const editor=create(doc,"section",undefined,"prc-uiux-range-editor"),editorHeading=create(doc,"h4","練習範囲を設定"),zoom=button(doc,"曲全体を表示"),bounds=create(doc,"div",undefined,"prc-uiux-range-bounds"),rangeTrack=create(doc,"div",undefined,"prc-uiux-range-track");
 const startSlider=create(doc,"input"),endSlider=create(doc,"input"),draftTimes=create(doc,"p","","prc-uiux-draft-times"),draftHint=create(doc,"p","","prc-session-hint");
 startSlider.type=endSlider.type="range";startSlider.step=endSlider.step="any";
 startSlider.setAttribute("aria-label","練習範囲の開始位置");endSlider.setAttribute("aria-label","練習範囲の終了位置");
 rangeTrack.append(startSlider,endSlider);const adjustmentButtons=[];
 for(const [boundary,label] of [["start","開始位置"],["end","終了位置"]]){
  const row=create(doc,"div",undefined,"prc-v15-adjust-row");row.append(create(doc,"span",label));
  for(const delta of [-1,1]){const btn=button(doc,delta<0?"−1秒":"+1秒");btn.setAttribute("aria-label",label+" "+btn.textContent);btn.addEventListener("click",()=>adjustDraft(boundary,delta),{signal:ctrl.signal});adjustmentButtons.push({btn,boundary,delta});row.append(btn);}bounds.append(row);
 }
 const editorActions=create(doc,"div",undefined,"prc-uiux-editor-actions"),cancel=button(doc,"キャンセル"),commit=button(doc,"範囲を確定");editorActions.append(cancel,commit);
 editor.append(editorHeading,zoom,rangeTrack,draftTimes,bounds,draftHint,editorActions);
 const lyricsHost=create(doc,"div",undefined,"prc-session-lyrics"),controls=create(doc,"div",undefined,"prc-v15-controls"),lyricsSettingsHost=create(doc,"div",undefined,"prc-lyrics-settings-slot"),toolbar=create(doc,"div",undefined,"prc-v15-toolbar"),repeatHeader=create(doc,"div",undefined,"prc-v15-repeat-heading"),repeatBox=create(doc,"div",undefined,"prc-v15-repeat-box"),rangeActions=create(doc,"div",undefined,"prc-uiux-range-actions");
 toolbar.append(transport,options);repeatHeader.append(heading,methods);repeatBox.append(rangeStatus,repeat);rangeActions.append(change,clear);controls.append(seekWrap,timeText,toolbar,repeatHeader,repeatBox,rangeActions,methodsBox,editor,status);panel.append(lyricsHost,lyricsSettingsHost,controls);host.append(panel);
 panel.className+=" prc-uiux02";
 let disposed=false,last=null,start=null,end=null,pending=null,manualStatus="",selectionKey="",requestedRate=null,rateSentAt=null,displayPlaying=null,methodsOpen=false,draft=null,fullRange=false,windowBounds=null,scrubbing=false,lyricsSelecting=false;
 const listeners=new Set();
 const active=()=>{try{return !disposed&&allowed()===true;}catch{return false;}};
 const canControl=()=>{try{return active()&&controlAllowed()===true;}catch{return false;}};
 const getLead=()=>Number(lead.value);
 function stop(){
  pending=null;try{session.toggle(false);}catch{}
 }
 function validRange(){return last&&time(start)&&time(end)&&start<end&&end<=last.duration;}
 function update(){
  if(!active()){destroy();return;}
  const snapshot=last,recovering=isSeekRecovering()===true;
  const usable=!!snapshot&&time(snapshot.time)&&time(snapshot.duration)&&snapshot.duration>0;
  const enabled=session.getState().enabled||pending!==null;
  put(elapsed,usable?fmt(snapshot.time):"--:--");put(total,usable?fmt(snapshot.duration):"--:--");
  const haveRange=start!==null,valid=validRange();
  const stateText=draft||lyricsSelecting?"範囲設定中":pending!==null?"開始位置を確認中":enabled?(snapshot?.state===1?"繰り返し中":"繰り返し・一時停止中"):valid?"設定済みの範囲":haveRange?"終了位置を設定してください。":"未設定";
  const label=haveRange?precise(start)+"〜"+precise(end):"";
  if(rangeStatus.dataset.label!==stateText||rangeStatus.dataset.range!==label){rangeStatus.dataset.label=stateText;rangeStatus.dataset.range=label;rangeStatus.replaceChildren(create(doc,"small",stateText),create(doc,"strong",label));}
  repeatBox.dataset.enabled=String(enabled);repeatBox.hidden=!haveRange&&!draft&&!lyricsSelecting;
  repeat.hidden=!valid;rangeActions.hidden=!haveRange||!!draft||lyricsSelecting;
  methods.hidden=haveRange||!!draft||lyricsSelecting;
  methods.setAttribute("aria-expanded",String(methodsOpen));
  put(methods,methodsOpen?"閉じる":"練習範囲を選ぶ");put(change,methodsOpen?"閉じる":"範囲を変更");change.setAttribute("aria-expanded",String(methodsOpen));
  methodsBox.hidden=!methodsOpen||!!draft||lyricsSelecting;
  recent.disabled=recovering||!usable||!canControl()||snapshot.time<=0||![1,2].includes(snapshot.state);
  fromLyrics.disabled=recovering||!usable||!canSelectLyrics();methodHint.hidden=!fromLyrics.disabled;
  fromTime.disabled=recovering||!usable;
  change.disabled=recovering||!usable;clear.disabled=recovering||!haveRange;lead.disabled=recovering||!usable;
  const commandReady=usable&&canControl()&&[1,2,5].includes(snapshot.state);
  repeat.disabled=recovering||!!draft||lyricsSelecting||!enabled&&(!commandReady||!validRange());
  seek.disabled=back.disabled=forward.disabled=!commandReady;
  play.disabled=typeof uiActions.togglePlayback!=="function"||(typeof uiActions.playbackReady==="function"?!uiActions.playbackReady():!commandReady||![1,2].includes(snapshot?.state));
   const playing=snapshot?.state===1;if(displayPlaying!==playing){displayPlaying=playing;play.setAttribute("aria-label",playing?"一時停止":"再生");play.replaceChildren(icon(doc,playing?"pause":"play"));play.dataset.playing=String(playing);}
  renderDraft(usable,recovering);
  seek.max=usable?String(snapshot.duration):"0";if(!scrubbing)seek.value=usable?String(snapshot.time):"0";seek.style.setProperty("--prc-progress",usable?(100*snapshot.time/snapshot.duration)+"%":"0%");
  const pct=v=>Math.max(0,Math.min(100,v/snapshot.duration*100))+"%";
  markA.hidden=!usable||start===null;markB.hidden=!usable||end===null;band.hidden=!usable||!validRange();
  if(!markA.hidden)markA.style.left=pct(start);if(!markB.hidden)markB.style.left=pct(end);if(!band.hidden){band.style.left=pct(start);band.style.width=pct(end-start);}
  put(repeat,enabled?"繰り返し解除":"繰り返し開始");if(repeat.getAttribute("aria-pressed")!==String(enabled))repeat.setAttribute("aria-pressed",String(enabled));
  let supported=[];try{if(usable)supported=session.rates();}catch{}
  const observedRate=usable&&Number.isFinite(snapshot.rate)?snapshot.rate:null;
  if(requestedRate!==null&&observedRate===requestedRate){requestedRate=null;rateSentAt=null;}
  if(requestedRate!==null&&commandReady&&rateSentAt===null){
   if(!supported.includes(requestedRate)){requestedRate=null;manualStatus="この動画では指定速度を利用できません。";}
   else try{rateSentAt=now();session.setRate(requestedRate);}catch{requestedRate=null;rateSentAt=null;manualStatus="再生速度を変更できませんでした。";}
  }
  if(rateSentAt!==null&&now()-rateSentAt>3000){requestedRate=null;rateSentAt=null;manualStatus="再生速度を変更できませんでした。";}
  for(const {btn,value} of rateButtons){btn.disabled=recovering||!commandReady||!supported.includes(value)||requestedRate!==null;btn.setAttribute("aria-pressed",String(observedRate===value));btn.dataset.pending=String(requestedRate===value);}
  put(status,recovering?"位置変更中・再生時計の復帰待ち":manualStatus||(!usable?"動画の再生位置を確認しています。":requestedRate!==null?"再生速度の適用待ち":""));
  status.hidden=!status.textContent;
  const keyState=JSON.stringify([usable,validRange(),start,end,usable?snapshot.duration:null,usable?snapshot.rate:null,getLead(),commandReady]);
  if(keyState!==selectionKey){selectionKey=keyState;for(const listener of listeners)listener();}
 }
 function fullDuration(){return last?.duration??0;}
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 function openDraft(interval=null){
  if(!active()||isSeekRecovering()||!time(fullDuration())||fullDuration()<=0)return false;
  onCancelLyrics();lyricsSelecting=false;methodsOpen=false;
  const d=fullDuration(),t=clamp(last.time,0,d);
  const initialStart=interval?.start??(validRange()?start:Math.max(0,t-10));
  const initialEnd=interval?interval.end:validRange()?end:Math.min(d,Math.max(t,initialStart+Math.min(10,d)));
  draft={start:initialStart,end:initialEnd};fullRange=false;zoomToDraft();update();return true;
 }
 function zoomToDraft(){
  if(!draft)return;
  const d=fullDuration(),center=clamp(last?.time??draft.start,0,d);
  windowBounds={min:Math.max(0,Math.min(center-15,draft.start)),max:Math.min(d,Math.max(center+15,draft.end??draft.start+15))};
  if(windowBounds.max<=windowBounds.min)windowBounds={min:0,max:d};
 }
 function validDraft(){return !!draft&&!!last&&time(draft.start)&&time(draft.end)&&draft.start<draft.end&&draft.end<=fullDuration();}
 function changeDraft(boundary,value){
  if(!active()||!draft||isSeekRecovering()||!last||!Number.isFinite(value))return;
  const d=fullDuration(),gap=Math.min(.1,d);
  if(boundary==="start")draft.start=clamp(Math.round(value*1000)/1000,0,Math.max(0,(draft.end??d)-gap));
  else if(draft.start<d)draft.end=clamp(Math.round(value*1000)/1000,Math.min(d,draft.start+gap),d);
  if(!fullRange&&(draft.start<windowBounds.min||(draft.end??draft.start)>windowBounds.max))zoomToDraft();
  update();
 }
 function adjustDraft(boundary,delta){
  if(!draft||![-1,1].includes(delta))return;
  const value=boundary==="start"?draft.start:draft.end??draft.start;
  changeDraft(boundary,value+delta);
 }
 function renderDraft(usable,recovering){
  editor.hidden=!draft;if(!draft)return;
  const valid=validDraft(),d=fullDuration(),{min,max}=fullRange?{min:0,max:d}:windowBounds;
  const disabled=!usable||recovering||d<=0;
  put(zoom,fullRange?"現在位置付近を表示":"曲全体を表示");zoom.disabled=disabled;
  for(const slider of [startSlider,endSlider]){slider.min=String(min);slider.max=String(max);slider.disabled=disabled;}
  const displayedEnd=draft.end??draft.start;
  if(Number(startSlider.value)!==draft.start)startSlider.value=String(draft.start);
  if(Number(endSlider.value)!==displayedEnd)endSlider.value=String(displayedEnd);
  startSlider.setAttribute("aria-valuetext",precise(draft.start));endSlider.setAttribute("aria-valuetext",draft.end===null?"未設定":precise(draft.end));
  const pct=v=>max>min?clamp((v-min)/(max-min)*100,0,100)+"%":"0%";
  rangeTrack.style.setProperty("--range-start",pct(draft.start));rangeTrack.style.setProperty("--range-end",pct(displayedEnd));
  put(draftTimes,precise(draft.start)+" 〜 "+precise(draft.end)+(valid?"（"+precise(draft.end-draft.start)+"）":""));
  put(draftHint,draft.end===null?"終了位置を手動で指定してください。":"");draftHint.hidden=draft.end!==null;
  for(const {btn,boundary,delta} of adjustmentButtons){const value=boundary==="start"?draft.start:draft.end??draft.start;btn.disabled=disabled||(boundary==="start"?delta<0?value<=0:value+Math.min(.1,d)>=(draft.end??d):delta<0?draft.end===null||value<=draft.start+Math.min(.1,d):value>=d);}
  commit.disabled=disabled||!valid;
 }
 function editRange(){
  if(!active()||isSeekRecovering())return;
  methodsOpen=!methodsOpen;update();
 }
 methods.addEventListener("click",editRange,{signal:ctrl.signal});change.addEventListener("click",editRange,{signal:ctrl.signal});
 recent.addEventListener("click",()=>{if(recent.disabled||!last)return;const interval={start:Math.max(0,last.time-10),end:last.time};if(setSection(interval)){methodsOpen=false;begin();}},{signal:ctrl.signal});
 fromLyrics.addEventListener("click",()=>{if(fromLyrics.disabled||!active())return;if(onSelectLyrics()){lyricsSelecting=true;methodsOpen=false;draft=null;update();}},{signal:ctrl.signal});
 fromTime.addEventListener("click",()=>{if(!fromTime.disabled)openDraft();},{signal:ctrl.signal});
 zoom.addEventListener("click",()=>{if(!draft||zoom.disabled)return;fullRange=!fullRange;if(!fullRange)zoomToDraft();update();},{signal:ctrl.signal});
 startSlider.addEventListener("input",()=>changeDraft("start",Number(startSlider.value)),{signal:ctrl.signal});
 endSlider.addEventListener("input",()=>changeDraft("end",Number(endSlider.value)),{signal:ctrl.signal});
 cancel.addEventListener("click",()=>{if(!active())return;draft=null;update();},{signal:ctrl.signal});
 commit.addEventListener("click",()=>{if(commit.disabled||!validDraft())return;const next={...draft};if(setSection(next)){draft=null;update();}},{signal:ctrl.signal});
 function acceptLyricSection(interval){
  if(!active()||isSeekRecovering()||!lyricsSelecting)return false;
  if(interval.end===null)return openDraft(interval);
  return setSection(interval,{fromLyrics:true});
 }
 function cancelLyricsSelection(){if(!lyricsSelecting)return;lyricsSelecting=false;update();}
 function setSection(interval,{fromLyrics=false}={}){
  if(!active()||isSeekRecovering()||!last||!interval||!time(interval.start)||interval.start>=last.duration||interval.end!==null&&(!time(interval.end)||interval.end<=interval.start||interval.end>last.duration))return false;
  stop();draft=null;lyricsSelecting=false;methodsOpen=false;start=interval.start;end=interval.end;if(!fromLyrics)onRangeEdit();manualStatus=end===null?"終了位置を設定してください。":"";
  update();return true;
 }
 function begin(){
  if(isSeekRecovering()||draft||lyricsSelecting)return;
  if(session.getState().enabled||pending!==null){stop();manualStatus="";update();return;}
  if(!canControl()||!validRange()||![1,2,5].includes(last.state))return;
  try{
   const configured=session.configure({start,end,lead:getLead()});
   manualStatus="";
   if(last.time>=configured.loopStart&&last.time<=Math.min(configured.loopStart+.1,end-0.001)){
    session.toggle(true);
   }else{
    // Explicit user command. Do not arm until a fresh observation confirms
    // return to the chosen start. No auto-play on a paused video.
    session.seek(configured.loopStart);pending={at:now(),target:configured.loopStart,end};
   }
  }catch{stop();manualStatus="反復を開始できませんでした。";}
  update();
 }
 function feed(result){
  if(!active()){destroy();return;}
  last=result?.snapshot??null;
  if(!last){stop();manualStatus="";onPosition(null);update();return;}
  if(!canControl()&&(session.getState().enabled||pending!==null)&&result.action?.type!=="suspended")stop();
  if(result.action?.type==="disabled"&&result.action.reason!=="manual"){
   pending=null;manualStatus="安全制御により繰り返しを解除しました。";
  }
  if(pending!==null){
   if(now()<pending.at||now()-pending.at>2000){stop();manualStatus="開始位置を確認できませんでした。";}
   else if([1,2].includes(last.state)&&last.time>=pending.target&&last.time<=Math.min(pending.target+.35,pending.end-0.001)){
    pending=null;try{session.toggle(true);}catch{stop();manualStatus="反復を開始できませんでした。";}
   }
  }
  onPosition(last.time);update();
 }
 function canSeek(){return !!last&&canControl()&&!seek.disabled;}
 function moveTo(target){if(!canSeek()||!Number.isFinite(target))return false;let success=false;try{const action=session.seek(Math.max(0,Math.min(last.duration,target)));manualStatus=action?.type==="disabled"?"繰り返しを解除しました。":"";success=true;}catch{manualStatus="再生位置を変更できませんでした。";}update();return success;}
 play.addEventListener("click",()=>{if(!play.disabled&&(typeof uiActions.playbackReady==="function"?uiActions.playbackReady():canControl())){try{uiActions.togglePlayback();manualStatus="";}catch{manualStatus="再生操作を実行できませんでした。";}update();}},{signal:ctrl.signal});
 seek.addEventListener("input",()=>{scrubbing=true;},{signal:ctrl.signal});
 seek.addEventListener("pointercancel",()=>{scrubbing=false;update();},{signal:ctrl.signal});
 seek.addEventListener("change",()=>{scrubbing=false;if(!moveTo(Number(seek.value)))update();},{signal:ctrl.signal});
 back.addEventListener("click",()=>moveTo(last?.time-5),{signal:ctrl.signal});forward.addEventListener("click",()=>moveTo(last?.time+5),{signal:ctrl.signal});
 repeat.addEventListener("click",begin,{signal:ctrl.signal});
 clear.addEventListener("click",()=>{if(!active()||isSeekRecovering())return;stop();draft=null;lyricsSelecting=false;methodsOpen=false;start=end=null;onRangeEdit();manualStatus="";update();},{signal:ctrl.signal});
 lead.addEventListener("change",()=>{if(!active()||isSeekRecovering())return;stop();manualStatus="";update();},{signal:ctrl.signal});
 for(const {btn,value} of rateButtons)btn.addEventListener("click",()=>{if(!active()||btn.disabled||!canControl())return;requestedRate=value;rateSentAt=null;manualStatus="";update();},{signal:ctrl.signal});
 function getSaveableSection(){
  if(!active()||!validRange())return null;
  return Object.freeze({start,end,duration:last.duration});
 }
 function getObservedSettings(){
  if(!active()||!last||!Number.isFinite(last.rate))return null;
  return Object.freeze({rate:last.rate,leadSeconds:getLead()});
 }
 function applySavedSettings(settings){
  if(!active()||isSeekRecovering()||!settings||!leadOptions.includes(settings.leadSeconds))return false;
  stop();lead.value=String(settings.leadSeconds);manualStatus="";
  // Restore the lead independently. Rate is an explicit user action,
  // only if the actual current player supports it and controls are authorized.
  if(last?.rate===settings.rate){update();return true;}
  if(!last||!canControl()){manualStatus="助走を復元しました。再生速度は現在変更できません。";update();return false;}
  try{if(!session.rates().includes(settings.rate))throw Error("UNAVAILABLE_RATE");session.setRate(settings.rate);}
  catch{manualStatus="助走を復元しました。再生速度は現在変更できません。";update();return false;}
  manualStatus="助走を復元しました。再生速度を確認しています。";update();return true;
 }
 function destroy(){if(disposed)return;disposed=true;stop();listeners.clear();ctrl.abort();panel.remove();}
 update();
 return Object.freeze({feed,setSection,acceptLyricSection,cancelLyricsSelection,refresh:update,canSeek,seekPhrase:seconds=>canSeek()&&Number.isFinite(seconds)&&seconds>=0&&seconds<last.duration&&moveTo(seconds),lyricsHost,lyricsSettingsHost,destroy,getSaveableSection,getObservedSettings,applySavedSettings,subscribe(listener){if(typeof listener!=="function"||disposed)throw Error("INVALID_LISTENER");listeners.add(listener);return()=>listeners.delete(listener);},getSelection:()=>Object.freeze({start,end,lead:getLead()})});
}

