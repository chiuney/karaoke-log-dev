const test=require('node:test'),assert=require('node:assert/strict');
const {guestProjection}=require('../guest-projection.js');
const core=require('../dashboard-core.js'),analysis=require('../guest-analysis.js');
test('guest projection is an explicit allowlist, including populated and empty datasets',()=>{
 for(const n of [0,1,2,5,12]){
  const rows=Array.from({length:n+1},(_,i)=>({id:'PRIVATE-ID-'+i,registration_no:i+1,is_visible:i<n,artist:'Artist',title:i<n?'Song':'PRIVATE-HIDDEN',score:88,date_precision:'date',sung_date:'2026-12-'+String(i+1).padStart(2,'0'),scoring_method:'分析採点マスター',scoring_details:{pitch:35,stability:26,long_tone:9,dynamics:14,technique:4,shakuri_count:55}}));
  const result=guestProjection(core.computeRecords(core.adaptRecords(rows),analysis));
  assert.deepEqual(Object.keys(result),['home','songs']);
  assert.deepEqual(Object.keys(result.home),['all','stable']);
  for(const x of result.home.all)assert.deepEqual(Object.keys(x),['artist','song','count','max','avg']);
  for(const x of result.home.stable)assert.deepEqual(Object.keys(x),['artist','song','count','min','max5','recent','range']);
  for(const x of result.songs){
   assert.deepEqual(Object.keys(x),['artist','song','count','max','avg','scores','analysis']);
   assert.deepEqual(Object.keys(x.analysis),['recordCount','label','items']);
   for(const m of x.analysis.items)assert.deepEqual(Object.keys(m),['key','name','max','now','trend','referenceComparison']);
  }
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE-|2026-12-|shakuri_count/);
  assert.equal(result.songs.reduce((sum,s)=>sum+s.count,0),n);
 }
});

test('owner input never enters guest projection',()=>{const rows=[{id:'PRIVATE-ID',song_id:'PRIVATE-SONG',title:'Song',artist:'Artist',score:80,is_visible:true,registration_no:1}];const owner=core.ownerAnalysisInput(rows);assert.equal(owner[0].song_id,'PRIVATE-SONG');const guest=guestProjection(core.computeRecords(core.adaptRecords(rows),analysis));assert.doesNotMatch(JSON.stringify(guest),/PRIVATE-|ownerInput|song_id/)});
