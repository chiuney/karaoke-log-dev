// Encode record references once; preserve the exact computed model on hydration.
(function(root){
"use strict";
function ownerProjection(records,model,ownerInput,complete){
 const refs=new Map(records.map(r=>[r,r.id]));
 function encode(value){
  if(refs.has(value))return {$record:refs.get(value)};
  if(Array.isArray(value))return value.map(encode);
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,encode(v)]));
  return value;
 }
 return {records,model:encode(model),...(Array.isArray(ownerInput)?{ownerInput}:{}),...(typeof complete==='boolean'?{ownerInputComplete:complete}:{})};
}
function hydrateOwner(payload){
 const refs=new Map(payload.records.map(r=>[r.id,r]));
 function decode(value){
  if(Array.isArray(value))return value.map(decode);
  if(value&&typeof value==="object"){
   if(Object.keys(value).length===1&&Object.hasOwn(value,"$record")){
    if(!refs.has(value.$record))throw Error("INVALID_RECORD_REFERENCE");
    return refs.get(value.$record);
   }
   return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,decode(v)]));
  }
  return value;
 }
 return {records:payload.records,model:decode(payload.model),...(Array.isArray(payload.ownerInput)?{ownerInput:payload.ownerInput}:{})};
}
const api={ownerProjection,hydrateOwner};
if(typeof module!=="undefined")module.exports=api;else root.KaraokeOwnerProjection=api;
})(globalThis);
