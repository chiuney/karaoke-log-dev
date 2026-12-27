import {createPracticeVideoClient} from "./prc-video-client.js";
import {mountVideoPicker} from "./prc-video-picker.js";
export function connectPracticeVideo({client,projectOrigin,host,songId,allowed,signal}){
 if(!allowed()||signal.aborted||!songId)return;
 const api=createPracticeVideoClient(client,projectOrigin+"/functions/v1/prc-shared-video-test",projectOrigin);
 return mountVideoPicker(host,{api,songId,allowed,signal,onVideo(id){
  if(!allowed()||signal.aborted)throw Error("forbidden");
  const input=host.querySelector("[data-yt-id]"),open=host.querySelector("[data-yt-open]"),rights=host.querySelector("[data-yt-rights]");
  if(!input||!open||!rights)throw Error("player_unavailable");
  input.value=id;
  if(rights.checked)open.click();
  else rights.focus();
 }});
}
