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
