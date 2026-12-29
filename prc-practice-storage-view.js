import {practiceSectionMs} from "./prc-practice-storage.js";
const labelTime=ms=>{const t=Math.floor(ms/1000),fraction=String(ms%1000).padStart(3,"0").replace(/0+$/,"");return Math.floor(t/60)+":"+String(t%60).padStart(2,"0")+(fraction?"."+fraction:"");};
const sameRange=(a,b)=>a&&b&&a.startMs===b.startMs&&a.endMs===b.endMs;

// Explicit saves; no writes on launch, ticks or exit. A chosen saved row is
// the only update/delete target. Clear selection on failed read/write.
export function mountPracticeStorage({host,storage,panel,allowed,signal,getLyricId=()=>null,onSavedLyricId=()=>{}}={}){
 if(!host?.ownerDocument||!storage||!panel||typeof allowed!=="function"||!signal)throw Error("PRC_INVALID_STORAGE_VIEW");
 const doc=host.ownerDocument,root=doc.createElement("section"),h=doc.createElement("h3"),status=doc.createElement("p"),options=doc.createElement("div"),list=doc.createElement("div");
 root.className="prc-storage";root.setAttribute("aria-label","保存した練習");
 h.textContent="保存した練習";status.className="prc-simple-status";status.setAttribute("role","status");options.className="prc-storage-actions";list.className="prc-storage-list";
 root.append(h,status,options,list);host.append(root);
 let renderCtrl=new AbortController(),saveButton=null;let disposed=false,busy=false,state=null,selectedId=null,confirmId=null,controls=[],unsubscribe=null;
 const active=()=>{try{return !disposed&&!signal.aborted&&allowed()===true;}catch{return false;}};
 function say(message){if(status.textContent!==message)status.textContent=message;status.hidden=!message;}
 function button(parent,label,fn,isDisabled=()=>false,cls=""){
  const b=doc.createElement("button");b.type="button";b.className="prc-session-button"+(cls?" "+cls:"");b.textContent=label;
  controls.push({b,isDisabled});
  b.addEventListener("click",()=>{if(active()&&!busy&&!isDisabled())fn();},{signal:renderCtrl.signal});
  parent.append(b);return b;
 }
 function range(){try{return practiceSectionMs(panel.getSaveableSection()??{});}catch{return null;}}
 function observed(){const v=panel.getObservedSettings();return v&&Number.isFinite(v.rate)?v:null;}
 function duplicate(v,except=null){return !!v&&state?.sections.some(s=>s.id!==except&&sameRange(s,v));}
 function selected(){return state?.sections.find(s=>s.id===selectedId)??null;}
 function canCreate(){const v=range();return !!state&&state.sections.length<100&&!!v&&!duplicate(v);}
 function canUpdate(){const s=selected(),v=range();return !!s&&!!v&&!sameRange(s,v)&&!duplicate(v,s.id);}
 function refreshControls(){
  if(!active())return;
  for(const {b,isDisabled} of controls)b.disabled=busy||isDisabled();
  if(saveButton){const label=duplicate(range())?"区間は保存済み":state?.sections.length>=100?"保存上限（100件）":"区間を保存";if(saveButton.textContent!==label)saveButton.textContent=label;}
 }
 function invalidate(){state=null;selectedId=confirmId=null;onSavedLyricId(null);}
 function select(section){
  if(!panel.setSection({start:section.startMs/1000,end:section.endMs/1000})){say("現在の動画ではこの区間を選択できません。");return;}
  selectedId=section.id;confirmId=null;say("練習区間を選択しました。");render();
 }
 function render(){
  if(!active())return;
  renderCtrl.abort();renderCtrl=new AbortController();controls=[];saveButton=null;options.replaceChildren();list.replaceChildren();
  if(!state){if(!busy)button(options,"再読み込み",()=>void request(()=>storage.load(),"読み込みました。"));refreshControls();return;}
  const saved=state.settings;
  saveButton=button(options,"区間を保存",()=>{const v=range();if(v)void request(()=>storage.createSection(v),"練習区間を保存しました。");},()=>!canCreate());
  button(options,"設定を保存",()=>{
   const v=observed();if(!v)return;
   const replacement=getLyricId();
   const lyricId=Number.isSafeInteger(replacement)&&replacement>0?replacement:saved.lyricId;
   void request(()=>storage.saveSettings({...v,lyricId}),"設定を保存しました。");
  },()=>!observed());
  if(state.settingsSaved){
   const p=doc.createElement("p");p.className="prc-storage-settings";p.textContent="前回："+saved.rate+"倍 ／ 助走 "+(saved.leadSeconds?saved.leadSeconds+"秒":"なし");list.append(p);
   button(options,"前回設定を適用",()=>{const ok=panel.applySavedSettings(saved);say(ok?"助走を復元しました。再生速度はプレーヤーで確認してください。":"設定の一部を適用できませんでした。");},()=>!observed());
  }
  if(!state.sections.length){const p=doc.createElement("p");p.className="prc-storage-empty";p.textContent="保存した区間はありません。";list.append(p);}
  for(const section of state.sections){
   const row=doc.createElement("div");row.className="prc-storage-row";list.append(row);
   const chosen=selectedId===section.id;
   const pick=button(row,labelTime(section.startMs)+" – "+labelTime(section.endMs),()=>select(section),()=>!observed(),"prc-storage-pick");
   pick.setAttribute("aria-pressed",String(chosen));
   if(!chosen)continue;
   const rowActions=doc.createElement("div");rowActions.className="prc-storage-row-actions";row.append(rowActions);
   if(confirmId===section.id){
    const p=doc.createElement("p");p.className="prc-storage-confirm";p.textContent="この保存区間を削除しますか？";rowActions.append(p);
    button(rowActions,"キャンセル",()=>{confirmId=null;say("");render();});
    button(rowActions,"削除する",()=>{confirmId=null;void request(()=>storage.deleteSection(section.id),"練習区間を削除しました。");},()=>false,"prc-storage-danger");
   }else{
    button(rowActions,"現在のA・Bで更新",()=>{const v=range();if(v)void request(()=>storage.updateSection({id:section.id,...v}),"練習区間を更新しました。");},()=>!canUpdate());
    button(rowActions,"削除",()=>{confirmId=section.id;render();},()=>false,"prc-storage-danger");
   }
  }
  refreshControls();
 }
 async function request(fn,success){
  if(!active()||busy)return;
  busy=true;confirmId=null;say("処理中…");refreshControls();
  try{
   const result=await fn();if(!active())return;
   state=result;if(!selected())selectedId=null;onSavedLyricId(result.settings.lyricId);say(success);
  }catch(e){
   if(!active())return;
   invalidate();say(e?.message==="PRC_CONFLICT"?"別の操作で更新されました。再読み込みしてください。":"保存状態を確認できません。再読み込みしてください。");
  }finally{busy=false;if(active())render();}
 }
 function destroy(){if(disposed)return;disposed=true;signal.removeEventListener("abort",destroy);unsubscribe?.();renderCtrl.abort();storage.destroy();root.remove();state=null;controls=[];}
 signal.addEventListener("abort",destroy,{once:true});
 if(active()){unsubscribe=panel.subscribe?.(refreshControls)??null;void request(()=>storage.load(),"");}else destroy();
 return Object.freeze({destroy});
}
