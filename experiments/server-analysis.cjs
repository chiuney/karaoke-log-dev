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
function aggregate(models){
 const good=models.filter(m=>m.valid.length), compared=good.filter(m=>m.comparable), hasHistory=good.some(m=>m.hasHistory);
 const items=metrics.map((m,i)=>{
  const now=mean(good.map(s=>s.items[i].now).filter(v=>v!==null));
  const before=mean(compared.map(s=>s.items[i].before)),after=mean(compared.map(s=>s.items[i].after));
  const delta=before===null||after===null?null:after-before;
  const gap=mean(good.map(s=>s.items[i].gap).filter(v=>v!==null));
  return {...m,now,before,after,delta,trend:trendOf(delta,m.max),gap,compareCount:compared.length};
 });
 return {items,reference:good.reduce((s,m)=>s+m.reference,0),excluded:models.reduce((s,m)=>s+m.excluded,0),
  validCount:good.reduce((s,m)=>s+m.valid.length,0),songCount:good.length,compared:compared.length,
  recordCount:models.reduce((s,m)=>s+m.rs.length,0),practice:practice(items,hasHistory),label:good.length+"曲の平均"};
}
function daily(rows){
 const groups=new Map();
 for(const r of rows)if(dated(r)){if(!groups.has(r.date))groups.set(r.date,[]);groups.get(r.date).push(r.score)}
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,ss])=>({date,score:mean(ss),count:ss.length}));
}
/* Fixed explanatory schematics, never the user's recorded voice.
   Thin lines and restrained guide marks use the existing design tokens. */
