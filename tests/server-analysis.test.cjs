const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const A=require('../analysis.js'), P=require('../experiments/server-analysis.cjs');
const {performance}=require('node:perf_hooks');
const ctx=vm.createContext({document:{querySelector:()=>({})},window:{},KaraokeAnalysis:A});
vm.runInContext(fs.readFileSync(require.resolve('../app.js'),'utf8'),ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
function fixture(n){return Array.from({length:n},(_,i)=>({id:i+1,artist:'Artist '+(i%7),title:'Song '+(i%31),score:80+(i%20)*0.5,is_visible:i%11!==0,date_precision:i%13===0?'month':'date',sung_month:'2026-12-01',sung_date:'2026-12-'+String(i%28+1).padStart(2,'0'),registration_no:i+1,version:1,scoring_method:'分析採点マスター',scoring_details:{pitch:32+(i%20)*0.5,stability:24,long_tone:8,dynamics:12,technique:4}}))}
for(const n of [0,150,1000,5000]){
 const rows=fixture(n);ctx.fixture=rows;
 const old=plain(vm.runInContext('allRecords=adaptRecords(fixture); rebuildDashboard(); ({home:dashboardCache.home,songs:songs.map(({chartHtml,detailRows,...s})=>s),artists})',ctx));
 const actual=plain(P.compute(rows));assert.deepEqual(actual,old);
 const times=[];for(let i=0;i<15;i++){const t=performance.now();P.compute(rows);times.push(performance.now()-t)}
 times.sort((a,b)=>a-b);console.log(JSON.stringify({records:n,medianMs:times[7],maxMs:times[14],internalBytes:Buffer.byteLength(JSON.stringify(actual))}));
}
