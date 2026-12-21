const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync(require('node:path').join(__dirname,'../import-unified.html'),'utf8').split('async function transfer(')[1].split('async function acquire(')[0];
async function run(n,known,fail=false){
 const records=Array.from({length:n},(_,i)=>({title:'song'+i,artist:'artist',score:90,sung_at:'2026/12/19 17:45',source_order:i+1}));
 const store=new Map([['karaoke_log_test_v1',JSON.stringify({completed:true,records})]]);
 const calls=[],alerts=[];let offset=0;
 const ctx={crypto:webcrypto,TextEncoder,location:{protocol:'https:',hostname:'joysound.com',assign:()=>{}},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},confirm:()=>true,alert:x=>alerts.push(x),fetch:async(url,opts)=>{const args=JSON.parse(opts.body);calls.push({url,args});if(url.endsWith('check_import_hashes')){const found=args.hashes.map((_,i)=>i+1).filter(i=>offset+i<=known);offset+=args.hashes.length;return {ok:!fail,status:500,json:async()=>found}}return {ok:true,json:async()=>'12345678-1234-1234-1234-123456789abc'}}};
 await vm.runInNewContext('async function transfer('+source+';transfer("token","https://example.com","key")',ctx);
 return {calls,alerts};
}
test('only six new records are sent',async()=>{const r=await run(153,147);assert.equal(r.calls.length,2);assert.equal(r.calls[1].args.payload.records.length,6);assert.equal(r.calls[1].args.payload.records[0].title,'song147');assert.equal(r.alerts.length,0)});
test('no new records means no payload',async()=>{const r=await run(153,153);assert.equal(r.calls.length,1);assert.equal(r.alerts.length,1)});
test('lookup failure stops transfer',async()=>{const r=await run(153,147,true);assert.equal(r.calls.length,1);assert.match(r.alerts[0],/通信失敗/)});
test('manifest splits and payload is capped at 500',async()=>{const r=await run(1001,0);assert.equal(r.calls.length,4);assert.deepEqual(r.calls.slice(0,3).map(c=>c.args.hashes.length),[500,500,1]);assert.equal(r.calls[3].args.payload.records.length,500)});
