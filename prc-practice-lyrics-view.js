import {icon} from "./prc-ui-icons.js";
import {activeLyricIndex,intervalFromLyricRows} from "./prc-practice-core.js";

// Presentation and explicit range selection only. The caller still owns
// authorization, clock, alignment and the actual player/interval controller.
export function mountPracticeLyrics({host,rows=null,plain=null,duration,offsetMs=0,allowed,onSection,onSeekPhrase=null,canSeekPhrase=()=>true,canSelectSection=()=>true,onSelectionCancel=()=>{},controlsHost=null,initialFollow=true}={}){
 if(!host?.ownerDocument||typeof allowed!=="function"||typeof onSection!=="function"||
    !Number.isFinite(duration)||duration<=0||!Number.isSafeInteger(offsetMs))throw Error("INVALID_LYRIC_VIEW");
 const valid=()=>{try{return allowed()===true;}catch{return false;}};
 if(!valid())throw Error("LYRIC_VIEW_NOT_AUTHORIZED");
 if(rows!==null&&(!Array.isArray(rows)||!rows.length||rows.some((r,i)=>!r||!Number.isSafeInteger(r.timeMs)||r.timeMs<0||
   i>0&&r.timeMs<=rows[i-1].timeMs||!Array.isArray(r.lines)||r.lines.some(t=>typeof t!=="string"))))throw Error("INVALID_LYRIC_ROWS");
 if(plain!==null&&typeof plain!=="string")throw Error("INVALID_LYRIC_TEXT");
 const doc=host.ownerDocument,section=doc.createElement("section");
 section.className="prc-lyrics prc-uiux-lyrics";section.setAttribute("aria-label","歌詞");
 const heading=doc.createElement("h3");heading.textContent="歌詞";section.append(heading);
 let disposed=false,current=-1,first=null,last=null,selecting=false,follow=initialFollow===true,followBeforeSelection=true,list=null,followButton=null,externalControls=null,returnButton=null,previous=null,next=null,confirm=null,cancel=null,suppressClickUntil=0;
 const buttons=new Map(),controller=new AbortController();
 const status=doc.createElement("p");status.className="prc-session-hint";status.setAttribute("role","status");status.hidden=true;
 const button=(label,className="prc-session-button")=>{const b=doc.createElement("button");b.type="button";b.className=className;b.textContent=label;return b;};
 const permitted=()=>{try{return !disposed&&valid()&&canSelectSection()===true;}catch{return false;}};
 const eligible=i=>buttons.has(i)&&rows[i].timeMs+offsetMs>=0&&rows[i].timeMs+offsetMs<duration*1000;
 const indices=()=>[...buttons.keys()];
 function resetSelection(){
  first=last=null;
  for(const b of buttons.values())b.setAttribute("aria-pressed","false");
 }
 function endSelection(notify=false){
  const wasSelecting=selecting;selecting=false;resetSelection();if(wasSelecting)follow=followBeforeSelection;
  status.hidden=true;status.textContent="";render();
  if(wasSelecting&&notify)onSelectionCancel();
 }
 function select(index){
  if(!selecting||!permitted()||!eligible(index)||Date.now()<suppressClickUntil)return;
  if(first===null||last!==null){first=index;last=null;}else last=index;
  const lo=Math.min(first,last??first),hi=Math.max(first,last??first);
  for(const [i,b] of buttons)b.setAttribute("aria-pressed",String(i>=lo&&i<=hi));
  status.textContent=last===null?"終了フレーズを選択、または1フレーズのまま確定できます。":"選択した範囲を確定してください。";
  renderControls();
 }
 function commitSelection(){
  if(!selecting||!permitted()||first===null)return;
  let interval;
  try{interval=intervalFromLyricRows({rows,first:Math.min(first,last??first),last:Math.max(first,last??first),offsetMs,duration});}
  catch{status.textContent="この歌詞から区間を設定できません。";return;}
  try{
   if(onSection(interval)===false)throw Error("LYRIC_SECTION_REJECTED");
   endSelection(false);
  }catch{status.textContent="練習区間を設定できませんでした。";}
 }
 function navAllowed(){try{return !disposed&&!selecting&&valid()&&typeof onSeekPhrase==="function"&&canSeekPhrase()===true;}catch{return false;}}
 function targetFor(delta){const eligibleIndices=indices().filter(eligible);return delta<0?eligibleIndices.filter(i=>i<current).pop():eligibleIndices.find(i=>i>current);}
 function move(delta){if(!navAllowed())return;const target=targetFor(delta);if(target===undefined)return;if(onSeekPhrase({index:target,timeMs:rows[target].timeMs+offsetMs})!==false)setFollow(true);}
 function renderControls(){
  if(!rows)return;
  followButton.textContent=follow?"自動追従：オン":"自動追従：オフ";followButton.setAttribute("aria-pressed",String(follow));followButton.disabled=selecting;
  returnButton.hidden=follow||selecting;previous.hidden=next.hidden=selecting||typeof onSeekPhrase!=="function";previous.disabled=!navAllowed()||targetFor(-1)===undefined;next.disabled=!navAllowed()||targetFor(1)===undefined;
  confirm.hidden=cancel.hidden=!selecting;confirm.disabled=first===null||!permitted();
  for(const [i,b] of buttons){const available=selecting&&permitted()&&eligible(i);b.disabled=selecting&&!available;b.tabIndex=available?0:-1;b.setAttribute("aria-disabled",String(!available));}
 }
 function render(){
  if(!rows||disposed)return;
  const all=indices(),before=all.filter(i=>i<current).pop(),after=all.filter(i=>i>current).slice(0,2);
  list.setAttribute("data-follow",String(follow));list.setAttribute("data-selecting",String(selecting));
  for(const [i,b] of buttons){
   b.hidden=follow&&!selecting&&i!==current&&i!==before&&!after.includes(i);b.style.display=b.hidden?"none":"block";
   b.setAttribute("data-next",String(after.includes(i)));b.setAttribute("data-previous",String(i===before));
   if(i===current){b.setAttribute("aria-current","true");b.style.fontWeight="700";}else{b.removeAttribute("aria-current");b.style.removeProperty("font-weight");}
  }
  if(follow&&!selecting)list.scrollTop=0;
  renderControls();
 }
 function setFollow(v){
  if(!rows||disposed||!valid()||selecting)return;
  const old=follow;follow=v===true;if(old===follow){renderControls();return;}
  render();
  // Keep the viewed phrase at the same place when opening the full scroll list.
  if(!follow&&old){const b=buttons.get(current)??buttons.get(indices().find(i=>i>current));if(b)list.scrollTop=Math.max(0,b.offsetTop-44);}
 }
 function beginSelection(){
  if(!rows||!permitted()||selecting)return false;
  followBeforeSelection=follow;setFollow(false);selecting=true;resetSelection();status.hidden=false;status.textContent="最初のフレーズを選んでください。";render();
  return true;
 }
 if(rows){
  list=doc.createElement("div");list.className="prc-lyrics-lines";
  for(let i=0;i<rows.length;i++){
   if(!rows[i].lines.length)continue;
   const b=button(rows[i].lines.join("\n"),"prc-lyrics-line");b.setAttribute("aria-pressed","false");
   Object.assign(b.style,{width:"100%",minHeight:"44px",whiteSpace:"pre-wrap",textAlign:"center",overflowWrap:"anywhere",font:"inherit"});
   b.addEventListener("click",()=>select(i),{signal:controller.signal});buttons.set(i,b);list.append(b);
  }
  followButton=button("自動追従：オン","prc-session-button prc-lyrics-follow");
  followButton.addEventListener("click",()=>setFollow(!follow),{signal:controller.signal});
  returnButton=button("再生位置に戻る");returnButton.addEventListener("click",()=>setFollow(true),{signal:controller.signal});
  previous=button("","prc-v15-lyric-nav");next=button("","prc-v15-lyric-nav");
  previous.append(icon(doc,"up"));next.append(icon(doc,"down"));previous.setAttribute("aria-label","前の歌詞へ移動");next.setAttribute("aria-label","次の歌詞へ移動");
  previous.addEventListener("click",()=>move(-1),{signal:controller.signal});next.addEventListener("click",()=>move(1),{signal:controller.signal});
  const nav=doc.createElement("div");nav.className="prc-uiux-lyrics-nav";nav.append(previous,returnButton,next);
  confirm=button("歌詞範囲を確定");cancel=button("キャンセル");
  confirm.addEventListener("click",commitSelection,{signal:controller.signal});cancel.addEventListener("click",()=>endSelection(true),{signal:controller.signal});
  const selectionActions=doc.createElement("div");selectionActions.className="prc-uiux-lyric-actions";selectionActions.append(cancel,confirm);
  // Scrolling only changes follow mode; it NEVER issues a player seek.
  list.addEventListener("wheel",()=>setFollow(false),{passive:true,signal:controller.signal});
  let touch=null;
  list.addEventListener("touchstart",e=>{touch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;},{passive:true,signal:controller.signal});
  list.addEventListener("touchmove",e=>{const point=e.touches[0];if(touch&&point&&Math.abs(point.clientY-touch.y)>12){setFollow(false);suppressClickUntil=Date.now()+500;}},{passive:true,signal:controller.signal});
  list.addEventListener("touchend",()=>{touch=null;},{passive:true,signal:controller.signal});list.addEventListener("touchcancel",()=>{touch=null;},{signal:controller.signal});
  const details=doc.createElement("details"),summary=doc.createElement("summary");details.className="prc-v15-lyrics-follow-settings";summary.textContent="歌詞の表示操作";details.append(summary,followButton);
  section.append(list,nav,status,selectionActions);
  if(controlsHost){externalControls=doc.createElement("div");externalControls.className="prc-v15-display-controls";externalControls.append(followButton);controlsHost.append(externalControls);}else section.append(details);
 }else{
  const p=doc.createElement("p");p.className="prc-uiux-plain-lyrics";p.style.whiteSpace="pre-wrap";p.textContent=plain||"歌詞がありません。";section.append(p);
 }
 host.append(section);
 function destroy(){if(disposed)return;disposed=true;controller.abort();buttons.clear();externalControls?.remove();section.remove();}
 function setPosition(videoTime){
  if(disposed||!valid()){destroy();return;}
  if(!rows)return;
  const idx=Number.isFinite(videoTime)&&videoTime>=0&&videoTime<=duration?activeLyricIndex(rows,videoTime,offsetMs):-1;
  if(selecting&&!permitted())endSelection(true);
  if(idx===current){renderControls();return;}
  current=idx;render();
 }
 render();
 return Object.freeze({setPosition,setFollow,getFollow:()=>follow,beginSelection,cancelSelection:()=>endSelection(true),clearSelection:()=>endSelection(true),destroy});
}
