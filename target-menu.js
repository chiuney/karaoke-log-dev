const base=new URL('./',location.href).href;
const targets=window.KaraokeTargets.createTargets(localStorage,base);
const el=id=>document.getElementById(id);
const dialog=el('targets');
let guestMode=false;
let canOwn=false;
let openGuest,clearGuest;
function active(){try{return sessionStorage.getItem('karaokeActiveShareV1')}catch{return null}}
function goOwn(){try{sessionStorage.removeItem('karaokeActiveShareV1')}catch{}location.assign(base);location.reload()}
export function configureTargets(options){guestMode=options.guestMode;canOwn=options.canOwn;openGuest=options.openGuest;clearGuest=options.clearGuest;}
function go(token){dialog.close();if(guestMode&&openGuest){openGuest(token);return}location.href=base+'#share='+encodeURIComponent(token);location.reload()}
window.KaraokeSaveTarget=(token,name)=>targets.save(token,name);
window.KaraokeRemoveTarget=token=>targets.remove(token);
window.KaraokeMarkPrivate=token=>targets.markPrivate(token);
function render(){
 const list=el('targets-list');list.replaceChildren();
 const own=document.createElement('button');own.type='button';own.className='auth-action';own.textContent='自分のカラオケログ';own.onclick=goOwn;if(canOwn)list.append(own);
 for(const t of targets.list()){
  const row=document.createElement('div'),open=document.createElement('button'),remove=document.createElement('button'),menu=document.createElement('details'),summary=document.createElement('summary');row.className='target-row';summary.textContent='⋯';summary.setAttribute('aria-label','操作');
  open.type=remove.type='button';open.className=remove.className='auth-action';open.textContent=t.name+(t.private?'（非公開）':active()===t.token?'（閲覧中）':'');remove.textContent='削除';open.onclick=()=>go(t.token);
  remove.onclick=()=>{try{targets.remove(t.token);if(active()===t.token){dialog.close();if(canOwn)goOwn();else{clearGuest?.();window.KaraokeOpenTargets()}}else render()}catch{el('targets-status').textContent='削除できませんでした。'}};
  menu.append(summary,remove);row.append(open,menu);list.append(row);
 }
}
window.KaraokeOpenTargets=()=>{render();el('targets-status').textContent='';el('targets-link').value='';dialog.showModal()};
el('targets-close').onclick=()=>dialog.close();
el('targets-add').onclick=()=>{const token=targets.parse(el('targets-link').value.trim());if(!token){el('targets-status').textContent='有効な共有リンクを入力してください。';return}go(token)};
