// Extracted from karaoke-log-dev main app.js analysisPicker / pickerOptions / bindAnalysis.
// Same markup, search algorithm and detail.css styles. Only selection callback/lifecycle adapted.
import "./analysis-search.js";
const rankEscape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function analysisSearchMatch(query,labels,readings){return globalThis.KaraokeAnalysisSearch?.matches(query,labels,readings)??labels.join(" ").toLocaleLowerCase("ja").includes(query.trim().toLocaleLowerCase("ja"))}
function pickerOptions(op,selected,query="",readings,emptyMessage="該当する曲がありません"){let q=query.trim(),rows=op.filter(x=>!q||analysisSearchMatch(q,[x.song,x.artist],readings)),groups=rows.reduce((a,x)=>{(a[x.artist]??=[]).push(x);return a},Object.create(null));return Object.keys(groups).sort((a,b)=>a.localeCompare(b,"ja")).map(a=>"<section class='artist-group'><h3>"+rankEscape(a)+"</h3>"+groups[a].slice().sort((x,y)=>x.song.localeCompare(y.song,"ja")).map(x=>{let yes=selected&&selected.artist===x.artist&&selected.song===x.song;return "<button class='select-option "+(yes?"selected":"")+"' data-song='"+rankEscape(JSON.stringify([x.artist,x.song]))+"'><span class='select-check'>"+(yes?"✓":"")+"</span><span>"+rankEscape(x.song)+"</span></button>"}).join("")+"</section>").join("")||"<p class='picker-empty' role='status'>"+rankEscape(emptyMessage)+"</p>"}
export function mountAnalysisSongPicker({host,options,selected,onSelect}){
 const doc=host.ownerDocument,root=doc.createElement("section");root.className="detail-select analysis-select prc-analysis-picker";root.dataset.prcSongPicker="";
 const current=selected||{song:"曲を選択",artist:""};
 root.innerHTML="<div class='custom-select'><button type='button' class='select-trigger' id='songTrigger' aria-expanded='false' aria-controls='analysisPickerMenu'><span class='selected-song'><b>"+rankEscape(current.song)+"</b><small>"+rankEscape(current.artist)+"</small></span><span class='trigger-chevron'>⌄</span></button><div class='select-menu' id='analysisPickerMenu'><div class='song-search-wrap'><input id='songSearch' type='search' placeholder='曲名・アーティストを検索' aria-label='曲名・アーティストを検索'><button type='button' id='songSearchClear' class='song-search-clear' aria-label='検索文字を消去' hidden>×</button></div><div id='songOptions'>"+pickerOptions(options,selected)+"</div></div></div>";
 const trigger=root.querySelector("#songTrigger"),search=root.querySelector("#songSearch"),opts=root.querySelector("#songOptions"),clear=root.querySelector("#songSearchClear"),menu=root.querySelector("#analysisPickerMenu"),select=trigger.parentElement;
 const isOpen=()=>select.classList.contains("open");let readings;
 const update=()=>{clear.hidden=!search.value;opts.innerHTML=pickerOptions(options,selected,search.value,readings);};
 const reset=()=>{search.value="";update();menu.scrollTop=0;};
 const close=(focus=false)=>{if(!isOpen())return;select.classList.remove("open");trigger.setAttribute("aria-expanded","false");search.blur();reset();if(focus)trigger.focus({preventScroll:true});};
 trigger.onclick=()=>{if(isOpen()){close(true);return;}reset();select.classList.add("open");trigger.setAttribute("aria-expanded","true");};
 search.oninput=()=>{update();menu.scrollTop=0;};clear.onclick=()=>{reset();search.focus({preventScroll:true});};
 opts.onclick=e=>{const b=e.target.closest("[data-song]");if(!b)return;let key;try{key=JSON.parse(b.dataset.song)}catch{return}const item=options.find(x=>x.artist===key[0]&&x.song===key[1]);if(item){close();onSelect(item);}};
 const controller=new AbortController();
 doc.addEventListener("click",e=>{if(!root.isConnected){controller.abort();return}if(!root.contains(e.target))close();},{signal:controller.signal});
 doc.addEventListener("keydown",e=>{if(!root.isConnected){controller.abort();return}if(e.key==="Escape"&&isOpen()){e.preventDefault();close(true);}},{signal:controller.signal});
 host.append(root);return root;
}
