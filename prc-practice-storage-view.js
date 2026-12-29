import {practiceSectionMs} from "./prc-practice-storage.js";
const labelTime=ms=>{const t=Math.floor(ms/1000),fraction=String(ms%1000).padStart(3,"0").replace(/0+$/,"");return Math.floor(t/60)+":"+String(t%60).padStart(2,"0")+(fraction?"."+fraction:"");};

// Explicit saves ensure no writes on launch, playback ticks, or page exit.
// Saved settings/sections are only applied by the user's explicit control.
export function mountPracticeStorage({host,storage,panel,allowed,signal,getLyricId=()=>null,onSavedLyricId=()=>{}}={}){
 if(!host?.ownerDocument||!storage||!panel||typeof allowed!=="function"||!signal)throw Error("PRC_INVALID_STORAGE_VIEW");
 const doc=host.ownerDocument,root=doc.createElement("section"),h=doc.createElement("h3"),status=doc.createElement("p"),options=doc.createElement("div"),list=doc.createElement("div");
 h.textContent="保存した練習区間・設定";status.className="prc-simple-status";status.setAttribute("role","status");options.className="prc-session-options";list.className="prc-lyrics-choices";
 root.append(h,status,options,list);host.append(root);
 const ctrl=new AbortController();let disposed=false,busy=false,state=null;
 const active=()=>{try{return !disposed&&!signal.aborted&&allowed()===true;}catch{return false;}};
 function button(parent,label,fn,disabled=false){const b=doc.createElement("button");b.type="button";b.className="prc-session-button";b.textContent=label;b.disabled=disabled||busy;b.addEventListener("click",()=>{if(active()&&!busy)fn();},{signal:ctrl.signal});parent.append(b);return b;}
 function range(){return practiceSectionMs(panel.getSaveableSection()??{});}
 function invalidate(){state=null;onSavedLyricId(null);}
 function render(){
  if(!active())return;
  options.replaceChildren();list.replaceChildren();
  if(!state){button(options,"再読み込み",()=>void request(()=>storage.load(),"読み込みました。"));return;}
  const saved=state.settings;
  button(options,"現在の区間を保存",()=>{let v;try{v=range();}catch{status.textContent="開始 A と終了 B を指定してください。";return;}void request(()=>storage.createSection(v),"練習区間を保存しました。");},state.sections.length>=100);
  button(options,"現在の設定を保存",()=>{
   const v=panel.getObservedSettings();
   if(!v){status.textContent="再生位置・速度を確認してから保存してください。";return;}
   // Only an authorized selected numeric ID may replace the prior ID.
   // Closing the lyrics view or a temporary rights gate must not erase it.
   const selected=getLyricId();
   const lyricId=Number.isSafeInteger(selected)&&selected>0?selected:saved.lyricId;
   void request(()=>storage.saveSettings({...v,lyricId}),"設定を保存しました。");
  });
  if(state.settingsSaved){
   const p=doc.createElement("p");p.textContent="前回："+saved.rate+"倍 ／ 助走 "+(saved.leadSeconds?saved.leadSeconds+"秒":"なし");list.append(p);
   button(options,"前回設定を適用",()=>{const ok=panel.applySavedSettings(saved);status.textContent=ok?"助走を復元しました。再生速度はプレーヤーの表示で確認してください。":"設定の一部を適用できませんでした。";});
  }
  for(const section of state.sections){
   const row=doc.createElement("div");row.className="prc-session-range";list.append(row);
   button(row,labelTime(section.startMs)+"–"+labelTime(section.endMs),()=>{
    const ok=panel.setSection({start:section.startMs/1000,end:section.endMs/1000});
    status.textContent=ok?"練習区間を選択しました。":"現在の動画ではこの区間を選択できません。";
   });
   button(row,"現在のA・Bで更新",()=>{let v;try{v=range();}catch{status.textContent="開始 A と終了 B を指定してください。";return;}void request(()=>storage.updateSection({id:section.id,...v}),"練習区間を更新しました。");});
   button(row,"削除",()=>void request(()=>storage.deleteSection(section.id),"練習区間を削除しました。"));
  }
 }
 async function request(fn,success){
  if(!active()||busy)return;
  busy=true;status.textContent="処理中…";render();
  try{
   const result=await fn();
   if(!active())return;
   state=result;onSavedLyricId(result.settings.lyricId);
   status.textContent=success;
  }catch(e){
   if(!active())return;
   invalidate();
   status.textContent=e?.message==="PRC_CONFLICT"?"別の操作で更新されました。再読み込みしてください。":"保存状態を確認できません。再読み込みしてください。";
  }finally{busy=false;if(active())render();}
 }
 function destroy(){if(disposed)return;disposed=true;signal.removeEventListener("abort",destroy);ctrl.abort();storage.destroy();root.remove();state=null;}
 signal.addEventListener("abort",destroy,{once:true});
 if(active())void request(()=>storage.load(),"");else destroy();
 return Object.freeze({destroy});
}
