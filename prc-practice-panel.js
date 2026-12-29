// Candidate panel mounted only after the existing video-registration gate.
// The separately mounted storage candidate owns persistence.
const time=s=>Number.isFinite(s)&&s>=0;
const fmt=s=>time(s)?Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0")+"."+Math.floor(s*10)%10:"--:--";
function create(doc,tag,txt,className){const e=doc.createElement(tag);if(txt!==undefined)e.textContent=txt;if(className)e.className=className;return e;}
function button(doc,label){const e=create(doc,"button",label,"prc-session-button");e.type="button";return e;}

export function mountPracticePanel({host,session,allowed,controlAllowed,onPosition=()=>{},now=()=>performance.now(),leadOptions=[0,1,2]}={}){
 if(!host?.ownerDocument||!session||typeof allowed!=="function"||typeof controlAllowed!=="function"||!Array.isArray(leadOptions)||!leadOptions.includes(0)||leadOptions.some(n=>!time(n)))throw Error("INVALID_PANEL");
 const doc=host.ownerDocument,ctrl=new AbortController();
 const panel=create(doc,"section",undefined,"prc-session-panel");panel.dataset.prcSessionPanel="";panel.setAttribute("aria-label","区間練習");
 const heading=create(doc,"h3","区間練習"),timeText=create(doc,"p","--:--","prc-session-clock");
 const range=create(doc,"div",undefined,"prc-session-range");
 const a=button(doc,"開始 A：--:--"),b=button(doc,"終了 B：--:--"),repeat=button(doc,"反復する");
 repeat.setAttribute("aria-pressed","false");
 range.append(a,b);
 const options=create(doc,"div",undefined,"prc-session-options"),rateLabel=create(doc,"label","再生速度"),rate=create(doc,"select"),leadLabel=create(doc,"label","助走"),lead=create(doc,"select");
 rate.setAttribute("aria-label","再生速度");lead.setAttribute("aria-label","助走");
 rateLabel.append(rate);leadLabel.append(lead);options.append(rateLabel,leadLabel);
 for(const n of [...new Set(leadOptions)]){const o=create(doc,"option",n===0?"なし":n+"秒");o.value=String(n);lead.append(o);}
 lead.value="0";
 const status=create(doc,"p","動画の再生位置を確認しています。","prc-simple-status");status.setAttribute("role","status");
 const lyricsHost=create(doc,"div",undefined,"prc-session-lyrics");panel.append(heading,timeText,range,repeat,options,status,lyricsHost);host.append(panel);
 let disposed=false,last=null,start=null,end=null,pending=null,ratesKey="",manualStatus="";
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
  timeText.textContent=usable?fmt(snapshot.time)+" / "+fmt(snapshot.duration):"--:--";
  a.textContent="開始 A："+fmt(start);b.textContent="終了 B："+fmt(end);
  a.disabled=b.disabled=lead.disabled=!usable;
  repeat.disabled=!enabled&&(!usable||!canControl()||!validRange());
  repeat.textContent=enabled?"反復を解除":"反復する";repeat.setAttribute("aria-pressed",String(enabled));
  let rates=[];try{if(usable)rates=session.rates();}catch{}
  const key=rates.join(",");
  if(key!==ratesKey){ratesKey=key;rate.replaceChildren(...rates.map(r=>{const o=create(doc,"option",r+"倍");o.value=String(r);return o;}));}
  if(usable&&rates.includes(snapshot.rate))rate.value=String(snapshot.rate);
  rate.disabled=!usable||!canControl()||rates.length===0;
  status.textContent=manualStatus||(!usable?"動画の再生位置を確認しています。":!canControl()?"練習操作は接続・安全性確認後に有効になります。":"");
  status.hidden=!status.textContent;
 }
 function setSection(interval){
  if(!active()||!last||!interval||!time(interval.start)||interval.start>=last.duration||interval.end!==null&&(!time(interval.end)||interval.end<=interval.start||interval.end>last.duration))return false;
  stop();start=interval.start;end=interval.end;manualStatus=end===null?"終了位置 B を指定してください。":"";
  update();return true;
 }
 function begin(){
  if(session.getState().enabled||pending!==null){stop();manualStatus="";update();return;}
  if(!canControl()||!validRange())return;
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
   pending=null;manualStatus="区間反復を解除しました。";
  }
  if(pending!==null){
   if(now()<pending.at||now()-pending.at>2000){stop();manualStatus="開始位置を確認できませんでした。";}
   else if([1,2].includes(last.state)&&last.time>=pending.target&&last.time<=Math.min(pending.target+.35,pending.end-0.001)){
    pending=null;try{session.toggle(true);}catch{stop();manualStatus="反復を開始できませんでした。";}
   }
  }
  onPosition(last.time);update();
 }
 a.addEventListener("click",()=>{if(!active()||!last)return;stop();start=last.time;if(end!==null&&end<=start)end=null;manualStatus="";update();},{signal:ctrl.signal});
 b.addEventListener("click",()=>{if(!active()||!last)return;if(start===null||last.time<=start){manualStatus="開始 A より後の位置を指定してください。";update();return;}stop();end=last.time;manualStatus="";update();},{signal:ctrl.signal});
 repeat.addEventListener("click",begin,{signal:ctrl.signal});
 lead.addEventListener("change",()=>{if(!active())return;stop();manualStatus="";update();},{signal:ctrl.signal});
 rate.addEventListener("change",()=>{if(!canControl())return;try{session.setRate(Number(rate.value));manualStatus="";}catch{manualStatus="再生速度を変更できませんでした。";}update();},{signal:ctrl.signal});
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
 function destroy(){if(disposed)return;disposed=true;stop();ctrl.abort();panel.remove();}
 update();
 return Object.freeze({feed,setSection,lyricsHost,destroy,getSaveableSection,getObservedSettings,applySavedSettings,getSelection:()=>Object.freeze({start,end,lead:getLead()})});
}
