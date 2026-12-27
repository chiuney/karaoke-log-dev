const test=require("node:test"),assert=require("node:assert/strict");
const {createHandler}=require("../lib/prc-video-http.cjs");
const origin="https://chiuney.github.io";
function req(body,token="test-token",o=origin,method="POST"){
 return new Request("https://example.test/video",{method,headers:{Origin:o,Authorization:token?"Bearer "+token:"","Content-Type":"application/json"},...(method==="POST"?{body:JSON.stringify(body)}:{})});
}
test("dispatches authenticated lookup and confirm without leaking credentials",async()=>{
 const calls=[];
 const handler=createHandler({lookup:async(...args)=>{calls.push(args);return {kind:"registered",videoId:"AbC_123-xYz"};},confirm:async(...args)=>{calls.push(args);return {kind:"registered",videoId:args[2]};}});
 let r=await handler(req({action:"lookup",recordId:"song"}));
 assert.equal(r.status,200);assert.equal(r.headers.get("Cache-Control"),"no-store");assert.equal((await r.json()).videoId,"AbC_123-xYz");
 r=await handler(req({action:"confirm",recordId:"song",videoId:"AbC_123-xYz"}));
 assert.equal(r.status,200);assert.deepEqual(calls,[["test-token","song"],["test-token","song","AbC_123-xYz"]]);
});
test("rejects missing credentials, foreign origin and invalid actions before dispatch",async()=>{
 const handler=createHandler({lookup:()=>assert.fail("unexpected dispatch")});
 assert.equal((await handler(req({action:"lookup"},""))).status,401);
 assert.equal((await handler(req({action:"lookup"},"token","https://evil.example"))).status,403);
 assert.equal((await handler(req({action:"delete"}))).status,400);
 assert.equal((await handler(req(null,"token",origin,"OPTIONS"))).status,204);
});
test("maps authorization failures and hides unexpected server errors",async()=>{
 const handler=createHandler({lookup:async()=>{throw Error("forbidden");},confirm:async()=>{throw Error("secret");}});
 assert.equal((await handler(req({action:"lookup"}))).status,403);
 const r=await handler(req({action:"confirm"}));assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:"service_unavailable"});
});
