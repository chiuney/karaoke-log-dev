import {mountAnalysisSongPicker} from "./analysis-song-picker.js?v=prc-ui19";
import {diag,mountDiagnostics} from "./prc-diagnostic.js?v=diag3";
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import {connectPracticeVideo,installPracticeVideoStyles} from './practice-video-integration.js?v=prc-unified-v5';
import {getPracticeVideoEndpoint} from './prc-video-client.js';
const isolated=location.pathname.endsWith('/practice-isolated.html');
const publishableKey=isolated?'sb_publishable_6RS2uJrk9yi5CL-dT1Ddgw_TxKoONtt':'sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu';
const client=createClient(isolated?'https://mpewcakridmkfwefcilm.supabase.co':'https://hwvjkzxjxkxuyhhetbfl.supabase.co',publishableKey,{auth:{flowType:'pkce'}});
let videoController,catalog=null,catalogController=null;
const host=document.getElementById('prc-preview'),gate=document.getElementById('practice-access-status'),header=document.getElementById('practice-header'),opener=document.getElementById('preview-open');
const fallbackBack=document.querySelector('body > a.prc-back');
let revision=0;
mountDiagnostics();
const diagnosticBox=document.getElementById("prc-diagnostic");if(diagnosticBox)document.body.append(diagnosticBox);
const RECORD=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validName=value=>typeof value==="string"&&value.trim()&&value.length<=300&&!/[\x00-\x1f\x7f]/.test(value);
function visibleOptions(records,preferredId){
 const songs=new Map();
 for(const r of records){
  if(!r||r.isVisible!==true||!validName(r.song)||!validName(r.artist)||(typeof r.recordId!=="string"||!RECORD.test(r.recordId)))continue;
  const key=JSON.stringify([r.song,r.artist]);
  if(!songs.has(key)||r.recordId===preferredId)songs.set(key,{song:r.song,artist:r.artist,recordId:r.recordId});
 }
 return [...songs.values()].sort((a,b)=>a.artist.localeCompare(b.artist,"ja")||a.song.localeCompare(b.song,"ja"));
}
async function ownSongOptions(session,preferredId,id){
 if(isolated){
  // The isolated technical fixture has no production dashboard connection.
  let cached=[];try{cached=JSON.parse(sessionStorage.getItem("prc-v15-song-options")||"[]");}catch{}
  return visibleOptions(Array.isArray(cached)?cached.map(r=>({...r,isVisible:true})):[],preferredId);
 }
 const uid=session?.user?.id;
 if(typeof uid!=="string"||!uid||typeof session.access_token!=="string")throw Error("CATALOG_AUTH_REQUIRED");
 if(catalog?.uid===uid)return visibleOptions(catalog.records,preferredId);
 // Same authenticated, owner-only endpoint as the dashboard. Never use a previous
 // account's sessionStorage as a production song list.
 const request=new AbortController();catalogController=request;const timer=setTimeout(()=>request.abort(),10000);
 let payload;try{
 const response=await fetch(client.supabaseUrl+"/functions/v1/owner-dashboard",{
  method:"POST",headers:{authorization:"Bearer "+session.access_token,apikey:publishableKey},cache:"no-store",credentials:"omit",redirect:"error",signal:request.signal
 });
 if(!response.ok)throw Error("CATALOG_UNAVAILABLE");
 payload=await response.json();
 }finally{clearTimeout(timer);if(catalogController===request)catalogController=null;}
 if(id!==revision||document.hidden)throw Error("CATALOG_STALE");
 if(!Array.isArray(payload?.records))throw Error("CATALOG_INVALID");
 const records=payload.records.filter(r=>r?.isVisible===true&&validName(r.song)&&validName(r.artist)&&typeof r.recordId==="string"&&RECORD.test(r.recordId)).map(({song,artist,recordId})=>({song,artist,recordId,isVisible:true}));
 catalog={uid,records};
 return visibleOptions(records,preferredId);
}
function clearPractice(){
 catalogController?.abort();catalogController=null;
 videoController?.abort();videoController=null;
 window.KaraokeSynthetic?.close();
 host.querySelector('[data-prc-empty]')?.remove();
}
function deny(){
 clearPractice();header.querySelector('[data-prc-song-picker]')?.remove();header.querySelector('[data-prc-catalog-status]')?.remove();host.hidden=true;header.hidden=true;
 if(fallbackBack)fallbackBack.hidden=isolated&&new URLSearchParams(location.hash.slice(1)).has('isolatedEvaluation');
 gate.hidden=false;gate.textContent='この機能は現在利用できません。';
}
function showSimpleHeader(options=[],catalogFailed=false){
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
 header.querySelector("[data-prc-song-picker]")?.remove();
 header.querySelector("[data-prc-catalog-status]")?.remove();
 const oldWrap=header.querySelector(".prc-song-choice");if(oldWrap){if(context)oldWrap.before(context);oldWrap.remove();}
 if(options.length){
  const current=options.find(x=>x.recordId===params.get("recordId"));
  const picker=mountAnalysisSongPicker({host:header,options,selected:current,onSelect:item=>{if(item.recordId!==current?.recordId)location.replace("#"+new URLSearchParams(item));}});
  context?.after(picker);if(current&&context)context.hidden=true;
 }else if(catalogFailed){
  const note=document.createElement("p");note.dataset.prcCatalogStatus="";note.className="prc-simple-status";note.setAttribute("role","status");note.textContent="曲一覧を取得できませんでした。分析画面から選択してください。";context?.after(note);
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
  if(error||!data.session||document.hidden){diag('access',{result:error?'error':!data.session?'missing':'denied'});return;}
  const {data:features,error:rpcError}=await client.rpc('get_my_features');
  if(id!==revision||document.hidden||rpcError||!Array.isArray(features)||!features.includes('singing_practice')){diag('access',{result:rpcError?'error':'denied'});return;}
  diag('access',{result:'allowed'});
  gate.textContent="曲一覧を読み込み中…";
  const params=new URLSearchParams(location.hash.slice(1));
  const recordId=params.get('recordId');
  const projectOrigin=new URL(client.supabaseUrl).origin;
  // Explicit evaluation mode must return before the ordinary (write-capable)
  // isolated practice route. Any denial or missing context stays in this mode.
  if(isolated&&params.has('isolatedEvaluation')){
   const {mountIsolatedEvaluation}=await import('./prc-isolated-evaluation.js?v=prc-isolated-eval-v1');
   if(id!==revision||document.hidden)return;
   gate.hidden=true;host.hidden=false;header.hidden=true;if(fallbackBack)fallbackBack.hidden=true;
   if(opener)opener.hidden=true;
   header.querySelector('#practice-song-context')?.setAttribute('hidden','');
   header.querySelector('#practice-youtube-search')?.setAttribute('hidden','');
   videoController=new AbortController();
   mountIsolatedEvaluation({client,projectOrigin,pathname:location.pathname,hash:location.hash,host,recordId,
    sessionUserId:data.session.user?.id,allowed:()=>id===revision&&!host.hidden&&!document.hidden,signal:videoController.signal});
   return;
  }
  let options=[],catalogFailed=false;
  if(!isolated||recordId){
   try{options=await ownSongOptions(data.session,recordId,id);diag('catalog',{result:'allowed',count:options.length});}catch{catalogFailed=true;diag('catalog',{result:'error'});}
   if(id!==revision||document.hidden)return;
  }
  gate.hidden=true;host.hidden=false;header.hidden=false;if(fallbackBack)fallbackBack.hidden=true;
  let ownerV2=false;
  if(!isolated&&recordId&&getPracticeVideoEndpoint(projectOrigin)){
   try{const {data:enabled,error:gateError}=await client.rpc('prc_practice_v2_enabled');ownerV2=!gateError&&enabled===true;diag('owner',{result:gateError?'error':ownerV2?'allowed':'denied'});}catch{diag('owner',{result:'error'});}
   if(id!==revision||document.hidden)return;
  }
  if(recordId&&getPracticeVideoEndpoint(projectOrigin)){
   const selected=options.find(item=>item.recordId===recordId);
   diag('selection',{matched:!!selected,owner:ownerV2,lyrics:!isolated&&ownerV2&&!!selected});
   showSimpleHeader(options,catalogFailed);
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recordId)){empty('分析画面から曲を選択してください。');return;}
   videoController=new AbortController();
   connectPracticeVideo({client,projectOrigin,host,recordId,allowed:()=>id===revision&&!host.hidden&&!document.hidden,signal:videoController.signal,practiceCandidate:isolated||ownerV2,storageCandidate:isolated||ownerV2,ownerV2,lyricsTrial:!isolated&&ownerV2&&!!selected,trackName:selected?.song??params.get("song"),artistName:selected?.artist??params.get("artist")});
  }else if(isolated&&!recordId){
   // Preserve the existing technical verification tools only in the isolated environment.
   header.classList.remove('prc-simple-header');
   header.querySelector('p:not(#practice-song-context)')?.removeAttribute('hidden');
   if(opener)opener.hidden=false;
   window.KaraokeSynthetic.open(host);
  }else{
   showSimpleHeader(options,catalogFailed);
   empty(recordId?'現在、動画を表示できません。':options.length?'練習する曲を選択してください。':'分析画面から曲を選択してください。');
  }
 }catch{if(id===revision)deny();}
}
opener?.addEventListener('click',()=>{if(!host.hidden)check();});
client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){catalog=null;revision++;deny();}else if(event==='SIGNED_IN'||event==='USER_UPDATED'){catalog=null;revision++;deny();setTimeout(check,0);}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();else{catalog=null;revision++;clearPractice();}});
window.addEventListener('pagehide',()=>{catalog=null;revision++;clearPractice();});
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
window.addEventListener('hashchange',check);
check();

