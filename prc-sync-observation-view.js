// Isolated, caller-authorized view. Existing player bridge is injected.
// No automatic playback, audio download/capture, persistent storage or data write.
import {inspectSuppliedCandidateIds,createSyncClockTrace} from './prc-sync-observation.js';
export function mountSyncObservationView({doc,fixture,record,reauthorize,allowed,createProvider,createFrame,createBridge}={}){
 const el=id=>doc.getElementById(id),panel=el('sync-observation'),start=el('sync-prepare'),stop=el('sync-stop'),save=el('sync-result'),clock=el('sync-clock'),status=el('sync-status'),host=el('sync-player');
 if(!panel||!start||!stop||!save||!clock||!status||!host)throw Error('OBSERVATION_VIEW_MISSING');
 let generation=0,attempted=false,busy=false,bridge=null,frame=null,controller=null,candidates=null,trace=null,current=null;
 const setStatus=s=>status.textContent=s;
 const eligible=r=>r&&r.song===fixture.trackName&&r.artist===fixture.artistName&&allowed(r)===true;
 const active=()=>current!==null&&eligible(current)&&!controller?.signal.aborted&&!doc.hidden;
 function controls(){
  panel.hidden=!eligible(record());start.disabled=busy||attempted||!eligible(record())||doc.hidden;
  stop.disabled=!busy&&!bridge;save.disabled=!eligible(record())||busy||Boolean(bridge)||(!candidates&&!trace);
 }
 function close(reason,{discard=false}={}){
  generation++;controller?.abort();controller=null;bridge?.destroy();bridge=null;frame?.remove();frame=null;
  trace?.stop(reason);busy=false;current=null;
  if(discard){candidates=null;trace=null;clock.textContent='—';}
  controls();
 }
 function reset(){close('context_changed',{discard:true});if(!eligible(record()))panel.hidden=true;else setStatus(attempted?'このページでは準備済みです。再検索・自動再試行は行いません。':'対象曲の認可後、観測準備を押してください。');controls();}
 start.onclick=async()=>{
  const r=record();if(busy||attempted||!eligible(r)||doc.hidden)return;
  busy=true;attempted=true;current=r;controller=new AbortController();const mine=++generation;controls();
  const localActive=()=>mine===generation&&active();
  setStatus('既取得候補の歌詞行を確認中（最大 '+fixture.ids.length+' 件）…');
  try{
   await reauthorize(r);
   if(!localActive())throw Error('AUTHORIZATION_LOST');
   const provider=createProvider({allowed:localActive,signal:controller.signal,ids:fixture.ids});
   const inspected=await inspectSuppliedCandidateIds({ids:fixture.ids,trackName:fixture.trackName,artistName:fixture.artistName,getById:(...args)=>provider.getById(...args),allowed:localActive,signal:controller.signal,
     onProgress:(n,total)=>{if(localActive())setStatus('同期歌詞候補を確認中：'+n+' / '+total);}});
   if(!localActive())throw Error('AUTHORIZATION_LOST');
   candidates=inspected;
   if(candidates.state!=='complete'){setStatus('候補確認を停止しました（'+(candidates.reason??'不明')+'）。再試行は行いません。');close('candidate_stop');return;}
   trace=createSyncClockTrace({now:()=>doc.defaultView.performance.now()});
   frame=createFrame(doc);let started=false,ended=false;
   const update=s=>{
    if(!localActive()||ended)return;
    clock.textContent=s.time.toFixed(3)+' / '+s.duration.toFixed(3)+' 秒';
    if(Math.abs(s.duration-fixture.expectedDuration)>2){setStatus('実プレイヤー時間が記録値と一致しません。観測を停止しました。');close('duration_mismatch');return;}
    if(!trace.add(s)){setStatus('観測を停止しました（時刻または映像識別の不整合）。');close('trace_invalid');return;}
    if(s.state===1&&!started){started=true;setStatus('観測中。曲の最後まで再生してください。');}
    if(started&&s.state===0){ended=true;trace.stop('player_ended');setStatus('時刻観測終了。画面収録を停止し、結果ファイルを保存してください。');close('player_ended');}
   };
   bridge=createBridge({frame,videoId:fixture.videoId,allowed:localActive,commandAllowed:()=>false,transportAllowed:()=>false,
    onSnapshot:update,onStale:()=>{clock.textContent='時刻取得待ち';},onStatus:stage=>{if(!started&&localActive())setStatus(stage==='SNAPSHOT_READY'?'準備完了。動画内の再生を押してください。':'プレイヤーを準備中…');},
    onError:reason=>{if(localActive()){setStatus('プレイヤー観測失敗（'+reason+'）。');close('bridge_error');}}});
   host.replaceChildren(frame);setStatus('候補確認完了。プレイヤーを準備中…');
  }catch(e){if(mine===generation){setStatus('観測準備を停止しました（'+(typeof e?.message==='string'&&/^[A-Z_0-9]{1,80}$/.test(e.message)?e.message:'通信エラー')+'）。');close('prepare_error');}}
  finally{if(mine===generation){busy=false;controls();}}
 };
 stop.onclick=()=>{setStatus('観測を停止しました。正式同期精度は未測定です。');close('user_stopped');};
 save.onclick=()=>{
  if(!eligible(record())||busy||bridge||(!candidates&&!trace))return;
  const payload={schema:'prc-sync-observation-v1',candidateInspection:candidates,clockTrace:trace?.exportTrace()??null,formalMeasurement:false};
  const blob=new Blob([JSON.stringify(payload)],{type:'application/json'}),url=URL.createObjectURL(blob),a=doc.createElement('a');
  a.href=url;a.download='karaoke-sync-observation.json';doc.body.append(a);a.click();a.remove();doc.defaultView.setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const visibility=()=>{if(doc.hidden&&(busy||bridge)){setStatus('画面非表示により観測を停止しました。再試行は行いません。');close('hidden');}controls();};
 doc.addEventListener('visibilitychange',visibility);
 reset();
 return Object.freeze({reset,destroy(){close('destroyed',{discard:true});doc.removeEventListener('visibilitychange',visibility);}});
}