const techniqueExamples=[
 {name:"こぶし",desc:"音の高さを瞬間的に上下させる"},
 {name:"しゃくり",desc:"低い音から目標の音へ上げる"},
 {name:"ビブラート",desc:"伸ばした音を周期的に揺らす",path:"M5 22H17C22 22 22 10 28 10S34 34 40 34S46 10 52 10S58 34 64 34S70 22 76 22H85"}
];
function miniPath(d,cls="diagram-ideal"){return '<path class="'+cls+'" d="'+d+'"/>'}
function diagram(key,contrast=false){
 let body="";
 if(key==="pitch"){
  body=miniPath("M5 30H23M28 19H44M49 10H64M69 23H85","diagram-guide")+
    miniPath("M5 30H20Q24 30 28 19H41Q45 19 49 10H61Q65 10 69 23H85");
  if(contrast)body+=miniPath("M5 36H20Q24 36 28 25H41Q45 25 49 16H61Q65 16 69 29H85","diagram-example");
 }else if(key==="stability"){
  body=miniPath("M5 22H85","diagram-reference")+miniPath("M5 24Q13 19 22 22T39 22T56 22T73 22H85");
  if(contrast)body+=miniPath("M5 22Q10 10 15 22T27 22T39 22T51 22T63 22T75 22T85 22","diagram-example");
 }else if(key==="long_tone"){
  body=miniPath("M5 22H85","diagram-guide")+miniPath("M5 22H85")+
   '<circle class="diagram-endpoint" cx="5" cy="22" r="1.85"/><circle class="diagram-endpoint" cx="85" cy="22" r="1.85"/>';
  if(contrast)body+=miniPath("M5 22H38Q49 22 64 32","diagram-example");
 }else if(key==="dynamics"){
  const heights=[2,4,6,10,15,17,12,6,3,7,12,17,13,7];
  body=heights.map((h,i)=>miniPath("M"+(6+i*6)+" "+(22-h)+"V"+(22+h))).join("");
  if(contrast)body+=miniPath("M5 22H85","diagram-example");
 }else{
  body=miniPath("M5 22H85","diagram-reference")+miniPath(techniqueExamples[2].path);
 }
 return '<svg class="analysis-diagram" viewBox="0 0 90 44" aria-hidden="true">'+body+'</svg>';
}
function techniqueGuide(){
 return '<div class="analysis-tech-defs">'+techniqueExamples.map(t=>'<div><b>'+t.name+'</b><span>'+t.desc+'</span></div>').join("")+'</div>';
}
const status={up:["↗","上昇"],down:["↘","低下"],flat:["−","横ばい"]};
function panel(model,scope,open){
 if(!model.items.some(m=>m.now!==null))return '<section class="section"><h2>各項目の分析</h2><div class="analysis-card analysis-empty">分析できる採点詳細がありません。'+(model.excluded?"（対象外 "+model.excluded+"件）":"")+'</div></section>';
 const single=scope==="song",one=model.recordCount===1;
 const label=one?"":model.label+(single?"":"・比較"+model.compared+"曲");
 // Routine reference data is not called out on every screen, but exclusions
 // that affect the analysis remain discoverable.
 const notice=model.excluded?'<details class="analysis-quality"><summary>分析対象外 '+model.excluded+'件</summary><p>採点方式の違い、データの不整合・不足により除外</p></details>':"";
 return '<section class="section analysis-section"><div class="analysis-heading"><h2>各項目の分析</h2>'+(label?'<small>'+esc(label)+'</small>':"")+'</div><div class="analysis-card">'+model.items.map(m=>{
  const expanded=open===m.key,st=status[m.trend]??["",m.referenceComparison?"参考":"比較なし"];
  return '<button type="button" class="analysis-metric" data-analysis-metric="'+m.key+'" aria-expanded="'+expanded+'"><span class="analysis-metric-label"><b>'+m.name+'</b><small>'+points(m.now)+' / '+m.max+'点</small></span>'+diagram(m.key)+'<span class="analysis-metric-result"><strong>'+percent(m.now,m.max)+'</strong>'+(!one?'<small class="analysis-status '+(m.trend??"")+'"><span aria-hidden="true">'+st[0]+'</span> '+st[1]+'</small>':"")+'</span><span class="analysis-chevron" aria-hidden="true">⌄</span></button>'+
   (expanded?'<div class="analysis-expanded">'+(m.key!=="technique"?'<p>'+m.meaning+'</p><div class="analysis-contrast">'+diagram(m.key,true)+'<div><small class="analysis-good">実線：'+m.good+'</small><small>破線：'+m.bad+'</small></div></div>':techniqueGuide())+
   (m.delta!==null?'<div class="analysis-comparison"><small>'+(single?(m.sameDay?"同日の参考比較":m.referenceComparison?"初回・最終回（参考）":"比較各"+model.k+"回"):"比較対象 "+m.compareCount+"曲")+'</small><div><span>以前 <b>'+points(m.before)+'</b></span><span>→</span><span>最近 <b>'+points(m.after)+'</b></span><strong>'+signed(m.delta)+'点</strong></div></div>':(!one?'<p class="analysis-note">比較できる記録がまだありません。</p>':""))+
   (m.key!=="technique"?'<div class="analysis-tip"><b>練習のコツ</b><p>'+m.tip+'</p></div>':"")+'</div>':"");
 }).join("")+notice+'</div></section>';
}
function practicePanel(model){
 const m=model.practice;
 if(!m)return "";
 const history=m.basis==="history";
 return '<section class="section"><h2>練習ポイント</h2><div class="analysis-card analysis-practice"><div class="analysis-practice-top"><strong>'+m.name+'</strong><div><b>'+(history?points(m.gap)+'点':percent(m.now,m.max))+'</b><small>'+(history?'項目別の上位3回平均との差':'達成率と配点から選出')+'</small></div></div><p>'+m.tip+'</p></div></section>';
}
function recordDetail(r){
 const d=r.scoringDetails;
 if(!d)return '<p class="analysis-note">採点詳細がありません。</p>';
 const compatible=eligibility(r)!=="excluded";
 return '<div class="analysis-record-group"><h3>採点内訳</h3><div class="analysis-record-values">'+metrics.map(m=>'<div><span>'+m.name+'</span><span class="analysis-record-score"><b>'+(num(d[m.key])===null?"—":num(d[m.key]).toFixed(3)+(compatible?"":"点"))+'</b>'+(compatible?' <small>/ '+m.max+'点</small>':"")+'</span></div>').join("")+'</div></div>'+
 '<div class="analysis-record-group"><h3>テクニック内訳</h3><div class="analysis-record-grid">'+counts.map(([key,name])=>'<div><small>'+name+'</small><b>'+(num(d[key])===null?"—":num(d[key])+'<small>回</small>')+'</b></div>').join("")+'</div>'+
 '<p class="analysis-vibrato-summary">ビブラート：'+kinds.map(([key])=>esc(d[key]??"—")).join("・")+'</p></div>';
}
const api={metrics,eligibility,songModel,aggregate,daily,trendOf,panel,practicePanel,recordDetail};
root.KaraokeAnalysis=api;
if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);

