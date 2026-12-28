import {createPracticeVideoClient,getPracticeVideoEndpoint} from "./prc-video-client.js";
import {mountVideoPicker} from "./prc-video-picker.js";
export function connectPracticeVideo({client,projectOrigin,host,recordId,allowed,signal}){
 const endpoint=getPracticeVideoEndpoint(projectOrigin);
 if(!endpoint||!allowed()||signal.aborted||!recordId)return;
 const input=host.querySelector("[data-yt-id]"),open=host.querySelector("[data-yt-open]"),rights=host.querySelector("[data-yt-rights]"),preview=host.querySelector("[data-yt-direct]"),close=host.querySelector("[data-yt-close]");
 const card=input?.closest(".prc-card");
 if(!card||!open||!rights||!preview||!close)throw Error("player_unavailable");
 const api=createPracticeVideoClient(client,endpoint,projectOrigin);
 // The supplied ID is read-only; the current candidate is the only one the
 // existing player may render for this shared-registration flow.
 input.readOnly=true;input.closest("label").hidden=true;open.disabled=true;
 let selected=null,loadedFrame=null;
 preview.addEventListener("load",event=>{
  if(event.target===preview.querySelector("iframe")){loadedFrame=event.target;preview.dispatchEvent(new Event("prc-preview-ready"));}
 },{capture:true,signal});
 const active=()=>allowed()&&!signal.aborted&&card.isConnected;
 const canConfirm=id=>{
  if(!id||!active()||!rights.checked||preview.hidden||selected!==id||input.value!==id)return false;
  const frame=preview.querySelector("iframe");if(!frame||!frame.isConnected||loadedFrame!==frame)return false;
  try{const url=new URL(frame.src);return url.origin==="https://www.youtube.com"&&url.pathname==="/embed/"+id;}catch{return false;}
 };
 function setOpen(){open.disabled=!active()||!rights.checked||!selected;}
 rights.addEventListener("change",setOpen,{signal});
 return mountVideoPicker(card,{api,recordId,allowed:active,signal,rights,preview,canConfirm,onVideo(id){
  if(!active())throw Error("forbidden");
  loadedFrame=null;close.click();selected=id;input.value=id;setOpen();
  if(rights.checked)open.click();
  else rights.focus();
 }});
}
