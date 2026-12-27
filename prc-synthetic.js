(function(root){
'use strict';
const fixtures=Object.freeze({A:Object.freeze([[0,500,60],[500,500,62],[1200,800,64]].map(Object.freeze)),B:Object.freeze([[0,1000,65]].map(Object.freeze))});
function valid(notes){return Array.isArray(notes)&&notes.length>0&&notes.every(n=>Array.isArray(n)&&n.length===3&&n.every(Number.isFinite)&&n[0]>=0&&n[1]>0&&Number.isFinite(n[0]+n[1])&&Number.isInteger(n[2])&&n[2]>=0&&n[2]<=127);}
function active(notes,t){return valid(notes)&&Number.isFinite(t)?notes.findIndex(n=>n[0]<=t&&t<n[0]+n[1]):-1;}
function geometry(notes){if(!valid(notes))throw Error('INVALID_NOTES');return notes.map(([s,d,p])=>[s/10,d/10,(72-p)*8]);}
const mockSongs=Object.freeze([
 {id:'A',title:'架空曲 A',group:'レパートリー',notes:Array.from({length:32},(_,i)=>[i*500,400,60+[0,2,4,5,7,5,4,2][i%8]])},
 {id:'B',title:'架空曲 B',group:'未歌唱曲',notes:Array.from({length:40},(_,i)=>[i*500,350,65+[0,3,5,8,5,3][i%6]])}
].map(song=>Object.freeze({...song,version:"mock-v1",unit:"ms",coverage:"complete",length:Math.max(...song.notes.map(n=>n[0]+n[1])),notes:Object.freeze(song.notes.map(Object.freeze)),beats:Object.freeze(Array.from({length:Math.ceil(Math.max(...song.notes.map(n=>n[0]+n[1]))/500)},(_,i)=>Object.freeze([i*500,i%4===0])))})));
function validateInput(song,id,version){
 if(!song||song.id!==id||song.version!==version||typeof id!=='string'||!id||typeof version!=='string'||!version||song.unit!=='ms'||song.coverage!=='complete'||!Number.isSafeInteger(song.length)||song.length<=0||!valid(song.notes)||!Array.isArray(song.beats)||!song.beats.length)return false;
 let last=0;for(const [s,d,p] of song.notes){if(!Number.isSafeInteger(s)||!Number.isSafeInteger(d)||s<last||s+d>song.length)return false;last=s+d;}
 let prev=-1;for(const beat of song.beats){if(!Array.isArray(beat)||beat.length!==2||!Number.isSafeInteger(beat[0])||beat[0]<=prev||beat[0]>=song.length||typeof beat[1]!=='boolean')return false;prev=beat[0];}return song.beats[0][0]===0&&song.beats[0][1]===true;
}
function createClock(now){let position=0,anchor=null;return Object.freeze({seek(p){position=p;anchor=null;},play(){if(anchor===null)anchor=now()-position;},pause(){if(anchor!==null){position=Math.max(0,now()-anchor);anchor=null;}},read(){return anchor===null?position:Math.max(0,now()-anchor);},rebase(p){position=p;anchor=now()-p;}});}
const model=Object.freeze({fixtures,valid,active,geometry,mockSongs,validateInput,createClock});
if(typeof module==='object'&&module.exports){module.exports=model;return;}
let current=null;
function close(){const c=current;current=null;if(c)c.dispose();}
function allowed(host){return host===document.getElementById('app')&&host?.isConnected&&!host.hidden&&root.KaraokeSyntheticOwnerAllowed?.()===true;}
function open(host){
 if(arguments.length!==1||!allowed(host))return false;
 close();
 const opener=host.querySelector('[data-prc-open] button')||document.activeElement;
 const panel=document.createElement('section');panel.className='prc-synthetic';panel.setAttribute('aria-label','合成音符の練習');
 panel.innerHTML=`<div class="prc-heading"><h2>歌唱練習</h2><button type="button" data-prc-close>閉じる</button></div><p class="prc-notice">架空曲・無音の模擬練習</p><div class="prc-card" data-prc-picker><h3 tabindex="-1" data-prc-picker-heading>曲を選択</h3><div class="prc-options"><button type="button" data-group="レパートリー" aria-pressed="true">レパートリー</button><button type="button" data-group="未歌唱曲" aria-pressed="false">未歌唱曲</button></div><div data-prc-songs></div></div><div data-prc-work hidden><div class="prc-heading prc-song"><strong tabindex="-1" data-prc-title></strong><button type="button" data-prc-change>曲を変更</button></div><div class="prc-card"><div class="prc-heading"><h3>音程バー</h3><label class="prc-inline"><input type="checkbox" data-prc-rhythm checked> 拍・小節線</label></div><div class="prc-options" aria-label="表示範囲"><button type="button" data-zoom="4" aria-pressed="false">4秒</button><button type="button" data-zoom="8" aria-pressed="true">8秒</button><button type="button" data-zoom="12" aria-pressed="false">12秒</button></div><svg viewBox="0 0 320 160" role="img" aria-label="模擬音程バー"></svg><label class="prc-seek-label">位置 <input data-prc-seek type="range" min="0" max="16000" step="1" value="0"></label><div class="prc-loop-track" aria-hidden="true"><span data-prc-band></span></div><div class="prc-transport"><button type="button" data-prc-play>再生</button><output data-prc-time></output></div><div class="prc-heading"><h3>区間反復</h3><label class="prc-inline"><input type="checkbox" data-prc-loop disabled> ON</label></div><div class="prc-options"><button type="button" data-prc-a>Aを指定</button><button type="button" data-prc-b disabled>Bを指定</button></div><p data-prc-ab role="status"></p></div><details class="prc-card"><summary>YouTube（未接続）</summary><div class="prc-placeholder">音源未連携・実再生不可</div></details></div>`;
 const hidden=[];for(const child of host.children){hidden.push([child,child.hidden]);child.hidden=true;}host.append(panel);
 const $=s=>panel.querySelector(s),svg=$('svg'),seek=$('[data-prc-seek]'),out=$('[data-prc-time]'),playButton=$('[data-prc-play]'),loop=$('[data-prc-loop]'),rhythm=$('[data-prc-rhythm]');
 let notes=[],pos=0,end=0,frame=null,token=0,zoom=8,lo=0,hi=1,a=null,b=null,selected=null;
 const clock=createClock(()=>performance.now());
 const controller=new AbortController(),signal=controller.signal;
 function stop(){clock.seek(pos);token++;if(frame!==null)cancelAnimationFrame(frame);frame=null;playButton.textContent='再生';}
 function dispose(){stop();clearInterval(watch);controller.abort();panel.remove();for(const [child,was] of hidden)if(child.parentNode===host)child.hidden=was;}
 const instance={dispose};current=instance;
 function live(){return current===instance&&panel.isConnected&&allowed(host);}
 function draw(){if(!live()){close();return;}if(!selected)return;seek.value=String(pos);out.textContent=(pos/1000).toFixed(1)+' / '+(end/1000).toFixed(1)+' 秒';
 const left=pos-zoom*250,scale=320/(zoom*1000),x=t=>(t-left)*scale,y=p=>12+(hi-p)/(hi-lo)*136;
 svg.replaceChildren();function shape(tag,attrs){const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));svg.append(el);}
 for(let p=lo;p<=hi;p++)shape('line',{x1:0,x2:320,y1:y(p),y2:y(p),class:'prc-grid'});
 if(rhythm.checked)for(const [t,bar] of selected.beats){if(t>=left&&t<=left+zoom*1000)shape('line',{x1:x(t),x2:x(t),y1:0,y2:160,class:bar?'prc-barline':'prc-beat'});}
 const index=active(notes,pos);notes.forEach(([s,d,p],i)=>{if(s+d<left||s>left+zoom*1000)return;shape('rect',{x:x(s),y:y(p)-3,width:d*scale,height:6,rx:2,class:i===index?'prc-note active':'prc-note'});});shape('line',{x1:80,x2:80,y1:0,y2:160,class:'prc-playhead'});
 const ok=a!==null&&b!==null&&a<b;loop.disabled=!ok;if(!ok)loop.checked=false;const band=$('[data-prc-band]');band.style.left=ok?(a/end*100)+'%':'0';band.style.width=ok?((b-a)/end*100)+'%':'0';const bButton=$('[data-prc-b]');bButton.disabled=a===null||pos<=a;const status=$('[data-prc-ab]');const message='A '+(a===null?'未指定':(a/1000).toFixed(1)+'秒')+' ／ B '+(b===null?'未指定':(b/1000).toFixed(1)+'秒')+(a===null?'。先にAを指定':!ok?'。Aより後でBを指定すると反復可能':loop.checked?'。反復ON':'。反復OFF');if(status.textContent!==message)status.textContent=message;}
 function play(){if(!live()){close();return;}if(!selected)return;stop();if(loop.checked&&(pos<a||pos>=b))pos=a;else if(pos>=end)pos=0;clock.seek(pos);clock.play();const id=token;function tick(now){if(id!==token||current!==instance)return;if(!live()){close();return;}let next=clock.read();if(loop.checked&&next>=b){next=a+(next-b)%(b-a);clock.rebase(next);}pos=Math.min(end,next);draw();if(pos<end&&id===token)frame=requestAnimationFrame(tick);else stop();}frame=requestAnimationFrame(tick);playButton.textContent='一時停止';}
 function on(el,event,fn){el.addEventListener(event,(e)=>{if(!live()){close();return;}fn(e);},{signal});}
 function choose(song){stop();selected=null;notes=[];a=b=null;loop.checked=false;pos=end=0;clock.seek(0);if(!validateInput(song,song?.id,"mock-v1")){const notice=panel.querySelector(".prc-notice");notice.textContent="模擬データ未対応・開始不可";return;}panel.querySelector(".prc-notice").textContent="架空曲・無音の模擬練習";selected=song;notes=song.notes;end=song.length;lo=Math.min(...notes.map(n=>n[2]))-1;hi=Math.max(...notes.map(n=>n[2]))+1;pos=0;a=b=null;loop.checked=false;seek.max=String(end);$('[data-prc-title]').textContent=song.title;$('[data-prc-picker]').hidden=true;$('[data-prc-work]').hidden=false;panel.querySelector('details').open=false;draw();$('[data-prc-title]').focus();}
 function list(group){const box=$('[data-prc-songs]');box.replaceChildren();for(const btn of panel.querySelectorAll('[data-group]'))btn.setAttribute('aria-pressed',String(btn.dataset.group===group));for(const song of mockSongs.filter(s=>s.group===group)){const btn=document.createElement('button');btn.type='button';btn.textContent=song.title+' ›';on(btn,'click',()=>choose(song));box.append(btn);}}
 for(const btn of panel.querySelectorAll('[data-group]'))on(btn,'click',()=>list(btn.dataset.group));
 for(const btn of panel.querySelectorAll('[data-zoom]'))on(btn,'click',()=>{zoom=Number(btn.dataset.zoom);for(const el of panel.querySelectorAll('[data-zoom]'))el.setAttribute('aria-pressed',String(el===btn));draw();});
 on($('[data-prc-change]'),'click',()=>{stop();selected=null;notes=[];pos=end=0;clock.seek(0);a=b=null;loop.checked=false;$('[data-prc-work]').hidden=true;$('[data-prc-picker]').hidden=false;list('レパートリー');$('[data-prc-picker-heading]').focus();});
 on(seek,'input',()=>{stop();pos=Math.min(end,Math.max(0,Number(seek.value)));draw();});on(rhythm,'change',draw);
 on($('[data-prc-a]'),'click',()=>{stop();a=pos;if(b!==null&&b<=a)b=null;draw();});on($('[data-prc-b]'),'click',()=>{stop();if(a!==null&&pos>a)b=pos;else b=null;draw();});on(loop,'change',()=>{stop();draw();});
 on(playButton,'click',()=>{if(frame!==null){stop();draw();}else play();});on($('[data-prc-close]'),'click',()=>{close();if(allowed(host)&&opener?.isConnected&&host.contains(opener)&&!opener.closest('[hidden]'))opener.focus();});
 on(root,'pagehide',close);on(document,'visibilitychange',()=>{if(document.hidden)close();});on(root,'popstate',close);
 const watch=setInterval(()=>{if(!live())close();},250);
 list('レパートリー');$('[data-prc-picker-heading]').focus();return true;
}
root.KaraokeSynthetic=Object.freeze({open,close});
})(globalThis);
