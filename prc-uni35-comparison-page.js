import {createComparisonTrial,VIDEO_ID,CANDIDATE_IDS} from './prc-uni35-comparison-trial.js';
import {createPracticeBridge,createPracticeBridgeFrame} from './prc-practice-bridge.js';
import {createPracticeControlPolicy} from './prc-practice-control-policy.js';
import {createLimitedMaterialLoader} from './prc-uni39-limited-loader.js';
import {createComparisonAuth} from './prc-uni35-auth.js';
const materials=[];
const $=id=>document.getElementById(id),controls=['seek','rate','loop','unloop'];
let bridge=null,trial=null,policy=null,active=false,chosen=null,dragging=false,seeking=null;
function status(s){$('status').textContent=s;}
function stop(reason='終了しました'){dragging=false;seeking=null;active=false;trial?.destroy();trial=null;bridge?.destroy();bridge=null;policy?.stop();policy=null;$('player').replaceChildren();$('lyrics').replaceChildren();for(const id of controls)$(id).disabled=true;$('transport').disabled=$('stop').disabled=true;$('start').disabled=!chosen;status(reason);}
for(const id of CANDIDATE_IDS){const option=new Option(String(id),String(id));option.disabled=!materials.some(m=>m.id===id);$('candidate').append(option);}
const consent=$('private-use');
let acquiring=false,finished=false,acquisitionController=null;
const auth=createComparisonAuth({createClient:(...args)=>clientFactory(...args),onRevoke:()=>{acquisitionController?.abort();materials.length=0;chosen=null;consent.checked=false;consent.disabled=true;$('acquire').disabled=true;$('logout').disabled=true;stop('認証が必要です');}});
let clientFactory;
$('auth-form').onsubmit=async e=>{e.preventDefault();const p=$('password').value;$('password').value='';const b=$('auth-form').querySelector('button');b.disabled=true;try{clientFactory=(await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm')).createClient;await auth.login(p);if(document.hidden){auth.revoke();return;}consent.disabled=false;$('logout').disabled=false;status('本人認証済み');}catch{auth.revoke();status('認証または利用権限確認に失敗');}finally{b.disabled=false;}};
$('logout').onclick=()=>{auth.logout().catch(()=>{});};
const loader=createLimitedMaterialLoader({fetcher:(url,init)=>{acquisitionController=new AbortController();const controller=acquisitionController;init.signal?.addEventListener('abort',()=>controller.abort(),{once:true});return fetch(url,{...init,signal:controller.signal});},authorized:()=>auth.allowed()&&consent.checked&&!document.hidden});
consent.onchange=()=>{ $('acquire').disabled=!consent.checked||acquiring||finished;if(!consent.checked){materials.length=0;chosen=null;stop('利用終了');} };
$('acquire').onclick=async()=>{if(acquiring||finished||!consent.checked||!auth.allowed())return;acquiring=true;$('acquire').disabled=true;try{for(const id of CANDIDATE_IDS){try{const m=await loader.get(id);if(!consent.checked||document.hidden||!auth.allowed())break;materials.push(m);const option=[...$('candidate').options].find(o=>Number(o.value)===id);option.disabled=false;$('candidate').value=String(id);choose();status('歌詞取得済み・試作開始可能');break;}catch(e){if(e.message!=='NOT_FOUND')throw e;await new Promise(r=>setTimeout(r,300));}}if(!chosen)status('利用可能な素材なし');}catch{status('取得停止：通信または素材異常');}finally{acquiring=false;finished=true;}};
function choose(){chosen=materials.find(m=>m.id===Number($('candidate').value))||null;$('start').disabled=!chosen;}
$('candidate').onchange=()=>{stop();choose();};choose();
function safe(fn){try{fn();}catch{stop('安全停止：操作または時計異常');}}
$('start').onclick=()=>safe(()=>{
 if(!chosen||document.hidden||!consent.checked||!auth.allowed())return;stop();active=true;policy=createPracticeControlPolicy({videoId:VIDEO_ID});
 const frame=createPracticeBridgeFrame(document),allowed=()=>active&&!document.hidden&&auth.allowed();
 bridge=createPracticeBridge({frame,videoId:VIDEO_ID,allowed,transportAllowed:allowed,commandAllowed:()=>policy?.allows(bridge?.read())===true,onCommand:(op,value)=>policy.command(op,value),onReady:()=>{$('transport').disabled=false;},
 onSnapshot:s=>{const recovering=seeking!==null;
 // Suppress sync ticks only for the bounded, explicitly requested seek.
 if(seeking){
  const elapsed=performance.now()-seeking.at;
  if(elapsed<0||elapsed>2000||!policy.allows(s)||![seeking.state,3].includes(s.state)){
   stop('安全停止：clock-or-control-unavailable');return;
  }
  // A sampled pre-command clock is not evidence that the seek completed.
  const slack=.35+(seeking.state===1?s.rate*elapsed/1000:0);
  if(s.state===3||s.time<seeking.target-.35||s.time>seeking.target+slack){
   if(s.state===3&&!policy.observe(s)){stop('安全停止：clock-or-control-unavailable');return;}
   status('位置変更中・再生時計の復帰待ち');return;
  }
  seeking=null;
 }
 const enabled=policy.observe(s);
 if(recovering&&!enabled){stop('安全停止：clock-or-control-unavailable');return;}
 $('transport').disabled=!bridge.canTransport();
 if(!trial&&enabled){trial=createComparisonTrial({host:$('lyrics'),player:bridge.player,allowed,visible:()=>!document.hidden,contentControlAllowed:()=>policy.allows(bridge.read()),onStop:reason=>{if(!['candidate-change','disposed'].includes(reason))queueMicrotask(()=>stop('安全停止：'+reason));}});trial.select(chosen);}
 if(trial&&!trial.tick())return;
 $('time').textContent=s.time.toFixed(1)+' / '+s.duration.toFixed(1)+' 秒';$('seek').max=String(s.duration);if(!dragging)$('seek').value=String(s.time);
 if([...$('rate').options].map(o=>Number(o.value)).join(',')!==s.rates.join(','))$('rate').replaceChildren(...s.rates.map(r=>new Option(String(r),String(r))));
 $('rate').value=String(s.rate);for(const id of controls)$(id).disabled=!trial||!enabled;status(trial?'比較試作中・正式精度未検証':'再生時計の確認待ち');},
 onStale:()=>stop('安全停止：時計中断'),onError:()=>stop('安全停止：プレーヤー異常'),onPlaybackBlocked:()=>status('プレーヤー上で再生してください')});
 $('player').append(frame);$('start').disabled=true;$('stop').disabled=false;status('プレーヤー準備中');
});
$('transport').onclick=()=>safe(()=>bridge.transport());$('stop').onclick=()=>stop();
$('seek').addEventListener('pointerdown',()=>{dragging=true;});
$('seek').addEventListener('input',()=>{dragging=true;});
$('seek').addEventListener('pointercancel',()=>{dragging=false;});
$('seek').addEventListener('blur',()=>{dragging=false;});
$('seek').onchange=()=>{
 const target=Number($('seek').value),s=bridge?.read();dragging=false;
 if(seeking||!trial||!policy?.allows(s)||![1,2].includes(s?.state)){status('再生時計の復帰後に位置を変更してください');return;}
 if(!Number.isFinite(target)||target<0||target>s.duration){status('再生位置が無効です');return;}
 seeking={target,state:s.state,at:performance.now()};
 for(const id of controls)$(id).disabled=true;
 $('transport').disabled=true;
 safe(()=>{trial.seek(target);status('位置変更中・再生時計の復帰待ち');});
};
$('rate').onchange=()=>safe(()=>trial.rate(Number($('rate').value)));
$('loop').onclick=()=>safe(()=>{trial.configure({start:Number($('a').value),end:Number($('b').value)});trial.loop(true);});
$('unloop').onclick=()=>safe(()=>trial.loop(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden){auth.revoke();stop('安全停止：画面非表示');}});window.addEventListener('pagehide',()=>auth.revoke());
