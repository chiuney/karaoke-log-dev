// Isolated, caller-authorized view. Existing player bridge is injected.
// No automatic playback, audio download/capture, persistent storage or data write.
import {inspectSuppliedCandidateIds,createSyncClockTrace} from './prc-sync-observation.js';
import {createCaptureMarker,formatCaptureClock} from './prc-sync-capture.js';
export function mountSyncObservationView({doc,fixture,record,reauthorize,allowed,createProvider,createFrame,createBridge,newCaptureMarker=createCaptureMarker}={}){
 const el=id=>doc.getElementById(id),panel=el('sync-observation'),start=el('sync-prepare'),clockOnly=el('sync-clock-only'),stop=el('sync-stop'),save=el('sync-result'),clock=el('sync-clock'),status=el('sync-status'),host=el('sync-player');
 if(!panel||!start||!clockOnly||!stop||!save||!clock||!status||!host)throw Error('OBSERVATION_VIEW_MISSING');
 const MAX_WAIT_MS=180000,MAX_OBSERVATION_MS=900000,END_CONFIRM_WAIT_MS=10000;
 let generation=0,attempted=false,busy=false,bridge=null,frame=null,controller=null,candidates=null,trace=null,capture=null,current=null,waitTimer=null,overallTimer=null;
 if(clock.style){clock.style.whiteSpace='pre-line';clock.style.fontVariantNumeric='tabular-nums';clock.style.overflowWrap='anywhere';}
 const setStatus=s=>status.textContent=s;
 const eligible=r=>r&&r.song===fixture.trackName&&r.artist===fixture.artistName&&allowed(r)===true;
 const active=()=>current!==null&&eligible(current)&&!controller?.signal.aborted&&!doc.hidden;
 function controls(){
  panel.hidden=!eligible(record());start.disabled=busy||attempted||!eligible(record())||doc.hidden;clockOnly.disabled=start.disabled;
  stop.disabled=!busy&&!bridge;save.disabled=!eligible(record())||busy||Boolean(bridge)||(!candidates&&!trace);
 }
 function close(reason,{discard=false}={}){
  doc.defaultView.clearTimeout(waitTimer);doc.defaultView.clearTimeout(overallTimer);waitTimer=overallTimer=null;
  generation++;controller?.abort();controller=null;bridge?.destroy();bridge=null;frame?.remove();frame=null;
  trace?.stop(reason);busy=false;current=null;
  if(discard){candidates=null;trace=null;capture=null;clock.textContent='—';}
  else if(capture){const last=trace?.latestSample();clock.textContent='観測終了（現在時刻未確認）\n観測 '+capture.tag+(last?'\n最後の確認時刻 '+last.mediaSec.toFixed(3)+' 秒':'');}
  controls();
 }
 function reset(){close('context_changed',{discard:true});if(!eligible(record()))panel.hidden=true;else setStatus(attempted?'このページでは準備済みです。再検索・自動再試行は行いません。':'対象曲の認可後、観測準備を押してください。');controls();}
 async function prepare(inspectCandidates){
  const r=record();if(busy||attempted||!eligible(r)||doc.hidden)return;
  busy=true;attempted=true;current=r;controller=new AbortController();const mine=++generation;controls();
  const localActive=()=>mine===generation&&active();
  setStatus(inspectCandidates?'既取得候補の歌詞行を確認中（最大 '+fixture.ids.length+' 件）…':'プレイヤー認可確認中…');
  try{
   await reauthorize(r);
   if(!localActive())throw Error('AUTHORIZATION_LOST');
   if(inspectCandidates){const provider=createProvider({allowed:localActive,signal:controller.signal,ids:fixture.ids});
   const inspected=await inspectSuppliedCandidateIds({ids:fixture.ids,trackName:fixture.trackName,artistName:fixture.artistName,getById:(...args)=>provider.getById(...args),allowed:localActive,signal:controller.signal,
     onProgress:(n,total)=>{if(localActive())setStatus('同期歌詞候補を確認中：'+n+' / '+total);}});
   if(!localActive())throw Error('AUTHORIZATION_LOST');
   candidates=inspected;
   if(candidates.state!=='complete'){setStatus('候補確認を停止しました（'+(candidates.reason??'不明')+'）。再試行は行いません。');close('candidate_stop');return;}}
   capture=newCaptureMarker();
   // Calibration branch: retain actual received snapshots without artificial interpolation.
   trace=createSyncClockTrace({now:()=>doc.defaultView.performance.now(),minGapMs:0,maxSamples:30000});
   clock.textContent='観測 '+capture.tag+'\n楽曲時刻の確認待ち';
   frame=createFrame(doc);let started=false,ended=false,duration=null,waiting=false,lastVerified=null;
   const wait=reason=>{
    if(!localActive()||ended)return;
    // At the last 0.1s of a verified 1x clock, keep the evidence
    // but do not wait another three minutes for an unverified post-roll.
    const nearEnd=started&&lastVerified?.state===1&&lastVerified.rate===1&&lastVerified.duration-lastVerified.time<=0.1;
    if(!waiting){waiting=true;trace.interrupt(reason);waitTimer=doc.defaultView.setTimeout(()=>{if(localActive()){
     setStatus(nearEnd?'終端の確定時刻を確認できませんでした。取得済みの観測結果を保存できます（正式測定未完了）。':'楽曲時刻を確認できない状態が3分続いたため観測を停止しました。');
     close(nearEnd?'near_end_unverified':'clock_wait_timeout');
    }},nearEnd?END_CONFIRM_WAIT_MS:MAX_WAIT_MS);}
    clock.textContent=lastVerified?'最後の確認時刻 '+lastVerified.time.toFixed(3)+' / '+lastVerified.duration.toFixed(3)+' 秒（現在時刻未確認）\n観測 '+capture.tag:'楽曲時刻の確認待ち\n観測 '+capture.tag;
    setStatus(nearEnd?'終端時刻の確認待ち（最大10秒）。':'広告・読み込み等で楽曲時刻を確認できません。再生は止めず待機中です。');
   };
   overallTimer=doc.defaultView.setTimeout(()=>{if(localActive()){setStatus('観測時間の上限に達しました。');close('observation_timeout');}},MAX_OBSERVATION_MS);
   const update=s=>{
    if(!localActive()||ended)return;
    // The bridge may expose temporary ad clocks or no target clock. Never
    // treat their durations or an early ENDED state as target-song evidence.
    if(s.videoId!==fixture.videoId||!Number.isFinite(s.duration)||Math.abs(s.duration-fixture.expectedDuration)>2||(duration!==null&&s.duration!==duration)){wait('unverified_media_clock');return;}
    if(s.state===0&&(!started||s.time<s.duration-1)){wait('unverified_ended_state');return;}
    const resumed=waiting,firstVerified=duration===null;waiting=false;doc.defaultView.clearTimeout(waitTimer);waitTimer=null;duration=s.duration;
    if(!trace.add(s)){setStatus('観測を停止しました（時刻または映像識別の不整合）。');close('trace_invalid');return;}
    clock.textContent=formatCaptureClock(capture,trace.latestSample());
    lastVerified={time:s.time,duration:s.duration,state:s.state,rate:s.rate};
    if(s.state===1&&!started){started=true;setStatus('観測中。曲の最後まで再生してください。');}
    else if(resumed||firstVerified)setStatus(started?'楽曲時刻の観測を再開しました。':'楽曲時刻を確認しました。動画内の再生を押してください。');
    if(started&&s.state===0){ended=true;trace.stop('player_ended');setStatus('時刻観測終了。画面収録を停止し、結果ファイルを保存してください。');close('player_ended');}
   };
   bridge=createBridge({frame,videoId:fixture.videoId,allowed:localActive,commandAllowed:()=>false,transportAllowed:()=>false,
    onSnapshot:update,onStale:()=>wait('stale_media_clock'),onStatus:stage=>{if(!started&&!waiting&&localActive())setStatus(stage==='SNAPSHOT_READY'?'準備完了。動画内の再生を押してください。':'プレイヤーを準備中…');},
    onError:reason=>{if(localActive()){setStatus('プレイヤー観測失敗（'+reason+'）。');close('bridge_error');}}});
   host.replaceChildren(frame);setStatus('プレイヤーを準備中…');
  }catch(e){if(mine===generation){setStatus('観測準備を停止しました（'+(typeof e?.message==='string'&&/^[A-Z_0-9]{1,80}$/.test(e.message)?e.message:'通信エラー')+'）。');close('prepare_error');}}
  finally{if(mine===generation){busy=false;controls();}}
 }
 start.onclick=()=>prepare(true);clockOnly.onclick=()=>prepare(false);
 stop.onclick=()=>{setStatus('観測を停止しました。正式同期精度は未測定です。');close('user_stopped');};
 save.onclick=()=>{
  if(!eligible(record())||busy||bridge||(!candidates&&!trace))return;
  const payload={schema:'prc-sync-observation-v1',candidateInspection:candidates,clockTrace:trace?.exportTrace()??null,capture,formalMeasurement:false};
  const blob=new Blob([JSON.stringify(payload)],{type:'application/json'}),url=URL.createObjectURL(blob),a=doc.createElement('a');
  a.href=url;a.download='karaoke-sync-observation.json';doc.body.append(a);a.click();a.remove();doc.defaultView.setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const visibility=()=>{if(doc.hidden&&(busy||bridge)){setStatus('画面非表示により観測を停止しました。再試行は行いません。');close('hidden');}controls();};
 doc.addEventListener('visibilitychange',visibility);
 reset();
 return Object.freeze({reset,destroy(){close('destroyed',{discard:true});doc.removeEventListener('visibilitychange',visibility);}});
}

