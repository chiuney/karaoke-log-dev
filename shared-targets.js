// Store only bearer links and display labels, never dashboard contents.
(function(root){
"use strict";
const valid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function createTargets(storage,base){
 const key="karaokeSharedTargetsV1";
 function list(){try{const a=JSON.parse(storage.getItem(key)||"[]");return Array.isArray(a)?a.filter(x=>x&&typeof x.name==="string"&&valid.test(x.token)):[]}catch{return []}}
 function write(a){storage.setItem(key,JSON.stringify(a))}
 function save(token,name){if(!valid.test(token)||typeof name!=="string"||!name.trim())throw Error("INVALID_TARGET");write([...list().filter(x=>x.token!==token),{token,name}])}
 function remove(token){write(list().filter(x=>x.token!==token))}
 function parse(link){try{const u=new URL(link),b=new URL(base);if(u.origin!==b.origin||u.pathname!==b.pathname)return null;const t=new URLSearchParams(u.hash.slice(1)).get("share");return valid.test(t??"")?t:null}catch{return null}}
 function markPrivate(token){write(list().map(x=>x.token===token?{...x,private:true}:x))}
 return {list,save,remove,parse,markPrivate};
}
const api={createTargets};
if(typeof module!=="undefined")module.exports=api;else root.KaraokeTargets=api;
})(globalThis);
