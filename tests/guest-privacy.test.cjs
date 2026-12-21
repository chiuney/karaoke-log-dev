const test=require('node:test'),assert=require('node:assert/strict');
const {guestProjection}=require('../guest-projection.js');
test('guest comparison never exposes single-record endpoints or same-day metadata',()=>{
 const make=k=>guestProjection({home:{best:[],all:[],growth:[],stable:[]},artists:[],songs:[{records:[{score:90}],analysisModel:{k,items:[{key:'pitch',now:35,before:34,after:36,delta:2,sameDay:true,referenceComparison:true}]}}]}).songs[0].analysis.items[0];
 const single=make(1);assert.equal(single.before,null);assert.equal(single.after,null);assert.equal(single.delta,null);assert.equal(single.sameDay,false);
 const aggregate=make(2);assert.equal(aggregate.before,34);assert.equal(aggregate.after,36);assert.equal(aggregate.sameDay,false);
});
