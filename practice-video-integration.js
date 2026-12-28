import {createPracticeVideoClient,getPracticeVideoEndpoint} from "./prc-video-client.js";
import {mountVideoPicker} from "./prc-video-picker.js?v=rev215-practice-ui-v2";
import {preparePracticePitch,mountPracticePitch} from "./prc-practice-pitch.js?v=prc-pitch-v1";

export function installPracticeVideoStyles(doc=document){
 if(doc.getElementById("prc-simple-styles"))return;
 const style=doc.createElement("style");
 style.id="prc-simple-styles";
 style.textContent=`
 .prc-simple-header #practice-song-context{margin-top:14px;color:var(--ink);font-size:17px;font-weight:var(--font-semibold);line-height:1.5;overflow-wrap:anywhere}
 .prc-simple{max-width:var(--page-max,720px);margin:0 auto;padding:16px;color:var(--ink,#22312e)}
 .prc-simple-card{background:var(--card,#fff);border:1px solid var(--line,#dce2da);border-radius:var(--radius-card,12px);padding:12px;overflow:hidden}
 .prc-simple-player{overflow:hidden;border-radius:var(--radius-control,8px);background:#171717}
 .prc-simple-player iframe{display:block;width:100%;height:auto;min-height:200px;aspect-ratio:16/9;border:0}
 .prc-simple-status{margin:12px 0 0;color:var(--muted,#5e6c66);font-size:var(--font-caption,12px);line-height:1.6;overflow-wrap:anywhere}
 .prc-simple-status:first-child{margin-top:0}\n .prc-simple-player:not([hidden])+section .prc-simple-status{margin-top:12px}
 .prc-simple-actions{display:flex;gap:8px;margin-top:12px}
 .prc-simple-actions button{min-height:44px;flex:1;min-width:0;border:1px solid var(--line,#dce2da);border-radius:var(--radius-control,8px);padding:9px 10px;color:var(--ink,#22312e);background:var(--card,#fff);font:inherit;font-weight:var(--font-semibold,600);cursor:pointer;overflow-wrap:anywhere}
 .prc-simple-actions button[data-video-confirm]{background:var(--accent,#376e65);color:var(--on-accent,#fff);border-color:var(--accent,#376e65)}
 .prc-simple-actions button:disabled{opacity:.55;cursor:default}
 .prc-simple-actions button:focus-visible{outline:2px solid var(--accent,#376e65);outline-offset:2px}
 .prc-simple-pitch{display:block;width:100%;background:var(--surface-accent,#eef2ef);border-radius:var(--radius-control,8px);margin-bottom:12px;overflow:hidden}
 .prc-simple-pitch .prc-note{fill:#526f64}
 .prc-simple-pitch .prc-note.active{fill:#244b43;stroke:#fff;stroke-width:1}
 .prc-simple [hidden]{display:none!important}
 `;
 doc.head.append(style);
}

// Same fixed cross-origin player and permissions as the previous preview.
// A standard embed is displayed automatically but never starts playback.
export function createPracticeVideoFrame(doc,id,pitch=null){
 if(typeof id!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(id))throw Error("invalid_video");
 const frame=doc.createElement("iframe");
 frame.title="YouTube公式プレイヤー";
 frame.referrerPolicy="strict-origin-when-cross-origin";
 frame.setAttribute("sandbox","allow-scripts allow-same-origin");
 frame.setAttribute("allow","encrypted-media; picture-in-picture; fullscreen");
 frame.allowFullscreen=true;
 const url=new URL("https://www.youtube.com/embed/"+id+"?autoplay=0&controls=1&playsinline=1");
 if(pitch){if(pitch.origin!=="https://chiuney.github.io"||!Number.isSafeInteger(pitch.widgetId)||pitch.widgetId<1)throw Error("invalid_sync");
  url.searchParams.set("enablejsapi","1");url.searchParams.set("origin",pitch.origin);url.searchParams.set("widgetid",String(pitch.widgetId));
 }
 frame.src=url.href;
 return frame;
}

export function connectPracticeVideo({client,projectOrigin,host,recordId,allowed,signal,pitchLookup}){
 const endpoint=getPracticeVideoEndpoint(projectOrigin);
 if(!endpoint||!allowed()||signal.aborted||!recordId)return;
 const api=createPracticeVideoClient(client,endpoint,projectOrigin);
 const doc=host.ownerDocument;
 installPracticeVideoStyles(doc);
 const section=doc.createElement("section");
 section.className="prc-simple";
 section.setAttribute("aria-label","YouTube動画");
 const card=doc.createElement("div"),preview=doc.createElement("div");
 card.className="prc-simple-card";
 preview.className="prc-simple-player";
 preview.hidden=true;
 card.append(preview);section.append(card);host.append(section);
 let selected=null,loadedFrame=null,disposePitch=null;
 const active=()=>allowed()&&!signal.aborted&&card.isConnected;
 const canConfirm=id=>{
  if(!id||!active()||preview.hidden||selected!==id)return false;
  const frame=preview.querySelector("iframe");
  if(!frame||!frame.isConnected||loadedFrame!==frame)return false;
  try{const url=new URL(frame.src);return url.origin==="https://www.youtube.com"&&url.pathname==="/embed/"+id&&url.searchParams.get("autoplay")==="0";}catch{return false;}
 };
 signal.addEventListener("abort",()=>{disposePitch?.();disposePitch=null;selected=loadedFrame=null;preview.replaceChildren();section.remove();},{once:true});
 return mountVideoPicker(card,{api,recordId,allowed:active,signal,preview,canConfirm,onVideo(id){
  if(!active())throw Error("forbidden");
  disposePitch?.();disposePitch=null;
  const pitch=preparePracticePitch(doc,id,pitchLookup);
  const frame=createPracticeVideoFrame(doc,id,pitch);
  selected=id;loadedFrame=null;
  frame.addEventListener("load",()=>{
   if(active()&&frame===preview.querySelector("iframe")&&selected===id){
    loadedFrame=frame;
    preview.dispatchEvent(new Event("prc-preview-ready"));
   }
  },{signal});
  preview.hidden=false;
  if(pitch)disposePitch=mountPracticePitch({doc,card,frame,videoId:id,pitch,allowed:()=>active()&&selected===id&&preview.querySelector("iframe")===frame});
  preview.replaceChildren(frame);
 }});
}
