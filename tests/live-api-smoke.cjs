const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const branch='refactor/prc-d69-fixed';
const event=process.env.GITHUB_EVENT_NAME;
const ref=process.env.GITHUB_REF||'';
const head=process.env.GITHUB_HEAD_REF||'';
const push=event==='push' && ref.startsWith('refs/heads/refactor/') && !head;
const pr=event==='pull_request' && /^refs\/pull\/\d+\/merge$/.test(ref) && !!head;
if(!push&&!pr){console.error('Unknown smoke route; no request sent');process.exit(1);}
const isolated=push?ref==='refs/heads/'+branch:head===branch;
const testBase='https://mpewcakridmkfwefcilm.supabase.co/functions/v1/';
const testKey=process.env.PRC_TEST_PUBLISHABLE_KEY;
const expectedHash=process.env.PRC_TEST_KEY_SHA256;
if(isolated && (process.env.PRC_TEST_API_BASE!==testBase || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(testKey||'') || !/^[a-f0-9]{64}$/.test(expectedHash||'') || createHash('sha256').update(testKey).digest('hex')!==expectedHash)){
 console.error('Isolated smoke configuration invalid; no request sent');process.exit(1);
}
const base=isolated?testBase:'https://hwvjkzxjxkxuyhhetbfl.supabase.co/functions/v1/';
const apikey=isolated?testKey:'sb_publishable_3TXJr2jilfQ_5-Sj-p3TDQ_zHUXozSu';
(async()=>{
 for(const [path,body,expected] of [['guest-dashboard',{token:'invalid'},400],['guest-dashboard',{token:'00000000-0000-4000-8000-000000000000'},404],['owner-dashboard',{},401]]){
 const start=performance.now();
 const res=await fetch(base+path,{method:'POST',...(isolated?{redirect:'error'}:{}),headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 console.log(path,res.status,Math.round(performance.now()-start)+'ms');
 assert.equal(res.status,expected);
 const data=await res.json();assert.ok(!data.dashboard&&!data.records);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
