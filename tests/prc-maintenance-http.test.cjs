const test=require("node:test"),assert=require("node:assert/strict");
const {createMaintenanceHandler}=require("../lib/prc-maintenance-http.cjs");
const token="synthetic-maintenance-token-32chars";
const req=(secret,body,method="POST")=>new Request("https://example.test",{method,headers:secret?{"X-PRC-Maintenance-Token":secret}:{},...(method==="POST"?{body:JSON.stringify(body)}:{})});
test("maintenance fails closed without dedicated secret; health does not run maintenance",async()=>{
 let called=0;const handler=createMaintenanceHandler({token,configured:()=>false,run:async()=>{called++;return {complete:true};}});
 assert.equal((await handler(req(null,{action:"maintain"}))).status,403);
 assert.equal((await handler(req("wrong",{action:"maintain"}))).status,403);
 assert.equal((await handler(req(token,null,"GET"))).status,405);
 const health=await handler(req(token,{action:"health"}));assert.deepEqual(await health.json(),{youtubeConfigured:false});assert.equal(called,0);
 assert.equal((await handler(req(token,{action:"maintain"}))).status,200);assert.equal(called,1);
});

test("YouTube probe is dedicated-token-only, does not maintain or leak errors",async()=>{
 let checked=0,configured=true,fail=false;
 const handler=createMaintenanceHandler({token,configured:()=>configured,run:async()=>assert.fail("must not run maintenance"),checkYoutube:async()=>{checked++;if(fail)throw Error("secret detail");}});
 assert.equal((await handler(req(null,{action:"check_youtube"}))).status,403);
 assert.equal(checked,0);
 let response=await handler(req(token,{action:"check_youtube"}));
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{youtubeConfigured:true,youtubeReachable:true});
 fail=true;response=await handler(req(token,{action:"check_youtube"}));assert.equal(response.status,503);
 assert.deepEqual(await response.json(),{youtubeConfigured:true,youtubeReachable:false});
 configured=false;response=await handler(req(token,{action:"check_youtube"}));assert.equal(response.status,503);
 assert.deepEqual(await response.json(),{youtubeConfigured:false,youtubeReachable:false});assert.equal(checked,2);
});
