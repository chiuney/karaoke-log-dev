// Mount inside the existing practice player, only after its feature gate passed.
export function mountVideoPicker(host,{api,recordId,onVideo,canConfirm,allowed,signal,rights,preview}){
 const panel=document.createElement("section"),status=document.createElement("p"),next=document.createElement("button"),confirm=document.createElement("button"),label=document.createElement("label"),accept=document.createElement("input");
 const actions=document.createElement("div");actions.className="prc-options";
 panel.className="prc-card";status.setAttribute("role","status");
 next.type=confirm.type="button";next.textContent="別の候補";confirm.textContent="この動画を登録する";
 label.className="prc-inline";accept.type="checkbox";label.append(accept," 内容を確認し、この曲の動画として登録します");
 actions.append(next,confirm);panel.append(status,label,actions);host.prepend(panel);
 let candidates=[],index=0,busy=false,registered=false,disposed=false;
 const live=()=>!disposed&&!signal.aborted&&panel.isConnected&&allowed();
 const current=()=>candidates[index];
 function update(reset=false){
  if(reset||!canConfirm(current()))accept.checked=false;
  const pending=!registered&&!!current();
  label.hidden=!pending;next.hidden=!pending||candidates.length<2;confirm.hidden=!pending;
  accept.disabled=busy||!canConfirm(current());next.disabled=busy;confirm.disabled=busy||!accept.checked||!canConfirm(current());
 }
 const observer=new MutationObserver(()=>update());
 observer.observe(preview,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
 const dispose=()=>{disposed=true;observer.disconnect();panel.remove();};
 signal.addEventListener("abort",dispose,{once:true});
 rights.addEventListener("change",()=>update(true),{signal});
 preview.addEventListener("prc-preview-ready",()=>update(),{signal});
 accept.addEventListener("change",()=>update(),{signal});
 async function show(){
  update(true);
  await onVideo(current());
  if(live())status.textContent=registered?"登録済みの動画":`候補 ${index+1}/${candidates.length}：動画の内容を確認してください。`;
 }
 async function load(){
  if(!live()||busy)return;busy=true;update();status.textContent="動画を確認中…";
  try{
   const result=await api.lookup(recordId);if(!live())return;
   if(result.kind==="not_found"){status.textContent="一致する動画が見つかりませんでした。";return;}
   registered=result.kind==="registered";candidates=registered?[result.videoId]:result.candidateIds;index=0;await show();
  }catch{if(live()){candidates=[];status.textContent="動画を取得できませんでした。";}}
  finally{busy=false;if(live())update();}
 }
 next.addEventListener("click",async()=>{
  if(!live()||busy||registered||candidates.length<2)return;
  busy=true;index=(index+1)%candidates.length;
  try{await show();}catch{if(live())status.textContent="動画を表示できませんでした。";}
  finally{busy=false;if(live())update();}
 },{signal});
 confirm.addEventListener("click",async()=>{
  if(!live()||busy||registered||!current()||!accept.checked||!canConfirm(current()))return;
  const selected=current();busy=true;update();
  try{
   const result=await api.confirm(recordId,selected);if(!live())return;
   registered=true;candidates=[result.videoId];index=0;
   if(result.videoId!==selected)await show();
   if(live())status.textContent=result.videoId===selected?"動画を登録しました。":"先に登録された共通動画を表示しました。";
  }catch{if(live())status.textContent="動画を登録できませんでした。";}
  finally{busy=false;if(live())update(true);}
 },{signal});
 update();void load();
 return panel;
}
