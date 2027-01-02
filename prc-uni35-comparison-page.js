import {createComparisonTrial,VIDEO_ID,CANDIDATE_IDS} from './prc-uni35-comparison-trial.js';
import {createPracticeBridge,createPracticeBridgeFrame} from './prc-practice-bridge.js';
import {createPracticeControlPolicy} from './prc-practice-control-policy.js';
import {createLimitedMaterialLoader} from './prc-uni39-limited-loader.js';
const materials=[];
const $=id=>document.getElementById(id),controls=['seek','rate','loop','unloop'];
let bridge=null,trial=null,policy=null,active=false,chosen=null;
function status(s){$('status').textContent=s;}
function stop(reason='終了しました'){active=false;trial?.destroy();trial=null;bridge?.destroy();bridge=null;policy?.stop();policy=null;$('player').replaceChildren();$('lyrics').replaceChildren();for(const id of controls)$(id).disabled=true;$('transport').disabled=$('stop').disabled=true;$('start').disabled=!chosen;status(reason);}
for(const id of CANDIDATE_IDS){const option=new Option(String(id),String(id));option.disabled=!materials.some(m=>m.id===id);$('candidate').append(option);}
const consent=$('private-use');
let acquiring=false,finished=false;
const loader=createLimitedMaterialLoader({fetcher:(...args)=>fetch(...args),authorized:()=>consent.checked&&!document.hidden});
consent.onchange=()=>{ $('acquire').disabled=!consent.checked||acquiring||finished;if(!consent.checked){materials.length=0;chosen=null;stop('利用終了');} };
$('acquire').onclick=async()=>{if(acquiring||finished||!consent.checked)return;acquiring=true;$('acquire').disabled=true;try{for(const id of CANDIDATE_IDS){try{const m=await loader.get(id);if(!consent.checked||document.hidden)break;materials.push(m);const option=[...$('candidate').options].find(o=>Number(o.value)===id);option.disabled=false;$('candidate').value=String(id);choose();status('歌詞取得済み・試作開始可能');break;}catch(e){if(e.message!=='NOT_FOUND')throw e;await new Promise(r=>setTimeout(r,300));}}if(!chosen)status('利用可能な素材なし');}catch{status('取得停止：通信または素材異常');}finally{acquiring=false;finished=true;}};
function choose(){chosen=materials.find(m=>m.id===Number($('candidate').value))||null;$('start').disabled=!chosen;}
$('candidate').onchange=()=>{stop();choose();};choose();
function safe(fn){try{fn();}catch{stop('安全停止：操作または時計異常');}}
$('start').onclick=()=>safe(()=>{
 if(!chosen||document.hidden||!consent.checked)return;stop();active=true;policy=createPracticeControlPolicy({videoId:VIDEO_ID});
 const frame=createPracticeBridgeFrame(document),allowed=()=>active&&!document.hidden;
 bridge=createPracticeBridge({frame,videoId:VIDEO_ID,allowed,transportAllowed:allowed,commandAllowed:()=>policy?.allows(bridge?.read())===true,onCommand:(op,value)=>policy.command(op,value),onReady:()=>{$('transport').disabled=false;},
 onSnapshot:s=>{const enabled=policy.observe(s);$('transport').disabled=!bridge.canTransport();
 if(!trial&&enabled){trial=createComparisonTrial({host:$('lyrics'),player:bridge.player,allowed,visible:()=>!document.hidden,contentControlAllowed:()=>policy.allows(bridge.read()),onStop:reason=>{if(!['candidate-change','disposed'].includes(reason))queueMicrotask(()=>stop('安全停止：'+reason));}});trial.select(chosen);}
 if(trial&&!trial.tick())return;
 $('time').textContent=s.time.toFixed(1)+' / '+s.duration.toFixed(1)+' 秒';$('seek').max=String(s.duration);$('seek').value=String(s.time);
 if([...$('rate').options].map(o=>Number(o.value)).join(',')!==s.rates.join(','))$('rate').replaceChildren(...s.rates.map(r=>new Option(String(r),String(r))));
 $('rate').value=String(s.rate);for(const id of controls)$(id).disabled=!trial||!enabled;status(trial?'比較試作中・正式精度未検証':'再生時計の確認待ち');},
 onStale:()=>stop('安全停止：時計中断'),onError:()=>stop('安全停止：プレーヤー異常'),onPlaybackBlocked:()=>status('プレーヤー上で再生してください')});
 $('player').append(frame);$('start').disabled=true;$('stop').disabled=false;status('プレーヤー準備中');
});
$('transport').onclick=()=>safe(()=>bridge.transport());$('stop').onclick=()=>stop();
$('seek').onchange=()=>safe(()=>trial.seek(Number($('seek').value)));
$('rate').onchange=()=>safe(()=>trial.rate(Number($('rate').value)));
$('loop').onclick=()=>safe(()=>{trial.configure({start:Number($('a').value),end:Number($('b').value)});trial.loop(true);});
$('unloop').onclick=()=>safe(()=>trial.loop(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden){materials.length=0;chosen=null;consent.checked=false;$('acquire').disabled=true;finished=true;stop('安全停止：画面非表示');}});window.addEventListener('pagehide',()=>stop());
