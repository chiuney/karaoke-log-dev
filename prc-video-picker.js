// Mount only after the existing practice feature gate has passed.
export function mountVideoPicker(host,{api,songId,onVideo,allowed,signal}){
 const panel=document.createElement("section"),status=document.createElement("p"),confirm=document.createElement("button");
 panel.className="prc-card";status.setAttribute("role","status");confirm.type="button";confirm.textContent="この動画を登録する";confirm.hidden=true;
 panel.append(status,confirm);host.prepend(panel);
 let candidate=null,busy=false;
 const live=()=>!signal.aborted&&panel.isConnected&&allowed();
 signal.addEventListener("abort",()=>panel.remove(),{once:true});
 async function load(){
  if(!live()||busy)return;busy=true;status.textContent="動画を確認中…";
  try{
   const result=await api.lookup(songId);if(!live())return;
   if(result.kind==="not_found"){status.textContent="一致する動画が見つかりませんでした。";return;}
   await onVideo(result.videoId);if(!live())return;
   if(result.kind==="registered"){status.textContent="登録済みの動画";return;}
   candidate=result.videoId;confirm.hidden=false;status.textContent="候補動画を確認して登録してください。";
  }catch{if(live())status.textContent="動画を取得できませんでした。";}
  finally{busy=false;}
 }
 confirm.addEventListener("click",async()=>{
  if(!live()||busy||!candidate)return;busy=true;confirm.disabled=true;
  try{const result=await api.confirm(songId,candidate);if(!live())return;await onVideo(result.videoId);if(!live())return;candidate=null;confirm.hidden=true;status.textContent="動画を登録しました。";}
  catch{if(live())status.textContent="動画を登録できませんでした。";}
  finally{busy=false;confirm.disabled=false;}
 },{signal});
 void load();
 return panel;
}
