const test=require('node:test'),assert=require('node:assert/strict');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),{ownerProjection,hydrateOwner}=require('../owner-projection.js');
test('owner projection preserves full computed model and hidden records without duplication',()=>{
 const records=core.adaptRecords(Array.from({length:150},(_,i)=>({id:'record-'+i,registration_no:i,version:1,is_visible:i%11!==0,artist:'Artist',title:'Song '+i%3,score:85+i%10,date_precision:'date',sung_date:'2026-12-'+String(i%28+1).padStart(2,'0')})));
 const model=core.computeRecords(records,analysis),wire=JSON.stringify(ownerProjection(records,model)),restored=hydrateOwner(JSON.parse(wire));
 assert.deepEqual(restored,JSON.parse(JSON.stringify({records,model})));
 assert.equal(restored.records.length,150);
 assert.equal(restored.model.songs[0].records[0],restored.records.find(r=>r.id===restored.model.songs[0].records[0].id));
 assert.ok(wire.length<JSON.stringify({records,model}).length);
 assert.throws(()=>hydrateOwner({records:[],model:{$record:1}}));
});

test('additional owner input remains outside legacy records and model',()=>{const input=[{song_id:'synthetic'}],wire=ownerProjection([],{},input);assert.deepEqual(hydrateOwner(wire).ownerInput,input);assert.deepEqual(wire.records,[]);assert.deepEqual(wire.model,{});assert.equal(Object.hasOwn(ownerProjection([],{}),'ownerInput'),false)});
