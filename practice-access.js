import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import {connectPracticeVideo,installPracticeVideoStyles} from './practice-video-integration.js?v=ux15-rebuild1';
import {getPracticeVideoEndpoint} from './prc-video-client.js';
const isolated=location.pathname.endsWith('/practice-isolated.html');
const client=createClient(isolated?'https://mpewcakridmkfwefcilm.supabase.co':'https://hwvjkzxjxkxuyhhetbfl.supabase.co',isolated?'sb_publishable_6RS2uJrk9yi5CL-dT1Ddgw_TxKoONtt':'sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu',{auth:{flowType:'pkce'}});
let videoController;
const host=document.getElementById('prc-preview'),gate=document.getElementById('practice-access-status'),header=document.getElementById('practice-header'),opener=document.getElementById('preview-open');
const fallbackBack=document.querySelector('body > a.prc-back');
let revision=0;
function clearPractice(){
 videoController?.abort();videoController=null;
 window.KaraokeSynthetic?.close();
 host.querySelector('[data-prc-empty]')?.remove();
}
function deny(){
 clearPractice();header.querySelector('[data-prc-song-picker]')?.remove();host.hidden=true;header.hidden=true;
 if(fallbackBack)fallbackBack.hidden=false;
 gate.hidden=false;gate.textContent='この機能は現在利用できません。';
}
function showSimpleHeader(){
 document.title='カラオケログ｜歌唱練習';
 installPracticeVideoStyles();
 header.classList.add('prc-simple-header');
 header.querySelector('p:not(#practice-song-context)')?.setAttribute('hidden','');
 const params=new URLSearchParams(location.hash.slice(1));
 const song=params.get('song'),artist=params.get('artist'),context=document.getElementById('practice-song-context');
 if(context){
  const valid=song&&artist&&song.length<=300&&artist.length<=300&&!/[\x00-\x1f\x7f]/.test(song+artist);
  context.replaceChildren();if(valid){const title=document.createElement('strong'),subtitle=document.createElement('small');title.textContent=song;subtitle.textContent=artist;subtitle.style.display='block';subtitle.style.fontWeight='400';subtitle.style.color='var(--muted)';context.append(title,subtitle);}
  context.hidden=!valid;
 }
 let options=[];try{options=JSON.parse(sessionStorage.getItem("prc-v15-song-options")||"[]");}catch{}
 if(!Array.isArray(options))options=[];
 options=options.filter(x=>x&&typeof x.song==="string"&&typeof x.artist==="string"&&typeof x.recordId==="string"&&/^[0-9a-f-]{36}$/i.test(x.recordId));
 header.querySelector("[data-prc-song-picker]")?.remove();const oldWrap=header.querySelector(".prc-song-choice");if(oldWrap){if(context)oldWrap.before(context);oldWrap.remove();}
 if(options.length){
  const picker=document.createElement("select");picker.dataset.prcSongPicker="";picker.className="prc-v15-song-picker";picker.setAttribute("aria-label","練習する曲");
  const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="曲を選択";placeholder.disabled=true;picker.append(placeholder);
  for(const item of options){const o=document.createElement("option");o.value=item.recordId;o.textContent=item.song+" ／ "+item.artist;picker.append(o);}
  picker.value=options.some(x=>x.recordId===params.get("recordId"))?params.get("recordId"):"";
  picker.addEventListener("change",()=>{const item=options.find(x=>x.recordId===picker.value);if(item)location.replace("#"+new URLSearchParams(item));});
  if(context&&picker.value){const wrap=document.createElement("div");wrap.className="prc-song-choice";context.before(wrap);wrap.append(context,picker);context.hidden=false;}else context?.after(picker);
 }
 const search=document.getElementById('practice-youtube-search');
 if(search){
  const valid=song&&artist&&song.length<=300&&artist.length<=300&&!/[\x00-\x1f\x7f]/.test(song+artist);
  search.hidden=!valid;
  if(valid){const url=new URL("https://www.youtube.com/results");url.searchParams.set("search_query",song+" "+artist);search.href=url.href;search.textContent="YouTubeで動画を探す";}
 }

 const back=header.querySelector("a.prc-back");
 if(back){let sameApp=false;try{const from=new URL(document.referrer);sameApp=from.origin===location.origin&&from.pathname===new URL("./",location.href).pathname;}catch{}
 let origin="";try{origin=sessionStorage.getItem("prc-v15-origin")||"";}catch{}
 back.textContent=sameApp&&["分析","ホーム"].includes(origin)?"‹ "+origin+"に戻る":sameApp?"‹ 前の画面に戻る":"‹ カラオケログへ戻る";
 back.onclick=sameApp&&history.length>1?e=>{e.preventDefault();history.back();}:null;
 }
 if(opener)opener.hidden=true;
}
function empty(message){
 const section=document.createElement('section');section.dataset.prcEmpty='';section.className='prc-simple';
 const card=document.createElement('div');card.className='prc-simple-card';
 const p=document.createElement('p');p.className='prc-simple-status';p.setAttribute('role','status');p.textContent=message;
 card.append(p);section.append(card);host.append(section);
}
async function check(){
 const id=++revision;deny();
 try{
  const {data,error}=await client.auth.getSession();
  if(error||!data.session||document.hidden)return;
  const {data:features,error:rpcError}=await client.rpc('get_my_features');
  if(id!==revision||document.hidden||rpcError||!Array.isArray(features)||!features.includes('singing_practice'))return;
  gate.hidden=true;host.hidden=false;header.hidden=false;if(fallbackBack)fallbackBack.hidden=true;
  const params=new URLSearchParams(location.hash.slice(1));
  const recordId=params.get('recordId');
  const projectOrigin=new URL(client.supabaseUrl).origin;
  let ownerV2=false;
  if(!isolated&&recordId&&getPracticeVideoEndpoint(projectOrigin)){
   try{const {data:enabled,error:gateError}=await client.rpc('prc_practice_v2_enabled');ownerV2=!gateError&&enabled===true;}catch{}
   if(id!==revision||document.hidden)return;
  }
  if(recordId&&getPracticeVideoEndpoint(projectOrigin)){
   showSimpleHeader();
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recordId)){empty('分析画面から曲を選択してください。');return;}
   videoController=new AbortController();
   connectPracticeVideo({client,projectOrigin,host,recordId,allowed:()=>id===revision&&!host.hidden&&!document.hidden,signal:videoController.signal,practiceCandidate:isolated||ownerV2,storageCandidate:isolated||ownerV2,ownerV2,trackName:params.get("song"),artistName:params.get("artist")});
  }else if(isolated&&!recordId){
   // Preserve the existing technical verification tools only in the isolated environment.
   header.classList.remove('prc-simple-header');
   header.querySelector('p:not(#practice-song-context)')?.removeAttribute('hidden');
   if(opener)opener.hidden=false;
   window.KaraokeSynthetic.open(host);
  }else{
   showSimpleHeader();
   empty(recordId?'現在、動画を表示できません。':'分析画面から曲を選択してください。');
  }
 }catch{if(id===revision)deny();}
}
opener?.addEventListener('click',()=>{if(!host.hidden)check();});
client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){revision++;deny();}else if(event==='SIGNED_IN'||event==='USER_UPDATED')setTimeout(check,0);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();else{revision++;clearPractice();}});
window.addEventListener('pagehide',()=>{revision++;clearPractice();});
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
window.addEventListener('hashchange',check);
check();
