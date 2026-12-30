import {createLyricsClient} from "./prc-lyrics-client.js?v=prc-owner-lyrics2";
import {mountPracticeLyrics} from "./prc-practice-lyrics-view.js?v=ux15-cache1";

const name=v=>typeof v==="string"&&v.length<=300&&v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
const normalize=s=>s.normalize("NFKC").trim().toLowerCase();
const matching=(a,b)=>name(a)&&name(b)&&normalize(a)===normalize(b);

// Only an eligible, selected video can start this flow. Rights policy is
// fail-closed; even a search is forbidden until application access is explicitly authorized.
export function mountPracticeLyricsFlow({host,trackName,artistName,allowed,rightsApproved=()=>false,provider,automatic=false,onSection,onReference=()=>{}}={}){
 if(!host?.ownerDocument||typeof allowed!=="function"||typeof rightsApproved!=="function"||typeof onSection!=="function")throw Error("INVALID_LYRICS_FLOW");
 const doc=host.ownerDocument,section=doc.createElement("section"),heading=doc.createElement("h3"),status=doc.createElement("p"),choices=doc.createElement("div"),display=doc.createElement("div");
 heading.textContent="歌詞";status.className="prc-simple-status";status.setAttribute("role","status");choices.className="prc-lyrics-choices";
 section.append(heading,status,choices,display);host.append(section);
 let disposed=false,started=false,controller=null,view=null,record=null,confirmed=false,autoSelected=false,last=null,client=provider,preferredId=null,choiceMetadata=[],renderedDuration=null;
 const active=()=>{try{return !disposed&&allowed()===true;}catch{return false;}};
 const permitted=()=>{try{return active()&&rightsApproved()===true;}catch{return false;}};
 function clear(){heading.hidden=false;controller?.abort();controller=null;view?.destroy();view=null;renderedDuration=null;record=null;confirmed=false;autoSelected=false;choiceMetadata=[];choices.replaceChildren();display.replaceChildren();onReference(null);}
 function button(label,fn){const b=doc.createElement("button");b.type="button";b.className="prc-session-button";b.textContent=label;b.addEventListener("click",fn);choices.append(b);return b;}
 function renderRecord(){
  view?.destroy();view=null;renderedDuration=null;display.replaceChildren();
  if(!permitted()||!record||!last)return;
  const value=record;
  // Present text before synchronization is accepted. Acknowledgement is
  // not proof that an arbitrary recording has matching timings.
  const rows=value.rows&&value.rows.every(r=>r.timeMs<=last.duration*1000)&&(confirmed||autoSelected&&Math.abs(value.duration-last.duration)<=2)?value.rows:null;
  if(autoSelected&&!confirmed&&value.rows)status.textContent=rows?"同期は目安です。歌詞から区間を設定するにはタイミングを確認してください。":"動画の長さと歌詞が一致しないため、歌詞のみ表示します。";
  const preview=value.plain??value.rows?.map(r=>r.lines.join("\n")).join("\n")??null;
  view=mountPracticeLyrics({host:display,rows,plain:preview,duration:last.duration,
   allowed:permitted,onSection:interval=>{if(!confirmed||!permitted()||onSection(interval)===false)throw Error("LYRIC_SECTION_REJECTED");}});
  heading.hidden=true;renderedDuration=last.duration;view.setPosition(last.time);
 }
 async function choose(meta,{auto=false}={}){
  if(!permitted()||controller||record)return;
  const current=new AbortController();controller=current;choices.replaceChildren();
  status.textContent="歌詞を読み込み中…";
  try{
   const value=await client.getById(meta.id,{signal:current.signal});
   if(!permitted()||controller!==current||current.signal.aborted)return;
   if(value.id!==meta.id||!matching(value.trackName,trackName)||!matching(value.artistName,artistName)||
      value.albumName!==meta.albumName||value.duration!==meta.duration||value.instrumental)throw Error("LYRIC_METADATA_MISMATCH");
   record=value;confirmed=false;autoSelected=auto;onReference(value.id);
   status.textContent=value.rows?(auto?"同期は目安です。歌詞から区間を設定するにはタイミングを確認してください。":"歌詞のタイミングを動画と確認してください。"):"同期情報がないため、歌詞のみ表示します。";
   renderRecord();
   if(value.rows)button("タイミングを確認して同期表示",()=>{
    if(!permitted()||record!==value||!last||confirmed)return;
    if(value.rows.some(r=>r.timeMs>last.duration*1000)){status.textContent="動画の長さと歌詞が一致しません。";return;}
    confirmed=true;choices.replaceChildren();status.textContent="";renderRecord();
   });
  }catch{if(permitted()&&controller===current){record=null;view?.destroy();view=null;heading.hidden=false;display.replaceChildren();onReference(null);status.textContent="歌詞を取得できませんでした。";}}
  finally{if(controller===current)controller=null;}
 }
 function renderChoices(){
  choices.replaceChildren();
  for(const m of choiceMetadata)button((m.id===preferredId?"前回の歌詞：":"")+m.trackName+" ／ "+m.artistName+(m.albumName?" ／ "+m.albumName:"")+"（"+Math.round(m.duration)+"秒）",()=>void choose(m));
 }
 async function search(){
  if(started||!permitted()||!last)return;
  started=true;
  if(!name(trackName)||!name(artistName)){status.textContent="曲名・アーティスト名を確認できません。";return;}
  const current=new AbortController();controller=current;status.textContent="歌詞を読み込み中…";
  let autoMeta=null;
  try{
   client??=createLyricsClient({rightsApproved:permitted});
   const items=await client.search({trackName,artistName,signal:current.signal});
   if(!permitted()||controller!==current||current.signal.aborted)return;
   const matches=items.filter(m=>matching(m.trackName,trackName)&&matching(m.artistName,artistName)&&!m.instrumental&&(m.hasSyncedLyrics||m.hasPlainLyrics));
   if(!matches.length){status.textContent="歌詞表示に未対応";return;}
   status.textContent="動画と同じバージョンの歌詞を選択してください。";
   choiceMetadata=matches;
   if(automatic&&last){const close=matches.filter(m=>Math.abs(m.duration-last.duration)<=2);if(close.length===1)autoMeta=close[0];}
   if(!autoMeta)renderChoices();
  }catch{if(permitted()&&controller===current)status.textContent="歌詞を取得できませんでした。";}
  finally{if(controller===current)controller=null;}
  if(autoMeta&&permitted()&&last&&Math.abs(autoMeta.duration-last.duration)<=2)void choose(autoMeta,{auto:true});
  else if(autoMeta&&permitted())renderChoices();
 }
 function update(snapshot){
  if(!active()){destroy();return;}
  if(!permitted()){if(started||controller||view||record)clear();heading.hidden=true;last=null;started=false;status.textContent="歌詞表示は利用できません";return;}
  last=snapshot&&Number.isFinite(snapshot.duration)&&snapshot.duration>0&&Number.isFinite(snapshot.time)?snapshot:null;
  if(!last){view?.setPosition(null);return;}
  if(record&&(!view||renderedDuration!==last.duration))renderRecord();else if(view)view.setPosition(last.time);
  if(!started)void search();
 }
 function destroy(){if(disposed)return;disposed=true;clear();section.remove();}
 update(null);
 return Object.freeze({update,destroy,clearSelection(){view?.clearSelection();},setPreferredId(id){
  preferredId=Number.isSafeInteger(id)&&id>0?id:null;
  if(permitted()&&!record&&!controller&&choiceMetadata.length)renderChoices();
 }});
}
