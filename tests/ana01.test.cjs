const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../analysis.js'),C=require('../dashboard-core.js');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(n,s,p=80)=>({id:id(n),song_id:id(s+100),title:'same',artist:'same',is_visible:true,score:p,scoring_method:'分析採点マスター',scoring_details:Object.fromEntries(A.metrics.map(m=>[m.key,m.max*p/100]))});
const calc=rows=>A.ownerCrossAnalysis(C.ownerAnalysisInput(rows));
test('distinct internal IDs, minimum five songs, equal song weighting',()=>{
 const rows=[row(1,1,50),row(2,2,100),row(3,3,75),row(4,4,75),row(5,5,75),row(6,2,100),row(7,2,100)];
 const m=calc(rows);assert.equal(m.songCount,5);assert.equal(m.items[0].rate,75);assert.equal(m.items[0].top.length,1);assert.equal(calc(rows.filter(r=>r.song_id!==id(105))).items[0].rate,null);
});
test('strict visibility, raw numeric type, method and duplicate record rejection',()=>{
 const rows=[row(1,1),{...row(2,2),is_visible:'true'},{...row(3,3),score:'80'},{...row(4,4),scoring_method:null}];
 assert.equal(calc(rows).reference,1);assert.equal(calc(rows).excluded,2);assert.equal(calc([rows[0],rows[0]]),null);
});
test('missing and explicit null remain distinct',()=>{
 const a=row(1,1),b={...row(2,2),source_order:null};
 const [x,y]=C.ownerAnalysisInput([a,b]);assert.equal(Object.hasOwn(x,'source_order'),false);assert.equal(y.source_order,null);
});
