const test=require('node:test'),assert=require('node:assert/strict');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js');
const {guestProjection}=require('../guest-projection.js');
test('guest input without hidden rows matches owner public aggregates',()=>{
 const rows=Array.from({length:30},(_,i)=>({id:String(i),registration_no:i+1,is_visible:i%5!==0,artist:'Artist '+i%2,title:'Song '+i%3,score:88,date_precision:'date',sung_date:'2026-12-'+String(i%20+1).padStart(2,'0'),scoring_method:'分析採点マスター',scoring_details:{pitch:35,stability:26,long_tone:9,dynamics:14,technique:4}}));
 const owner=guestProjection(core.computeRecords(core.adaptRecords(rows),analysis));
 const guest=guestProjection(core.computeRecords(core.adaptRecords(rows.filter(r=>r.is_visible)),analysis));
 assert.deepEqual(guest,owner);
 assert.equal(guest.songs.reduce((n,s)=>n+s.count,0),24);
});
