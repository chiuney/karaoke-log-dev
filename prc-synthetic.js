(function(root){
'use strict';
const fixtures=Object.freeze({A:Object.freeze([[0,500,60],[500,500,62],[1200,800,64]].map(Object.freeze)),B:Object.freeze([[0,1000,65]].map(Object.freeze))});
function valid(notes){return Array.isArray(notes)&&notes.length>0&&notes.every(n=>Array.isArray(n)&&n.length===3&&n.every(Number.isFinite)&&n[0]>=0&&n[1]>0&&Number.isFinite(n[0]+n[1])&&Number.isInteger(n[2])&&n[2]>=0&&n[2]<=127);}
function active(notes,t){return valid(notes)&&Number.isFinite(t)?notes.findIndex(n=>n[0]<=t&&t<n[0]+n[1]):-1;}
function geometry(notes){if(!valid(notes))throw Error('INVALID_NOTES');return notes.map(([s,d,p])=>[s/10,d/10,(72-p)*8]);}
const model=Object.freeze({fixtures,valid,active,geometry});
if(typeof module==='object'&&module.exports){module.exports=model;return;}
let current=null;
function close(){const c=current;current=null;if(c)c.dispose();}
function allowed(host){return host===document.getElementById('app')&&host?.isConnected&&!host.hidden&&root.KaraokeSyntheticOwnerAllowed?.()===true;}
function open(host){
 if(arguments.length!==1||!allowed(host))return false;
 close();
 const panel=document.createElement('section');panel.className='prc-synthetic';panel.setAttribute('aria-label','合成音符の練習');
 panel.innerHTML='<h2>音程バー（合成音符・無音）</h2><label>音符セット <select data-prc-source><option>A</option><option>B</option></select></label><svg viewBox="0 0 200 112" role="img" aria-label="合成音程バー"></svg><label>位置 <input data-prc-seek type="range" min="0" max="2000" step="1" value="0"></label><output data-prc-time></output><div><button type="button" data-prc-play>再生</button><button type="button" data-prc-stop>停止</button><button type="button" data-prc-close>閉じる</button></div>';
 const hidden=[];for(const child of host.children){hidden.push([child,child.hidden]);child.hidden=true;}host.append(panel);
 const $=s=>panel.querySelector(s),svg=$('svg'),seek=$('[data-prc-seek]'),source=$('[data-prc-source]'),out=$('[data-prc-time]');
 let notes=fixtures.A,pos=0,end=2000,frame=null,token=0,origin=0;
 const controller=new AbortController(),signal=controller.signal;
 function stop(){token++;if(frame!==null)cancelAnimationFrame(frame);frame=null;}
 function dispose(){stop();clearInterval(watch);controller.abort();panel.remove();for(const [child,was] of hidden)if(child.parentNode===host)child.hidden=was;}
 const instance={dispose};current=instance;
 function live(){return current===instance&&panel.isConnected&&allowed(host);}
 function draw(){if(!live()){close();return;}seek.value=String(pos);out.textContent=Math.round(pos)+' / '+end+' ms';const index=active(notes,pos);svg.replaceChildren();geometry(notes).forEach(([x,w,y],i)=>{const r=document.createElementNS('http://www.w3.org/2000/svg','rect');for(const [k,v] of Object.entries({x,y,width:w,height:6,rx:2}))r.setAttribute(k,String(v));r.setAttribute('class',i===index?'prc-note active':'prc-note');svg.append(r);});}
 function play(){if(!live()){close();return;}stop();if(pos>=end)pos=0;origin=performance.now()-pos;const id=token;function tick(now){if(id!==token||current!==instance)return;if(!live()){close();return;}pos=Math.min(end,Math.max(0,now-origin));draw();if(pos<end&&id===token)frame=requestAnimationFrame(tick);else stop();}frame=requestAnimationFrame(tick);}
 function on(el,event,fn){el.addEventListener(event,fn,{signal});}
 on(source,'change',()=>{stop();notes=fixtures[source.value];if(!valid(notes)){close();return;}pos=0;end=Math.max(...notes.map(n=>n[0]+n[1]));seek.max=String(end);draw();});
 on(seek,'input',()=>{stop();pos=Math.min(end,Math.max(0,Number(seek.value)));draw();});
 on($('[data-prc-play]'),'click',play);on($('[data-prc-stop]'),'click',()=>{stop();draw();});on($('[data-prc-close]'),'click',close);
 on(root,'pagehide',close);on(document,'visibilitychange',()=>{if(document.hidden)close();});on(root,'popstate',close);
 const watch=setInterval(()=>{if(!live())close();},250);
 draw();return true;
}
root.KaraokeSynthetic=Object.freeze({open,close});
})(globalThis);
