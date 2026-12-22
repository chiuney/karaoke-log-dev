const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const A=require('../analysis.js'), P=require('../experiments/server-analysis.cjs');
const {performance}=require('node:perf_hooks');
const ctx=vm.createContext({document:{querySelector:()=>({})},window:{},KaraokeAnalysis:A});
vm.runInContext(fs.readFileSync(require.resolve('../dashboard-core.js'),'utf8'),ctx);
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

const {computeGuest}=require('../experiments/guest-projection.cjs');
for(const n of [0,150,1000,5000]){
 const rows=fixture(n).map(r=>({...r,id:'PRIVATE-ID-'+r.id,legacy_import_date:'PRIVATE-IMPORT',scoring_details:{...r.scoring_details,additional_metrics:{secret:'PRIVATE-METRIC'}}}));
 const full=P.compute(rows),guest=computeGuest(rows),json=JSON.stringify(guest);
 const forbidden=new Set(['rs','records','valid','current','recordId','id','date','sungAt','importDate','scoringDetails','practice','gap','first','ten','fresh','plays']);
 function inspect(x){if(x&&typeof x==='object')for(const [k,v] of Object.entries(x)){assert.ok(!forbidden.has(k),'unexpected key '+k);inspect(v)}}
 assert.deepEqual(guest.home.all,full.home.all.map(({artist,song,count,max,avg})=>({artist,song,count,max,avg})));assert.ok(!('best' in guest.home));assert.ok(!('growth' in guest.home));inspect(guest);assert.ok(!json.includes('PRIVATE-'));assert.ok(!json.includes('2026-12-'));
 assert.deepEqual(guest.songs.map(s=>[s.artist,s.song,s.scores]),full.songs.map(s=>[s.artist,s.song,s.records.map(r=>r.score)]));
 assert.equal(guest.songs.reduce((a,s)=>a+s.count,0),rows.filter(r=>r.is_visible).length);
 const times=[];for(let i=0;i<15;i++){const t=performance.now();JSON.stringify(computeGuest(rows));times.push(performance.now()-t)}times.sort((a,b)=>a-b);
 console.log(JSON.stringify({guestRecords:n,guestBytes:Buffer.byteLength(json),internalBytes:Buffer.byteLength(JSON.stringify(full)),medianMs:times[7],maxMs:times[14]}));
}
