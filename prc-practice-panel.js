import {icon} from "./prc-ui-icons.js";
// Candidate panel mounted only after the existing video-registration gate.
// The separately mounted storage candidate owns persistence.
const time=s=>Number.isFinite(s)&&s>=0;
const fmt=s=>time(s)?Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0"):"--:--";
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
function create(doc,tag,txt,className){const e=doc.createElement(tag);if(txt!==undefined)e.textContent=txt;if(className)e.className=className;return e;}
function button(doc,label){const e=create(doc,"button",label,"prc-session-button");e.type="button";return e;}

export function mountPracticePanel({host,session,allowed,controlAllowed,onPosition=()=>{},onRangeEdit=()=>{},isSeekRecovering=()=>false,now=()=>performance.now(),leadOptions=[0,1,2],uiActions={}}={}){
 if(!host?.ownerDocument||!session||typeof allowed!=="function"||typeof controlAllowed!=="function"||!Array.isArray(leadOptions)||!leadOptions.includes(0)||leadOptions.some(n=>!time(n)))throw Error("INVALID_PANEL");
 const doc=host.ownerDocument,ctrl=new AbortController();
 const panel=create(doc,"section",undefined,"prc-session-panel");panel.dataset.prcSessionPanel="";panel.setAttribute("aria-label","繰り返し練習");
 const heading=create(doc,"h3","繰り返し練習"),timeText=create(doc,"p",undefined,"prc-session-clock"),elapsed=create(doc,"span","--:--"),total=create(doc,"span","--:--");timeText.append(elapsed,total);
 const range=create(doc,"div",undefined,"prc-session-range");
 const a=button(doc,"開始位置を設定"),b=button(doc,"終了位置を設定"),repeat=button(doc,"繰り返し開始");
 const aLabel=create(doc,"span","開始位置を設定"),aTime=create(doc,"span","","prc-boundary-time"),bLabel=create(doc,"span","終了位置を設定"),bTime=create(doc,"span","","prc-boundary-time");a.replaceChildren(aLabel,aTime);b.replaceChildren(bLabel,bTime);
 a.dataset.prcBoundary="start";b.dataset.prcBoundary="end";repeat.dataset.prcRepeat="";
 a.setAttribute("aria-label","現在位置を開始位置に設定");b.setAttribute("aria-label","現在位置を終了位置に設定");
 const hint=create(doc,"p","","prc-session-hint");
 const rangeStatus=create(doc,"p","","prc-session-range-status");
 const clear=button(doc,"範囲をリセット");clear.className+=" prc-session-clear";
 repeat.setAttribute("aria-pressed","false");
 range.append(a,b);
 const options=create(doc,"div",undefined,"prc-session-options"),rateLabel=create(doc,"label","再生速度"),rate=create(doc,"select"),leadLabel=create(doc,"label","助走"),lead=create(doc,"select");
 rate.setAttribute("aria-label","再生速度");lead.setAttribute("aria-label","助走");
 rateLabel.append(rate);leadLabel.append(lead);options.append(rateLabel,leadLabel);
 for(const n of [...new Set(leadOptions)]){const o=create(doc,"option",n===0?"なし":n+"秒");o.value=String(n);lead.append(o);}
 lead.value="0";
 const status=create(doc,"p","動画の再生位置を確認しています。","prc-simple-status");status.setAttribute("role","status");
 const seek=create(doc,"input");seek.type="range";seek.min="0";seek.step="0.1";seek.setAttribute("aria-label","再生位置");seek.className="prc-v15-seek";
 const seekWrap=create(doc,"div",undefined,"prc-v15-seek-wrap"),markers=create(doc,"div",undefined,"prc-v15-markers");markers.setAttribute("aria-hidden","true");const band=create(doc,"span",undefined,"prc-v15-band"),markA=create(doc,"span",undefined,"prc-v15-marker"),markB=create(doc,"span",undefined,"prc-v15-marker");markers.append(band,markA,markB);seekWrap.append(seek,markers);
 const back=button(doc,"5秒戻す"),forward=button(doc,"5秒進む");const transport=create(doc,"div",undefined,"prc-v15-transport");const play=button(doc,"再生");play.className+=" prc-v15-play";for(const [btn,key,label] of [[back,"back","5秒戻す"],[forward,"forward","5秒進む"]]){
  btn.setAttribute("aria-label",label);const graphic=create(doc,"span",undefined,"prc-skip-icon");graphic.append(icon(doc,key),create(doc,"span","5"));btn.replaceChildren(graphic);
 }
 play.setAttribute("aria-label","再生");play.replaceChildren(icon(doc,"play"));transport.append(back,play,forward);
 const adjust=create(doc,"details",undefined,"prc-v15-adjust"),summary=create(doc,"summary","範囲を調整");adjust.append(summary);const adjustmentButtons=[];for(const [boundary,label] of [["start","開始位置"],["end","終了位置"]]){const row=create(doc,"div",undefined,"prc-v15-adjust-row");row.append(create(doc,"span",label));for(const delta of [-1,1]){const btn=button(doc,delta<0?"−1秒":"+1秒");btn.setAttribute("aria-label",label+" "+btn.textContent);btn.addEventListener("click",()=>{if(!btn.disabled)adjustRange(boundary,delta);},{signal:ctrl.signal});adjustmentButtons.push({btn,boundary,delta});row.append(btn);}adjust.append(row);}
 const lyricsHost=create(doc,"div",undefined,"prc-session-lyrics"),controls=create(doc,"div",undefined,"prc-v15-controls"),lyricsSettingsHost=create(doc,"div",undefined,"prc-lyrics-settings-slot"),toolbar=create(doc,"div",undefined,"prc-v15-toolbar"),repeatHeader=create(doc,"div",undefined,"prc-v15-repeat-heading"),repeatBox=create(doc,"div",undefined,"prc-v15-repeat-box");
 toolbar.append(options,transport);repeatHeader.append(heading,clear);repeatBox.append(rangeStatus,repeat);controls.append(seekWrap,timeText,toolbar,lyricsSettingsHost,repeatHeader,range,repeatBox,hint,adjust,status);panel.append(lyricsHost,controls);host.append(panel);
 let disposed=false,last=null,start=null,end=null,pending=null,ratesKey=null,manualStatus="",selectionKey="",requestedRate=null,rateSentAt=null,displayPlaying=null;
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
  put(aLabel,start===null?"開始位置を設定":"開始位置 "+fmt(start));put(aTime,start===null?"現在 "+fmt(snapshot?.time):"変更");
  put(bLabel,end===null?"終了位置を設定":"終了位置 "+fmt(end));put(bTime,end===null?"現在 "+fmt(snapshot?.time):"変更");a.dataset.configured=String(start!==null);b.dataset.configured=String(end!==null);
  b.hidden=start===null;clear.hidden=start===null;repeat.hidden=end===null;
  rangeStatus.hidden=end===null;repeatBox.hidden=end===null;
  if(validRange()){if(range.parentNode!==adjust)adjust.append(range);}else if(range.parentNode!==controls)controls.insertBefore(range,repeatBox);
  if(!validRange())adjust.open=false;
  const stateText=end===null?"":pending!==null?"開始位置を確認中":enabled?(snapshot?.state===1?"繰り返し中":"繰り返し・一時停止中"):"設定済みの範囲";
  if(rangeStatus.dataset.label!==stateText||rangeStatus.dataset.range!==fmt(start)+"〜"+fmt(end)){rangeStatus.dataset.label=stateText;rangeStatus.dataset.range=fmt(start)+"〜"+fmt(end);rangeStatus.replaceChildren(create(doc,"small",stateText),create(doc,"strong",rangeStatus.dataset.range));}
  repeatBox.dataset.enabled=String(enabled);
  put(hint,start!==null&&end===null&&usable&&snapshot.time<=start?"練習したい部分の終わりまで進めてください。":"");hint.hidden=!hint.textContent;
  a.disabled=recovering||!usable||snapshot.time>=snapshot.duration;b.disabled=recovering||!usable||start===null||snapshot.time<=start;lead.disabled=recovering||!usable;
  clear.disabled=recovering||start===null&&end===null;
  const commandReady=usable&&canControl()&&[1,2,5].includes(snapshot.state);
  repeat.disabled=recovering||!enabled&&(!commandReady||!validRange());
  seek.disabled=back.disabled=forward.disabled=!commandReady;
  play.disabled=typeof uiActions.togglePlayback!=="function"||(typeof uiActions.playbackReady==="function"?!uiActions.playbackReady():!commandReady||![1,2].includes(snapshot?.state));
   const playing=snapshot?.state===1;if(displayPlaying!==playing){displayPlaying=playing;play.setAttribute("aria-label",playing?"一時停止":"再生");play.replaceChildren(icon(doc,playing?"pause":"play"));play.dataset.playing=String(playing);}adjust.hidden=!validRange();
   for(const {btn,boundary,delta} of adjustmentButtons)btn.disabled=!commandReady||!validRange()||adjustedRange(boundary,delta)===null;
  seek.max=usable?String(snapshot.duration):"0";if(doc.activeElement!==seek)seek.value=usable?String(snapshot.time):"0";seek.style.setProperty("--prc-progress",usable?(100*snapshot.time/snapshot.duration)+"%":"0%");
  const pct=v=>Math.max(0,Math.min(100,v/snapshot.duration*100))+"%";
  markA.hidden=!usable||start===null;markB.hidden=!usable||end===null;band.hidden=!usable||!validRange();
  if(!markA.hidden)markA.style.left=pct(start);if(!markB.hidden)markB.style.left=pct(end);if(!band.hidden){band.style.left=pct(start);band.style.width=pct(end-start);}
  put(repeat,enabled?"繰り返し解除":"繰り返し開始");if(repeat.getAttribute("aria-pressed")!==String(enabled))repeat.setAttribute("aria-pressed",String(enabled));
  const practiceRates=[.5,.75,1];
  let supported=[];try{if(usable)supported=session.rates();}catch{}
  const observedRate=usable&&Number.isFinite(snapshot.rate)?snapshot.rate:null;
  const key=JSON.stringify(supported);
  if(key!==ratesKey){
   ratesKey=key;rate.replaceChildren(...practiceRates.map(r=>{const o=create(doc,"option",r.toFixed(r===.75?2:1)+"×");o.value=String(r);o.disabled=supported.length>0&&!supported.includes(r);return o;}));
  }
  if(requestedRate!==null&&observedRate===requestedRate){requestedRate=null;rateSentAt=null;}
  if(requestedRate!==null&&commandReady&&rateSentAt===null){
   if(!supported.includes(requestedRate)){requestedRate=null;manualStatus="この動画では指定速度を利用できません。";}
   else try{rateSentAt=now();session.setRate(requestedRate);}catch{requestedRate=null;rateSentAt=null;manualStatus="再生速度を変更できませんでした。";}
  }
  if(rateSentAt!==null&&now()-rateSentAt>3000){requestedRate=null;rateSentAt=null;manualStatus="再生速度を変更できませんでした。";}
  rate.value=String(requestedRate??(practiceRates.includes(observedRate)?observedRate:1));
  rate.disabled=recovering||!active();rate.dataset.pending=String(requestedRate!==null);
  put(status,recovering?"位置変更中・再生時計の復帰待ち":manualStatus||(!usable?"動画の再生位置を確認しています。":requestedRate!==null?"再生速度の適用待ち":""));
  status.hidden=!status.textContent;
  const keyState=JSON.stringify([usable,validRange(),start,end,usable?snapshot.duration:null,usable?snapshot.rate:null,getLead(),commandReady]);
  if(keyState!==selectionKey){selectionKey=keyState;for(const listener of listeners)listener();}
 }
 function adjustedRange(boundary,delta){
  if(!validRange()||![-1,1].includes(delta))return null;
  const value=boundary==="start"?start:end;
  const next=Math.max(0,Math.min(last.duration,value+delta));
  const a=boundary==="start"?next:start,b=boundary==="end"?next:end;
  return next!==value&&a<b?{start:a,end:b}:null;
 }
 function adjustRange(boundary,delta){
  if(!canControl())return;
  const next=adjustedRange(boundary,delta);
  if(next)setSection(next);
 }
 function setSection(interval,{fromLyrics=false}={}){
  if(!active()||isSeekRecovering()||!last||!interval||!time(interval.start)||interval.start>=last.duration||interval.end!==null&&(!time(interval.end)||interval.end<=interval.start||interval.end>last.duration))return false;
  stop();start=interval.start;end=interval.end;if(!fromLyrics)onRangeEdit();manualStatus=end===null?"終了位置を設定してください。":"";
  update();return true;
 }
 function begin(){
  if(isSeekRecovering())return;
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
   pending=null;manualStatus="繰り返しを解除しました。";
  }
  if(pending!==null){
   if(now()<pending.at||now()-pending.at>2000){stop();manualStatus="開始位置を確認できませんでした。";}
   else if([1,2].includes(last.state)&&last.time>=pending.target&&last.time<=Math.min(pending.target+.35,pending.end-0.001)){
    pending=null;try{session.toggle(true);}catch{stop();manualStatus="反復を開始できませんでした。";}
   }
  }
  onPosition(last.time);update();
 }
 a.addEventListener("click",()=>{if(!active()||!last||a.disabled)return;stop();start=last.time;if(end!==null&&end<=start)end=null;onRangeEdit();manualStatus="";update();},{signal:ctrl.signal});
 b.addEventListener("click",()=>{if(!active()||!last||b.disabled)return;if(start===null||last.time<=start){manualStatus="練習したい部分の終わりまで進めてください。";update();return;}stop();end=last.time;onRangeEdit();manualStatus="";update();},{signal:ctrl.signal});
 function canSeek(){return !!last&&canControl()&&!seek.disabled;}
 function moveTo(target){if(!canSeek()||!Number.isFinite(target))return false;let success=false;try{const action=session.seek(Math.max(0,Math.min(last.duration,target)));manualStatus=action?.type==="disabled"?"繰り返しを解除しました。":"";success=true;}catch{manualStatus="再生位置を変更できませんでした。";}update();return success;}
 play.addEventListener("click",()=>{if(!play.disabled&&(typeof uiActions.playbackReady==="function"?uiActions.playbackReady():canControl())){try{uiActions.togglePlayback();manualStatus="";}catch{manualStatus="再生操作を実行できませんでした。";}update();}},{signal:ctrl.signal});
 seek.addEventListener("change",()=>moveTo(Number(seek.value)),{signal:ctrl.signal});
 back.addEventListener("click",()=>moveTo(last?.time-5),{signal:ctrl.signal});forward.addEventListener("click",()=>moveTo(last?.time+5),{signal:ctrl.signal});
 repeat.addEventListener("click",begin,{signal:ctrl.signal});
 clear.addEventListener("click",()=>{if(!active()||isSeekRecovering())return;stop();start=end=null;onRangeEdit();manualStatus="";update();},{signal:ctrl.signal});
 lead.addEventListener("change",()=>{if(!active()||isSeekRecovering())return;stop();manualStatus="";update();},{signal:ctrl.signal});
 rate.addEventListener("change",()=>{if(!active()||rate.disabled||![.5,.75,1].includes(Number(rate.value)))return;requestedRate=Number(rate.value);rateSentAt=null;manualStatus="";update();},{signal:ctrl.signal});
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
 return Object.freeze({feed,setSection,canSeek,seekPhrase:seconds=>canSeek()&&Number.isFinite(seconds)&&seconds>=0&&seconds<last.duration&&moveTo(seconds),lyricsHost,lyricsSettingsHost,destroy,getSaveableSection,getObservedSettings,applySavedSettings,subscribe(listener){if(typeof listener!=="function"||disposed)throw Error("INVALID_LISTENER");listeners.add(listener);return()=>listeners.delete(listener);},getSelection:()=>Object.freeze({start,end,lead:getLead()})});
}

