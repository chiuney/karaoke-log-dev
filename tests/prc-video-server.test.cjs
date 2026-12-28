const test=require("node:test"),assert=require("node:assert/strict");
const {createVideoServer}=require("../lib/prc-video-server.cjs");
const recordId="12345678-1234-1234-1234-123456789abc",songId="12345678-1234-1234-1234-123456789abd";
function setup({anonymous=false,active=true,feature=true,owner=true,visible=true}={}){
 const calls=[],user={id:"owner",is_anonymous:anonymous};
 const tables={memberships:{user_id:"owner",is_active:active,revoked_at:null,deletion_requested_at:null},singing_records:{id:recordId,user_id:owner?"owner":"other",is_visible:visible,song_id:songId},songs:{id:songId,title:"曲",artist:"歌手"}};
 const client={auth:{getUser:async()=>({data:{user}})},schema(name){assert.equal(name,"karaoke_v13");return {from(table){
  const row=tables[table];const checks=[];const q={select(){return q;},eq(k,v){checks.push([k,v]);return q;},is(k,v){checks.push([k,v]);return q;},maybeSingle:async()=>({data:row&&checks.every(([k,v])=>row[k]===v)?row:null,error:null})};return q;
 }};}};
 const service=createVideoServer({client,featureClient:()=>({rpc:async()=>({data:feature?["singing_practice"]:[]})}),apiKey:"synthetic",fetchImpl:async()=>{calls.push("search");return {ok:true,json:async()=>({items:[]})};}});
 return {service,calls};
}
test("server denies anonymous, inactive and feature-disabled before YouTube access",async()=>{
 for(const args of [{anonymous:true},{active:false},{feature:false}]){
  const {service,calls}=setup(args);await assert.rejects(service.lookup("token",recordId),/forbidden/);assert.deepEqual(calls,[]);
 }
});
test("server checks record ownership and visibility before YouTube access",async()=>{
 for(const args of [{owner:false},{visible:false}]){
  const {service,calls}=setup(args);await assert.rejects(service.lookup("token",recordId),/song_not_found/);assert.deepEqual(calls,[]);
 }
 const {service,calls}=setup();assert.deepEqual(await service.lookup("token",recordId),{kind:"not_found"});assert.deepEqual(calls,["search"]);
});
test("isolated RPC server resolves owner context with user JWT and mapping with service role",async()=>{
 const {createRpcVideoServer}=require("../lib/prc-video-server.cjs");
 let seen=[],searches=0;
 const server=createRpcVideoServer({client:{auth:{getUser:async()=>({data:{user:{id:"owner"}}})},rpc:async(name,args)=>{seen.push([name,args.p_action]);return {data:args.p_action==="retired"?false:null};}},featureClient:token=>({rpc:async(name,args)=>{assert.equal(token,"user-token");assert.equal(name,"prc_video_record_context");assert.equal(args.p_record_id,recordId);return {data:{id:songId,title:"曲",artist:"歌手"}};}}),apiKey:"synthetic",fetchImpl:async()=>{searches++;return {ok:true,json:async()=>({items:[]})};}});
 assert.deepEqual(await server.lookup("user-token",recordId),{kind:"not_found"});
 assert.deepEqual(seen,[["prc_video_mapping","retired"],["prc_video_mapping","mapping"]]);assert.equal(searches,1);
});
test("isolated RPC server denies unavailable owner record without mapping or YouTube access",async()=>{
 const {createRpcVideoServer}=require("../lib/prc-video-server.cjs");
 const server=createRpcVideoServer({client:{auth:{getUser:async()=>({data:{user:{id:"owner"}}})},rpc:()=>assert.fail()},featureClient:()=>({rpc:async()=>({error:{code:"P0002"}})}),fetchImpl:()=>assert.fail()});
 await assert.rejects(server.lookup("user-token",recordId),/song_not_found/);
});
