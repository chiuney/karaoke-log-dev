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

test('snapshot completeness is independent of legacy records and fails closed',async()=>{
 const row={id:'00000000-0000-0000-0000-000000000001',song_id:'00000000-0000-0000-0000-000000000002',is_visible:true};
 let snapshot={complete:true,total:1,rows:[row]};
 const handler=createOwnerHandler({core,analysis,projection,origin:'https://example.test',readRecords:async()=>[],readSnapshot:async auth=>{assert.equal(auth,'Bearer valid');if(snapshot instanceof Error)throw snapshot;return snapshot}});
 const request=()=>handler(new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer valid'}}));
 let res=await request(),body=await res.json();assert.equal(body.ownerInputComplete,true);assert.equal(body.ownerInput.length,1);assert.deepEqual(body.records,[]);
 for(const v of [{complete:false,total:null,rows:null},{complete:true,total:2,rows:[row]},{complete:true,total:2,rows:[row,row]},{complete:true,total:5001,rows:[]},{complete:'true',total:1,rows:[row]},new Error('DATABASE_REQUEST_FAILED')]){
  snapshot=v;body=await (await request()).json();assert.equal(body.ownerInputComplete,false);assert.equal(Object.hasOwn(body,'ownerInput'),false);
 }
 snapshot={complete:true,total:0,rows:[]};body=await (await request()).json();assert.equal(body.ownerInputComplete,true);
 snapshot=new Error('MEMBERSHIP_REQUIRED');assert.equal((await request()).status,403);
});
