// REV-123: isolated candidate derived from D45 req_demo.html.
// Synthetic state only. Not an authorization implementation; no product entry point.
export function initialRequestState() {
  return { enabled:false, shared:true, stop:'open', epoch:0, next:1, rows:[] };
}
export function canSubmit(s) { return s.enabled && s.shared && s.stop==='open'; }
export function guestRows(s, guest) {
  return s.shared && s.stop!=='emergency' ? s.rows.filter(r=>r.guest===guest && r.epoch===s.epoch).map(r=>({...r})) : [];
}
export function transition(s, action) {
  switch(action.type) {
    case 'enabled': return {...s,enabled:action.value===true};
    case 'shared': {
      const shared=action.value===true;
      return {...s,shared,epoch:s.epoch+Number(s.shared&&!shared)};
    }
    case 'stop': {
      if(!['open','normal','emergency'].includes(action.value)) return s;
      return {...s,stop:action.value,epoch:s.epoch+Number(action.value==='emergency'&&s.stop!=='emergency')};
    }
    case 'submit': {
      if(!canSubmit(s)||!['G','H'].includes(action.guest)||typeof action.title!=='string'||!action.title.trim()||action.title.length>100||typeof action.artist!=='string'||action.artist.length>100) return s;
      return {...s,next:s.next+1,rows:[{id:s.next,title:action.title,artist:action.artist,guest:action.guest,epoch:s.epoch,canceled:false},...s.rows]};
    }
    case 'cancel': {
      if(!guestRows(s,action.guest).some(r=>r.id===action.id&&!r.canceled)) return s;
      return {...s,rows:s.rows.map(r=>r.id===action.id?{...r,canceled:true}:r)};
    }
    default:return s;
  }
}
// Detached UI: caller supplies an isolated element; never auto-mounts.
export function mountSyntheticRequestUI(root) {
  let s=initialRequestState(),role='owner',guest='G',notice='';
  const doc=root.ownerDocument;
  function el(tag,t){const n=doc.createElement(tag);if(t!==undefined)n.textContent=t;return n;}
  function btn(t,fn,disabled=false){const b=el('button',t);b.type='button';b.disabled=disabled;b.addEventListener('click',fn);return b;}
  function act(a,t){const next=transition(s,a);notice=next===s?'操作できません':t;s=next;render();}
  function render(){
    root.replaceChildren(el('h2','リクエスト（合成候補）'),el('p','実認証・保存・通信なし'));
    root.append(btn('本人',()=>{role='owner';notice='';render();}),btn('ゲスト',()=>{role='guest';notice='';render();}));
    const status=el('p',notice);status.setAttribute('role','status');root.append(status);
    if(role==='owner'){
      root.append(el('p',s.enabled?'受付中':'受付停止'),btn(s.enabled?'OFF':'ON',()=>act({type:'enabled',value:!s.enabled},'受付設定変更')));
      root.append(btn(s.shared?'共有停止':'共有再開',()=>act({type:'shared',value:!s.shared},'共有設定変更')));
      for(const value of ['open','normal','emergency'])root.append(btn(({open:'通常運用',normal:'通常停止',emergency:'緊急停止'})[value],()=>act({type:'stop',value},'停止状態変更')));
    }else{
      const select=el('select');select.setAttribute('aria-label','試作ゲスト');
      for(const g of ['G','H']){const o=el('option','ゲスト '+g);o.value=g;select.append(o);}select.value=guest;select.addEventListener('change',()=>{guest=select.value;notice='';render();});
      const title=el('input'),artist=el('input');title.maxLength=artist.maxLength=100;title.setAttribute('aria-label','曲名');artist.setAttribute('aria-label','歌手名');title.placeholder='曲名';artist.placeholder='歌手名（任意）';
      root.append(select,title,artist,btn('依頼する',()=>act({type:'submit',guest,title:title.value,artist:artist.value},'受付済み'),!canSubmit(s)));
    }
    root.append(el('h3',role==='owner'?'受け取った依頼':'自分の依頼'));
    const rows=role==='owner'?s.rows:guestRows(s,guest);
    if(!rows.length)root.append(el('p','依頼はありません'));
    for(const r of rows){const item=el('div');item.append(el('strong',r.title),el('p',r.artist||'歌手名未入力'),el('p',(r.canceled?'取消済み':'受付済み')+(role==='owner'?'・ゲスト '+r.guest:'')));if(role==='guest'&&!r.canceled)item.append(btn('取消',()=>act({type:'cancel',guest,id:r.id},'取消済み')));root.append(item);}
  }
  render();
  return ()=>{root.replaceChildren();s=initialRequestState();};
}