function bestDate(r){return r.records.filter(x=>x.score===r.max&&/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||""))).map(x=>x.date).sort().at(-1)||""}
const hasExactDate=r=>/^\d{4}-\d{2}-\d{2}$/.test(String(r.date||"")), compareRecordDate=(a,b)=>String(a.date||"").localeCompare(String(b.date||""))||a.id-b.id, averageScore=rs=>rs.reduce((a,r)=>a+r.score,0)/rs.length;
const compareHomeSongNames=(a,b)=>{const cmp=(x,y)=>Number(!/^[a-z]/i.test(x))-Number(!/^[a-z]/i.test(y))||x.localeCompare(y,"ja");return cmp(a.artist,b.artist)||cmp(a.song||"",b.song||"")};
function groupBy(items,key){const map=new Map();for(const item of items){const k=key(item);if(!map.has(k))map.set(k,[]);map.get(k).push(item)}return map}
function homeData(input){
 const valid=input.filter(r=>Number.isFinite(r.score)&&r.score>=0&&r.score<=100&&!["0","false"].includes(String(r.displayFlag??r.display_flag??r.visible??r.show??r["表示フラグ"]??1)));
 const date=valid.filter(hasExactDate).map(r=>r.date).sort().at(-1)||"",map=groupBy(valid,analysisKey),fresh=[],best=[],growth=[],stable=[];
 const all=[...map.values()].map(rs=>{rs.sort(compareRecordDate);return {song:rs[0].song,artist:rs[0].artist,rs,count:rs.length,max:Math.max(...rs.map(r=>r.score)),avg:averageScore(rs)}});
 all.forEach(s=>{const today=s.rs.filter(r=>hasExactDate(r)&&r.date===date),prior=s.rs.filter(r=>hasExactDate(r)&&r.date<date);
 if(today.length){if(!prior.length){if(s.rs.every(hasExactDate))fresh.push({...s,first:today[0]})}else{const old=Math.max(...prior.map(r=>r.score)),now=Math.max(...today.map(r=>r.score));if(now>old)best.push({...s,old,now,delta:now-old})}}
 const last=s.rs.slice(-5);if(s.count>=10){const recent=averageScore(last),before=averageScore(s.rs.slice(-10,-5));if(recent>before)growth.push({...s,recent,before,delta:recent-before,ten:s.rs.slice(-10)})}
 if(s.count>=5){const min=Math.min(...last.map(r=>r.score)),max5=Math.max(...last.map(r=>r.score));stable.push({...s,min,max5,recent:averageScore(last),range:max5-min})}});
 fresh.sort((a,b)=>compareRecordDate(a.first,b.first)||compareHomeSongNames(a,b));best.sort((a,b)=>b.delta-a.delta||compareHomeSongNames(a,b));growth.sort((a,b)=>b.delta-a.delta||compareHomeSongNames(a,b));stable.sort((a,b)=>b.min-a.min||b.recent-a.recent||compareHomeSongNames(a,b));
 return {all,date,fresh,best,growth,stable,plays:valid.filter(r=>hasExactDate(r)&&r.date===date).length};
}
function rankStats(r){return {...r,avg:averageScore(r.records),count:r.records.length,unique:new Set(r.records.map(x=>x.song)).size,date:bestDate(r)}}
function rankItems(items,sort){return items.slice().sort((a,b)=>b[sort]-a[sort]||String(a.song||a.artist).localeCompare(String(b.song||b.artist),"ja")||a.artist.localeCompare(b.artist,"ja"))}
function adaptRecords(input){
  const dateOf=r=>["datetime","date"].includes(r.date_precision)?String(r.sung_date||""):r.date_precision==="month"?String(r.sung_month||"").slice(0,7):"";
  const timeOf=r=>r.sung_at?Date.parse(r.sung_at):NaN;
  const rows=input.filter(r=>r.score!==null&&r.score!==""&&Number.isFinite(Number(r.score))&&Number(r.score)>=0&&Number(r.score)<=100)
    .slice().sort((a,b)=>dateOf(a).localeCompare(dateOf(b))||
      (Number.isFinite(timeOf(a))&&Number.isFinite(timeOf(b))?timeOf(a)-timeOf(b):0)||
      (a.source_order!=null&&b.source_order!=null?Number(b.source_order)-Number(a.source_order):0)||
      Number(a.registration_no)-Number(b.registration_no));
  return rows.map((r,i)=>({id:i+1,recordId:String(r.id),isVisible:r.is_visible===true,version:Number(r.version),date:dateOf(r),artist:String(r.artist??""),song:String(r.title??""),score:Number(r.score),importDate:r.legacy_import_date||"",sungAt:r.date_precision==="datetime"&&Number.isFinite(timeOf(r))?r.sung_at:null,scoringMethod:r.scoring_method??null,scoringDetails:r.scoring_details??null}));
}

function compute(input){const records=adaptRecords(input).filter(r=>r.isVisible);const songs=[...groupBy(records,analysisKey).values()].map(rs=>rankStats({artist:rs[0].artist,song:rs[0].song,records:rs,max:Math.max(...rs.map(r=>r.score))}));return {home:homeData(records),songs:songs.map(s=>({...s,analysisModel:globalThis.KaraokeAnalysis.songModel(s.records)})),artists:[...groupBy(records,r=>r.artist).values()].map(rs=>rankStats({artist:rs[0].artist,records:rs,max:Math.max(...rs.map(r=>r.score))}))};}
const analysisKey=s=>JSON.stringify([s.artist,s.song]);
module.exports.compute=compute;
