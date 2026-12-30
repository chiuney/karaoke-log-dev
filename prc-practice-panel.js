// Candidate panel mounted only after the existing video-registration gate.
// The separately mounted storage candidate owns persistence.
const time=s=>Number.isFinite(s)&&s>=0;
const fmt=s=>time(s)?Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0"):"--:--";
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
function create(doc,tag,txt,className){const e=doc.createElement(tag);if(txt!==undefined)e.textContent=txt;if(className)e.className=className;return e;}
function button(doc,label){const e=create(doc,"button",label,"prc-session-button");e.type="button";return e;}

export function mountPracticePanel({host,session,allowed,controlAllowed,onPosition=()=>{},onRangeEdit=()=>{},now=()=>performance.now(),leadOptions=[0,1,2],uiActions={}}={}){
 if(!host?.ownerDocument||!session||typeof allowed!=="function"||typeof controlAllowed!=="function"||!Array.isArray(leadOptions)||!leadOptions.includes(0)||leadOptions.some(n=>!time(n)))throw Error("INVALID_PANEL");
 const doc=host.ownerDocument,ctrl=new AbortController();
 const panel=create(doc,"section",undefined,"prc-session-panel");panel.dataset.prcSessionPanel="";panel.setAttribute("aria-label","繰り返し練習");
 const heading=create(doc,"h3","繰り返し練習"),timeText=create(doc,"p","--:--","prc-session-clock");
 const range=create(doc,"div",undefined,"prc-session-range");
 const a=button(doc,"開始位置を設定"),b=button(doc,"終了位置を設定"),repeat=button(doc,"繰り返し開始");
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
 const back=button(doc,"5秒戻す"),forward=button(doc,"5秒進む");const transport=create(doc,"div",undefined,"prc-v15-transport");const play=button(doc,"再生");play.className+=" prc-v15-play";transport.append(back,play,forward);
 const adjust=create(doc,"details",undefined,"prc-v15-adjust"),summary=create(doc,"summary","範囲を調整");adjust.append(summary);const adjustmentButtons=[];for(const [boundary,label] of [["start","開始位置"],["end","終了位置"]]){const row=create(doc,"div",undefined,"prc-v15-adjust-row");row.append(create(doc,"span",label));for(const delta of [-1,1]){const btn=button(doc,delta<0?"−1秒":"+1秒");btn.setAttribute("aria-label",label+" "+btn.textContent);btn.addEventListener("click",()=>{if(!btn.disabled)adjustRange(boundary,delta);},{signal:ctrl.signal});adjustmentButtons.push({btn,boundary,delta});row.append(btn);}adjust.append(row);}
 const lyricsHost=create(doc,"div",undefined,"prc-session-lyrics");panel.append(lyricsHost,seekWrap,timeText,options,transport,heading,hint,range,rangeStatus,clear,repeat,adjust,status);host.append(panel);
 let disposed=false,last=null,start=null,end=null,pending=null,ratesKey=null,manualStatus="",selectionKey="";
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
  const snapshot=last;
  const usable=!!snapshot&&time(snapshot.time)&&time(snapshot.duration)&&snapshot.duration>0;
  const enabled=session.getState().enabled||pending!==null;
  put(timeText,usable?fmt(snapshot.time)+" / "+fmt(snapshot.duration):"--:--");
  put(a,start===null?"開始位置を設定　現在 "+fmt(snapshot?.time):"開始位置 "+fmt(start)+"　変更");put(b,end===null?"終了位置を設定　現在 "+fmt(snapshot?.time):"終了位置 "+fmt(end)+"　変更");
  b.hidden=start===null;clear.hidden=start===null;repeat.hidden=end===null;
  rangeStatus.hidden=end===null;
  put(rangeStatus,end===null?"":(pending!==null?"開始位置を確認中":enabled?(snapshot?.state===1?"繰り返し中":"繰り返し・一時停止中"):"設定済みの範囲")+"　"+fmt(start)+"〜"+fmt(end));
  put(hint,start!==null&&end===null&&usable&&snapshot.time<=start?"練習したい部分の終わりまで進めてください。":"");hint.hidden=!hint.textContent;
  a.disabled=!usable||snapshot.time>=snapshot.duration;b.disabled=!usable||start===null||snapshot.time<=start;lead.disabled=!usable;
  clear.disabled=start===null&&end===null;
  const commandReady=usable&&canControl()&&[1,2,5].includes(snapshot.state);
  repeat.disabled=!enabled&&(!commandReady||!validRange());
  seek.disabled=back.disabled=forward.disabled=!commandReady;
  play.disabled=typeof uiActions.togglePlayback!=="function"||(typeof uiActions.playbackReady==="function"?!uiActions.playbackReady():!commandReady||![1,2].includes(snapshot?.state));
   put(play,snapshot?.state===1?"一時停止":"再生");adjust.hidden=!validRange();
   for(const {btn,boundary,delta} of adjustmentButtons)btn.disabled=!commandReady||!validRange()||adjustedRange(boundary,delta)===null;
  seek.max=usable?String(snapshot.duration):"0";if(doc.activeElement!==seek)seek.value=usable?String(snapshot.time):"0";
  const pct=v=>Math.max(0,Math.min(100,v/snapshot.duration*100))+"%";
  markA.hidden=!usable||start===null;markB.hidden=!usable||end===null;band.hidden=!usable||!validRange();
  if(!markA.hidden)markA.style.left=pct(start);if(!markB.hidden)markB.style.left=pct(end);if(!band.hidden){band.style.left=pct(start);band.style.width=pct(end-start);}
  put(repeat,enabled?"繰り返し解除":"繰り返し開始");if(repeat.getAttribute("aria-pressed")!==String(enabled))repeat.setAttribute("aria-pressed",String(enabled));
  let rates=[];try{if(usable)rates=session.rates();}catch{}
  const observedRate=usable&&Number.isFinite(snapshot.rate)?snapshot.rate:null;
  const key=JSON.stringify([rates,observedRate!==null&&!rates.includes(observedRate)?observedRate:null]);
  if(key!==ratesKey){
   ratesKey=key;
   const values=rates.map(r=>{const o=create(doc,"option",r+"×");o.value=String(r);return o;});
   if(observedRate!==null&&!rates.includes(observedRate)){const o=create(doc,"option",observedRate+"倍（現在）");o.value=String(observedRate);o.disabled=true;values.unshift(o);}
   if(!values.length){const o=create(doc,"option","確認中");o.value="";o.disabled=true;values.push(o);}
   rate.replaceChildren(...values);
  }
  rate.value=observedRate===null?"":String(observedRate);
  rate.disabled=!commandReady||rates.length===0;
  put(status,manualStatus||(!usable?"動画の再生位置を確認しています。":!canControl()?"動画再生を確認しています。":""));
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
  if(!active()||!last||!interval||!time(interval.start)||interval.start>=last.duration||interval.end!==null&&(!time(interval.end)||interval.end<=interval.start||interval.end>last.duration))return false;
  stop();start=interval.start;end=interval.end;if(!fromLyrics)onRangeEdit();manualStatus=end===null?"終了位置を設定してください。":"";
  update();return true;
 }
 function begin(){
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
  if(!canControl()&&(session.getState().enabled||pending!==null))stop();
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
 function moveTo(target){if(!last||!canControl()||seek.disabled)return;try{const action=session.seek(Math.max(0,Math.min(last.duration,target)));manualStatus=action?.type==="disabled"?"繰り返しを解除しました。":"";}catch{manualStatus="再生位置を変更できませんでした。";}update();}
 play.addEventListener("click",()=>{if(!play.disabled&&(typeof uiActions.playbackReady==="function"?uiActions.playbackReady():canControl())){try{uiActions.togglePlayback();manualStatus="";}catch{manualStatus="再生操作を実行できませんでした。";}update();}},{signal:ctrl.signal});
 seek.addEventListener("change",()=>moveTo(Number(seek.value)),{signal:ctrl.signal});
 back.addEventListener("click",()=>moveTo(last?.time-5),{signal:ctrl.signal});forward.addEventListener("click",()=>moveTo(last?.time+5),{signal:ctrl.signal});
 repeat.addEventListener("click",begin,{signal:ctrl.signal});
 clear.addEventListener("click",()=>{if(!active())return;stop();start=end=null;onRangeEdit();manualStatus="";update();},{signal:ctrl.signal});
 lead.addEventListener("change",()=>{if(!active())return;stop();manualStatus="";update();},{signal:ctrl.signal});
 rate.addEventListener("change",()=>{if(!canControl()||rate.disabled)return;try{session.setRate(Number(rate.value));manualStatus="";}catch{manualStatus="再生速度を変更できませんでした。";}update();},{signal:ctrl.signal});
 function getSaveableSection(){
  if(!active()||!validRange())return null;
  return Object.freeze({start,end,duration:last.duration});
 }
 function getObservedSettings(){
  if(!active()||!last||!Number.isFinite(last.rate))return null;
  return Object.freeze({rate:last.rate,leadSeconds:getLead()});
 }
 function applySavedSettings(settings){
  if(!active()||!settings||!leadOptions.includes(settings.leadSeconds))return false;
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
 return Object.freeze({feed,setSection,lyricsHost,destroy,getSaveableSection,getObservedSettings,applySavedSettings,subscribe(listener){if(typeof listener!=="function"||disposed)throw Error("INVALID_LISTENER");listeners.add(listener);return()=>listeners.delete(listener);},getSelection:()=>Object.freeze({start,end,lead:getLead()})});
}
