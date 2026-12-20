/* Scoring analysis: pure calculations, no network or persistent personal data. */
(function(root){
"use strict";
const metrics=[
 {key:"pitch",name:"音程",max:40,meaning:"曲に合った音の高さで歌えているか。",tip:"次の音程バーを少し先に見て、音の高さを合わせる。",good:"目標の高さに沿う",bad:"目標の高さからずれる"},
 {key:"stability",name:"安定感",max:30,meaning:"音の高さなどを安定して保てているか。",tip:"音程を合わせた後、その高さを保つことを意識する。",good:"高さが安定",bad:"不要な揺れがある"},
 {key:"long_tone",name:"ロングトーン",max:10,meaning:"長く伸ばす音を安定して歌えているか。",tip:"長い音程バーの終わりまで、無理なく声を伸ばす。",good:"終わりまで伸ばす",bad:"途中で高さが変わる"},
 {key:"dynamics",name:"抑揚",max:15,meaning:"曲に合わせて声の強弱を表現できているか。",tip:"静かな部分と盛り上がる部分で、声の強さを変えてみる。",good:"声の強弱を変える",bad:"強さが一様"},
 {key:"technique",name:"テクニック",max:5,meaning:"しゃくり・こぶし・ビブラートなどの歌い方を評価する項目。",tip:"回数を増やすことだけを目標にせず、自然な歌い方を意識する。",good:"自然な音の変化",bad:"無理に回数を増やさない"}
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
 const current=n>=4?recent:valid;
 const reference=valid.filter(r=>eligibility(r)==="reference").length;
 const items=metrics.map(m=>{
  const now=average(current,m.key),before=average(past,m.key),after=average(recent,m.key);
  const delta=before===null||after===null?null:after-before;
  const trend=comparable?trendOf(delta,m.max):null;
  const top=valid.slice().sort((a,b)=>num(b.scoringDetails[m.key])-num(a.scoringDetails[m.key])).slice(0,3);
  const gap=valid.length>=5&&n>=4&&distinct&&now!==null?average(top,m.key)-now:null;
  return {...m,now,before,after,delta,trend,gap,compareCount:comparable?1:0,referenceComparison:!comparable&&k>0,
    sameDay:!distinct&&k>0};
 });
 return {rs,valid,current,reference,excluded:rs.length-valid.length,items,k,n,comparable,practice:practice(items),
  label:n>=4?"直近"+k+"回":valid.length?valid.length+"回の平均":"",top:valid.slice().sort((a,b)=>b.score-a.score||ordered(b,a)).slice(0,3)};
}
function trendOf(delta,max){
 if(delta===null)return null;
 const p=delta/(max*10);
 return p>=1-1e-9?"up":p<=-1+1e-9?"down":"flat";
}
function practice(items){
 return items.filter(m=>m.gap!==null&&m.gap>0&&m.gap/(m.max*10)>=1-1e-9).sort((a,b)=>b.gap-a.gap)[0]??null;
}
function aggregate(models){
 const good=models.filter(m=>m.valid.length), compared=good.filter(m=>m.comparable);
 const items=metrics.map((m,i)=>{
  const now=mean(good.map(s=>s.items[i].now).filter(v=>v!==null));
  const before=mean(compared.map(s=>s.items[i].before)),after=mean(compared.map(s=>s.items[i].after));
  const delta=before===null||after===null?null:after-before;
  const gap=mean(good.map(s=>s.items[i].gap).filter(v=>v!==null));
  return {...m,now,before,after,delta,trend:trendOf(delta,m.max),gap,compareCount:compared.length};
 });
 return {items,reference:good.reduce((s,m)=>s+m.reference,0),excluded:models.reduce((s,m)=>s+m.excluded,0),
  validCount:good.reduce((s,m)=>s+m.valid.length,0),songCount:good.length,compared:compared.length,
  practice:practice(items),label:good.length+"曲の平均"};
}
function daily(rows){
 const groups=new Map();
 for(const r of rows)if(dated(r)){if(!groups.has(r.date))groups.set(r.date,[]);groups.get(r.date).push(r.score)}
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,ss])=>({date,score:mean(ss),count:ss.length}));
}
/* Fixed, explanatory schematics; never derived from recorded voice or attainment. */
function diagram(key,contrast=false){
 const goal={pitch:"M4 30H24V18H45V8H66V22H86",stability:"M4 22H86",long_tone:"M4 22H86",dynamics:"M4 27Q17 27 24 20T42 10T60 19T86 27",technique:"M4 22H18Q24 7 30 22T42 22T54 22T66 22T78 22L86 22"}[key];
 const caution={pitch:"M4 36H24V24H45V14H66V27H86",stability:"M4 22Q10 9 17 22T31 22T45 22T59 22T73 22T86 22",long_tone:"M4 22H43Q56 22 66 33",dynamics:"M4 22H86",technique:"M4 24Q10 4 18 28T33 14T48 29Q57 8 63 23T86 28"}[key];
 return '<svg class="analysis-diagram" viewBox="0 0 90 44" aria-hidden="true"><path class="diagram-guide" d="'+goal+'"/><path class="diagram-ideal" d="'+goal+'"/>'+(contrast&&key!=="technique"?'<path class="diagram-example" d="'+caution+'"/>':"")+'</svg>';
}
const status={up:["↗","上昇"],down:["↘","低下"],flat:["−","横ばい"]};
function panel(model,scope,open){
 if(!model.items.some(m=>m.now!==null))return '<section class="section"><h2>各項目の分析</h2><div class="analysis-card analysis-empty">分析できる採点詳細がありません。'+(model.excluded?"（対象外 "+model.excluded+"件）":"")+'</div></section>';
 const single=scope==="song",notice=[model.reference?"採点方式未記録 "+model.reference+"件を参考集計":null,model.excluded?"分析対象外 "+model.excluded+"件":null].filter(Boolean);
 return '<section class="section analysis-section"><div class="analysis-heading"><h2>各項目の分析</h2><small>'+esc(model.label+(single?"":"・比較"+model.compared+"曲"))+'</small></div><div class="analysis-card">'+model.items.map(m=>{
  const expanded=open===m.key,st=status[m.trend]??["",m.referenceComparison?"参考":"比較なし"];
  return '<button type="button" class="analysis-metric" data-analysis-metric="'+m.key+'" aria-expanded="'+expanded+'"><span class="analysis-metric-label"><b>'+m.name+'</b><small>'+points(m.now)+' / '+m.max+'点</small></span>'+diagram(m.key)+'<span class="analysis-metric-result"><strong>'+percent(m.now,m.max)+'</strong><small class="analysis-status '+(m.trend??"")+'"><span aria-hidden="true">'+st[0]+'</span> '+st[1]+'</small></span><span class="analysis-chevron" aria-hidden="true">⌄</span></button>'+
   (expanded?'<div class="analysis-expanded"><p>'+m.meaning+'</p>'+(m.key!=="technique"?'<div class="analysis-contrast">'+diagram(m.key,true)+'<div><small class="analysis-good">実線：'+m.good+'</small><small>破線：'+m.bad+'</small></div></div>':"")+
   (m.delta!==null?'<div class="analysis-comparison"><small>'+(single?(m.sameDay?"同日の参考比較":m.referenceComparison?"初回・最終回（参考）":"比較各"+model.k+"回"):"比較対象 "+m.compareCount+"曲")+'</small><div><span>以前 <b>'+points(m.before)+'</b></span><span>→</span><span>最近 <b>'+points(m.after)+'</b></span><strong>'+signed(m.delta)+'点</strong></div></div>':'<p class="analysis-note">比較できる記録がまだありません。</p>')+
   '<div class="analysis-tip"><b>練習のコツ</b><p>'+m.tip+'</p></div></div>':"");
 }).join("")+'<p class="analysis-note analysis-diagram-note">図は歌い方のイメージ</p>'+(notice.length?'<p class="analysis-note analysis-diagram-note">'+esc(notice.join("・"))+'</p>':"")+'</div></section>';
}
function practicePanel(model){
 const m=model.practice;
 return '<section class="section"><h2>練習ポイント</h2><div class="analysis-card analysis-practice">'+(m?'<div class="analysis-practice-top"><strong>'+m.name+'</strong><div><b>'+points(m.gap)+'点</b><small>項目別の上位3回平均との差</small></div></div><p>'+m.tip+'</p>':'<p class="analysis-note">優先課題を判断できるほどの記録や得点差がありません。</p>')+'</div></section>';
}
function tendency(rows,key){
 const map=new Map();for(const r of rows){const v=r.scoringDetails?.[key];if(v!=null&&v!=="")map.set(String(v),(map.get(String(v))??0)+1)}
 return [...map].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"ja")).map(([v,n])=>esc(v)+" "+n+"回").join("・")||"—";
}
function techniquePanel(model,open){
 const val=(rows,key)=>{const m=mean(rows.map(r=>num(r.scoringDetails?.[key])).filter(x=>x!==null));return m==null?"—":m.toFixed(1)+"回"};
 const has=model.valid.length>0;
 return '<section class="section"><div class="analysis-card"><button type="button" class="analysis-tech-trigger" data-analysis-tech aria-expanded="'+open+'"><b>テクニック詳細</b><span class="analysis-chevron">⌄</span></button>'+
 (open?'<div class="analysis-tech-body">'+(has?'<div class="analysis-tech-table"><div><span>項目</span><span>'+esc(model.label)+'</span><span>高得点'+model.top.length+'回平均</span></div>'+
 counts.map(([key,name])=>'<div><b>'+name+'</b><span>'+val(model.current,key)+'</span><span>'+val(model.top,key)+'</span></div>').join("")+'</div><div class="analysis-tendency">'+kinds.slice(0,2).map(([key,name])=>'<div><span>ビブラートの'+name+'</span><b>'+tendency(model.current,key)+'</b></div>').join("")+'</div><p class="analysis-note">回数の多さだけで上手さは判断できません。</p>':'<p class="analysis-note">採点詳細がありません。</p>')+
 '<div class="analysis-tech-defs">'+[["こぶし","音の高さを瞬間的に変化させる","M4 28H30Q38 28 45 10Q52 4 59 16Q66 28 76 28H86"],["しゃくり","低い音から目標の高さに滑らかに上げる","M4 33H23Q40 33 54 13Q60 9 73 9H86"],["ビブラート","音の高さを周期的に揺らす","M4 22H18Q24 7 30 22T42 22T54 22T66 22T78 22L86 22"]].map(([name,desc,path])=>'<div><span><b>'+name+'</b><small>'+desc+'</small></span><svg class="analysis-diagram" viewBox="0 0 90 44" aria-hidden="true"><path class="diagram-ideal" d="'+path+'"/></svg></div>').join("")+'</div></div>':"")+'</div></section>';
}
function recordDetail(r){
 const d=r.scoringDetails;
 if(!d)return '<p class="analysis-note">採点詳細がありません。</p>';
 return '<div class="analysis-record-values">'+metrics.map(m=>'<div><span>'+m.name+'</span><b>'+(num(d[m.key])===null?"—":num(d[m.key]).toFixed(3)+"点")+'</b></div>').join("")+
 counts.map(([key,name])=>'<div><span>'+name+'</span><b>'+(num(d[key])===null?"—":num(d[key])+"回")+'</b></div>').join("")+
 kinds.map(([key,name])=>'<div><span>ビブラートの'+name+'</span><b>'+esc(d[key]??"—")+'</b></div>').join("")+'</div>';
}
const api={metrics,eligibility,songModel,aggregate,daily,trendOf,panel,practicePanel,techniquePanel,recordDetail};
root.KaraokeAnalysis=api;
if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
