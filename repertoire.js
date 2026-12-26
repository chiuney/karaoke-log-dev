// REP independent candidate. No authentication, persistence, transport or app entry.
// Caller must supply authorized rows and handle all writes on the server.
export const REPERTOIRE_LIMIT = 500;
export function normalizeSong(title, artist) {
  if (typeof title !== 'string' || typeof artist !== 'string') return null;
  title = title.trim(); artist = artist.trim();
  return title && artist ? {title, artist} : null;
}
export function relatedSongs(rows, query = '') {
  const q = query.trim().toLowerCase();
  return rows.filter(s => (s.registered || s.has_visible_history) &&
    (s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)));
}
export function registrationIntent(rows, title, artist) {
  const song = normalizeSong(title, artist);
  if (!song) return {kind:'invalid'};
  const matches = rows.filter(s => s.title === song.title && s.artist === song.artist);
  if (matches.length > 1) return {kind:'ambiguous'};
  if (matches[0]?.registered) return {kind:'already_registered'};
  if (rows.filter(s => s.registered).length >= REPERTOIRE_LIMIT) return {kind:'limit'};
  return matches.length ? {kind:'add',song_id:matches[0].song_id} : {kind:'add_by_name',...song};
}
// Display-only component; intent callback does not imply a successful write.
export function mountRepertoire(root, {onIntent}) {
  let rows = [];
  const make = (tag, text) => { const el = root.ownerDocument.createElement(tag); if(text !== undefined) el.textContent=text; return el; };
  const heading=make('h2','レパートリー'), count=make('p'), list=make('section'), search=make('input'), results=make('section');
  search.placeholder='曲名・歌手名で検索'; search.setAttribute('aria-label','曲名・歌手名で検索');
  const form=make('form'), title=make('input'), artist=make('input'), submit=make('button','登録する'), status=make('p');
  title.required=true; artist.required=true; title.placeholder='曲名'; artist.placeholder='歌手名';
  title.setAttribute('aria-label','曲名'); artist.setAttribute('aria-label','歌手名'); submit.type='submit'; status.setAttribute('role','status');
  form.append(title,artist,submit); root.replaceChildren(heading,count,list,search,results,form,status);
  function row(s,remove) {
    const el=make('div'), name=make('strong',s.title), detail=make('p',s.artist+' / '+(s.has_visible_history?'歌唱履歴あり':'表示対象の歌唱履歴なし'));
    const button=make('button',remove?'解除':s.registered?'登録済み':'登録'); button.type='button'; button.disabled=!remove&&s.registered;
    button.onclick=()=>{ if(!remove&&rows.filter(x=>x.registered).length>=REPERTOIRE_LIMIT){status.textContent='登録上限に達しました';return;} onIntent({kind:remove?'remove':'add',song_id:s.song_id}); };
    el.append(name,detail,button); return el;
  }
  function render() {
    const registered=rows.filter(s=>s.registered); count.textContent=registered.length+'曲';
    list.replaceChildren(...registered.map(s=>row(s,true))); if(!registered.length)list.textContent='登録曲はありません';
    const found=relatedSongs(rows,search.value); results.replaceChildren(...found.map(s=>row(s,false))); if(!found.length)results.textContent='該当する曲はありません';
  }
  search.addEventListener('input',render);
  form.addEventListener('submit',e=>{e.preventDefault();const intent=registrationIntent(rows,title.value,artist.value);const messages={invalid:'曲名と歌手名を入力してください',ambiguous:'対象曲を明示選択してください',already_registered:'登録済みです',limit:'登録上限に達しました'};status.textContent=messages[intent.kind]||'';if(intent.kind==='add'||intent.kind==='add_by_name')onIntent(intent);});
  render();
  return {setRows(next){rows=next.map(s=>({...s}));render();},setStatus(message){status.textContent=message;},clear(){rows=[];search.value='';title.value='';artist.value='';status.textContent='';render();}};
}
