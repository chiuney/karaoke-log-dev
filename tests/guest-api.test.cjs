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
