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
window.KaraokeTargetName=token=>targets.list().find(t=>t.token===token)?.name;
window.KaraokeSaveTarget=(token,name)=>targets.save(token,name);
window.KaraokeRemoveTarget=token=>targets.remove(token);
window.KaraokeMarkPrivate=token=>targets.markPrivate(token);
function choice(name,current,privateState,click){
 const button=document.createElement('button');button.type='button';button.className='auth-action target-choice';button.disabled=current;
 const label=document.createElement('span');label.textContent=name;button.append(label);
 if(current||privateState){const status=document.createElement('small');status.textContent=current?'閲覧中 ✓':'非公開';button.append(status)}
 if(!current)button.onclick=click;return button;
}
function switchPreview(open){
 try{
  const changed=open?window.KaraokeOpenGuestPreview?.():window.KaraokeCloseGuestPreview?.();
  if(changed){dialog.close();return;}
 }catch{}
 el('targets-status').textContent='表示を切り替えられませんでした。再試行してください。';
}
function render(){
 const list=el('targets-list');list.replaceChildren();
 const preview=!guestMode&&window.KaraokeDashboard.isGuestPreview?.();
 if(canOwn)list.append(choice('自分のカラオケログ',!guestMode&&!preview,false,preview?()=>switchPreview(false):goOwn));
 if(canOwn&&!guestMode&&window.KaraokeOpenGuestPreview)list.append(choice('ゲスト表示（自分のログ）',!!preview,false,()=>switchPreview(true)));
 for(const t of targets.list()){
  const row=document.createElement('div'),open=choice(t.name,guestMode&&active()===t.token&&!t.private,t.private,()=>go(t.token)),remove=document.createElement('button');row.className='target-row';
  remove.type='button';remove.className='target-delete';remove.setAttribute('aria-label',t.name+'を削除');remove.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>';
  remove.onclick=()=>{try{targets.remove(t.token);if(active()===t.token){dialog.close();if(canOwn)goOwn();else{clearGuest?.();window.KaraokeOpenTargets()}}else render()}catch{el('targets-status').textContent='削除できませんでした。'}};
  row.append(open,remove);list.append(row);
 }
}
window.KaraokeOpenTargets=()=>{render();el('targets-status').textContent='';el('targets-link').value='';dialog.showModal()};
el('targets-close').onclick=()=>dialog.close();
el('targets-add').onclick=()=>{const token=targets.parse(el('targets-link').value.trim());if(!token){el('targets-status').textContent='有効な共有リンクを入力してください。';return}go(token)};
