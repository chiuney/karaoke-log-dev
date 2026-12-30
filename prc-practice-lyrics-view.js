import {icon} from "./prc-ui-icons.js";
import {activeLyricIndex,intervalFromLyricRows} from "./prc-practice-core.js";

// Reusable lyrics view. The owner/rights/alignment policy remains with the
// caller. No fetch, storage, HTML injection, or player commands here.
export function mountPracticeLyrics({host,rows=null,plain=null,duration,offsetMs=0,allowed,onSection,onSeekPhrase=null,canSeekPhrase=()=>true,controlsHost=null}={}){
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
 let disposed=false,current=-1,anchor=null,follow=true,list=null,followButton=null,externalControls=null,navUpdate=()=>{},suppressClickUntil=0;
 const buttons=new Map();
 const controller=new AbortController();
 const status=doc.createElement("p");
 status.setAttribute("role","status");status.hidden=true;
 function resetSelection(){
  anchor=null;
  for(const b of buttons.values())b.setAttribute("aria-pressed","false");
 }
 function select(index){
  if(disposed||!valid()){destroy();return;}
  status.hidden=false;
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
   b.addEventListener("click",()=>{if(Date.now()>=suppressClickUntil)select(i);},{signal:controller.signal});buttons.set(i,b);list.append(b);
  }
  followButton=doc.createElement("button");followButton.type="button";followButton.className="prc-session-button prc-lyrics-follow";followButton.textContent="自動追従：オン";followButton.setAttribute("aria-pressed","true");
  followButton.addEventListener("click",()=>setFollow(!follow),{signal:controller.signal});
  const previous=doc.createElement("button"),next=doc.createElement("button");previous.type=next.type="button";previous.className=next.className="prc-v15-lyric-nav";previous.append(icon(doc,"up"));next.append(icon(doc,"down"));previous.setAttribute("aria-label","前の歌詞");next.setAttribute("aria-label","次の歌詞");
  const eligibleIndices=()=>[...buttons.keys()].filter(i=>rows[i].timeMs+offsetMs>=0&&rows[i].timeMs+offsetMs<duration*1000);
  function targetFor(delta){const indices=eligibleIndices();return delta<0?indices.filter(i=>i<current).pop():indices.find(i=>i>current);}
  function navAllowed(){try{return !disposed&&valid()&&typeof onSeekPhrase==="function"&&canSeekPhrase()===true;}catch{return false;}}
  navUpdate=()=>{previous.disabled=!navAllowed()||targetFor(-1)===undefined;next.disabled=!navAllowed()||targetFor(1)===undefined;};
  function move(delta){
   if(!navAllowed())return;const target=targetFor(delta);if(target===undefined)return;
   if(onSeekPhrase({index:target,timeMs:rows[target].timeMs+offsetMs})!==false){if(anchor===null)setFollow(true);dismissGuide();}
  }
  const guide=doc.createElement("p");guide.className="prc-v15-lyric-guide";guide.textContent="歌詞を上下にスワイプして練習箇所を選べます";
  let seen=false;try{seen=doc.defaultView.localStorage.getItem("prc-v15-lyric-guide")==="1";}catch{}
  guide.hidden=true;
  function dismissGuide(){if(guide.hidden)return;guide.hidden=true;try{doc.defaultView.localStorage.setItem("prc-v15-lyric-guide","1");}catch{}}
  previous.addEventListener("click",()=>move(-1),{signal:controller.signal});next.addEventListener("click",()=>move(1),{signal:controller.signal});
  let touch=null;
  list.addEventListener("touchstart",e=>{touch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;},{passive:true,signal:controller.signal});
  list.addEventListener("touchcancel",()=>{touch=null;},{signal:controller.signal});
  list.addEventListener("touchend",e=>{
   if(!touch)return;const start=touch;touch=null;const point=e.changedTouches[0];if(!point||!follow)return;
   const dx=point.clientX-start.x,dy=point.clientY-start.y;
   if(Math.abs(dy)>=40&&Math.abs(dy)>Math.abs(dx)*1.3){suppressClickUntil=Date.now()+500;if(e.cancelable)e.preventDefault();move(dy<0?1:-1);}
  },{passive:false,signal:controller.signal});
  const details=doc.createElement("details"),summary=doc.createElement("summary");details.className="prc-v15-lyrics-follow-settings";summary.textContent="歌詞の表示操作";details.append(summary,followButton);
  previous.hidden=next.hidden=typeof onSeekPhrase!=="function";section.append(previous,list,next,guide,status);
  if(controlsHost){externalControls=doc.createElement("div");externalControls.className="prc-v15-display-controls";externalControls.append(followButton);controlsHost.append(externalControls);}else section.append(details);
 }else{
  const p=doc.createElement("p");p.style.whiteSpace="pre-wrap";
  p.textContent=plain||"歌詞がありません。";section.append(p);
 }
 host.append(section);
 function destroy(){
  if(disposed)return;
  disposed=true;controller.abort();buttons.clear();externalControls?.remove();section.remove();
 }
 function setPosition(videoTime){
  if(disposed||!valid()){destroy();return;}
  if(!rows)return;
  const idx=Number.isFinite(videoTime)&&videoTime>=0&&videoTime<=duration?activeLyricIndex(rows,videoTime,offsetMs):-1;
  if(idx===current&&idx!==-1){navUpdate();return;}
  const old=buttons.get(current);old?.removeAttribute("aria-current");old?.style.removeProperty("font-weight");
  current=idx;const b=buttons.get(current);
  if(!b){scrollCurrent();return;}
  b.setAttribute("aria-current","true");b.style.fontWeight="700";
  scrollCurrent();
 }
 function scrollCurrent(){
  const b=buttons.get(current);if(!list)return;
  const nextIndex=[...buttons.keys()].find(i=>i>current);
  list.setAttribute("data-follow",String(follow));
  for(const [i,el] of buttons){el.hidden=follow&&i!==current&&i!==nextIndex;el.style.display=el.hidden?"none":"block";el.setAttribute("data-next",String(i===nextIndex));}
  navUpdate();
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
 return Object.freeze({setPosition,setFollow,clearSelection(){resetSelection();status.hidden=true;if(rows)status.textContent="開始位置と終了位置の歌詞を選択できます。";},destroy});
}
