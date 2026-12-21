/* Analysis picker search only. All readings are computed locally. */
(function(root){
"use strict";
const normalize=value=>String(value??"").normalize("NFKC").toLowerCase()
 .replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60)).trim();
const compact=value=>normalize(value).replace(/[\s\p{P}\p{S}]/gu,"");

// Official/stylized names and connected speech can differ from a word-by-word
// model reading. Keep these alternatives as search keys, not display names.
const aliases=new Map([
 ["alexandros",["アレクサンドロス"]],
 ["runaway",["ランナウェイ"]]
]);
function keys(label,readings){
 const original=normalize(label),short=compact(label);
 return [original,short,...(aliases.get(short)||[]),...(readings?.get(label)||[])];
}
function matches(query,labels,readings){
 const q=normalize(query),short=compact(query);
 if(!q)return true;
 if(normalize(labels.join(" ")).includes(q))return true;
 const variants=labels.map(label=>keys(label,readings));
 if(!short)return false;
 // Also retain the original ability to search across title and artist together.
 return variants.some(list=>list.some(key=>compact(key).includes(short)))||
  variants.reduce((all,list)=>all.flatMap(prefix=>list.map(key=>prefix+compact(key))),[""])
   .some(key=>key.includes(short));
}
const english=/[A-Za-z]+(?:['’][A-Za-z]+)*/g;
function buildReadings(labels,reader){
 const cache=new Map();
 function read(word,method){
  const key=method+":"+word;
  if(!cache.has(key)){
   let value=word;
   try{value=reader[method](word)||word}catch{}
   cache.set(key,value);
  }
  return cache.get(key);
 }
 return new Map(labels.map(label=>{
  const text=String(label).normalize("NFKC");
  const forms=["readWord","toKatakana"].map(method=>normalize(text.replace(english,word=>read(word,method))));
  return [label,[...new Set(forms)]];
 }));
}

// Each dataset has its own in-memory index; a new dataset receives a new index.
// Do not send any search query or record to a server, or persist it locally.
const jobs=new WeakMap();
function prepare(options,labels){
 if(jobs.has(options))return jobs.get(options);
 const unique=[...new Set(labels)].filter(label=>/[A-Za-z]/.test(String(label).normalize("NFKC")));
 const job=new Promise(resolve=>{
  if(!unique.length||typeof Worker==="undefined"){resolve(new Map());return}
  let worker,timer;
  const finish=result=>{clearTimeout(timer);worker?.terminate();resolve(result)};
  try{
   worker=new Worker(new URL("analysis-search-worker.js?v=eiyomi1",document.baseURI),{type:"module"});
   timer=setTimeout(()=>finish(new Map()),30000);
   worker.onmessage=event=>finish(new Map(event.data));
   worker.onerror=()=>finish(new Map());
   worker.postMessage(unique);
  }catch{finish(new Map())}
 });
 jobs.set(options,job);
 return job;
}
const api={normalize,compact,matches,buildReadings,prepare};
root.KaraokeAnalysisSearch=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(globalThis);
