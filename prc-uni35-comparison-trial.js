// UNI-35: comparison-only adapter. No network, persistence or product selection.
import {parseSyncedLyrics} from './prc-practice-core.js';
import {mountPracticeLyrics} from './prc-practice-lyrics-view.js';
import {createYoutubePracticeSession} from './prc-youtube-session.js';
export const VIDEO_ID='IsZAevIfvM0';
export const CANDIDATE_IDS=Object.freeze([1883831,11373028,14530535,25784345,41808421,19489681,24933622,39829737]);
export function createComparisonTrial({host,player,allowed,visible,contentControlAllowed,onStop=()=>{},now}){
 let view=null,session=null,active=null,disposed=false,duration=null;
 const permitted=()=>!disposed&&allowed()===true&&visible()===true;
 function stop(reason){view?.destroy();view=null;session?.destroy();session=null;active=null;duration=null;onStop(reason);}
 function select(material){
  stop('candidate-change');
  if(!permitted()||!material||!CANDIDATE_IDS.includes(material.id)||material.videoId!==VIDEO_ID||
   material.mode!=='comparison_only'||material.canMeasure!==false||material.productSelectionAllowed!==false||material.selectedId!==null||
   material.sourceVerified!==true||material.rowsVerified!==true||material.reuseAuthorized!==true)throw Error('COMPARISON_MATERIAL_UNAVAILABLE');
  if(typeof material.lrc!=='string'||!material.lrc.trim())throw Error('COMPARISON_MATERIAL_UNAVAILABLE');
  const rows=parseSyncedLyrics(material.lrc);
  if(!rows.length||!rows.some(r=>r.lines.some(t=>t.trim())))throw Error('COMPARISON_MATERIAL_UNAVAILABLE');
  session=createYoutubePracticeSession({player,videoId:VIDEO_ID,allowed:permitted,visible,contentControlAllowed,now,sampledBridge:true});
  try{
   const s=session.tick().snapshot;
   if(!s||!Number.isFinite(s.duration)||s.duration<=0||rows.some(r=>r.timeMs>=s.duration*1000))throw Error('COMPARISON_CLOCK_UNAVAILABLE');
   active=material.id;duration=s.duration;
   view=mountPracticeLyrics({host,rows,duration:s.duration,allowed:permitted,onSection:interval=>{if(interval.end===null)throw Error('MANUAL_END_REQUIRED');session.configure(interval);},onSeekPhrase:({timeMs})=>{session.seek(timeMs/1000);return true;},canSeekPhrase:contentControlAllowed});
   view.setPosition(s.time);
  }catch(e){stop('candidate-unavailable');throw e;}
 }
 function tick(){
  if(!session)return null;
  try{const result=session.tick();if(!result.snapshot||result.snapshot.duration!==duration||!permitted()||result.action.type==='disabled'){stop('clock-or-control-unavailable');return null;}view.setPosition(result.snapshot.time);return result.snapshot;}
  catch{stop('comparison-error');return null;}
 }
 function command(fn){if(!session||!permitted())throw Error('COMPARISON_UNAVAILABLE');try{return fn(session);}catch(e){stop('command-error');throw e;}}
 return Object.freeze({select,tick,seek:t=>command(s=>s.seek(t)),rate:r=>command(s=>s.setRate(r)),playPause:()=>command(s=>s.togglePlayback()),loop:on=>command(s=>s.toggle(on)),configure:interval=>command(s=>s.configure(interval)),stop,destroy(){disposed=true;stop('disposed');},getState:()=>Object.freeze({comparisonCandidateId:active,mode:'comparison_only',canMeasure:false,selectedId:null,productSelectionAllowed:false})});
}
