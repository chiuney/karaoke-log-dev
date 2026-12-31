import {createHandler} from "../.prc-isolated-build/prc-video-http.js";
Deno.test("generated Deno handler lookup is read-only",async()=>{
 let calls=0;
 const handle=createHandler({lookup:(_token:string,_record:string,opts:{includeCandidateMetadata:boolean})=>{if(!opts.includeCandidateMetadata)throw Error("metadata disabled");calls++;return Promise.resolve({kind:"not_found"});},confirm:()=>{throw Error("write invoked");},metadata:()=>{throw Error("metadata invoked");}},{metadataEnabled:true,diagnosticLookupOnly:true});
 const req=(action:string)=>new Request("https://example.invalid",{method:"POST",headers:{Origin:"https://chiuney.github.io",Authorization:"Bearer mock"},body:JSON.stringify({action,recordId:"12345678-1234-1234-1234-123456789abc"})});
 if((await handle(req("confirm"))).status!==400||(await handle(req("metadata"))).status!==400||calls!==0)throw Error("write access");
 if((await handle(req("lookup"))).status!==200||Number(calls)!==1)throw Error("lookup failed");
});
