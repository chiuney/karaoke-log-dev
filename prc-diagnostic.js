// Trial-only diagnostics. No request bodies, URLs, credential values, IDs or lyrics.
const VERSION="PRC73-DIAG-3";
const enums={
 stage:"FRAME_LOADING INIT_SENT API_LOADING API_SCRIPT_LOADED API_READY PLAYER_CREATED PLAYER_READY WAIT_VIDEO_ID WAIT_DURATION WAIT_CLOCK WAIT_RATE SNAPSHOT_SENT SNAPSHOT_READY CLOCK_STALE PLAY_BLOCKED",
 op:"init4 sample transport_play transport_pause play pause seek rate",
 result:"allowed denied error missing unavailable matched unmatched not_found ready blocked",
 target:"lyrics_search lyrics_get",
 action:"play seek boundary_start boundary_end repeat rate clear forward back other suspended disabled",
 reason:"unavailable invalid-snapshot ended return-timeout outside-seek outside-or-discontinuous manual auto-seek-not-authorized player-error suspension-timeout suspension-invalid",
 code:"LYRIC_RIGHTS_NOT_APPROVED LYRIC_REQUEST_BUSY LYRIC_RETRY_LATER LYRIC_RATE_LIMIT LYRIC_UNAVAILABLE LYRIC_NOT_FOUND LYRIC_HTTP_ERROR LYRIC_INVALID_CONTENT_TYPE LYRIC_RESPONSE_TOO_LARGE LYRIC_METADATA_MISMATCH INVALID_LYRIC_METADATA INVALID_LYRIC_SEARCH INVALID_LYRIC_QUERY LYRIC_ID_MISMATCH INVALID_LYRIC_TEXT INVALID_LYRIC_ID INVALID_LRC INVALID_LRC_LINE UNSUPPORTED_LRC_OFFSET NO_SYNCED_LYRICS BRIDGE_CONTROL_NOT_AUTHORIZED BRIDGE_NO_CLOCK BRIDGE_PLAYER_NOT_CONTROLLABLE BRIDGE_INVALID_COMMAND BRIDGE_TRANSPORT_UNAVAILABLE BRIDGE_UNAVAILABLE BRIDGE_CLOCK_STALE BRIDGE_NAVIGATED BRIDGE_INIT BRIDGE_CALLBACK BRIDGE_SAMPLE BRIDGE_TIMEOUT_FRAME_LOADING BRIDGE_TIMEOUT_PLAYER_CREATED BRIDGE_TIMEOUT_PLAYER_READY YT_2 YT_5 YT_100 YT_101 YT_150 YT_153 TypeError AbortError SyntaxError Error OTHER",
 directive:"script-src script-src-elem connect-src frame-src style-src style-src-elem img-src media-src default-src worker-src",
 visibility:"visible hidden"
};
const schema={
 access:{result:"enum"},owner:{result:"enum"},catalog:{result:"enum",count:"number"},selection:{matched:"boolean",owner:"boolean",lyrics:"boolean"},
 connection:{stage:"enum"},bridge_send:{op:"enum",value:"number"},bridge_snapshot:{state:"number",time:"number",duration:"number",rate:"number"},
 bridge_error:{code:"enum"},control:{allowed:"boolean",enabled:"boolean"},transport:{result:"enum"},
 lyrics_request:{target:"enum"},lyrics_response:{target:"enum",status:"number"},lyrics_error:{target:"enum",code:"enum"},
 lyrics_candidate:{index:"number",duration:"number",delta:"number",hasSynced:"boolean",hasPlain:"boolean"},lyrics_alignment:{code:"enum",duration:"number",delta:"number",hasRows:"boolean",rowsFit:"boolean",synced:"boolean",offsetMs:"number"},repeat_action:{action:"enum",reason:"enum"},lyrics_search:{count:"number",matches:"number",durationMatches:"number"},lyrics_flow:{result:"enum",code:"enum",synced:"boolean"},
 csp:{directive:"enum",target:"enum"},js_error:{code:"enum"},visibility:{visibility:"enum"},click:{action:"enum",disabled:"boolean"},screen:{stage:"enum",playDisabled:"boolean",rateDisabled:"boolean",startDisabled:"boolean",endDisabled:"boolean",repeatDisabled:"boolean",candidates:"number",hasPlayer:"boolean",hasPanel:"boolean"}
};
export function sanitize(kind,data={}){
 const spec=schema[kind];if(!spec||!Object.hasOwn(schema,kind))return null;
 const safe={type:kind};
 for(const [k,t] of Object.entries(spec)){
  const v=data[k];if(t==="boolean"&&typeof v==="boolean")safe[k]=v;
  else if(t==="number"&&typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e6)safe[k]=Math.round(v*1000)/1000;
  else if(t==="enum"&&typeof v==="string"&&enums[k]?.split(" ").includes(v))safe[k]=v;
  else if(k==="code"&&t==="enum"&&v!==undefined&&v!==null)safe[k]="OTHER";
 }
 return safe;
}
export function createRecorder(now=()=>performance.now()){
 let running=false,t0=0,events=[],dropped=0,lastSnapshot=-Infinity,lastControl="",lastScreen="",latest={};
 return {get running(){return running;},emit(kind,data){
  const safe=sanitize(kind,data);if(!safe)return;
  if(["access","owner","catalog","selection","connection","control","lyrics_flow","lyrics_alignment"].includes(kind)){
   const same=JSON.stringify(latest[kind])===JSON.stringify(safe);latest[kind]=safe;if(same)return;
  }
  if(!running)return;
  if(kind==="bridge_send"&&safe.op==="sample")return;
  const t=now();
  if(kind==="bridge_snapshot"){
   if(t-lastSnapshot<1000)return;lastSnapshot=t;
  }
  if(kind==="screen"){const key=JSON.stringify(safe);if(key===lastScreen)return;lastScreen=key;}
  if(kind==="control"){const key=JSON.stringify(safe);if(key===lastControl)return;lastControl=key;}
  if(events.length>=2000){dropped++;return;}events.push({ms:Math.round(t-t0),...safe});
 },start(){running=true;t0=now();events=[];dropped=0;lastSnapshot=-Infinity;lastControl="";lastScreen="";for(const v of Object.values(latest))events.push({ms:0,...v,initial:true});},
 stop(){running=false;return {version:VERSION,elapsedMs:Math.round(now()-t0),dropped,events:[...events]};}};
}
const recorder=createRecorder();
export const diag=(kind,data)=>recorder.emit(kind,data);
let mounted=false;
export function mountDiagnostics(){
 if(mounted||typeof document==="undefined"||location.origin!=="https://chiuney.github.io"||location.pathname!=="/karaoke-log-prc73-trial/practice-preview.html")return;
 mounted=true;
 const doc=document,box=doc.createElement("section"),heading=doc.createElement("h2"),note=doc.createElement("p"),row=doc.createElement("div"),out=doc.createElement("textarea");
 box.id="prc-diagnostic";box.setAttribute("aria-label","実機診断");box.style.cssText="margin:12px 0;padding:12px;border:1px solid #d7dcd5;border-radius:12px;background:#fff;color:#24332e;";
 heading.textContent="実機診断";heading.style.cssText="font-size:16px;margin:0 0 8px";
 note.setAttribute("role","status");note.textContent="診断開始を押してから操作してください。";
 row.style.cssText="display:flex;gap:8px;flex-wrap:wrap";
 const button=label=>{const b=doc.createElement("button");b.type="button";b.textContent=label;b.style.cssText="min-height:44px;padding:8px 12px;border:1px solid #6d9188;border-radius:8px;background:#fff;color:#244e47";row.append(b);return b;};
 const start=button("診断開始"),end=button("診断終了"),copy=button("結果コピー");
 end.disabled=copy.disabled=true;
 out.readOnly=true;out.hidden=true;out.setAttribute("aria-label","診断結果JSON");out.style.cssText="width:100%;box-sizing:border-box;margin-top:8px;min-height:120px;font-size:12px";
 box.append(heading,note,row,out);doc.body.prepend(box);
 let timer=null,deadline=null,result="";
 const screen=()=>{
  const q=s=>doc.querySelector(s),disabled=s=>{const n=q(s);return n?!!n.disabled:undefined;};
  diag("screen",{stage:q(".prc-connection-status")?.dataset.stage,playDisabled:disabled(".prc-v15-play"),rateDisabled:disabled('select[aria-label="再生速度"]'),startDisabled:disabled('[data-prc-boundary="start"]'),endDisabled:disabled('[data-prc-boundary="end"]'),repeatDisabled:disabled("[data-prc-repeat]"),candidates:doc.querySelectorAll(".prc-lyrics-choices button").length,hasPlayer:!!q('iframe[src*="practice-youtube-bridge-v5.html"]'),hasPanel:!!q(".prc-session-panel")});
 };
 const click=e=>{const n=e.target.closest?.(".prc-session-host button,.prc-session-host select,.prc-session-host input");if(!n)return;let action="other";
 if(n.matches(".prc-v15-play"))action="play";else if(n.matches('[data-prc-boundary="start"]'))action="boundary_start";else if(n.matches('[data-prc-boundary="end"]'))action="boundary_end";else if(n.matches("[data-prc-repeat]"))action="repeat";else if(n.matches(".prc-v15-seek"))action="seek";else if(n.matches('select[aria-label="再生速度"]'))action="rate";else if(n.matches(".prc-session-clear"))action="clear";
 diag("click",{action,disabled:!!n.disabled});};
 const csp=e=>diag("csp",{directive:e.violatedDirective,target: typeof e.blockedURI==="string"&&e.blockedURI.startsWith("https://lrclib.net/")?"lyrics_search":undefined});
 const error=()=>diag("js_error",{code:"Error"});
 const visibility=()=>diag("visibility",{visibility:doc.visibilityState});
 function finish(){
  if(!recorder.running)return;screen();clearInterval(timer);clearTimeout(deadline);doc.removeEventListener("click",click,true);doc.removeEventListener("change",click,true);doc.removeEventListener("securitypolicyviolation",csp);doc.removeEventListener("visibilitychange",visibility);window.removeEventListener("error",error);window.removeEventListener("unhandledrejection",error);
  result=JSON.stringify(recorder.stop(),null,2);out.value=result;out.hidden=false;start.disabled=false;end.disabled=true;copy.disabled=false;note.textContent="診断終了。結果コピーを押してください。";
 }
 start.addEventListener("click",()=>{if(recorder.running)return;result="";out.value="";out.hidden=true;recorder.start();start.disabled=true;end.disabled=false;copy.disabled=true;note.textContent="診断中（最大3分）。曲を選択し、再生・速度・区間を操作してください。";
 doc.addEventListener("click",click,true);doc.addEventListener("change",click,true);doc.addEventListener("securitypolicyviolation",csp);doc.addEventListener("visibilitychange",visibility);window.addEventListener("error",error);window.addEventListener("unhandledrejection",error);
 screen();timer=setInterval(screen,2000);deadline=setTimeout(finish,180000);});
 end.addEventListener("click",finish);
 copy.addEventListener("click",async()=>{if(!result)return;try{await navigator.clipboard.writeText(result);note.textContent="コピーしました。ChatGPTに貼り付けてください。";}catch{out.focus();out.select();out.setSelectionRange(0,out.value.length);note.textContent="自動コピーできませんでした。結果欄を長押ししてコピーしてください。";}});
}
