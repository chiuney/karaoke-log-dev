import {icon} from "./prc-ui-icons.js";
// Mount after the existing feature gate. The explicit registration button,
// not an additional checkbox, is the user's confirmation of the current video.
export function mountVideoPicker(host,{api,recordId,onVideo,canConfirm,allowed,signal,preview,onRegistered,evaluateCandidates,uiActions={}}){
 const panel=document.createElement("section"),status=document.createElement("p"),next=document.createElement("button"),confirm=document.createElement("button"),actions=document.createElement("div");
 panel.className="prc-v15-picker";status.className="prc-simple-status";
 status.setAttribute("role","status");
 actions.className="prc-simple-actions";
 next.type=confirm.type="button";
 next.textContent="別の候補";
 confirm.textContent="この動画で練習する";
 confirm.dataset.videoConfirm="";
 actions.append(next,confirm);
 const retry=document.createElement("button");retry.type="button";retry.className="prc-session-button";retry.textContent="再試行";retry.hidden=true;
 const manual=document.createElement("details"),summary=document.createElement("summary"),url=document.createElement("input"),submit=document.createElement("button"),cancel=document.createElement("button");summary.textContent="動画のURLを貼り付ける";url.type="url";url.placeholder="https://youtu.be/…";url.setAttribute("aria-label","YouTube動画のURL");submit.type=cancel.type="button";submit.textContent="この動画で練習する";cancel.textContent="キャンセル";manual.className="prc-v15-video-url";manual.append(summary,url,submit,cancel);const menu=document.createElement("details"),menuLabel=document.createElement("summary"),openYoutube=document.createElement("a");menu.className="prc-v15-menu";menuLabel.append(icon(document,"more"));menuLabel.setAttribute("aria-label","動画メニュー");openYoutube.textContent="YouTubeで開く";openYoutube.target="_blank";openYoutube.rel="noopener noreferrer";const change=document.createElement('button');change.type='button';change.textContent='動画を変更';change.addEventListener('click',()=>{menu.open=false;manual.open=true;},{signal});const reload=document.createElement('button');reload.type='button';reload.textContent='動画を再読み込み';reload.addEventListener('click',()=>{if(live()&&typeof uiActions.reloadVideo==='function'){menu.open=false;uiActions.reloadVideo(current());}},{signal});const menuItems=document.createElement("div");menuItems.className="prc-video-menu-items";menuItems.append(reload,change,openYoutube);menu.append(menuLabel,menuItems);const heading=document.createElement("h3");heading.className="prc-v16-video-heading";heading.textContent="動画";panel.append(heading,status,actions,retry,menu,manual);host.append(panel);
 let reviews=new Map(),candidates=[],index=0,busy=false,registered=false,disposed=false,failed=false;
 const live=()=>!disposed&&!signal.aborted&&panel.isConnected&&allowed();
 const current=()=>candidates[index];
 function update(){
  const pending=!registered&&!!current();
  actions.hidden=!pending;menu.hidden=!registered||!current();if(!menu.hidden)openYoutube.href='https://www.youtube.com/watch?v='+encodeURIComponent(current());
  retry.hidden=!failed||busy;status.hidden=registered&&status.textContent==="登録済みの動画";
  summary.textContent=registered?"動画を変更":"動画のURLを貼り付ける";
  const canRegisterUrl=typeof uiActions.registerUrl==="function";
  manual.hidden=!canRegisterUrl;change.hidden=!canRegisterUrl;submit.disabled=busy||!canRegisterUrl;
  reload.hidden=typeof uiActions.reloadVideo!=="function";reload.disabled=busy;
  next.hidden=!pending||candidates.length<2;
  confirm.hidden=!pending;
  next.disabled=busy;
  confirm.disabled=busy||!canConfirm(current());
 }
 document.addEventListener("click",e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;},{signal});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&menu.open){menu.open=false;menuLabel.focus();}},{signal});
 const observer=new MutationObserver(update);
 observer.observe(preview,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
 const dispose=()=>{disposed=true;observer.disconnect();panel.remove();};
 signal.addEventListener("abort",dispose,{once:true});
 preview.addEventListener("prc-preview-ready",update,{signal});
 async function show(){
  await onVideo(current(),{registered});
  if(live())status.textContent=registered?"登録済みの動画":(candidates.length>1?`候補 ${index+1}/${candidates.length}：`:"")+(reviews.has(current())?"曲名の表記が異なります。動画が同じ曲か確認してください。":"動画の内容を確認してから登録してください。");
 }
 function notifyRegistered(){
  if(live()&&registered&&typeof onRegistered==="function"){
   try{void Promise.resolve(onRegistered(current())).catch(()=>{});}catch{}
  }
 }
 async function load(){
  if(!live()||busy)return;busy=true;failed=false;reviews.clear();candidates=[];update();status.hidden=false;status.textContent="動画を読み込み中…";
  try{
   const result=await (typeof evaluateCandidates==="function"?api.lookup(recordId,{includeCandidateMetadata:true}):api.lookup(recordId));if(!live())return;
   // Advisory ranking must never add candidates or bypass explicit registration.
   if(result.kind==="candidate"&&typeof evaluateCandidates==="function"&&result.candidateMetadata?.length){
    try{
     const preferred=await evaluateCandidates(result.candidateMetadata);
     if(!live())return;
     if(result.candidateIds.includes(preferred))result.candidateIds=[preferred,...result.candidateIds.filter(id=>id!==preferred)];
    }catch{if(!live())return;}
   }
   if(result.kind==="not_found"){failed=true;status.textContent="練習する動画が見つかりませんでした。";return;}
   registered=result.kind==="registered";reviews=new Map((result.reviewCandidates??[]).map(x=>[x.videoId,x]));candidates=registered?[result.videoId]:result.kind==="review"?[...reviews.keys()]:result.candidateIds;index=0;await show();notifyRegistered();
  }catch{if(live()){candidates=[];failed=true;status.textContent="動画を取得できませんでした。";}}
  finally{busy=false;if(live())update();}
 }
 next.addEventListener("click",async()=>{
  if(!live()||busy||registered||candidates.length<2)return;
  busy=true;index=(index+1)%candidates.length;update();
  try{await show();}catch{if(live())status.textContent="動画を表示できませんでした。";}
  finally{busy=false;if(live())update();}
 },{signal});
 confirm.addEventListener("click",async()=>{
  if(!live()||busy||registered||!current()||!canConfirm(current()))return;
  const selected=current(),review=reviews.get(selected);if(review&&review.expires<=Date.now()){await load();return;}busy=true;update();
  try{
   const result=await (review?api.confirm(recordId,selected,{confirmed:true,expires:review.expires,proof:review.proof}):api.confirm(recordId,selected));if(!live())return;
   registered=true;candidates=[result.videoId];index=0;
   if(result.videoId!==selected)await show();
   if(live())status.textContent=result.videoId===selected?"動画を登録しました。":"先に登録された共通動画を表示しました。";
   notifyRegistered();
  }catch{if(live()){if(review){reviews.clear();candidates=[];failed=true;status.textContent="動画を再取得して確認してください。";}else status.textContent="動画を登録できませんでした。";}}
  finally{busy=false;if(live())update();}
 },{signal});
 cancel.addEventListener("click",()=>{manual.open=false;url.value="";},{signal});
 submit.addEventListener("click",()=>{if(live()&&!submit.disabled&&url.reportValidity()&&url.value.trim())uiActions.registerUrl(url.value.trim(),{registered});},{signal});
 retry.addEventListener("click",()=>{void load();},{signal});
 update();void load();
 return panel;
}
