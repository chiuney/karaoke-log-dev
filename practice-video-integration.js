import {createPracticeVideoClient,getPracticeVideoEndpoint} from "./prc-video-client.js";
import {mountVideoPicker} from "./prc-video-picker.js?v=prc-uiux02";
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

 /* v1.5 practice layout */
 .prc-simple-header{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:0 12px}
 .prc-simple-header .prc-back{font-size:12px;line-height:1.3}
 .prc-simple-header h1{font-size:18px;margin:0;text-align:center;white-space:nowrap}
 .prc-simple-header #practice-song-context,.prc-v15-song-picker,.prc-song-choice{grid-column:1/-1;box-sizing:border-box;margin:0;width:100%;min-height:60px;border:1px solid var(--line);border-radius:12px;background:var(--card);padding:10px 12px;color:var(--ink)}
 .prc-song-choice{position:relative;padding:0}
 .prc-song-choice #practice-song-context{border:0;padding-right:40px}
 .prc-song-choice:after{content:"⌄";position:absolute;right:16px;top:18px;color:var(--accent);pointer-events:none}
 .prc-v15-song-picker{appearance:auto;-webkit-appearance:menulist;font:inherit;min-width:0;min-height:60px;cursor:pointer;opacity:1;position:static}
 .prc-simple-header [data-prc-catalog-status]{grid-column:1/-1}
 .prc-video-diagnostic{display:grid;gap:4px;margin-top:8px}
 .prc-video-diagnostic button{width:100%;min-height:44px}
 .prc-simple-header #practice-youtube-search{grid-column:1/-1;font-size:13px;color:var(--accent)}
 body:has(.prc-simple-player:not([hidden])) #practice-youtube-search{display:none}
 .prc-simple{padding:8px 12px 16px}
 .prc-simple-card:has(.prc-session-host){display:flex;flex-direction:column;gap:8px;background:none;border:0;padding:0;overflow:visible}
 .prc-simple-card:has(.prc-session-host)>.prc-session-host{order:1;margin:0;padding:0;border:0;gap:8px}
 .prc-simple-card:has(.prc-session-host)>.prc-v15-picker{order:2}
 .prc-simple-card:has(.prc-session-host)>.prc-simple-player{order:0}
 .prc-session-panel{display:grid;grid-template-columns:1fr;gap:4px;background:var(--card);border-radius:12px;padding:12px}
 .prc-session-panel>*{min-width:0}
 .prc-session-panel .prc-session-lyrics{margin:-12px -12px 4px;padding:8px;border:0;text-align:center;background:var(--paper)}
 .prc-session-lyrics p{margin:0;font-size:13px;line-height:1.5}
 .prc-session-panel .prc-session-clock{margin:0;text-align:right;font-size:12px;font-weight:400}
 .prc-session-panel .prc-session-options{grid-row:4;grid-column:1;justify-self:start;z-index:1;margin:0;display:block;width:64px}
 .prc-session-panel .prc-session-options label:has(select[aria-label="助走"]){display:none}
 .prc-session-panel .prc-session-options label{font-size:0}
 .prc-session-panel .prc-session-options select{width:64px;padding:4px;font-size:13px}
 .prc-v15-seek-wrap{position:relative}
 .prc-v15-seek{width:100%;height:44px;margin:0;accent-color:var(--accent)}
 .prc-v15-markers{position:absolute;left:9px;right:9px;top:29px;height:8px;pointer-events:none;color:var(--accent)}
 .prc-v15-band{position:absolute;top:2px;height:4px;background:currentColor;opacity:.35}
 .prc-v15-marker{position:absolute;top:0;height:8px;width:2px;background:currentColor}
 .prc-v15-transport{grid-row:4;grid-column:1;display:grid;grid-template-columns:64px 1fr 54px 1fr 64px;align-items:center;gap:2px}
 .prc-v15-transport button:first-child{grid-column:2}
 .prc-v15-transport button:nth-child(2){grid-column:3}
 .prc-v15-transport button:last-child{grid-column:4}
 .prc-session-panel .prc-v15-transport button{padding:2px;min-height:44px;border:0;background:transparent;color:var(--accent);font-size:12px}
 .prc-session-panel .prc-v15-transport .prc-v15-play{width:54px;height:54px;border-radius:50%;background:var(--accent);color:var(--on-accent)}
 .prc-session-panel h3{margin:4px 0 0;border-top:1px solid var(--line);padding-top:8px;font-size:15px}
 .prc-session-panel .prc-session-range{margin:0;gap:4px}
 .prc-session-range:has([data-prc-boundary="end"][hidden]){grid-template-columns:1fr}
 .prc-session-panel [data-prc-boundary]{background:var(--card);border-color:var(--accent);color:var(--accent);font-weight:400}
 .prc-session-panel .prc-session-range-status{background:var(--surface-accent);padding:8px;border-radius:8px;color:var(--accent);margin:0;font-size:12px}
 .prc-session-panel .prc-simple-status{margin:0;font-size:12px}
 .prc-v15-adjust summary,.prc-v15-video-url summary{min-height:44px;display:flex;align-items:center;color:var(--accent)}
 .prc-v15-adjust-row{display:grid;grid-template-columns:1fr 64px 64px;gap:8px}
 .prc-v15-video-url input{width:100%;min-height:44px}
 .prc-v15-video-url button{min-height:44px}
 .prc-v15-lyric-nav{min-height:44px;width:44px}
 .prc-session-fallback{font-size:12px;min-height:44px}
 .prc-v15-picker{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 8px}
 .prc-v15-picker>*{grid-column:1/-1}
 .prc-v15-picker>.prc-simple-status{grid-column:1;margin:0}
 .prc-session-host button,.prc-session-host select{box-sizing:border-box;min-width:44px;min-height:44px}
 @media(max-width:360px){.prc-v15-transport{grid-template-columns:64px minmax(44px,1fr) 54px minmax(44px,1fr) 0px}.prc-session-panel .prc-v15-transport button{min-width:44px}}
 /* v1.5 visual reconciliation: keep transport, permission and playback paths unchanged. */
 .prc-simple-header{padding:8px 12px 0;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:6px}
 .prc-simple-header .prc-back{font-weight:500;white-space:normal}
 .prc-simple-header h1{font-weight:600;font-size:18px}
 .prc-simple-header .prc-v15-song-picker{appearance:none;-webkit-appearance:none;padding:0;border:1px solid var(--accent);border-radius:9px;background:var(--card);min-height:60px}
 .prc-v15-song-picker summary{list-style:none;display:flex;align-items:center;justify-content:space-between;min-height:58px;padding:9px 12px;color:var(--ink);cursor:pointer;gap:12px}
 .prc-v15-song-picker summary::-webkit-details-marker{display:none}
 .prc-v15-song-picker summary:after{content:"▼";font-size:14px;color:var(--accent);flex:none}
 .prc-v15-song-picker[open] summary:after{content:"▲"}
 .prc-v15-song-picker strong,.prc-v15-song-picker small{display:block;overflow-wrap:anywhere}
 .prc-v15-song-picker strong{font-weight:600;font-size:16px;line-height:1.4}
 .prc-v15-song-picker small{font-size:12px;line-height:1.5;color:var(--muted)}
 .prc-v15-song-list{border-top:1px solid var(--line);max-height:min(48vh,350px);overflow:auto;padding:4px}
 .prc-v15-song-list button{width:100%;min-height:52px;text-align:left;border:0;background:transparent;color:var(--ink);font:inherit;padding:8px 10px;border-radius:7px}
 .prc-v15-song-list button[aria-pressed=true]{background:var(--surface-accent);color:var(--accent)}
 .prc-v15-song-picker :focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
 .prc-simple-card:has(.prc-session-host)>.prc-simple-player{order:3}
 .prc-simple-card:has(.prc-session-host)>.prc-video-diagnostic{order:4}
 .prc-simple-card:has(.prc-session-host)>.prc-session-host{order:1;gap:4px}
 .prc-session-panel{display:flex;flex-direction:column;gap:6px;padding:0;background:transparent}
 .prc-session-panel .prc-session-lyrics{margin:0;padding:0;border:0;background:transparent}
 .prc-session-lyrics h3{display:none}
 .prc-session-lyrics .prc-lyrics{display:grid;justify-items:center;gap:0}
 .prc-session-lyrics .prc-lyrics-lines{width:100%;max-height:100px!important}
 .prc-session-lyrics .prc-lyrics-line{font-size:14px!important;line-height:1.4;min-height:44px!important;padding:5px 2px;color:var(--muted);border:1px solid transparent;border-radius:6px}
 .prc-session-lyrics .prc-lyrics-line[aria-current=true]{font-size:17px!important;font-weight:600!important;background:transparent;color:var(--accent)}
 .prc-session-lyrics .prc-lyrics-line[aria-pressed=true]{border-color:var(--accent)}
 .prc-v15-lyrics-settings,.prc-v15-lyrics-follow-settings{width:100%;text-align:center}
 .prc-v15-lyrics-settings summary,.prc-v15-lyrics-follow-settings summary{display:inline-flex;align-items:center;justify-content:center;min-height:44px;color:var(--accent);font-size:12px;cursor:pointer;list-style:none}
 .prc-v15-lyrics-settings summary::-webkit-details-marker,.prc-v15-lyrics-follow-settings summary::-webkit-details-marker{display:none}
 .prc-v15-lyrics-settings summary:after,.prc-v15-lyrics-follow-settings summary:after{content:" ▾";margin-left:5px}
 .prc-session-lyrics .prc-lyrics-choices{background:var(--card);padding:8px;border-radius:8px;gap:5px}
 .prc-session-lyrics .prc-simple-status{font-size:11px;color:var(--muted);margin:2px 0}
 .prc-v15-display-controls{padding:8px 0;display:grid;justify-items:center;gap:4px}
 .prc-v15-controls{background:var(--card);border-radius:10px;padding:12px;display:grid;gap:6px}
 .prc-v15-toolbar{display:grid;grid-template-columns:64px minmax(0,1fr);gap:4px;align-items:center}
 .prc-session-panel .prc-session-options{grid-row:auto;grid-column:auto;width:auto;justify-self:stretch;z-index:auto}
 .prc-session-panel .prc-session-options select{width:100%}
 .prc-v15-transport{grid-row:auto;grid-column:auto;grid-template-columns:minmax(44px,1fr) 54px minmax(44px,1fr);gap:4px}
 .prc-v15-transport button:first-child,.prc-v15-transport button:nth-child(2),.prc-v15-transport button:last-child{grid-column:auto}
 .prc-session-panel .prc-v15-transport button:not(.prc-v15-play){display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:10px;white-space:nowrap}
 .prc-v15-transport button:not(.prc-v15-play):before{content:"5";font-size:18px;line-height:1;color:var(--accent)}
 .prc-session-panel .prc-v15-transport .prc-v15-play{font-size:0;position:relative;display:grid;place-items:center;padding:0}
 .prc-v15-play:before{content:"";width:0;height:0;border-top:10px solid transparent;border-bottom:10px solid transparent;border-left:15px solid var(--on-accent);margin-left:3px}
 .prc-v15-play[data-playing=true]:before{width:12px;height:18px;border:0;border-left:4px solid var(--on-accent);border-right:4px solid var(--on-accent);margin:0}
 .prc-session-panel .prc-session-clock{display:flex;justify-content:space-between;text-align:left;margin:0 0 3px;color:var(--muted);font-size:12px;font-weight:400}
 .prc-v15-seek-wrap{height:44px}
 .prc-v15-seek{height:44px;min-height:44px}
 .prc-v15-markers{top:18px}
 .prc-v15-repeat-heading{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding-top:3px;min-height:33px}
 .prc-v15-repeat-heading h3{margin:0;padding:0;border:0;font-size:14px;font-weight:500}
 .prc-v15-repeat-heading .prc-session-clear{width:auto;border:0;background:transparent;color:var(--muted);font-size:12px;padding:3px}
 .prc-session-panel .prc-session-range{grid-template-columns:minmax(0,1fr);margin:0}
 .prc-session-panel [data-prc-boundary]{text-align:left;padding:8px 10px}
 .prc-v15-repeat-box{display:flex;align-items:center;gap:6px;background:var(--surface-accent);border-radius:8px;padding:5px 6px}
 .prc-v15-repeat-box .prc-session-range-status{flex:1;padding:3px;font-size:13px;line-height:1.5}
 .prc-session-panel .prc-v15-repeat-box [data-prc-repeat]{width:auto;min-width:100px;padding:6px;font-size:13px;background:var(--card);border-color:var(--accent);color:var(--accent)}
 .prc-v15-adjust summary{justify-content:flex-end;font-size:12px;cursor:pointer}
 .prc-v15-adjust-row{margin-bottom:4px;font-size:13px}
 .prc-session-panel .prc-simple-status[hidden]{display:none!important}
 .prc-simple-card:has(.prc-session-host)>.prc-v15-picker{margin-top:2px}
 .prc-simple-card:has(.prc-session-host) .prc-simple-player{border-radius:8px}
 .prc-session-fallback{min-height:44px}
 @media(max-width:360px){.prc-v15-toolbar{grid-template-columns:58px minmax(0,1fr)}.prc-session-panel .prc-v15-transport{grid-template-columns:minmax(44px,1fr) 54px minmax(44px,1fr)}}
 .detail-select {
  margin-top:var(--space-section);
  width:100%
}
.detail-select label {
  display:block;
  color:var(--muted);
  font-size:var(--font-caption);
  margin-bottom:var(--space-2)
}
.custom-select {
  position:relative;
  display:block;
  width:100%
}
.select-trigger {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:var(--space-2);
  width:100%;
  min-height:58px;
  background:var(--card);
  border:1px solid var(--accent);
  border-radius:var(--radius-card);
  padding:var(--space-3) var(--space-4);
  font-size:var(--font-body);
  color:var(--ink);
  text-align:left;
  cursor:pointer
}
.selected-song {
  display:flex;
  flex-direction:column;
  min-width:0;
  gap:var(--space-1);
  overflow-wrap:anywhere
}
.selected-song b {
  font-size:var(--font-body);
  font-weight:var(--font-semibold);
  line-height:1.35
}
.selected-song small {
  font-size:var(--font-caption);
  color:var(--muted)
}
.trigger-chevron {
  font-size:var(--icon-size);
  color:var(--accent);
  flex-shrink:0
}
.select-menu {
  display:none;
  position:absolute;
  z-index:30;
  left:0;
  right:0;
  top:calc(100% + var(--space-1));
  width:100%;
  max-height:68vh;
  overflow-y:auto;
  overscroll-behavior:contain;
  background:var(--card);
  border:1px solid var(--line);
  border-radius:var(--radius-card);
  box-shadow:0 8px 24px var(--shadow-color);
  padding:var(--space-2)
}
.custom-select.open .select-menu {
  display:block
}
.song-search-wrap {
  display:flex;
  align-items:center;
  gap:var(--space-2);
  position:sticky;
  top:0;
  z-index:1;
  background:var(--card);
  padding:var(--space-1) var(--space-1) var(--space-2);
  border-bottom:1px solid var(--line)
}
.song-search-wrap input {
  flex:1;
  min-width:0;
  width:100%;
  min-height:var(--control-height);
  border:1px solid var(--line);
  border-radius:var(--radius-control);
  padding:var(--space-2) var(--space-3);
  font:inherit;
  font-size:16px;
  background:var(--surface-subtle);
  color:var(--ink)
}
.song-search-wrap input::-webkit-search-cancel-button{display:none}
.song-search-clear{
  display:grid;
  place-items:center;
  flex:0 0 var(--control-height);
  width:var(--control-height);
  height:var(--control-height);
  border:1px solid var(--line);
  border-radius:var(--radius-control);
  background:var(--card);
  color:var(--muted);
  font:inherit;
  font-size:22px;
  cursor:pointer;
}
.song-search-clear[hidden]{display:none}
.song-search-wrap input:focus {
  border-color:var(--accent);
  background:var(--card)
}
.artist-group {
  padding:var(--space-1) 0 var(--space-2)
}
.artist-group:not(:first-child) {
  border-top:1px solid var(--line);
  padding-top:var(--space-2)
}
.artist-group h3 {
  margin:var(--space-1) var(--space-2);
  color:var(--muted);
  font-size:var(--font-caption);
  font-weight:var(--font-semibold);
  overflow-wrap:anywhere
}
.select-option {
  display:flex;
  align-items:center;
  gap:var(--space-2);
  width:100%;
  min-height:var(--control-height);
  border:0;
  background:var(--card);
  color:var(--ink);
  text-align:left;
  padding:var(--space-2);
  font-size:var(--font-body);
  line-height:1.35;
  white-space:normal;
  overflow-wrap:anywhere;
  border-radius:var(--radius-control);
  cursor:pointer
}
.select-option:hover,.select-option:focus,.select-option.selected {
  background:var(--surface-accent);
  color:var(--accent)
}
.select-option span:last-child{min-width:0;overflow-wrap:anywhere}
.select-option .select-check {
  width:16px;
  flex:0 0 16px;
  color:var(--accent);
  font-weight:var(--font-bold);
  text-align:center
}
.picker-empty {
  padding:var(--space-4);
  color:var(--muted);
  font-size:var(--font-caption);
  text-align:center
}
 /* v1.6: compact practice layout, lyrics hierarchy and symmetric transport. */
 .prc-simple{padding:4px 12px 8px}
 .prc-simple-card:has(.prc-session-host){gap:4px}
 .prc-session-panel{gap:4px}
 .prc-v16-lyrics-flow{position:relative;min-width:0;text-align:center}
 .prc-session-lyrics .prc-lyrics-lines[data-follow=true]{max-height:none!important;overflow-y:visible!important;touch-action:pan-x}
 .prc-session-lyrics .prc-lyrics-lines[data-follow=false]{max-height:130px!important;overflow-y:auto;touch-action:pan-y}
 .prc-session-lyrics .prc-lyrics-line[aria-current=true]{font-size:20px!important;font-weight:700!important;color:var(--ink)}
 .prc-session-lyrics .prc-lyrics-line[data-next=true]{font-size:14px!important;font-weight:400!important;color:var(--muted)}
 .prc-v15-lyric-nav{background:transparent;border:0;color:var(--accent);font-size:23px;padding:0;height:44px}
 .prc-v15-lyric-nav:disabled{opacity:.35}
 .prc-v15-lyric-guide{font-size:11px!important;color:var(--muted)}
 .prc-v16-lyrics-flow .prc-v15-lyrics-settings summary{display:flex;width:44px;height:44px;margin-left:auto;font-size:22px}
 .prc-v16-lyrics-flow .prc-v15-lyrics-settings summary:after{content:none}
 .prc-v16-lyrics-flow:has(.prc-v15-lyric-nav:not([hidden])) .prc-v15-lyrics-settings summary{position:absolute;top:0;right:0}
 .prc-v15-display-controls{padding:4px 0}
 .prc-v15-controls{padding:10px;gap:4px}
 .prc-v15-toolbar{grid-template-columns:minmax(44px,1fr) minmax(44px,1fr) 54px minmax(44px,1fr) minmax(44px,1fr);gap:4px}
 .prc-v15-toolbar .prc-session-options{grid-column:1;grid-row:1;min-width:0}
 .prc-v15-toolbar .prc-v15-transport{display:contents}
 .prc-v15-toolbar .prc-v15-transport button:first-child{grid-column:2;grid-row:1}
 .prc-v15-toolbar .prc-v15-transport button:nth-child(2){grid-column:3;grid-row:1;justify-self:center}
 .prc-v15-toolbar .prc-v15-transport button:last-child{grid-column:4;grid-row:1}
 .prc-v15-toolbar .prc-v15-transport button:first-child:before{content:"↶ 5"}
 .prc-v15-toolbar .prc-v15-transport button:last-child:before{content:"5 ↷"}
 .prc-v15-picker>.prc-v16-video-heading{grid-column:1;grid-row:1;align-self:start;display:flex;align-items:center;min-height:44px;color:var(--ink);font-size:14px;font-weight:500;margin:0}
 .prc-v15-picker>.prc-simple-status{grid-column:1/-1}
 .prc-simple [hidden]{display:none!important}
 /* v1.7: final mock alignment; shared analysis picker overrides only its placement. */
 .prc-simple-header{padding:8px 12px 2px}
 .prc-simple-header .prc-analysis-picker{grid-column:1/-1;margin:0;min-width:0}
 .prc-analysis-picker .select-trigger{font-family:inherit;min-height:58px}
 .prc-analysis-picker .selected-song small{letter-spacing:0;font-weight:400}
 .prc-simple-card:has(.prc-session-host)>.prc-session-host{gap:2px}
 .prc-session-panel{gap:3px}
 .prc-session-lyrics .prc-lyrics-line[aria-current=true]{font-size:18px!important;font-weight:600!important;color:var(--accent)}
 .prc-session-lyrics .prc-lyrics-line[data-next=true]{font-size:13px!important}
 .prc-session-lyrics .prc-lyrics-line{min-height:44px!important;padding:3px 2px}
 .prc-v15-lyric-nav{height:44px;display:grid;place-items:center;margin:auto}
 .prc-v15-lyric-nav svg{width:22px;height:22px}
 .prc-v16-lyrics-flow .prc-v15-lyrics-settings summary{justify-content:center;color:var(--accent)}
 .prc-v15-lyrics-settings summary svg{width:22px;height:22px}
 .prc-settings-body{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px;margin:6px 0;display:grid;gap:0}
 .prc-session-lyrics .prc-settings-body .prc-lyrics-choices{padding:0;background:transparent;gap:0}
 .prc-settings-body .prc-lyrics-choices>button,.prc-settings-body .prc-v15-display-controls>button{border:0;border-radius:0;background:none;color:var(--accent);text-align:left;width:100%;padding:8px;border-top:1px solid var(--line);font-size:14px}
 .prc-settings-body .prc-v15-display-controls{padding:0}
 .prc-offset-title{text-align:left;font-size:12px;color:var(--muted);padding:2px 8px}
 .prc-offset-stepper{display:grid;grid-template-columns:1fr 1.3fr 1fr;gap:6px;align-items:center;padding:4px 0 8px}
 .prc-offset-stepper button{border:0;background:none;color:var(--accent);display:grid;justify-items:center;align-content:center;min-height:54px;padding:2px;font:inherit}
 .prc-offset-stepper .prc-offset-control strong{width:36px;height:32px;display:grid;place-items:center;border:1px solid var(--line-accent);border-radius:8px;font-size:22px;font-weight:500}
 .prc-offset-stepper .prc-offset-value strong{font-size:17px;font-variant-numeric:tabular-nums}
 .prc-offset-stepper small{font-size:11px;color:var(--muted);line-height:1.5}
 .prc-settings-body .prc-lyric-choice{display:flex;flex-direction:column;gap:2px;color:var(--ink);overflow-wrap:anywhere}
 .prc-lyric-choice small{font-size:12px;color:var(--muted)}
 .prc-settings-body .prc-lyric-choice[aria-pressed=true]{background:var(--surface-accent);color:var(--accent);border-radius:6px}
 .prc-settings-body .prc-lyric-choice[aria-pressed=true]:first-letter{font-weight:600}
 .prc-v15-controls{padding:8px 12px;gap:2px}
 .prc-v15-seek-wrap,.prc-v15-seek{height:44px;min-height:44px}
 .prc-v15-seek{appearance:none;-webkit-appearance:none;background:transparent;cursor:pointer;padding:0}
 .prc-v15-seek::-webkit-slider-runnable-track{height:4px;background:linear-gradient(to right,var(--accent) 0 var(--prc-progress,0%),var(--line-accent) var(--prc-progress,0%) 100%);border-radius:8px}
 .prc-v15-seek::-webkit-slider-thumb{-webkit-appearance:none;background:var(--accent);border-radius:50%;width:14px;height:14px;margin-top:-5px}
 .prc-v15-seek::-moz-range-track{height:4px;background:linear-gradient(to right,var(--accent) 0 var(--prc-progress,0%),var(--line-accent) var(--prc-progress,0%) 100%);border-radius:8px}
 .prc-v15-seek::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:50%;background:var(--accent)}
 .prc-v15-markers{top:18px;left:7px;right:7px}
 .prc-session-panel .prc-v15-transport button:not(.prc-v15-play):before,.prc-v15-play:before{content:none!important}
 .prc-session-panel .prc-v15-transport .prc-v15-play{display:flex;align-items:center;justify-content:center;width:54px;height:54px;padding:0}
 .prc-v15-play svg{display:block;width:28px;height:28px;flex:none}
 .prc-skip-icon{display:grid;position:relative;place-items:center;width:34px;height:34px}
 .prc-skip-icon svg{width:32px;height:32px}
 .prc-skip-icon span{position:absolute;top:50%;left:50%;transform:translate(-50%,-45%);font-size:13px;font-weight:600;line-height:1}
 .prc-session-panel .prc-session-options select{appearance:auto;-webkit-appearance:menulist;background:var(--card);border:1px solid var(--line-accent);border-radius:8px;min-height:44px;max-width:100%;color:var(--accent);font-size:13px}
 .prc-session-panel [data-prc-boundary]{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:14px;min-height:44px}
 .prc-session-panel [data-prc-boundary][data-configured=true]{border:0;background:transparent;padding:0 4px;min-height:44px}
 .prc-boundary-time{font-size:12px;color:var(--muted);white-space:nowrap}
 .prc-v15-repeat-heading{min-height:35px}
 .prc-v15-repeat-box{padding:4px 6px;gap:5px;background:var(--surface-subtle)}
 .prc-v15-repeat-box[data-enabled=true]{background:var(--surface-accent)}
 .prc-v15-repeat-box .prc-session-range-status{background:none;display:flex;flex-direction:column;gap:2px;padding:3px 4px}
 .prc-v15-repeat-box .prc-session-range-status small{font-size:11px;color:var(--muted)}
 .prc-v15-repeat-box .prc-session-range-status strong{font-size:16px;font-weight:500;font-variant-numeric:tabular-nums}
 .prc-v15-picker{position:relative}
 .prc-v15-picker>.prc-v16-video-heading{min-height:44px;font-size:12px;color:var(--muted)}
 /* Compact settings and shared control styling. */
 .prc-v16-lyrics-flow{isolation:isolate;z-index:2;overflow:visible}
 .prc-lyrics-settings-trigger{display:grid;place-items:center;width:44px;height:44px;margin-left:auto;border:0;background:transparent;color:var(--accent);border-radius:var(--radius-control);padding:0;cursor:pointer}
 .prc-lyrics-settings-trigger svg{width:22px;height:22px}
 .prc-v16-lyrics-flow:has(.prc-v15-lyric-nav:not([hidden])) .prc-lyrics-settings-trigger{position:absolute;top:0;right:0}
 .prc-lyrics-settings-trigger[aria-expanded=true]{background:var(--surface-accent)}
 .prc-lyrics-settings-slot:empty,.prc-lyrics-settings-slot:has(>.prc-settings-body[hidden]){display:none}
 .prc-settings-body{position:static;width:100%;box-sizing:border-box;background:var(--surface-subtle);border:0;border-radius:var(--radius-control);box-shadow:none;padding:2px 8px;margin:4px 0 6px;text-align:left}
 .prc-settings-header{display:flex;align-items:center;justify-content:space-between;padding-left:8px;color:var(--ink);font-size:var(--font-body)}
 .prc-settings-header button{display:grid;place-items:center;min-width:44px;min-height:44px;border:0;background:transparent;color:var(--accent);font:inherit;font-size:24px;cursor:pointer}
 .prc-settings-body .prc-lyrics-choices{margin:0;padding:0;background:transparent;gap:0}
 .prc-settings-body .prc-lyrics-choices>button,.prc-settings-body .prc-v15-display-controls>button{min-height:44px;padding:6px 8px;font-size:var(--font-body);font-weight:400}
 .prc-settings-body .prc-lyrics-choices>button:first-child{border-top:0}
 .prc-settings-body .prc-lyrics-choice-group{display:grid;gap:0}
 .prc-settings-body .prc-lyrics-choice-group>strong{font-size:var(--font-caption);color:var(--muted);padding:8px}
 .prc-settings-body .prc-lyrics-choice-group .prc-lyric-choice{display:grid;gap:3px;min-height:44px;padding:6px 8px;text-align:left;border:0;border-radius:0;border-top:1px solid var(--line);background:none;color:var(--accent);font-size:var(--font-body);font-weight:400;overflow-wrap:anywhere}
 .prc-settings-body .prc-lyric-choice small{color:var(--muted);font-size:var(--font-caption)}
 .prc-settings-body .prc-lyrics-choice-group summary{display:flex;align-items:center;cursor:pointer;color:var(--accent);padding:6px 8px;overflow-wrap:anywhere}
 .prc-settings-body .prc-lyrics-choice-group details .prc-lyric-choice{padding-left:20px}
 .prc-settings-body .prc-v15-display-controls{margin:0}
 .prc-offset-title{padding:6px 8px 0;font-size:var(--font-caption)}
 .prc-offset-stepper{grid-template-columns:62px minmax(72px,1fr) 62px;gap:2px;padding:2px 0 4px}
 .prc-offset-stepper button{min-height:44px;padding:0 2px}
 .prc-offset-stepper .prc-offset-control strong{width:auto;height:auto;border:0;font-size:23px;line-height:1}
 .prc-offset-stepper .prc-offset-value strong{font-size:var(--font-score)}
 .prc-offset-stepper small{font-size:11px;line-height:1.3}
 .prc-session-lyrics .prc-lyrics-lines[data-follow=true]{min-height:84px}
 .prc-session-lyrics .prc-lyrics-line{min-height:44px!important}
 .prc-session-lyrics .prc-lyrics:has(.prc-v15-lyric-nav:not([hidden])){grid-template-rows:44px auto 44px}
 .prc-session-lyrics .prc-simple-status{line-height:1.3;margin:0;padding:0}
 .prc-simple-card:has(.prc-session-host){gap:0}
 .prc-session-panel{gap:4px}
 .prc-v15-controls{border-radius:var(--radius-card);padding:6px 12px 10px;gap:0}
 .prc-session-panel .prc-session-clock{margin:0 0 2px}
 .prc-v15-seek-wrap,.prc-v15-seek{height:44px;min-height:44px}
 .prc-v15-toolbar{grid-template-columns:minmax(60px,1fr) minmax(44px,1fr) 54px minmax(44px,1fr) minmax(60px,1fr);gap:2px}
 .prc-session-panel .prc-session-options label:has(select[aria-label="再生速度"]){position:relative;display:flex;align-items:center}
 .prc-session-panel .prc-session-options label:has(select[aria-label="再生速度"]):after{content:"";width:7px;height:7px;border-right:1.5px solid var(--accent);border-bottom:1.5px solid var(--accent);transform:rotate(45deg);position:absolute;right:8px;top:calc(50% - 5px);pointer-events:none}
 .prc-session-panel .prc-session-options select[aria-label="再生速度"]{appearance:none;-webkit-appearance:none;padding:0 18px 0 5px;background:var(--card);border:1px solid var(--line-accent);border-radius:var(--radius-control);font-size:13px;line-height:1.3;text-align:left}
 .prc-v15-repeat-heading{min-height:40px;padding-top:0;margin-top:4px}
 .prc-v15-repeat-heading h3{font-weight:var(--font-semibold);font-size:var(--font-body)}
 .prc-session-panel [data-prc-boundary]{border-radius:var(--radius-control)}
 .prc-v15-adjust summary:after{content:"";width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);margin-left:8px}
 .prc-v15-adjust[open] summary:after{transform:rotate(225deg)}
 .prc-v15-picker>.prc-v16-video-heading{font-size:var(--font-caption);font-weight:var(--font-medium)}
 .prc-simple-card:has(.prc-session-host)>.prc-v15-picker{margin-top:0;gap:0}
 @media(max-width:360px){.prc-v15-toolbar{grid-template-columns:minmax(60px,1fr) minmax(44px,1fr) 54px minmax(44px,1fr) minmax(60px,1fr);gap:2px}}
 .prc-simple [hidden]{display:none!important}

 /* UIUX-02 — existing Modern Elegance tokens; lyrics, controls, repeat, video. */
 .prc-simple{padding:var(--space-1) var(--page-padding) var(--space-2)}
 .prc-simple-header{padding-inline:var(--page-padding)}
 .prc-simple-card:has(.prc-session-host)>.prc-session-host{order:1;gap:var(--space-2)}
 .prc-simple-card:has(.prc-session-host)>.prc-v15-picker{order:3;margin-top:var(--space-2)}
 .prc-simple-card:has(.prc-session-host)>.prc-simple-player{order:4}
 .prc-simple-card:has(.prc-session-host)>.prc-video-diagnostic{order:5}
 .prc-v15-picker>.prc-uiux-youtube-link{grid-column:2;grid-row:1;display:flex;align-items:center;min-height:var(--control-height);color:var(--accent);font-size:var(--font-caption)}
 .prc-session-panel.prc-uiux02{gap:var(--space-2)}
 .prc-uiux02 .prc-v16-lyrics-flow{padding:var(--space-2);background:var(--card);border-radius:var(--radius-card);display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;text-align:left}
 .prc-uiux02 .prc-v16-lyrics-flow>h3{display:block;border:0;padding:0;grid-column:1;grid-row:1;margin:0;font-size:var(--font-body)}
 .prc-uiux02 .prc-v16-lyrics-flow>div:not(.prc-uiux-timing){grid-column:1/-1;grid-row:2;min-width:0}
 .prc-uiux02 .prc-v16-lyrics-flow>.prc-simple-status{grid-column:1/-1;grid-row:3;text-align:center}
 .prc-uiux02 .prc-lyrics-settings-trigger{position:static;grid-row:1;grid-column:2;justify-self:end}
 .prc-uiux02 .prc-uiux-lyrics{display:block;padding:0;min-height:0}
 .prc-uiux02 .prc-uiux-lyrics h3{display:none}
 .prc-uiux02 .prc-v16-lyrics-flow:has(.prc-uiux-lyrics) .prc-lyrics-settings-trigger{position:static;z-index:2;grid-row:1}
 .prc-uiux02 .prc-v16-lyrics-flow:has(.prc-uiux-lyrics)>.prc-lyrics-settings-trigger{margin:0}
 .prc-uiux02 .prc-uiux-lyrics .prc-lyrics-lines{position:relative;max-height:none!important;min-height:calc(var(--control-height)*4)!important;overflow-y:visible!important;touch-action:pan-y;overscroll-behavior:contain}
 .prc-uiux02 .prc-uiux-lyrics .prc-lyrics-lines[data-follow=false],.prc-uiux02 .prc-uiux-plain-lyrics{max-height:calc(var(--control-height)*4)!important;min-height:calc(var(--control-height)*4);overflow-y:auto!important;overscroll-behavior:contain}
 .prc-uiux02 .prc-uiux-lyrics .prc-lyrics-line{border-radius:var(--radius-control);font-size:var(--font-body)!important;padding:var(--space-1) var(--space-2);line-height:1.5;color:var(--ink);overflow-wrap:anywhere}
 .prc-uiux02 .prc-uiux-lyrics .prc-lyrics-line[data-previous=true]:not([aria-current=true]){color:var(--muted)}
 .prc-uiux02 .prc-uiux-lyrics .prc-lyrics-line[data-next=true]{font-size:var(--font-body)!important;color:var(--ink)}
 .prc-uiux02 .prc-uiux-lyrics .prc-lyrics-line[aria-current=true]{font-size:var(--font-heading)!important;font-weight:var(--font-bold)!important;background:var(--surface-accent);color:var(--accent)}
 .prc-uiux02 .prc-uiux-lyrics [data-selecting=true] .prc-lyrics-line[aria-pressed=true]{border-color:var(--accent);background:var(--surface-accent)}
 .prc-uiux02 .prc-uiux-lyrics .prc-lyrics-line[aria-disabled=true]{opacity:1;cursor:default}
 .prc-uiux02 .prc-uiux-plain-lyrics{margin:0;text-align:center;line-height:1.7;padding:var(--space-2);overflow-wrap:anywhere}
 .prc-uiux-lyrics-nav{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2)}
 .prc-uiux-lyrics-nav .prc-v15-lyric-nav{margin:0;width:var(--control-height)}
 .prc-uiux-lyrics-nav .prc-session-button{width:auto;flex:1}
 .prc-uiux-lyric-actions,.prc-uiux-editor-actions,.prc-uiux-range-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2)}
 .prc-uiux02 .prc-lyrics-settings-slot:has(dialog:not([hidden])){display:block;position:fixed;width:0;height:0;pointer-events:none}
 .prc-uiux02 .prc-lyrics-settings-slot dialog{pointer-events:auto}
 .prc-uiux02 .prc-settings-body{position:fixed;inset:auto 0 0;width:min(100%,var(--page-max));max-width:100%;max-height:80dvh;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;background:var(--card);border:1px solid var(--line);border-radius:var(--radius-card) var(--radius-card) 0 0;margin:0 auto;padding:var(--space-3) var(--page-padding) calc(var(--space-3) + env(safe-area-inset-bottom,0px));text-align:left}
 .prc-uiux02 .prc-settings-body::backdrop{background:var(--shadow-color)}
 .prc-uiux02 .prc-uiux-timing{grid-column:1/-1;display:grid;gap:var(--space-1);background:var(--surface-subtle);border-radius:var(--radius-control);padding:var(--space-2)}
 .prc-uiux02 .prc-uiux-timing .prc-session-button{color:var(--accent)}
 .prc-uiux02 .prc-v15-controls{padding:var(--space-2) var(--space-3);gap:var(--space-1)}
 .prc-uiux02 .prc-v15-toolbar{display:flex;flex-direction:column;align-items:stretch;gap:var(--space-2)}
 .prc-uiux02 .prc-v15-toolbar .prc-v15-transport{display:grid;grid-template-columns:repeat(3,minmax(44px,1fr));align-items:center;justify-items:center;gap:var(--space-2)}
 .prc-uiux02 .prc-v15-toolbar .prc-v15-transport button{grid-row:auto!important;grid-column:auto!important;min-width:var(--control-height);width:auto}
 .prc-uiux02 .prc-v15-toolbar .prc-session-options{display:block;margin:0}
 .prc-uiux-rates,.prc-uiux-methods{display:grid;gap:var(--space-2)}
 .prc-uiux-rates{grid-template-columns:repeat(3,minmax(0,1fr))}
 .prc-uiux-rates button[aria-pressed=true]{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
 .prc-uiux-rates button[data-pending=true]:not([aria-pressed=true]){border-color:var(--accent);border-style:dashed}
 .prc-uiux02 .prc-v15-repeat-heading{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);margin:var(--space-1) 0 0}
 .prc-uiux02 .prc-v15-repeat-heading h3{margin:0;white-space:nowrap}
 .prc-uiux02 .prc-v15-repeat-heading button{width:auto;color:var(--accent);background:none;border:0}
 .prc-uiux02 .prc-uiux-range-actions .prc-session-button{border:0;background:transparent;color:var(--accent)}
 .prc-uiux-range-editor{display:grid;gap:var(--space-2);min-width:0;padding:var(--space-2);background:var(--surface-subtle);border-radius:var(--radius-control)}
 .prc-uiux-range-editor h4{font-size:var(--font-body);margin:0}
 .prc-uiux-range-track{position:relative;height:var(--control-height);isolation:isolate}
 .prc-uiux-range-track:before{content:"";position:absolute;inset:calc(50% - 2px) 22px auto;height:4px;background:linear-gradient(to right,var(--line-accent) 0 var(--range-start),var(--accent) var(--range-start) var(--range-end),var(--line-accent) var(--range-end) 100%);border-radius:var(--radius-control)}
 .prc-uiux-range-track input{position:absolute;inset:0;width:100%;height:var(--control-height);padding:0;margin:0;appearance:none;-webkit-appearance:none;background:transparent;pointer-events:none}
 .prc-uiux-range-track input::-webkit-slider-runnable-track{height:4px;background:transparent}
 .prc-uiux-range-track input::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;pointer-events:auto;width:44px;height:44px;margin-top:-20px;background:radial-gradient(circle,var(--accent) 0 9px,var(--card) 9px 11px,transparent 11px);border:0;border-radius:50%}
 .prc-uiux-range-track input::-moz-range-track{height:4px;background:transparent}
 .prc-uiux-range-track input::-moz-range-thumb{pointer-events:auto;width:44px;height:44px;background:radial-gradient(circle,var(--accent) 0 9px,var(--card) 9px 11px,transparent 11px);border:0;border-radius:50%}
 .prc-uiux-range-track input:focus{z-index:2}
 .prc-uiux-draft-times{margin:0;text-align:center;font-variant-numeric:tabular-nums;color:var(--ink)}
 .prc-uiux-range-bounds{display:grid;gap:var(--space-1)}
 .prc-uiux02 .prc-uiux-range-bounds .prc-v15-adjust-row{display:grid;grid-template-columns:minmax(0,1fr) repeat(2,minmax(44px,1fr));align-items:center;gap:var(--space-2)}
 .prc-uiux02 .prc-uiux-editor-actions button:last-child,.prc-uiux02 .prc-uiux-lyric-actions button:last-child{background:var(--accent);color:var(--on-accent)}
 .prc-uiux02 .prc-simple-status:empty{display:none}
 .prc-uiux02 [hidden]{display:none!important}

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

