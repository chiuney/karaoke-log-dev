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
 return '<div class="analysis-tech-defs">'+techniqueExamples.map(t=>'<div><b>'+t.name+'</b><span>'+t.desc+(t.name==="ビブラート"?diagram("technique"):"")+'</span></div>').join("")+'</div>';
}
// Compact, fixed category schematics for the owner's song list only. The
// larger explanatory diagrams (and the guest's attainment bars) stay intact.
function metricIcon(key){
 const guide=(d)=>'<path class="analysis-icon-guide" d="'+d+'"/>';
 const path=(d)=>'<path class="analysis-icon-line" d="'+d+'"/>';
 const icons={
  pitch:guide("M3 25H10M12 18H21M23 10H30")+path("M3 25H9Q11 25 12 18H20Q22 18 23 10H27Q29 10 30 18H32"),
  stability:guide("M3 17H31")+path("M3 18Q7 13 12 17T22 17T31 17"),
  long_tone:path("M4 17H30")+'<circle class="diagram-endpoint" cx="4" cy="17" r="1.7"/><circle class="diagram-endpoint" cx="30" cy="17" r="1.7"/>',
  dynamics:path("M3 15V19M7 11V23M11 5V29M15 9V25M19 14V20M23 9V25M27 5V29M31 12V22"),
  technique:guide("M3 17H31")+path("M3 17H6Q8 17 9 11Q11 5 14 17T20 17T26 17H31")
 };
 return '<svg class="analysis-metric-icon" viewBox="0 0 34 34" aria-hidden="true" focusable="false">'+icons[key]+'</svg>';
}
const status={up:["↗","上昇"],down:["↘","低下"],flat:["−","横ばい"]};
// Presentation only: use the existing model's scores and comparison windows.
function attainmentBar(m){
 const rate=m.now==null?null:Math.max(0,Math.min(100,m.now/(m.max*10)));
 return '<span class="analysis-attainment" aria-hidden="true">'+(rate===null?"":'<span style="width:'+rate+'%"></span>')+'</span>';
}
function comparisonLabels(model,single){
 if(!single)return ["初期の平均","直近の平均"];
 return model.k===1?["初回","最終回"]:["初期"+model.k+"回の平均","直近"+model.k+"回の平均"];
}
function comparisonSummary(model,single){
 if(single){
  if(!model.k)return "";
  const labels=comparisonLabels(model,true);
  const reference=!model.comparable;
  return (reference?"参考比較":"比較")+"：日付のある分析対象の"+labels[0]+"と"+labels[1]+
   (reference?(model.items.some(m=>m.sameDay)?"（同日の記録）":"（日付のある記録が少ないため）"):"");
 }
 return model.compared?"比較：対象"+model.compared+"曲の初期・直近の平均（曲ごとに比較）":"";
}
function metricComparison(m,model,single,one){
 if(m.delta==null)return one?"":'<p class="analysis-note">'+(single?"比較には日付のある分析対象の記録が2回以上必要です。":"比較できる記録がまだありません。")+'</p>';
 const [before,after]=comparisonLabels(model,single);
 const context=single?(m.sameDay?"同日の参考比較":m.referenceComparison?"日付のある記録が少ないため参考比較":"日付のある分析対象を比較"):"比較対象 "+m.compareCount+"曲";
 return '<div class="analysis-comparison"><small>'+context+'</small><div><span>'+before+' <b>'+points(m.before)+'点</b></span><span aria-hidden="true">→</span><span>'+after+' <b>'+points(m.after)+'点</b></span><strong>'+signed(m.delta)+'点</strong></div></div>';
}
function ownerComparison(m,model,one){
 if(m.delta==null)return one?"":'<p class="analysis-note">比較には日付のある分析対象の記録が2回以上必要です。</p>';
 const [before,after]=comparisonLabels(model,true);
 const reference=m.referenceComparison;
 const context=m.sameDay?"同日の参考比較":reference?"日付のある記録が少ないため参考比較":"日付のある分析対象を比較";
 return '<div class="analysis-owner-comparison'+(reference?' analysis-reference':'')+'">'+(reference?'<b class="analysis-reference-label">参考比較</b>':'')+'<div class="analysis-comparison-values"><span>'+before+' <b>'+points(m.before)+'点</b></span><span aria-hidden="true">→</span><span>'+after+' <b>'+points(m.after)+'点</b></span><strong>'+signed(m.delta)+'点</strong></div><small>'+context+'</small></div>';
}
function disclosure(kind,label,content,open=false){
 return '<details class="analysis-disclosure'+(kind==="quality"?' analysis-quality':'')+'" data-analysis-disclosure="'+kind+'"'+(open?' open':'')+'><summary><span>'+label+'</span><span class="analysis-chevron" aria-hidden="true">⌄</span></summary><div class="analysis-disclosure-body">'+content+'</div></details>';
}
function ownerSongPanel(model,open,disclosures){
 const one=model.recordCount===1,hasData=model.items.some(m=>m.now!==null);
 const notice=model.excluded?disclosure("quality","分析対象外 "+model.excluded+"件",'<p>採点方式の違い、データの不整合・不足により除外</p>',disclosures.quality):"";
 if(!hasData)return '<section class="section analysis-owner"><h2>各項目の分析</h2><div class="analysis-card"><div class="analysis-empty">分析できる採点詳細がありません。</div>'+notice+'</div></section>';
 const label=one?"達成率":"達成率："+(model.n>=4?model.label+"の平均":model.label||"分析対象1回");
 return '<section class="section analysis-section analysis-owner"><div class="analysis-heading"><h2>各項目の分析</h2><small>'+esc(label)+'</small></div><div class="analysis-card">'+model.items.map(m=>{
  const expanded=open===m.key,st=status[m.trend]??["",m.referenceComparison?"参考":"比較なし"];
  const trend=one?'':(st[0]?'<span aria-hidden="true">'+st[0]+'</span> ':'')+st[1];
  const row='<button type="button" class="analysis-metric analysis-owner-metric" data-analysis-metric="'+m.key+'" aria-expanded="'+expanded+'"><span class="analysis-metric-name">'+metricIcon(m.key)+'<b>'+m.name+'</b></span><small class="analysis-status '+(m.trend??"")+'">'+trend+'</small><span class="analysis-metric-result"><strong>'+percent(m.now,m.max)+'</strong><small>'+points(m.now)+' / '+m.max+'点</small></span><span class="analysis-chevron" aria-hidden="true">⌄</span></button>';
  if(!expanded)return row;
  const explanation='<p>'+m.meaning+'</p>'+(m.key==="technique"?techniqueGuide():'<div class="analysis-contrast">'+diagram(m.key,true)+'<div><small class="analysis-good">実線：'+m.good+'</small><small>破線：'+m.bad+'</small></div></div>');
  return row+'<div class="analysis-expanded">'+ownerComparison(m,model,one)+'<div class="analysis-tip"><b>練習のコツ</b><p>'+m.tip+'</p></div>'+disclosure("explanation",m.name+"とは",explanation,disclosures.explanation)+'</div>';
 }).join("")+notice+'</div></section>';
}
function panel(model,scope,open,readOnly=false,disclosures={}){
 if(!readOnly&&scope==="song")return ownerSongPanel(model,open,disclosures);
 if(!model.items.some(m=>m.now!==null))return '<section class="section"><h2>各項目の分析</h2><div class="analysis-card analysis-empty">分析できる採点詳細がありません。'+(!readOnly&&model.excluded?"（対象外 "+model.excluded+"件）":"")+'</div></section>';
 const single=scope==="song",one=model.recordCount===1;
 const currentLabel=model.label||(!readOnly&&single&&model.valid?.length===1?"分析対象1回":"");
 const label=one?"":(currentLabel?"達成率："+currentLabel:"")+(single?"":"・比較"+model.compared+"曲");
 const comparison=!readOnly&&!one?comparisonSummary(model,single):"";
 // Routine reference data is not called out on every screen, but exclusions
 // that affect the analysis remain discoverable.
 const notice=!readOnly&&model.excluded?'<details class="analysis-quality"><summary>分析対象外 '+model.excluded+'件</summary><p>採点方式の違い、データの不整合・不足により除外</p></details>':"";
 return '<section class="section analysis-section"><div class="analysis-heading"><h2>各項目の分析</h2>'+(label?'<small>'+esc(label)+'</small>':"")+'</div>'+(comparison?'<p class="analysis-comparison-summary">'+esc(comparison)+'</p>':"")+'<div class="analysis-card">'+model.items.map(m=>{
  const expanded=!readOnly&&open===m.key,st=status[m.trend]??["",m.referenceComparison?"参考":"比較なし"];
  return (readOnly?'<div class="analysis-metric analysis-readonly">':'<button type="button" class="analysis-metric" data-analysis-metric="'+m.key+'" aria-expanded="'+expanded+'">')+'<span class="analysis-metric-label"><b>'+m.name+'</b><small>'+points(m.now)+' / '+m.max+'点</small></span>'+attainmentBar(m)+'<span class="analysis-metric-result"><strong>'+percent(m.now,m.max)+'</strong>'+(!one?'<small class="analysis-status '+(m.trend??"")+'"><span aria-hidden="true">'+st[0]+'</span> '+st[1]+'</small>':"")+'</span>'+(readOnly?'</div>':'<span class="analysis-chevron" aria-hidden="true">⌄</span></button>')+
   (expanded?'<div class="analysis-expanded">'+(m.key!=="technique"?'<p>'+m.meaning+'</p><div class="analysis-contrast">'+diagram(m.key,true)+'<div><small class="analysis-good">実線：'+m.good+'</small><small>破線：'+m.bad+'</small></div></div>':techniqueGuide())+
   metricComparison(m,model,single,one)+
   (m.key!=="technique"?'<div class="analysis-tip"><b>練習のコツ</b><p>'+m.tip+'</p></div>':"")+'</div>':"");
 }).join("")+notice+'</div></section>';
}
function practicePanel(model,disclosures={}){
 const m=model.practice;
 if(!m)return "";
 const history=m.basis==="history",single=Array.isArray(model.valid);
 // For aggregate views, gap and now may refer to different sets of songs.
 // Do not reconstruct an upper benchmark from their sum.
 const basis=history
  ?(single?'直近'+model.k+'回の平均は'+points(m.now)+'点、項目別上位3回の平均は'+points(m.now+m.gap)+'点。':'上位3回平均との差を算出できる曲の、項目別上位3回平均と直近平均の差を平均。')+'配点の1%以上の差がある項目から、得点差が最も大きい項目を選出。'
  :'達成率は'+percent(m.now,m.max)+'（'+points(m.now)+' / '+m.max+'点）。5項目の達成率の中央値 '+(m.now/(m.max*10)+m.relativeGap).toFixed(1)+'% との差 '+m.relativeGap.toFixed(1)+'ポイント。差が1ポイント以上ある項目のうち、達成率の差×配点が最も大きい項目を選出。';
 if(single)return '<section class="section"><h2>練習ポイント</h2><div class="analysis-card analysis-practice analysis-practice-owner"><div class="analysis-practice-content"><div class="analysis-practice-top"><strong>'+m.name+'</strong><div><b>'+(history?points(m.gap)+'点':percent(m.now,m.max))+'</b><small>'+(history?'項目別の上位3回平均との差':'達成率')+'</small></div></div><p>'+m.tip+'</p></div>'+disclosure("reason","選出理由",'<p class="analysis-practice-basis">'+basis+'</p>',disclosures.reason===m.key)+'</div></section>';
 return '<section class="section"><h2>練習ポイント</h2><div class="analysis-card analysis-practice"><div class="analysis-practice-top"><strong>'+m.name+'</strong><div><b>'+(history?points(m.gap)+'点':percent(m.now,m.max))+'</b><small>'+(history?'項目別の上位3回平均との差':'達成率と配点から選出')+'</small></div></div><p class="analysis-practice-basis">'+basis+'</p><p>'+m.tip+'</p></div></section>';
}
function recordDetail(r){
 const d=r.scoringDetails;
 if(!d)return '<p class="analysis-note">採点詳細がありません。</p>';
 const compatible=eligibility(r)!=="excluded";
 return '<div class="analysis-record-group"><h3>採点内訳</h3><div class="analysis-record-values">'+metrics.map(m=>'<div><span>'+m.name+'</span><span class="analysis-record-score"><b>'+(num(d[m.key])===null?"—":num(d[m.key]).toFixed(3)+(compatible?"":"点"))+'</b>'+(compatible?' <small>/ '+m.max+'点</small>':"")+'</span></div>').join("")+'</div></div>'+
 '<div class="analysis-record-group"><h3>テクニック内訳</h3><div class="analysis-record-grid">'+counts.map(([key,name])=>'<div><small>'+name+'</small><b>'+(num(d[key])===null?"—":num(d[key])+'<small>回</small>')+'</b></div>').join("")+'</div>'+
 '<p class="analysis-vibrato-summary">ビブラート：'+kinds.map(([key])=>esc(d[key]??"—")).join("・")+'</p></div>';
}
// ANA01: independent all-period reference analysis, no legacy aggregation changes.
function ownerCrossAnalysis(input){
 if(!Array.isArray(input))return null;
 const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const validNumber=(v,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=max&&Math.abs(v*1000-Math.round(v*1000))<1e-8;
 const ids=new Set(),groups=new Map();let excluded=0,reference=0;
 for(const r of input){
  if(!r||!uuid(r.id)||ids.has(r.id.toLowerCase()))return null;
  ids.add(r.id.toLowerCase());
  if(r.is_visible!==true)continue;
  const d=r.scoring_details;
  if(!uuid(r.song_id)||r.scoring_method!=="分析採点マスター"||r.scoring_version!==null||r.detail_compatibility!==null||!validNumber(r.score,100)||!d||typeof d!=="object"||Array.isArray(d)||metrics.some(m=>!validNumber(d[m.key],m.max))||metrics.reduce((s,m)=>s+milli(d[m.key]),0)!==milli(r.score)){excluded++;continue}
  const id=r.song_id.toLowerCase();if(!groups.has(id))groups.set(id,[]);groups.get(id).push(r);reference++;
 }
 const songs=[...groups].map(([id,rs])=>{
  const ordered=rs.slice().sort((a,b)=>a.id.localeCompare(b.id));
  const exact=r=>r.date_precision==="datetime"&&typeof r.sung_at==="string"&&Number.isFinite(Date.parse(r.sung_at));
  const latest=ordered.every(exact)?ordered.slice().sort((a,b)=>Date.parse(b.sung_at)-Date.parse(a.sung_at)||a.id.localeCompare(b.id)):null;
  const label=latest&&(latest.length===1||Date.parse(latest[0].sung_at)>Date.parse(latest[1].sung_at))?latest[0]:ordered[0];
  return {id,title:typeof label.title==="string"?label.title:"",artist:typeof label.artist==="string"?label.artist:"",count:rs.length,values:metrics.map(m=>mean(rs.map(r=>milli(r.scoring_details[m.key])))/(m.max*10))};
 });
 return {reference,excluded,songCount:songs.length,items:metrics.map((m,i)=>({key:m.key,name:m.name,rate:songs.length>=5?mean(songs.map(s=>s.values[i])):null,top:songs.length>=5?songs.filter(s=>s.count>=3).sort((a,b)=>b.values[i]-a.values[i]||b.count-a.count||a.artist.localeCompare(b.artist,"ja")||a.title.localeCompare(b.title,"ja")||a.id.localeCompare(b.id)).slice(0,3).map(s=>({title:s.title,artist:s.artist,count:s.count,rate:s.values[i]})):[]}))};
}
const api={ownerCrossAnalysis,metrics,eligibility,songModel,aggregate,daily,trendOf,panel,practicePanel,recordDetail};
root.KaraokeAnalysis=api;
if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
