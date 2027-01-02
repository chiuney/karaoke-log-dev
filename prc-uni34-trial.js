import {parseSyncedLyrics,createRepeatController} from './prc-practice-core.js';
import {mountPracticeLyrics} from './prc-practice-lyrics-view.js';
const $=id=>document.getElementById(id),duration=24,videoId='synthetic01';
const rows=parseSyncedLyrics(Array.from({length:12},(_,i)=>'[00:'+String(i*2).padStart(2,'0')+']架空行 '+(i+1)).join('\n'));
let time=0,rate=1,playing=false,last=null,frame=null,view=null,alive=true;
const repeat=createRepeatController({sampledCrossing:true});
function draw(){ $('seek').value=String(time);$('time').textContent=time.toFixed(1)+' / 24 秒';view?.setPosition(time);$('play').textContent=playing?'一時停止':'再生'; }
function stop(reason=''){playing=false;last=null;if(frame!==null)cancelAnimationFrame(frame);frame=null;if(reason){repeat.disable();$('loop').checked=false;$('status').textContent=reason;}draw();}
function mount(){view?.destroy();view=mountPracticeLyrics({host:$('lyrics'),rows:$('plain').checked?null:rows,plain:$('plain').checked?'架空歌詞（同期なし）':null,duration,allowed:()=>alive,onSection:()=>{throw Error('TRIAL_ONLY');}});draw();}
function configure(){repeat.configure({videoId,start:4,end:12,duration});if($('loop').checked){repeat.enable();if(time<4||time>=12)time=4;}draw();}
function tick(now){frame=null;if(!playing||!alive)return;try{if(document.hidden||!Number.isFinite(now)||last!==null&&(now<last||now-last>250)){stop('安全停止：時計中断');return;}if(last!==null)time=Math.min(duration,time+(now-last)*rate/1000);last=now;const action=repeat.observe({videoId,time,duration,rate,state:1,allowed:true},now);if(action.type==='seek')time=action.time;if(action.type==='disabled'){stop('反復停止：'+action.reason);return;}draw();if(time>=duration){stop();return;}frame=requestAnimationFrame(tick);}catch{stop('安全停止：表示エラー');}}
$('play').onclick=()=>{if(playing){stop();return;}if(!alive||document.hidden)return;if(time>=duration)time=0;if($('loop').checked)configure();playing=true;last=null;draw();frame=requestAnimationFrame(tick);};
$('reset').onclick=()=>{stop();time=0;repeat.disable();$('loop').checked=false;draw();};
$('seek').oninput=()=>{const target=Number($('seek').value);stop();time=target;const action=repeat.manualSeek(time);if(action.type==='disabled')$('loop').checked=false;draw();};
$('rate').onchange=()=>{rate=Number($('rate').value);last=null;};
$('loop').onchange=()=>{stop();configure();};
$('plain').onchange=()=>{stop();mount();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('安全停止：画面非表示');});
window.addEventListener('pagehide',()=>{stop();alive=false;view?.destroy();});
mount();