export function connectPracticeVideo({client,projectOrigin,host,recordId,allowed,signal,pitchLookup,practiceCandidate=false,trackName,artistName,storageCandidate=false,ownerV2=false,lyricsTrial=false,releaseHints=[],reviewedVideoEvidence=[],verifiedChannels=[]}){
 const endpoint=getPracticeVideoEndpoint(projectOrigin);
 if(!endpoint||!allowed()||signal.aborted||!recordId)return;
 const api=createPracticeVideoClient(client,endpoint,projectOrigin);
 const doc=host.ownerDocument;
 installPracticeVideoStyles(doc);
 const section=doc.createElement("section");
 section.className="prc-simple";
 section.setAttribute("aria-label","YouTube動画");
 const card=doc.createElement("div"),preview=doc.createElement("div"),diagnostic=doc.createElement("div"),diagnosticText=doc.createElement("p"),retryPractice=doc.createElement("button");
 card.className="prc-simple-card";
 preview.className="prc-simple-player";
 preview.hidden=true;
 diagnostic.className="prc-video-diagnostic";diagnostic.hidden=true;
 diagnosticText.className="prc-simple-status";diagnosticText.setAttribute("role","status");
 retryPractice.type="button";retryPractice.className="prc-session-button";retryPractice.textContent="練習プレーヤーを再試行";retryPractice.hidden=true;
 diagnostic.append(diagnosticText,retryPractice);card.append(preview,diagnostic);section.append(card);host.append(section);
 let selected=null,loadedFrame=null,disposePitch=null,disposePractice=null,mounting=false,nativeTimeout=null,retryMode=null;
 const active=()=>allowed()&&!signal.aborted&&card.isConnected;
 const advisoryAllowed=()=>projectOrigin==="https://mpewcakridmkfwefcilm.supabase.co"&&practiceCandidate===true&&ownerV2===true&&lyricsTrial===true&&active();
 let registrationEvaluation=null,sharedLyricsProvider=null;
 async function evaluateCandidates(videos){
  if(!advisoryAllowed())return null;
  if(!registrationEvaluation){
   const [{createRegistrationEvaluation},{createLyricsClient}]=await Promise.all([import("./prc-registration-evaluation.js?v=prc-unified-v5"),import("./prc-lyrics-client.js?v=prc-unified-v5")]);
   if(!advisoryAllowed())return null;
   const provider=createLyricsClient({rightsApproved:advisoryAllowed});
   registrationEvaluation=createRegistrationEvaluation({trackName,artistName,provider,allowed:active,rightsApproved:advisoryAllowed,signal,releaseHints,reviewedVideoEvidence,verifiedChannels});
   sharedLyricsProvider={search:()=>registrationEvaluation.search(),getById:(...args)=>provider.getById(...args)};
  }
  return registrationEvaluation.evaluateCandidates(videos);
 }
 const canConfirm=id=>{
  if(!id||!active()||preview.hidden||selected!==id)return false;
  const frame=preview.querySelector("iframe");
  if(!frame||!frame.isConnected||loadedFrame!==frame)return false;
  try{const url=new URL(frame.src);return url.origin==="https://www.youtube.com"&&url.pathname==="/embed/"+id&&url.searchParams.get("autoplay")==="0";}catch{return false;}
 };
 signal.addEventListener("abort",()=>{clearTimeout(nativeTimeout);disposePractice?.();disposePractice=null;disposePitch?.();disposePitch=null;selected=loadedFrame=null;preview.replaceChildren();section.remove();},{once:true});
 function clearDiagnostic(){retryMode=null;diagnostic.hidden=true;diagnosticText.textContent="";retryPractice.hidden=true;}
 function showDiagnostic(message,mode=null){
  retryMode=mode;diagnostic.hidden=false;diagnosticText.textContent=message;retryPractice.hidden=!mode;retryPractice.textContent=mode==="native"?"動画を再読み込み":"練習プレーヤーを再試行";
 }
 function showNative(id,{reason=null,stage=null,keepDiagnostic=false}={}){
  clearTimeout(nativeTimeout);
  if(!keepDiagnostic)clearDiagnostic();
  if(!active())throw Error("forbidden");
  disposePractice?.();disposePractice=null;
  disposePitch?.();disposePitch=null;
  const pitch=practiceCandidate?null:preparePracticePitch(doc,id,pitchLookup);
  const frame=createPracticeVideoFrame(doc,id,pitch);
  selected=id;loadedFrame=null;
  frame.addEventListener("load",()=>{
   if(active()&&frame===preview.querySelector("iframe")&&selected===id){
    clearTimeout(nativeTimeout);loadedFrame=frame;
    preview.dispatchEvent(new Event("prc-preview-ready"));
   }
  },{signal});
  preview.hidden=false;
  if(pitch)disposePitch=mountPracticePitch({doc,card,frame,videoId:id,pitch,allowed:()=>active()&&selected===id&&preview.querySelector("iframe")===frame});
  preview.replaceChildren(frame);
  if(reason){
   const safe=x=>typeof x==="string"&&/^[A-Z0-9_]{1,80}$/.test(x)?x:"UNKNOWN";
   showDiagnostic("練習プレーヤーに接続できませんでした（"+safe(reason)+" / "+safe(stage)+"）。標準プレーヤーに切り替えました。", "practice");
  }
  // iframe load also fires when an embedded page fails. It is not proof of playback.
  nativeTimeout=setTimeout(()=>{if(active()&&frame===preview.querySelector("iframe")&&loadedFrame!==frame&&!reason)showDiagnostic("動画の読み込みを確認できませんでした（NATIVE_LOAD_TIMEOUT）。","native");},10000);
 }
 function showVideo(id,{registered=false}={}){
  if(registered&&practiceCandidate){
   // An existing registration goes directly to the practice bridge. Do not
   // start a native embed only to replace it before the user can interact.
   clearTimeout(nativeTimeout);clearDiagnostic();selected=id;loadedFrame=null;preview.hidden=false;preview.replaceChildren();return;
  }
  showNative(id);
 }
 async function onRegistered(id){
  if(!practiceCandidate||!active()||selected!==id)return;
  if(mounting||disposePractice)return;
  mounting=true;clearTimeout(nativeTimeout);clearDiagnostic();let setupStage="MODULE_LOAD";
  try{
  const {mountRegisteredPractice}=await import("./prc-practice-integration.js?v=prc-uiux02");
  if(!active()||selected!==id||disposePractice)return;
  disposePitch?.();disposePitch=null;
  let storage;
  // Production storage requires the server-verified owner-only release gate.
  if(storageCandidate===true){
   setupStage="STORAGE_LOAD";const {createPracticeStorage}=await import("./prc-practice-storage.js");
   if(!active()||selected!==id||disposePractice)return;
   setupStage="STORAGE_INIT";storage=createPracticeStorage({client,projectOrigin,recordId,videoId:id,allowed:()=>active()&&selected===id,signal,ownerV2});
  }
  setupStage="PRACTICE_MOUNT";disposePractice=mountRegisteredPractice({card,preview,videoId:id,trackName,artistName,signal,storage,releaseHints,reviewedVideoEvidence,verifiedChannels,ownerTrial:ownerV2===true,
   getVideoMetadata:()=>active()&&selected===id?api.metadata(recordId,id):null,
   ...(sharedLyricsProvider&&advisoryAllowed()?{lyricsProvider:sharedLyricsProvider}:{}),
   rightsApproved:()=>ownerV2===true&&lyricsTrial===true&&active()&&selected===id,
   allowed:()=>active()&&selected===id,restoreNative:(reason,stage)=>{if(active()&&selected===id){showNative(id,{reason,stage});if(!reason)showDiagnostic("標準プレーヤーに切り替えました。","practice");}}});
  }catch{if(active()&&selected===id)showNative(id,{reason:"PRACTICE_INIT",stage:setupStage});}
  finally{mounting=false;}
 }
 retryPractice.addEventListener("click",()=>{if(!active()||!selected)return;if(retryMode==="native")showNative(selected);else if(retryMode==="practice"&&practiceCandidate&&!disposePractice)void onRegistered(selected);},{signal});
 return mountVideoPicker(card,{api,recordId,allowed:active,signal,preview,canConfirm,onVideo:showVideo,
   ...(practiceCandidate?{onRegistered}:{}),...(advisoryAllowed()?{evaluateCandidates}:{})});
}

