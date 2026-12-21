const test=require('node:test'),assert=require('node:assert/strict');
const {createOwnerHandler}=require('../server/owner-api.js'),core=require('../dashboard-core.js'),analysis=require('../analysis.js'),projection=require('../owner-projection.js');
test('owner API rejects unauthenticated requests and passes only caller authorization',async()=>{
 let calls=0;
 const handler=createOwnerHandler({core,analysis,projection,origin:'https://example.test',readRecords:async auth=>{calls++;if(auth!=='Bearer valid')throw Error('MEMBERSHIP_REQUIRED');return []}});
 const req=auth=>new Request('https://example.test',{method:'POST',headers:auth?{authorization:auth}:{}});
 assert.equal((await handler(req())).status,401);assert.equal(calls,0);
 assert.equal((await handler(req('Bearer invalid'))).status,403);
 const res=await handler(req('Bearer valid'));assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');assert.deepEqual((await res.json()).records,[]);
});
