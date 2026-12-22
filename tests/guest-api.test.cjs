const test=require('node:test'),assert=require('node:assert/strict');
const {createHandler}=require('../server/guest-api.js');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),projection=require('../guest-projection.js');
const token='12345678-1234-4123-8123-123456789abc';
const req=(value,method='POST')=>new Request('https://example.test/',{method,...(method==='POST'?{body:JSON.stringify(value)}:{})});
const make=readInput=>createHandler({readInput,core,analysis,projection,origin:'https://example.test'});
test('invalid token and methods never access database',async()=>{const h=make(()=>{throw Error('unexpected read')});assert.equal((await h(req({token:'bad'}))).status,400);assert.equal((await h(req({},'GET'))).status,405)});
test('unavailable shares and server errors do not disclose private data',async()=>{assert.equal((await make(async()=>null)(req({token}))).status,404);const r=await make(async()=>{throw Error('PRIVATE')})(req({token}));assert.equal(r.status,500);assert.deepEqual(await r.json(),{error:'SERVER_ERROR'})});
test('guest receives only public projection with no caching',async()=>{const r=await make(async()=>({display_name:'Test',records:[],private:'PRIVATE'}))(req({token}));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const body=await r.json();assert.deepEqual(Object.keys(body),['displayName','dashboard']);assert.equal(body.displayName,'Test');assert.ok(!JSON.stringify(body).includes('PRIVATE'))});

test('private and expired shares return only state',async()=>{for(const [input,status,error] of [[{state:'private',records:[{score:99}]},403,'SHARE_PRIVATE'],[null,404,'SHARE_EXPIRED']]){const r=await make(async()=>input)(req({token}));assert.equal(r.status,status);assert.deepEqual(await r.json(),{error});}});

test('private and expired shares return distinct errors without records',async()=>{for(const [input,status,error] of [[{state:'private',records:[{score:99}]},403,'SHARE_PRIVATE'],[null,404,'SHARE_EXPIRED']]){const r=await make(async()=>input)(req({token}));assert.equal(r.status,status);assert.deepEqual(await r.json(),{error})}});
test('loopback HTTP: strict response, compatibility and rejection paths',async()=>{
 const http=require('node:http');
 const publicInput={display_name:'Test',records:[{id:'PRIVATE-ID',registration_no:1,is_visible:true,artist:'Artist',title:'Song',score:88,date_precision:'date',sung_date:'2026-12-20'}]};
 let calls=0;
 const handler=createHandler({core,analysis:require('../guest-analysis.js'),projection,origin:'https://example.test',readInput:async t=>{calls++;return t===token?publicInput:t.startsWith('223')?{state:'private'}:null}});
 const server=http.createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const response=await handler(new Request('http://localhost/',{method:req.method,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 try{
  const post=body=>fetch('http://127.0.0.1:'+server.address().port,{method:'POST',body:JSON.stringify(body)});
  const strict=await post({token,projectionVersion:3});assert.equal(strict.status,200);assert.equal(strict.headers.get('cache-control'),'no-store');const body=await strict.json();
  assert.deepEqual(Object.keys(body.dashboard.home),['all','stable']);assert.doesNotMatch(JSON.stringify(body),/PRIVATE-ID|2026-12-/);
  const legacy=await (await post({token})).json();assert.deepEqual(legacy.dashboard.home.growth,[]);delete legacy.dashboard.home.growth;assert.deepEqual(legacy,body);
  assert.equal((await post({token:'bad'})).status,400);assert.equal(calls,2);
  assert.equal((await post({token:'2'+token.slice(1),projectionVersion:3})).status,403);
  assert.equal((await post({token:'3'+token.slice(1),projectionVersion:3})).status,404);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
});
