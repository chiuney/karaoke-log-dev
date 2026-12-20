const assert=require('node:assert/strict'),A=require('../analysis.js');
const metrics=A.metrics;
function row(i,date,values=[35,26,9,14,4],method="分析採点マスター"){
 const scoringDetails=Object.fromEntries(metrics.map((m,j)=>[m.key,values[j]]));
 return {id:i,date,score:values.reduce((a,b)=>a+b,0),scoringDetails,scoringMethod:method,isVisible:true};
}
for(let n=1;n<=12;n++){
 const rs=Array.from({length:n},(_,i)=>row(i,"2026-12-"+String(i+1).padStart(2,"0")));
 const m=A.songModel(rs);
 assert.equal(m.current.length,n>=4?Math.min(5,Math.floor(n/2)):n);
 assert.equal(m.comparable,n>=4);
 assert.equal(m.k,Math.min(5,Math.floor(n/2)));
 if(n>=4)assert.equal(m.items[0].trend,"flat");
}
assert.equal(A.songModel([row(1,"2026-12-01"),row(2,"2026-12-01"),row(3,"2026-12-01"),row(4,"2026-12-01")]).comparable,false);
assert.equal(A.songModel([row(1,""),row(2,""),row(3,""),row(4,"")]).comparable,false);
assert.equal(A.eligibility(row(1,"2026-12-01",undefined,null)),"reference");
assert.equal(A.eligibility(row(1,"2026-12-01",undefined,"AI+")),"excluded");
let missing=row(1,"2026-12-01");missing.scoringDetails.pitch=null;assert.equal(A.eligibility(missing),"excluded");
assert.equal(A.eligibility(row(1,"2026-12-01",[0,0,0,0,0])),"confirmed");
let invalid=row(1,"2026-12-01");invalid.score+=0.001;assert.equal(A.eligibility(invalid),"excluded");
assert.equal(A.trendOf(400,40),"up");assert.equal(A.trendOf(399,40),"flat");assert.equal(A.trendOf(-400,40),"down");
assert.equal(A.songModel([{...row(1,"2026-12-01"),isVisible:false}]).valid.length,0);
const x=A.songModel([row(1,"2026-12-01",[30,26,9,14,4])]);
const y=A.songModel(Array.from({length:10},(_,i)=>row(i,"2026-12-01",[40,26,9,14,4])));
assert.equal(A.aggregate([x,y]).items[0].now,35000);
console.log("analysis calculation assertions passed");
