// Mount after the existing feature gate. The explicit registration button,
// not an additional checkbox, is the user's confirmation of the current video.
export function mountVideoPicker(host,{api,recordId,onVideo,canConfirm,allowed,signal,preview,onRegistered}){
 const panel=document.createElement("section"),status=document.createElement("p"),next=document.createElement("button"),confirm=document.createElement("button"),actions=document.createElement("div");
 status.className="prc-simple-status";
 status.setAttribute("role","status");
 actions.className="prc-simple-actions";
 next.type=confirm.type="button";
 next.textContent="別の候補";
 confirm.textContent="この動画で練習する";
 confirm.dataset.videoConfirm="";
 actions.append(next,confirm);
 const retry=document.createElement("button");retry.type="button";retry.className="prc-session-button";retry.textContent="再試行";retry.hidden=true;
 panel.append(status,actions,retry);host.append(panel);
 let candidates=[],index=0,busy=false,registered=false,disposed=false,failed=false;
 const live=()=>!disposed&&!signal.aborted&&panel.isConnected&&allowed();
 const current=()=>candidates[index];
 function update(){
  const pending=!registered&&!!current();
  actions.hidden=!pending;
  retry.hidden=!failed||busy;
  next.hidden=!pending||candidates.length<2;
  confirm.hidden=!pending;
  next.disabled=busy;
  confirm.disabled=busy||!canConfirm(current());
 }
 const observer=new MutationObserver(update);
 observer.observe(preview,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
 const dispose=()=>{disposed=true;observer.disconnect();panel.remove();};
 signal.addEventListener("abort",dispose,{once:true});
 preview.addEventListener("prc-preview-ready",update,{signal});
 async function show(){
  await onVideo(current());
  if(live())status.textContent=registered?"登録済みの動画":(candidates.length>1?`候補 ${index+1}/${candidates.length}：`:"")+"動画の内容を確認してから登録してください。";
 }
 function notifyRegistered(){
  if(live()&&registered&&typeof onRegistered==="function"){
   try{void Promise.resolve(onRegistered(current())).catch(()=>{});}catch{}
  }
 }
 async function load(){
  if(!live()||busy)return;busy=true;failed=false;update();status.textContent="動画を読み込み中…";
  try{
   const result=await api.lookup(recordId);if(!live())return;
   if(result.kind==="not_found"){failed=true;status.textContent="練習する動画が見つかりませんでした。";return;}
   registered=result.kind==="registered";candidates=registered?[result.videoId]:result.candidateIds;index=0;await show();notifyRegistered();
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
  const selected=current();busy=true;update();
  try{
   const result=await api.confirm(recordId,selected);if(!live())return;
   registered=true;candidates=[result.videoId];index=0;
   if(result.videoId!==selected)await show();
   if(live())status.textContent=result.videoId===selected?"動画を登録しました。":"先に登録された共通動画を表示しました。";
   notifyRegistered();
  }catch{if(live())status.textContent="動画を登録できませんでした。";}
  finally{busy=false;if(live())update();}
 },{signal});
 retry.addEventListener("click",()=>{void load();},{signal});
 update();void load();
 return panel;
}
