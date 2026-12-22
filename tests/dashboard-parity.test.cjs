const test=require('node:test'),assert=require('node:assert/strict');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js');
const guestAnalysis=require('../guest-analysis.js');
const {guestProjection}=require('../guest-projection.js');
test('guest API output matches hydrated owner API public aggregates',async()=>{
 const rows=Array.from({length:30},(_,i)=>({id:String(i),registration_no:i+1,is_visible:i%5!==0,artist:'Artist '+i%2,title:'Song '+i%3,score:88,date_precision:'date',sung_date:'2026-12-'+String(i%20+1).padStart(2,'0'),scoring_method:'分析採点マスター',scoring_details:{pitch:35,stability:26,long_tone:9,dynamics:14,technique:4}}));
 const ownerProjection=require('../owner-projection.js');
 const ownerHandler=require('../server/owner-api.js').createOwnerHandler({core,analysis,projection:ownerProjection,origin:'https://example.test',readRecords:async()=>rows});
 const guestHandler=require('../server/guest-api.js').createHandler({core,analysis:guestAnalysis,projection:{guestProjection},origin:'https://example.test',readInput:async()=>({display_name:'Test',records:rows.filter(r=>r.is_visible)})});
 const ownerResponse=await ownerHandler(new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer synthetic'}}));
 const guestResponse=await guestHandler(new Request('https://example.test',{method:'POST',body:JSON.stringify({token:'12345678-1234-4234-8234-123456789abc',projectionVersion:3})}));
 assert.equal(ownerResponse.status,200);assert.equal(guestResponse.status,200);
 const owner=guestProjection(core.computeRecords(ownerProjection.hydrateOwner(await ownerResponse.json()).records,guestAnalysis));
 const guest=(await guestResponse.json()).dashboard;
 assert.deepEqual(guest,owner);
 assert.equal(guest.songs.reduce((n,s)=>n+s.count,0),24);
});
