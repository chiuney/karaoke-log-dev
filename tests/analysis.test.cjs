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

// Sparse records: relative deficit from the median, weighted by maximum points.
const sparse=A.songModel([row(1,"2026-12-01",[34,24,7.5,14,4.5],null)]);
assert.equal(sparse.practice.key,"stability");
assert.equal(sparse.practice.basis,"relative");
assert.equal(A.songModel([row(1,"2026-12-01",[32,24,8,12,4])]).practice,null);
assert.equal(A.songModel([]).practice,null);
assert.equal(A.songModel([row(1,"2026-12-01",[36,27,6,13.5,4.5])]).practice.key,"long_tone");
assert.equal(A.songModel([row(1,"2026-12-01",[32,24,8,12,4]),row(2,"2026-12-02",[32,24,8,12,4])]).practice,null);
const plentiful=A.songModel(Array.from({length:10},(_,i)=>row(i,"2026-12-"+String(i+1).padStart(2,"0"),i<5?[35,27,9,14,4]:[35,26,9,14,4])));
assert.equal(plentiful.practice.key,"stability");
assert.equal(plentiful.practice.basis,"history");
// One-record analysis must not imply averaging or growth.
const oneHTML=A.panel(sparse,"song","pitch");
assert.doesNotMatch(oneHTML,/1回の平均|比較なし|比較できる記録|採点方式未記録|図は歌い方のイメージ/);
assert.doesNotMatch(A.panel(A.aggregate([sparse]),"artist",null),/比較なし|曲の平均/);
assert.match(A.practicePanel(sparse),/<small>達成率<\/small>.*data-analysis-disclosure="reason">.*達成率の差×配点/);
assert.equal(A.practicePanel(A.songModel([])),"");
const techHTML=A.panel(sparse,"song","technique");
assert.match(techHTML,/こぶし/);assert.match(techHTML,/しゃくり/);assert.match(techHTML,/ビブラート/);
assert.doesNotMatch(techHTML,/高得点.*回平均|テクニック詳細/);
const excluded=A.songModel([row(1,"2026-12-01"),row(2,"2026-12-02",undefined,"AI+")]);
assert.match(A.panel(excluded,"song",null),/data-analysis-disclosure="quality"><summary><span>分析対象外 1件<\/span>.*採点方式の違い、データの不整合・不足により除外<\/p>/);
const individual=A.recordDetail({...row(1,"2026-12-01"),scoringDetails:{...row(1,"2026-12-01").scoringDetails,kobushi_count:0,shakuri_count:8,vibrato_count:10,vibrato_speed:"標準",vibrato_depth:"浅い",vibrato_type:"タイプ2"}});
assert.match(individual,/採点内訳.*音程.*テクニック.*テクニック内訳.*こぶし.*ビブラート：標準・浅い・タイプ2/);
assert.doesNotMatch(individual,/ビブラートの特徴|class="analysis-vibrato"/);
assert.match(individual,/0<small>回/);
console.log("sparse practice and presentation assertions passed");

// Technique definitions and illustrative schematics stay in the expanded explanation.
assert.match(techHTML,/class="analysis-tech-defs"><div><b>こぶし<\/b><span>/);
assert.doesNotMatch(techHTML,/class="analysis-contrast"|一つの音の中で|一定の間隔にそろえる/);
assert.match(A.panel(sparse,"song","pitch"),/class="analysis-contrast"><svg class="analysis-diagram"/);

 // Regression coverage for daily aggregation and chronological input.
const unordered=[row(4,"2026-12-04",[37,26,9,14,4]),row(1,"2026-12-01"),row(3,"2026-12-03",[37,26,9,14,4]),row(2,"2026-12-02")];
const chronological=A.songModel(unordered);
assert.equal(chronological.items[0].delta,2000);
assert.equal(chronological.items[0].trend,"up");
assert.deepEqual(A.daily([row(1,"2026-12-01"),row(2,"2026-12-01",[37,26,9,14,4]),row(3,"")]),[{date:"2026-12-01",score:89,count:2}]);
assert.equal(A.songModel([]).recordCount,0);
assert.equal(A.aggregate([]).validCount,0);
console.log("additional regression assertions passed");

// ANA01 absent input must not affect existing song analysis.
assert.equal(A.ownerCrossAnalysis(null),null);
assert.equal(A.songModel([row(1,"2026-12-01")]).valid.length,1);
