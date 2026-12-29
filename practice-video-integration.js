import {createPracticeVideoClient,getPracticeVideoEndpoint} from "./prc-video-client.js";
import {mountVideoPicker} from "./prc-video-picker.js?v=ux15-layout3";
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
 .prc-session-host{margin-top:16px;border-top:1px solid var(--line,#dce2da);padding-top:12px}
 .prc-session-panel h3,.prc-session-lyrics h3{font-size:16px;margin:0 0 8px}
 .prc-session-clock{font-variant-numeric:tabular-nums;color:var(--muted,#5e6c66);margin:8px 0}
 .prc-session-range,.prc-session-options{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
 .prc-session-range button,.prc-session-options label{flex:1 1 120px}
 .prc-session-button,.prc-session-options select,.prc-lyrics-line{min-height:44px;border:1px solid var(--line,#dce2da);border-radius:var(--radius-control,8px);padding:8px;color:var(--ink,#22312e);background:var(--card,#fff);font:inherit;overflow-wrap:anywhere}
 .prc-session-panel>button,.prc-session-options select,.prc-session-fallback,.prc-lyrics-choices button{display:block;width:100%}
 .prc-session-panel>button[aria-pressed=true],.prc-lyrics-line[aria-pressed=true]{background:var(--surface-accent,#eef2ef);border-color:var(--accent,#376e65)}
 .prc-session-button:disabled,.prc-session-options select:disabled{opacity:.5}
 .prc-lyrics-line[aria-current=true]{color:var(--accent,#376e65);background:var(--surface-accent,#eef2ef)}
 .prc-lyrics-choices{display:grid;gap:6px;margin:8px 0}
 .prc-session-lyrics{margin-top:16px}
 .prc-session-fallback{margin-top:12px}
 /* Candidate-only responsive controls; ordinary player selectors are unchanged. */
 .prc-session-host{display:flex;flex-direction:column;gap:16px}
 .prc-owner-trial .prc-session-button{width:100%;min-height:44px}
 .prc-owner-trial .prc-session-button[aria-pressed=true]{background:var(--surface-accent,#eaf0eb);border-color:var(--accent,#376e65)}
 .prc-session-panel,.prc-storage,.prc-session-panel *,.prc-storage *{box-sizing:border-box;min-width:0}
 .prc-session-panel h3,.prc-storage h3{font-size:var(--font-heading,18px);margin:0 0 8px;color:var(--ink,#22312e)}
 .prc-session-clock{font-size:var(--font-score,16px);font-weight:var(--font-semibold,600);margin:0 0 12px}
 .prc-session-hint{margin:0;color:var(--muted,#5e6c66);font-size:var(--font-caption,12px);line-height:1.5}
 .prc-session-range,.prc-session-options,.prc-storage-actions,.prc-storage-row-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 .prc-session-panel .prc-session-button,.prc-storage .prc-session-button,.prc-session-fallback,.prc-session-panel select{font-size:var(--font-body,15px);width:100%;min-height:44px;line-height:1.4;cursor:pointer}
 .prc-session-panel .prc-session-button:disabled,.prc-storage .prc-session-button:disabled,.prc-session-panel select:disabled{cursor:default;opacity:.55}
 .prc-session-panel button:focus-visible,.prc-session-panel select:focus-visible,.prc-storage button:focus-visible,.prc-session-fallback:focus-visible{outline:2px solid var(--accent,#376e65);outline-offset:2px}
 .prc-session-panel [data-prc-boundary]{font-variant-numeric:tabular-nums;text-align:center;background:var(--surface-subtle,#f8faf7);font-weight:var(--font-semibold,600)}
 .prc-session-panel>.prc-session-clear{width:auto;border:0;background:transparent;color:var(--accent,#376e65);display:block;margin:0 0 4px auto;padding:8px 4px}
 .prc-session-panel [data-prc-repeat]:not(:disabled){background:var(--accent,#376e65);border-color:var(--accent,#376e65);color:var(--on-accent,#fff);font-weight:var(--font-semibold,600)}
 .prc-session-panel [data-prc-repeat][aria-pressed=true]{background:var(--surface-accent,#eaf0eb);border-color:var(--accent,#376e65);color:var(--accent,#376e65)}
 .prc-session-options{margin:12px 0 0}
 .prc-session-options label{font-size:var(--font-caption,12px);color:var(--muted,#5e6c66);display:grid;gap:4px}
 .prc-session-options select{margin:0}
 .prc-storage{border-top:1px solid var(--line,#dce2da);padding-top:16px}
 .prc-storage-list{display:grid;gap:8px;margin-top:12px}
 .prc-storage-settings,.prc-storage-empty,.prc-storage-confirm{font-size:var(--font-caption,12px);margin:0;color:var(--muted,#5e6c66);line-height:1.5}
 .prc-storage-row{display:grid;gap:8px}
 .prc-storage-row .prc-storage-pick{font-variant-numeric:tabular-nums;text-align:left;font-weight:var(--font-semibold,600)}
 .prc-storage-row .prc-storage-pick[aria-pressed=true]{background:var(--surface-accent,#eaf0eb);color:var(--accent,#376e65);border-color:var(--accent,#376e65)}
 .prc-storage-confirm{grid-column:1/-1}
 .prc-storage-danger{color:#a23935!important}
 .prc-session-lyrics{border-top:1px solid var(--line,#dce2da);padding-top:16px}
 .prc-session-lyrics p{overflow-wrap:anywhere}
 .prc-session-lyrics .prc-lyrics-line{border-color:transparent;background:transparent}
 .prc-session-lyrics .prc-lyrics-line[aria-current=true]{color:var(--accent,#376e65);background:var(--surface-accent,#eaf0eb)}
 .prc-session-lyrics .prc-lyrics-line[aria-pressed=true]{border-color:var(--accent,#376e65)}
 .prc-session-lyrics .prc-lyrics-follow{width:auto;color:var(--accent,#376e65)}
 .prc-session-fallback{margin:0;background:transparent;color:var(--accent,#376e65);border-color:transparent}
 @media(max-width:360px){.prc-storage-row-actions{grid-template-columns:minmax(0,1fr)}}

 /* v1.5 layout: compact, scoped to the actual practice screen. */
 .prc-simple-header{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:0 12px}
 .prc-simple-header .prc-back{font-size:12px;line-height:1.3}
 .prc-simple-header h1{font-size:18px;margin:0;white-space:nowrap;text-align:center}
 .prc-simple-header #practice-song-context,.prc-simple-header .prc-v15-song-picker{grid-column:1/-1;margin:0;min-height:60px;width:100%;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);font:inherit;font-weight:600;overflow-wrap:anywhere}
 .prc-simple-header #practice-youtube-search{grid-column:1/-1;font-size:13px;color:var(--accent)}
 body:has(.prc-simple-player:not([hidden])) #practice-youtube-search{display:none}
 .prc-simple{padding:8px 12px 16px}
 .prc-simple-card:has(.prc-session-host){display:grid;gap:8px;background:none;border:0;padding:0;overflow:visible}
 .prc-simple-card:has(.prc-session-host)>.prc-session-host{order:0;margin:0;padding:0;border:0;gap:8px}
 .prc-simple-card:has(.prc-session-host)>.prc-simple-player{order:2}
 .prc-simple-card:has(.prc-session-host)>.prc-v15-picker{order:3}
 .prc-session-panel{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 8px}
 .prc-session-panel>*{grid-column:1/-1;min-width:0}
 .prc-session-panel .prc-session-lyrics{margin:0;padding:8px;border:0;text-align:center;background:var(--card);border-radius:8px}
 .prc-session-lyrics p{margin:0;font-size:13px;line-height:1.5}
 .prc-session-panel .prc-session-clock{grid-column:1;margin:0;text-align:left;font-size:12px;font-weight:400}
 .prc-session-panel .prc-session-options{grid-column:2;margin:0;display:block}
 .prc-session-panel .prc-session-options label:has(select[aria-label="助走"]){display:none}
 .prc-session-panel .prc-session-options label{display:flex;align-items:center;gap:4px}
 .prc-session-panel .prc-session-options select{width:auto;min-width:64px;padding:4px;font-size:13px}
 .prc-v15-seek-wrap{position:relative;min-width:0}
 .prc-v15-seek{display:block;width:100%;height:44px;margin:0;accent-color:var(--accent);box-sizing:border-box}
 .prc-v15-markers{position:absolute;left:9px;right:9px;top:29px;height:8px;pointer-events:none;color:var(--accent)}
 .prc-v15-band{position:absolute;top:2px;height:4px;background:currentColor;opacity:.35;border-radius:2px}
 .prc-v15-marker{position:absolute;top:0;height:8px;width:2px;background:currentColor;transform:translateX(-50%)}
 .prc-v15-transport{display:grid;grid-template-columns:1fr 54px 1fr;align-items:center;gap:12px;justify-items:center;margin:0 0 8px}
 .prc-session-panel .prc-v15-transport button{width:auto;min-width:64px;padding:6px 8px;min-height:44px;background:transparent;border:0;color:var(--accent);font-size:13px}
 .prc-session-panel .prc-v15-transport .prc-v15-play{width:54px;min-width:54px;height:54px;border-radius:50%;background:var(--accent);color:var(--on-accent);font-size:13px;font-weight:600}
 .prc-session-panel h3{margin:0;font-size:15px}
 .prc-session-panel .prc-session-range{margin:0;gap:4px}
 .prc-session-range:has([data-prc-boundary="end"][hidden]){grid-template-columns:1fr}
 .prc-session-panel .prc-session-clear{margin:0 0 0 auto}
 .prc-session-panel .prc-simple-status,.prc-session-range-status{margin:0;font-size:12px}
 .prc-v15-adjust summary,.prc-v15-video-url summary{min-height:44px;display:flex;align-items:center;color:var(--accent);cursor:pointer}
 .prc-v15-adjust-row{display:grid;grid-template-columns:1fr 64px 64px;align-items:center;gap:8px}
 .prc-v15-video-url input{width:100%;min-height:44px;font:inherit;padding:8px;border:1px solid var(--line);border-radius:8px}
 .prc-v15-video-url button{min-height:44px;margin-top:8px}
 .prc-v15-lyric-nav{min-height:44px;width:44px;border:0;background:transparent;color:var(--accent)}
 .prc-v15-lyric-guide{font-size:12px;color:var(--muted);margin:0}
 .prc-owner-trial{display:grid;gap:4px;background:var(--surface-accent);border-radius:8px;padding:8px}
 .prc-owner-trial .prc-simple-status{margin:0}
 .prc-session-fallback{font-size:12px;min-height:44px}
 .prc-v15-picker{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 8px}
 .prc-v15-picker>*{grid-column:1/-1}
 .prc-v15-picker>.prc-simple-status{grid-column:1;margin:0}
 .prc-v15-picker>.prc-v15-menu{grid-column:2;grid-row:1;justify-self:end}
 .prc-v15-menu summary{list-style:none;display:grid;place-items:center;min-width:44px;min-height:44px;font-size:24px;cursor:pointer}
 .prc-v15-menu summary::-webkit-details-marker{display:none}
 .prc-v15-menu a{display:block;color:var(--accent);min-height:44px;padding:8px}
 .prc-v15-picker .prc-v15-video-url{grid-column:1/-1}

 /* Mock v1.5: control card and video heading, independent of lyric availability. */
 .prc-session-panel{background:var(--card);border-radius:10px;padding:12px;grid-template-columns:1fr;gap:4px}
 .prc-session-panel .prc-session-lyrics{background:var(--paper);margin:-12px -12px 4px;padding:12px;border-radius:0}
 .prc-session-panel .prc-session-clock{grid-column:1;text-align:right}
 .prc-session-panel .prc-session-options{grid-column:1;grid-row:4;justify-self:start;z-index:1;max-width:64px}
 .prc-session-panel .prc-session-options label{font-size:0}
 .prc-session-panel .prc-session-options select{font-size:13px;min-width:58px}
 .prc-v15-transport{grid-row:4;grid-column:1;grid-template-columns:64px 1fr 54px 1fr 64px;gap:4px}
 .prc-v15-transport button:first-child{grid-column:2}
 .prc-v15-transport button:nth-child(2){grid-column:3}
 .prc-v15-transport button:last-child{grid-column:4}
 .prc-session-panel h3{border-top:1px solid var(--line);padding-top:8px;font-weight:500;grid-row:5;padding-right:112px}
 .prc-session-panel>.prc-session-clear{grid-row:5;grid-column:1;justify-self:end;font-size:12px;padding:4px;min-height:44px}
 .prc-session-panel:has([data-prc-repeat]:not([hidden])) .prc-session-range{display:none}
 .prc-session-panel:has([data-prc-repeat]:not([hidden])) .prc-session-range-status{padding-right:128px;grid-row:7;min-height:54px;display:flex;align-items:center}
 .prc-session-panel:has([data-prc-repeat]:not([hidden])) [data-prc-repeat]{grid-row:7;grid-column:1;justify-self:end;width:120px;margin-right:4px;font-size:12px}
 .prc-session-panel .prc-v15-adjust summary{justify-content:flex-end;font-size:13px}
 .prc-session-panel [data-prc-boundary]{background:var(--card);border-color:var(--accent);color:var(--accent);font-weight:400}
 .prc-session-panel .prc-session-range-status{background:var(--surface-accent);padding:8px;border-radius:8px;color:var(--accent)}
 .prc-simple-card:has(.prc-session-host)>.prc-v15-picker{order:1}
 .prc-v15-picker:has(.prc-v15-menu:not([hidden]))>.prc-v15-video-url:not([open]){display:none}
 .prc-simple-card:has(.prc-session-host) .prc-v15-picker>.prc-simple-status{font-size:12px}
 .prc-simple-card:has(.prc-session-host) .prc-v15-picker>.prc-v15-menu{min-height:44px}
 .prc-session-host:has(.prc-owner-trial button[aria-pressed="false"]) .prc-session-panel{display:none}
 .prc-owner-trial{background:var(--card);padding:12px}
 .prc-session-host:has(.prc-owner-trial button[aria-pressed="false"]) .prc-session-fallback{display:none}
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

export function connectPracticeVideo({client,projectOrigin,host,recordId,allowed,signal,pitchLookup,practiceCandidate=false,trackName,artistName,storageCandidate=false,ownerV2=false}){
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
 let selected=null,loadedFrame=null,disposePitch=null,disposePractice=null;
 const active=()=>allowed()&&!signal.aborted&&card.isConnected;
 const canConfirm=id=>{
  if(!id||!active()||preview.hidden||selected!==id)return false;
  const frame=preview.querySelector("iframe");
  if(!frame||!frame.isConnected||loadedFrame!==frame)return false;
  try{const url=new URL(frame.src);return url.origin==="https://www.youtube.com"&&url.pathname==="/embed/"+id&&url.searchParams.get("autoplay")==="0";}catch{return false;}
 };
 signal.addEventListener("abort",()=>{disposePractice?.();disposePractice=null;disposePitch?.();disposePitch=null;selected=loadedFrame=null;preview.replaceChildren();section.remove();},{once:true});
 function showNative(id){
  if(!active())throw Error("forbidden");
  disposePractice?.();disposePractice=null;
  disposePitch?.();disposePitch=null;
  const pitch=practiceCandidate?null:preparePracticePitch(doc,id,pitchLookup);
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
 }
 async function onRegistered(id){
  if(!practiceCandidate||!active()||selected!==id)return;
  const {mountRegisteredPractice}=await import("./prc-practice-integration.js?v=ux15-cache1");
  if(!active()||selected!==id||disposePractice)return;
  disposePitch?.();disposePitch=null;
  let storage;
  // Production storage requires the server-verified owner-only release gate.
  if(storageCandidate===true){
   const {createPracticeStorage}=await import("./prc-practice-storage.js");
   if(!active()||selected!==id||disposePractice)return;
   storage=createPracticeStorage({client,projectOrigin,recordId,videoId:id,allowed:()=>active()&&selected===id,signal,ownerV2});
  }
  disposePractice=mountRegisteredPractice({card,preview,videoId:id,trackName,artistName,signal,storage,ownerTrial:ownerV2===true,
   allowed:()=>active()&&selected===id,restoreNative:()=>{if(active()&&selected===id)showNative(id);}});
 }
 return mountVideoPicker(card,{api,recordId,allowed:active,signal,preview,canConfirm,onVideo:showNative,
  ...(practiceCandidate?{onRegistered}:{})});
}
