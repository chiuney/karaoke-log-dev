// Runtime-neutral request handler for synthetic performance verification only.
// No database access, credentials, or real user records.
(function(root){
"use strict";
function fixture(n){
 return Array.from({length:n},(_,i)=>{const score=80+(i%20)*.5;return {id:"synthetic-"+i,registration_no:i+1,version:1,is_visible:i%11!==0,artist:"Artist "+i%7,title:"Song "+i%31,score,date_precision:"date",sung_date:"2026-12-"+String(i%28+1).padStart(2,"0"),scoring_method:"分析採点マスター",scoring_details:{pitch:score-50,stability:25,long_tone:8,dynamics:13,technique:4}}});
}
function benchmark(n,core,analysis,projection){
 if(![0,150,1000,5000].includes(n))throw new RangeError("unsupported fixture size");
 const rows=fixture(n),start=performance.now();
 const model=core.computeRecords(core.adaptRecords(rows),analysis);
 const body=JSON.stringify(projection.guestProjection(model));
 return {records:n,bytes:new TextEncoder().encode(body).length,elapsedMs:performance.now()-start};
}
const api={fixture,benchmark};
if(typeof module!=="undefined")module.exports=api;else root.KaraokeBenchmark=api;
})(globalThis);
