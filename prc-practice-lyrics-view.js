import {activeLyricIndex,intervalFromLyricRows} from "./prc-practice-core.js";

// Reusable lyrics view. The owner/rights/alignment policy remains with the
// caller. No fetch, storage, HTML injection, or player commands here.
export function mountPracticeLyrics({host,rows=null,plain=null,duration,offsetMs=0,allowed,onSection,onSeekPhrase=null}={}){
 if(!host?.ownerDocument||typeof allowed!=="function"||typeof onSection!=="function"||
    !Number.isFinite(duration)||duration<=0||!Number.isSafeInteger(offsetMs))throw Error("INVALID_LYRIC_VIEW");
 const valid=()=>{try{return allowed()===true;}catch{return false;}};
 if(!valid())throw Error("LYRIC_VIEW_NOT_AUTHORIZED");
 if(rows!==null&&(!Array.isArray(rows)||!rows.length||rows.some((r,i)=>!r||!Number.isSafeInteger(r.timeMs)||r.timeMs<0||
   i>0&&r.timeMs<=rows[i-1].timeMs||!Array.isArray(r.lines)||r.lines.some(t=>typeof t!=="string"))))throw Error("INVALID_LYRIC_ROWS");
 if(plain!==null&&typeof plain!=="string")throw Error("INVALID_LYRIC_TEXT");
 const doc=host.ownerDocument,section=doc.createElement("section");
 section.className="prc-lyrics";section.setAttribute("aria-label","歌詞");
 const heading=doc.createElement("h3");heading.textContent="歌詞";section.append(heading);
 let disposed=false,current=-1,anchor=null,follow=true,list=null,followButton=null;
 const buttons=new Map();
 const controller=new AbortController();
 const status=doc.createElement("p");
 status.setAttribute("role","status");
 function resetSelection(){
  anchor=null;
  for(const b of buttons.values())b.setAttribute("aria-pressed","false");
 }
 function select(index){
  if(disposed||!valid()){destroy();return;}
  if(anchor===null){
   resetSelection();anchor=index;setFollow(false);buttons.get(index)?.setAttribute("aria-pressed","true");
   status.textContent="終了位置の歌詞を選択してください。";return;
  }
  const first=Math.min(anchor,index),last=Math.max(anchor,index);
  let interval;
  try{interval=intervalFromLyricRows({rows,first,last,offsetMs,duration});}
  catch{resetSelection();status.textContent="この歌詞から区間を設定できません。";return;}
  anchor=null;
  for(const [i,b] of buttons)b.setAttribute("aria-pressed",String(i>=first&&i<=last));
  status.textContent=interval.requiresManualEnd?"終了位置（B）を手動で指定してください。":"練習区間を選択しました。";
  try{onSection(interval);}catch{resetSelection();status.textContent="練習区間を設定できませんでした。";}
 }
 if(rows){
  status.textContent="開始位置と終了位置の歌詞を選択できます。";
  list=doc.createElement("div");list.className="prc-lyrics-lines";
  Object.assign(list.style,{maxHeight:"130px",overflowY:"auto",position:"relative"});
  for(let i=0;i<rows.length;i++){
   if(!rows[i].lines.length)continue;
   const b=doc.createElement("button");b.type="button";b.className="prc-lyrics-line";b.textContent=rows[i].lines.join("\n");
   Object.assign(b.style,{display:"block",width:"100%",minHeight:"44px",whiteSpace:"pre-wrap",textAlign:"center",overflowWrap:"anywhere",font:"inherit"});
   b.setAttribute("aria-pressed","false");
   b.addEventListener("click",()=>select(i),{signal:controller.signal});buttons.set(i,b);list.append(b);
  }
  followButton=doc.createElement("button");followButton.type="button";followButton.className="prc-session-button prc-lyrics-follow";followButton.textContent="自動追従：オン";followButton.setAttribute("aria-pressed","true");
  followButton.addEventListener("click",()=>setFollow(!follow),{signal:controller.signal});
  const previous=doc.createElement("button"),next=doc.createElement("button");previous.type=next.type="button";previous.className=next.className="prc-v15-lyric-nav";previous.textContent="⌃";next.textContent="⌄";previous.setAttribute("aria-label","前の歌詞");next.setAttribute("aria-label","次の歌詞");
  function move(delta){if(disposed||!valid()||typeof onSeekPhrase!=="function")return;const indices=[...buttons.keys()];const target=delta<0?indices.filter(i=>i<current).pop():indices.find(i=>i>current);if(target!==undefined)onSeekPhrase({index:target,timeMs:rows[target].timeMs+offsetMs});}
  previous.disabled=next.disabled=typeof onSeekPhrase!=="function";
  const guide=doc.createElement("p");guide.className="prc-v15-lyric-guide";guide.textContent="歌詞を上下にスワイプして練習箇所を選べます";
  let seen=false;try{seen=doc.defaultView.localStorage.getItem("prc-v15-lyric-guide")==="1";}catch{}
  guide.hidden=seen||typeof onSeekPhrase!=="function";
  function dismissGuide(){if(guide.hidden)return;guide.hidden=true;try{doc.defaultView.localStorage.setItem("prc-v15-lyric-guide","1");}catch{}}
  previous.addEventListener("click",dismissGuide,{signal:controller.signal});next.addEventListener("click",dismissGuide,{signal:controller.signal});list.addEventListener("touchend",e=>{if(e.changedTouches.length&&typeof onSeekPhrase==="function")dismissGuide();},{signal:controller.signal});
  previous.addEventListener("click",()=>move(-1),{signal:controller.signal});next.addEventListener("click",()=>move(1),{signal:controller.signal});
  let touchY=null;list.addEventListener("touchstart",e=>{touchY=e.touches.length===1?e.touches[0].clientY:null;},{passive:true,signal:controller.signal});list.addEventListener("touchend",e=>{if(touchY===null)return;const dy=e.changedTouches[0]?.clientY-touchY;touchY=null;if(follow&&Math.abs(dy)>=40)move(dy<0?1:-1);},{passive:true,signal:controller.signal});
  section.append(guide,previous,list,next,status,followButton);
 }else{
  const p=doc.createElement("p");p.style.whiteSpace="pre-wrap";
  p.textContent=plain||"歌詞がありません。";section.append(p);
 }
 host.append(section);
 function destroy(){
  if(disposed)return;
  disposed=true;controller.abort();buttons.clear();section.remove();
 }
 function setPosition(videoTime){
  if(disposed||!valid()){destroy();return;}
  if(!rows)return;
  const idx=Number.isFinite(videoTime)&&videoTime>=0&&videoTime<=duration?activeLyricIndex(rows,videoTime,offsetMs):-1;
  if(idx===current&&idx!==-1)return;
  const old=buttons.get(current);old?.removeAttribute("aria-current");old?.style.removeProperty("font-weight");
  current=idx;const b=buttons.get(current);
  if(!b){scrollCurrent();return;}
  b.setAttribute("aria-current","true");b.style.fontWeight="700";
  scrollCurrent();
 }
 function scrollCurrent(){
  const b=buttons.get(current);if(!list)return;
  for(const [i,el] of buttons){el.hidden=follow&&(i<Math.max(0,current)||i>Math.max(0,current)+1);el.style.display=el.hidden?"none":"block";}
  if(!follow||!b)return;
  const top=b.offsetTop,bottom=top+b.offsetHeight;
  if(top<list.scrollTop)list.scrollTop=top;
  else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight;
 }
 function setFollow(v){
  if(disposed||!valid())return;
  follow=v===true;
  if(followButton){followButton.textContent=follow?"自動追従：オン":"自動追従：オフ";followButton.setAttribute("aria-pressed",String(follow));}
  scrollCurrent();
 }
 scrollCurrent();
 return Object.freeze({setPosition,setFollow,clearSelection(){resetSelection();if(rows)status.textContent="開始位置と終了位置の歌詞を選択できます。";},destroy});
}
