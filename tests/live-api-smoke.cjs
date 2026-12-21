const assert=require('node:assert/strict');
const base='https://hwvjkzxjxkxuyhhetbfl.supabase.co/functions/v1/';
const apikey='sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu';
(async()=>{
 for(const [path,body,expected] of [['guest-dashboard',{token:'invalid'},400],['guest-dashboard',{token:'00000000-0000-4000-8000-000000000000'},404],['owner-dashboard',{},401]]){
 const start=performance.now();
 const res=await fetch(base+path,{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 console.log(path,res.status,Math.round(performance.now()-start)+'ms');
 assert.equal(res.status,expected);
 const data=await res.json();assert.ok(!data.dashboard&&!data.records);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
