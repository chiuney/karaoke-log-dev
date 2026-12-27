const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../prc-video-client.js"),"utf8");
const load=s=>import("data:text/javascript;base64,"+Buffer.from(s).toString("base64"));
const isolated="https://mpewcakridmkfwefcilm.supabase.co",production="https://hwvjkzxjxkxuyhhetbfl.supabase.co";
const client=supabaseUrl=>({supabaseUrl,auth:{getSession(){assert.fail("must reject before session access");}}});
test("production remains disabled and isolated endpoint is exact",async()=>{
 const {getPracticeVideoEndpoint,createPracticeVideoClient}=await load(source);
 assert.equal(getPracticeVideoEndpoint(isolated),isolated+"/functions/v1/prc-shared-video-test");
 assert.equal(getPracticeVideoEndpoint(production),null);
 assert.equal(getPracticeVideoEndpoint("https://other.example"),null);
 assert.throws(()=>createPracticeVideoClient(client(production),production+"/functions/v1/prc-shared-video",production),/invalid_endpoint/);
 assert.throws(()=>createPracticeVideoClient(client(production),getPracticeVideoEndpoint(isolated),isolated),/invalid_endpoint/);
 assert.throws(()=>createPracticeVideoClient(client(isolated),getPracticeVideoEndpoint(isolated)+"?token=x",isolated),/invalid_endpoint/);
 assert.doesNotThrow(()=>createPracticeVideoClient(client(isolated),getPracticeVideoEndpoint(isolated),isolated));
});
test("reviewed activation candidate still cannot forward tokens across projects",async()=>{
 const enabled=source.replace("const PRODUCTION_SHARED_VIDEO_ENABLED=false;","const PRODUCTION_SHARED_VIDEO_ENABLED=true;");
 assert.notEqual(source,enabled);
 const {getPracticeVideoEndpoint,createPracticeVideoClient}=await load(enabled);
 assert.equal(getPracticeVideoEndpoint(production),production+"/functions/v1/prc-shared-video");
 assert.doesNotThrow(()=>createPracticeVideoClient(client(production),getPracticeVideoEndpoint(production),production));
 assert.throws(()=>createPracticeVideoClient(client(isolated),getPracticeVideoEndpoint(production),production),/invalid_endpoint/);
 assert.throws(()=>createPracticeVideoClient(client(production),getPracticeVideoEndpoint(isolated),isolated),/invalid_endpoint/);
});
