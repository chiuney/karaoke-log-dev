import {parseSyncedLyrics} from "./prc-practice-core.js";
import {mountPracticeLyrics} from "./prc-practice-lyrics-view.js?v=ux15-cache1";

// User-provided, authorized text only. Kept in memory for this selected
// video; no requests, storage, transfer, inferred notes or lyrics acquisition.
export function mountLocalPracticeLyrics({host,allowed,onSection}={}){
 const doc=host.ownerDocument,section=doc.createElement("section"),status=doc.createElement("p"),
  input=doc.createElement("input"),add=doc.createElement("button"),display=doc.createElement("div");
 section.className="prc-local-lyrics-source";status.className="prc-simple-status";status.setAttribute("role","status");
 input.type="file";input.accept=".lrc,.txt,text/plain";input.hidden=true;input.setAttribute("aria-label","歌詞ファイル");
 add.type="button";add.className="prc-session-button";add.textContent="歌詞を追加";add.setAttribute("title","利用権限のあるLRC・TXTファイルを端末内で表示します");
 section.append(status,add,input,display);host.append(section);
 let disposed=false,revision=0,last=null,view=null,record=null;
 const active=()=>{try{return !disposed&&allowed()===true;}catch{return false;}};
 function clear(){view?.destroy();view=null;record=null;display.replaceChildren();}
 function render(){
  if(!active()||!record||!last)return;
  view?.destroy();view=null;display.replaceChildren();
  const rows=record.rows&&record.rows.every(r=>r.timeMs<=last.duration*1000)?record.rows:null;
  status.textContent=record.rows&&!rows?"動画の長さと歌詞が一致しないため、歌詞のみ表示します。":"";
  view=mountPracticeLyrics({host:display,rows,plain:record.plain,duration:last.duration,allowed:active,
   onSection:interval=>{if(!rows||onSection(interval)===false)throw Error("LYRIC_SECTION_REJECTED");}});
  view.setPosition(last.time);
 }
 add.addEventListener("click",()=>{if(active())input.click();});
 input.addEventListener("change",async()=>{
  if(!active())return;const file=input.files?.[0];input.value="";if(!file)return;
  const current=++revision;
  try{
   if(!/\.(lrc|txt)$/i.test(file.name)||!Number.isFinite(file.size)||file.size>250000)throw Error("INVALID_FILE");
   const plain=(await file.text()).replace(/^\uFEFF/,"");if(!active()||current!==revision)return;
   if(!plain.trim()||plain.length>250000||/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(plain))throw Error("INVALID_LYRICS");
   const rows=/\.lrc$/i.test(file.name)?parseSyncedLyrics(plain):null;
   clear();record={rows,plain:rows?rows.map(r=>r.lines.join("\n")).join("\n"):plain};add.textContent="歌詞を変更";render();
  }catch{if(active()&&current===revision)status.textContent="歌詞ファイルを読み込めませんでした。";}
 });
 function update(s){
  if(!active()){destroy();return;}
  const old=last;last=s&&Number.isFinite(s.time)&&Number.isFinite(s.duration)&&s.duration>0?s:null;
  if(!last){view?.setPosition(null);return;}
  if(record&&(!view||old&&old.duration!==last.duration))render();
  else view?.setPosition(last.time);
 }
 function destroy(){if(disposed)return;disposed=true;revision++;clear();section.remove();}
 return Object.freeze({update,destroy,clearSelection(){view?.clearSelection();}});
}
