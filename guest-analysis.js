// Preserve the guest-dashboard v2 deployed song calculation; owner analysis evolves independently.
/* Scoring analysis: pure calculations, no network or persistent personal data. */
(function(root){
"use strict";
const metrics=[
 {key:"pitch",name:"音程",max:40,meaning:"曲に合った音の高さで歌えているか。",tip:"次の音程バーを少し先に見て、音の高さを合わせる。",good:"目標の高さに沿う",bad:"目標の高さからずれる"},
 {key:"stability",name:"安定感",max:30,meaning:"音の高さなどを安定して保てているか。",tip:"音程を合わせた後、その高さを保つことを意識する。",good:"高さが安定",bad:"不要な揺れがある"},
 {key:"long_tone",name:"ロングトーン",max:10,meaning:"長く伸ばす音を安定して歌えているか。",tip:"長い音程バーの終わりまで、無理なく声を伸ばす。",good:"終わりまで伸ばす",bad:"途中で高さが変わる"},
 {key:"dynamics",name:"抑揚",max:15,meaning:"曲に合わせて声の強弱を表現できているか。",tip:"静かな部分と盛り上がる部分で、声の強さを変えてみる。",good:"声の強弱を変える",bad:"強さが一様"},
 {key:"technique",name:"テクニック",max:5,meaning:"しゃくり・こぶし・ビブラートなどの歌い方を評価する項目。",tip:"伸ばす音で、音の高さを小さく一定の間隔で揺らす練習から始める。",good:"自然な音の変化",bad:"無理に回数を増やさない"}
];
const counts=[["kobushi_count","こぶし"],["shakuri_count","しゃくり"],["vibrato_count","ビブラート"]];
const kinds=[["vibrato_speed","速さ"],["vibrato_depth","深さ"],["vibrato_type","タイプ"]];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num=x=>x===null||x===undefined||x===""?null:Number.isFinite(Number(x))?Number(x):null;
const milli=x=>Math.round(x*1000);
const mean=xs=>xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:null;
const points=x=>x==null?"—":(x/1000).toFixed(3);
const signed=x=>x==null?"—":(x>=0?"+":"−")+points(Math.abs(x));
const percent=(x,max)=>x==null?"—":(x/(max*10)).toFixed(1)+"%";
const dated=r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date??"")&&Number.isFinite(Date.parse(r.date+"T00:00:00Z"));
const ordered=(a,b)=>String(a.date??"").localeCompare(String(b.date??""))||a.id-b.id;
function eligibility(r){
 const method=String(r.scoringMethod??"").trim(),d=r.scoringDetails;
 if(method&&method!=="分析採点マスター")return "excluded";
 if(!d)return "excluded";
 const vals=metrics.map(m=>num(d[m.key]));
 if(vals.some((v,i)=>v===null||v<0||v>metrics[i].max))return "excluded";
 if(vals.reduce((s,v)=>s+milli(v),0)!==milli(r.score))return "excluded";
 return method?"confirmed":"reference";
}
function average(rs,key){return mean(rs.map(r=>num(r.scoringDetails?.[key])).filter(x=>x!==null).map(milli))}
function songModel(input){
 const rs=input.filter(r=>r.isVisible!==false).slice().sort(ordered);
 const valid=rs.filter(r=>eligibility(r)!=="excluded"), ds=valid.filter(dated), n=ds.length;
 const k=Math.min(5,Math.floor(n/2));
 const past=k?ds.slice(0,k):[],recent=k?ds.slice(-k):[];
 const distinct=k>0&&past[0].date!==recent[recent.length-1].date;
 const comparable=n>=4&&distinct;
 const hasHistory=valid.length>=5&&n>=4&&distinct;
 const current=n>=4?recent:valid;
 const reference=valid.filter(r=>eligibility(r)==="reference").length;
 const items=metrics.map(m=>{
  const now=average(current,m.key),before=average(past,m.key),after=average(recent,m.key);
  const delta=before===null||after===null?null:after-before;
  const trend=comparable?trendOf(delta,m.max):null;
  const top=valid.slice().sort((a,b)=>num(b.scoringDetails[m.key])-num(a.scoringDetails[m.key])).slice(0,3);
  const gap=hasHistory&&now!==null?average(top,m.key)-now:null;
  return {...m,now,before,after,delta,trend,gap,compareCount:comparable?1:0,referenceComparison:!comparable&&k>0,
    sameDay:!distinct&&k>0};
 });
 return {rs,valid,current,reference,excluded:rs.length-valid.length,items,k,n,comparable,hasHistory,recordCount:rs.length,practice:practice(items,hasHistory),
  label:n>=4?"直近"+k+"回":valid.length>1?valid.length+"回の平均":""};
}
function trendOf(delta,max){
 if(delta===null)return null;
 const p=delta/(max*10);
 return p>=1-1e-9?"up":p<=-1+1e-9?"down":"flat";
}
// If there is insufficient history, use the median attainment of the five
// categories as a relative benchmark, not a prediction of score improvement.
function practice(items,hasHistory){
 if(hasHistory){
  const candidate=items.filter(m=>m.gap!==null&&m.gap>0&&m.gap/(m.max*10)>=1-1e-9).sort((a,b)=>b.gap-a.gap)[0];
  return candidate?{...candidate,basis:"history"}:null;
 }
 const present=items.filter(m=>m.now!==null);
 if(present.length!==metrics.length)return null;
 const rates=present.map(m=>m.now/(m.max*10)).sort((a,b)=>a-b),median=rates[Math.floor(rates.length/2)];
 const candidate=present.map(m=>({...m,relativeGap:median-m.now/(m.max*10),priority:(median-m.now/(m.max*10))*m.max*10}))
  .filter(m=>m.relativeGap>=1-1e-9).sort((a,b)=>b.priority-a.priority||b.relativeGap-a.relativeGap)[0];
 return candidate?{...candidate,basis:"relative"}:null;
}
const api={songModel};
if(typeof module!=="undefined")module.exports=api;else root.KaraokeGuestAnalysis=api;
})(globalThis);
