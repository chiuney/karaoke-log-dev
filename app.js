const {adaptRecords,computeRecords,homeData,rankStats,rankItems,groupBy,bestDate,hasExactDate,compareRecordDate,averageScore,compareHomeSongNames,analysisKey}=globalThis.KaraokeDashboardCore;
let guestName=null,previewOwner=null;
let allRecords=[],records=[],hiddenRecords=[],songs=[],artists=[],dashboardCache=null;const fmt=n=>Number(n).toFixed(3),state={page:"home",selected:null},app=document.querySelector("#app");
const icons={brand:"<path d='M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4'/>",home:"<path d='m3 10 9-7 9 7v10H3z'/><path d='M9 20v-7h6v7'/>",ranking:"<path d='M4 20V12h4v8M10 20V7h4v13M16 20V3h4v17'/>",detail:"<path d='M3 19h18M4 15l5-6 4 4 7-9'/><path d='M16 4h4v4'/>",history:"<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/>"};
function icon(name){return "<svg class='ui-icon' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>"+icons[name]+"</svg>"}
function displayDate(v){return String(v??"").replace(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/,(_,y,m,d)=>y+"/"+m+(d?"/"+d:""))}
function header(t){return "<header class='top unified-header'><div class='brand-mark'>"+icon("brand")+"</div><div class='header-text'><div class='eyebrow'>KARAOKE LOG</div><h1>"+(guestName===null?"カラオケログ":rankEscape(guestName)+"のカラオケログ")+"</h1></div><div class='header-actions'>"+(previewOwner?"":"<button type='button' class='header-icon' data-targets aria-label='カラオケログを切り替え'><svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 8h16l-4-4M20 16H4l4 4'/></svg><span aria-hidden='true' style='font-size:10px;line-height:1'>切替</span></button>")+(guestName!==null?"":"<button type='button' class='header-icon' aria-label='設定' data-account><svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M10 2h4l.7 3 2 .9 2.7-1.6 2 3.5-2.2 2.1v2.2l2.2 2.1-2 3.5-2.7-1.6-2 .9-.7 3h-4l-.7-3-2-.9-2.7 1.6-2-3.5 2.2-2.1V9.9L2.6 7.8l2-3.5 2.7 1.6 2-.9z'/><circle cx='12' cy='11' r='3'/></svg><span aria-hidden='true' style='font-size:10px;line-height:1'>設定</span></button>")+"</div></header>"}
const featurePages={home:'home',ranking:'repertoire',detail:'analysis',history:'history'};
function pageAllowed(page){return guestName!==null||!window.KaraokeCanUseFeature||window.KaraokeCanUseFeature(featurePages[page]);}
function nav(){return "<nav class='tabs "+(guestName===null?"tabs-four":"tabs-three")+"'>"+[["home","ホーム"],["ranking","レパートリー"],["detail","分析"],["history","履歴"]].filter(x=>(guestName===null||x[0]!=="history")&&pageAllowed(x[0])).map(x=>"<button class='tab "+(state.page===x[0]?"active":"")+"' data-page='"+x[0]+"'>"+icon(x[0])+"<span>"+x[1]+"</span></button>").join("")+"</nav>"}
function card(l,v){return "<div class='score-card'><span>"+l+"</span><strong>"+fmt(v)+"</strong></div>"}

function rankScore(r,showBestDate){let date=showBestDate?bestDate(r):"";return date?"<span class='score home-best-score'>"+fmt(r.max)+"<small>"+displayDate(date)+"</small></span>":"<span class='score'>"+fmt(r.max)+"</span>"}
function table(rs,k,showBestDate=false){return "<div class='table'>"+rs.map((r,i)=>"<div class='row'><span class='rank'>"+(i+1)+"</span><div class='primary'><b>"+rankEscape(k==="song"?r.song:r.artist)+"</b><small>"+(k==="song"?rankEscape(r.artist)+" · "+r.records.length+"回":r.records.length+"曲")+"</small></div>"+rankScore(r,showBestDate)+"</div>").join("")+"</div>"}

const rankEscape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const homeState={open:{},mode:"plays",artist:null};
const pageScroll={home:0,ranking:0,detail:0,history:0};
const escapeHomeText=rankEscape;



function homeSectionHeading(t,d=""){return "<div class='hr'><h3>"+t+"</h3><span class='date'>"+escapeHomeText(displayDate(d))+"</span></div>"}
function analysisLink(s){return " data-open-analysis='"+rankEscape(analysisKey(s))+"'"}
function homeSongLabel(s,c=false){return "<button type='button' class='home-song-link'"+analysisLink(s)+" aria-label='"+escapeHomeText(s.song+"、"+s.artist+"の分析を開く")+"'><b>"+escapeHomeText(s.song)+" <span class='song-link-chevron' aria-hidden='true'>›</span></b><span class='hm'>"+escapeHomeText(s.artist)+(c?" · "+s.count+"回":"")+"</span></button>"}
function homeMetricGrid(items){return "<div class='hg'>"+items.map(([l,v,u])=>"<div><small>"+l+"</small><br><strong class='hn'>"+v+(u?"<span class='unit'>"+u+"</span>":"")+"</strong></div>").join("")+"</div>"}
function homeExpandableList(k,a,fn,u="曲",emptyMessage="0"+u){return a.length?a.slice(0,homeState.open[k]?a.length:3).map((r,i)=>"<div class='hi'>"+fn(r,i)+"</div>").join("")+(a.length>3&&!(guestName!==null&&k==="artists"&&homeState.open[k])?"<button class='hf' data-hf='"+k+"' aria-expanded='"+!!homeState.open[k]+"'>"+(homeState.open[k]?"閉じる ⌃":"残り"+(a.length-3)+u+"を表示 ⌄")+"</button>":""):"<div class='zero'>"+escapeHomeText(emptyMessage)+"</div>"}
function homeGrowthChart(s,i){const vs=s.ten.map(r=>r.score),lo=Math.max(0,Math.floor(Math.min(...vs))-1),hi=Math.min(100,Math.ceil(Math.max(...vs))+1),x=j=>28+j*30,y=v=>94-(v-lo)/Math.max(1,hi-lo)*78;
return "<div class='hr'>"+homeSongLabel(s,true)+"<span class='delta'>+"+fmt(s.delta)+"</span></div>"+homeMetricGrid([["通算平均",fmt(s.avg)],["前の5回",fmt(s.before)],["直近5回",fmt(s.recent)]])+"<svg viewBox='0 0 320 116'><rect x='163' y='5' width='151' height='90' rx='4' fill='#e7efe9'/>"+[lo,(lo+hi)/2,hi].map(v=>"<line x1='25' x2='314' y1='"+y(v)+"' y2='"+y(v)+"' stroke='#dce4df' stroke-dasharray='3 4'/><text x='21' y='"+(y(v)+3)+"' font-size='9' text-anchor='end' fill='#687971'>"+v+"</text>").join("")+"<polyline fill='none' stroke='#507c6b' stroke-width='2' points='"+vs.map((v,j)=>x(j)+","+y(v)).join(" ")+"'/>"+vs.map((v,j)=>"<g role='button' tabindex='0' data-htip='g"+i+"' data-hv='"+fmt(v)+"点'><circle cx='"+x(j)+"' cy='"+y(v)+"' r='13' fill='transparent'/><circle cx='"+x(j)+"' cy='"+y(v)+"' r='3' fill='#507c6b'/></g>").join("")+"<text x='88' y='111' font-size='10' text-anchor='middle' fill='#687971'>前の5回</text><text x='238' y='111' font-size='10' text-anchor='middle' fill='#507c6b'>直近5回</text></svg><div class='tip' data-hout='g"+i+"'></div>"}
function homeScoreRangeChart(s,lo,hi){const x=v=>12+(v-lo)/Math.max(1,hi-lo)*296,step=Math.max(1,Math.ceil((hi-lo)/10)),ticks=[];for(let v=lo;v<=hi;v+=step)ticks.push(v);if(ticks.at(-1)!==hi)ticks.push(hi);
return "<div class='hr'>"+homeSongLabel(s,true)+"<div style='text-align:right'><span class='hm'>直近5回平均</span><strong class='hn big'>"+fmt(s.recent)+"</strong></div></div><svg viewBox='0 0 320 52'><line x1='12' x2='308' y1='17' y2='17' stroke='#e3e8e3' stroke-width='5' stroke-linecap='round'/><line x1='"+x(s.min)+"' x2='"+x(s.max5)+"' y1='17' y2='17' stroke='#91b4a3' stroke-width='7' stroke-linecap='round'/><circle cx='"+x(s.recent)+"' cy='17' r='5' fill='#244b43' stroke='white'/>"+ticks.map(v=>"<text x='"+x(v)+"' y='43' font-size='9' text-anchor='middle' fill='#687971'>"+v+"</text>").join("")+"</svg>"+homeMetricGrid([["最低点",fmt(s.min)],["最高得点",fmt(s.max5)],["得点差",fmt(s.range)]])}
function buildScoreBins(all){const bins=new Map();all.forEach(s=>{for(const [k,v] of [["m",s.max],["a",s.avg]]){const n=Math.floor(v);if(!bins.has(n))bins.set(n,{m:0,a:0});bins.get(n)[k]++}});return bins}
function homeDistributionChart(all){if(!all.length)return "<div class='zero'>表示できる曲がありません</div>";const bins=dashboardCache.bins,lo=Math.min(...bins.keys()),hi=Math.max(...bins.keys()),n=hi-lo+1,w=286/n,top=Math.max(1,...[...bins.values()].flatMap(b=>[b.m,b.a])),y=v=>158-v/top*125;
return "<div class='legend'><span><b style='color:#507c6b'>■</b> 最高得点</span><span><b style='color:#91a89c'>■</b> 通算平均点</span></div><svg viewBox='0 0 320 190'><text x='2' y='12' font-size='9' fill='#687971'>曲数</text>"+[...new Set([0,Math.ceil(top/2),top])].map(v=>"<line x1='25' x2='315' y1='"+y(v)+"' y2='"+y(v)+"' stroke='#dce4df'/><text x='21' y='"+(y(v)+3)+"' font-size='9' text-anchor='end' fill='#687971'>"+v+"</text>").join("")+Array.from({length:n},(_,i)=>{const b=bins.get(lo+i)||{m:0,a:0},x=27+i*w;return "<g role='button' tabindex='0' data-htip='dist' data-hv='"+(lo+i)+"点帯：最高得点 "+b.m+"曲／通算平均点 "+b.a+"曲'><rect x='"+x+"' y='22' width='"+w+"' height='140' fill='transparent'/><rect x='"+(x+w*.08)+"' y='"+y(b.m)+"' width='"+w*.4+"' height='"+(158-y(b.m))+"' fill='#507c6b'/><rect x='"+(x+w*.52)+"' y='"+y(b.a)+"' width='"+w*.4+"' height='"+(158-y(b.a))+"' fill='#b9ccc0'/>"+["m","a"].map((k,j)=>b[k]?"<text x='"+(x+w*(j?.72:.28))+"' y='"+(y(b[k])-3)+"' font-size='"+Math.min(8,w*.38)+"' text-anchor='middle' fill='#687971'>"+b[k]+"</text>":"").join("")+"<text x='"+(x+w/2)+"' y='173' font-size='"+Math.min(9,w*.65)+"' text-anchor='middle' fill='#687971'>"+(lo+i)+"</text></g>"}).join("")+"<text x='315' y='188' font-size='9' text-anchor='end' fill='#687971'>得点帯</text></svg><div class='tip' data-hout='dist'></div>"}
function artistHue(name){let h=0;for(const c of name)h=(Math.imul(h,31)+c.codePointAt(0))>>>0;return h%360}
function groupHomeArtists(all,plays){const map=groupBy(all,s=>s.artist);return [...map].map(([artist,ss])=>({artist,ss:ss.sort((a,b)=>(plays?b.count-a.count:0)||compareHomeSongNames(a,b)),v:ss.reduce((a,s)=>a+(plays?s.count:1),0)})).sort((a,b)=>b.v-a.v||compareHomeSongNames(a,b))}
function homeDonutChart(all){if(!all.length)return "<div class='zero'>表示できる曲がありません</div>";const plays=homeState.mode==="plays",groups=dashboardCache.donut[homeState.mode],total=dashboardCache.donutTotal[homeState.mode],isSmall=g=>Number((g.v/total*100).toFixed(1))<=2,small=groups.filter(isSmall),other={artist:"その他",key:"__home_other__",v:small.reduce((a,g)=>a+g.v,0),ss:[]},chart=groups.filter(g=>!isSmall(g)).concat(small.length?[other]:[]),selected=homeState.artist===other.key?(small.length?other:null):chart.find(g=>g.artist===homeState.artist),unit=plays?"回":"曲";let pos=0,outer=0;
if(selected&&chart.indexOf(selected)>=3)homeState.open.artists=true;
const arc=(r,width,start,v,color,g)=>{const c=2*Math.PI*r,len=v/total*c,d=Math.max(0,len-Math.min(1,len*.12));return "<circle role='button' tabindex='0' aria-label='"+escapeHomeText(g.artist)+"' data-ha='"+escapeHomeText(g.key||g.artist)+"' cx='160' cy='145' r='"+r+"' fill='none' stroke='"+color+"' stroke-width='"+width+"' stroke-dasharray='"+d+" "+(c-d)+"' stroke-dashoffset='"+(-start/total*c)+"' transform='rotate(-90 160 145)' opacity='"+(!selected||selected===g||(g===other&&small.includes(selected))?1:.18)+"'/>"};
const rings=chart.map(g=>{if(g===other){const a=arc(78,34,pos,g.v,"#929b97",g)+arc(118,36,outer,g.v,"#c0c7c3",g);pos+=g.v;outer+=g.v;return a;}const hue=artistHue(g.artist),inner=arc(78,34,pos,g.v,"hsl("+hue+" 30% 43%)",g);pos+=g.v;return inner+g.ss.map(s=>{const v=plays?s.count:1,c=arc(118,36,outer,v,"hsl("+hue+" 32% "+(48+artistHue(s.song)%29)+"%)",g);outer+=v;return c}).join("")}).join("");
return "<div class='hr'><button class='mode "+(plays?"on":"")+"' data-hmode='plays'>歌った回数</button><button class='mode "+(!plays?"on":"")+"' data-hmode='songs'>曲数</button></div><svg viewBox='0 0 320 290'>"+rings+"<text x='160' y='123' text-anchor='middle' font-size='"+(selected?Math.min(11,Math.max(5,105/(selected.artist.length*.65))):11)+"' fill='#687971'>"+(selected?escapeHomeText(selected.artist):plays?"歌った回数":"レパートリー")+"</text><text x='160' y='160' text-anchor='middle' font-size='32' font-weight='600' fill='#244b43'>"+(selected?selected.v:total)+"</text><text x='160' y='180' text-anchor='middle' font-size='11' fill='#687971'>"+unit+(selected?" · "+(selected.v/total*100).toFixed(1)+"%":"")+"</text></svg><div class='legend'>内側：アーティスト　外側：曲</div>"+"<h3 style='margin-top:16px'>アーティスト別内訳</h3>"+homeExpandableList("artists",chart,g=>g===other?"<button class='artist hr' data-ha='"+other.key+"'><div><b style='color:#929b97'>●</b> その他<span class='hm'>"+small.length+"組 · "+other.v+unit+"</span></div><strong>"+(other.v/total*100).toFixed(1)+"% "+(selected===other?"⌃":"⌄")+"</strong></button>"+(selected===other?"<div class='subgroup'>"+small.map(g=>"<div class='sub'><span>"+escapeHomeText(g.artist)+"</span><span>"+g.v+unit+"</span><span>"+(g.v/total*100).toFixed(1)+"%</span></div>").join("")+"</div>":"")+"":"<button class='artist hr' data-ha='"+escapeHomeText(g.artist)+"'><div><b style='color:hsl("+artistHue(g.artist)+" 30% 43%)'>●</b> "+escapeHomeText(g.artist)+"<span class='hm'>"+g.v+unit+"</span></div><strong>"+(g.v/total*100).toFixed(1)+"% "+(selected===g?"⌃":"⌄")+"</strong></button>"+(selected===g?"<div class='subgroup'>"+g.ss.map(s=>"<div class='sub'><span>"+escapeHomeText(s.song)+"</span><span>"+(plays?s.count+"回":"")+"</span><span>"+((plays?s.count:1)/total*100).toFixed(1)+"%</span></div>").join("")+"</div>":""),"アーティスト")+(selected?"<button class='hf' data-hclear>選択解除</button>":"")}
function guestHomeSummary(){
  const items=dashboardCache.repertoire.max,top=items[0];
  const metrics=homeMetricGrid([["曲数",items.length,"曲"],["アーティスト数",new Set(items.map(s=>s.artist)).size,"組"],["歌った回数",items.reduce((n,s)=>n+s.count,0),"回"]]);
  const canOpen=top&&dashboardCache.detailOptions.some(s=>analysisKey(s)===analysisKey(top));
  const row=top?(canOpen?"<button type='button' class='guest-best-row'"+analysisLink(top)+"><span><b>"+rankEscape(top.song)+"</b><small class='hm'>"+rankEscape(top.artist)+"</small></span><strong class='hn big'>"+fmt(top.max)+"</strong><span class='ranking-chevron' aria-hidden='true'>›</span></button>":"<div class='guest-best-row'><span><b>"+rankEscape(top.song)+"</b><small class='hm'>"+rankEscape(top.artist)+"</small></span><strong class='hn big'>"+fmt(top.max)+"</strong></div>"):"<strong class='hn'>—</strong>";
  return "<div class='hc guest-summary'>"+metrics+"<hr><span class='hm'>最高得点</span>"+row+"</div>";
}
function guestHomeSelection(d){
  const groups=dashboardCache.donut.plays,total=dashboardCache.donutTotal.plays,open=!!homeState.guestDetail;
  const rows=groups.slice(0,3).map(g=>"<div class='guest-artist-row'><span>"+rankEscape(g.artist)+"</span><span>"+g.v+"回</span><span>"+(g.v/total*100).toFixed(1)+"%</span></div>").join("");
  return "<section><h2>選曲の傾向</h2><div class='hc guest-selection'>"+(total?"<button type='button' class='guest-selection-toggle' data-guest-detail aria-expanded='"+open+"' aria-controls='guest-selection-content'><b>"+(open?"アーティスト・曲の割合":"よく歌うアーティスト")+"</b><span>"+(open?"詳細を閉じる ⌃":"内訳を見る ⌄")+"</span></button><div id='guest-selection-content'>"+(open?homeDonutChart(d.all)+"<button type='button' class='hf guest-close' data-guest-detail>詳細を閉じる ⌃</button>":rows)+"</div>":homeSectionHeading("よく歌うアーティスト")+"<div class='zero'>表示できる曲がありません</div>")+"</div></section>";
}
function guestHome(){const d=dashboardCache.home,lo=dashboardCache.stableLo,hi=dashboardCache.stableHi;
return header("カラオケログ")+"<div class='home-new'>"+guestHomeSummary()+guestHomeSelection(d)+"<section><h2>実力</h2>"+(d.stable.length?"<div class='hc stable'>"+homeSectionHeading("安定して歌える曲")+"<p class='home-condition'>5回以上・直近5回の最低点が高い順</p>"+homeExpandableList("stable",d.stable,s=>homeScoreRangeChart(s,lo,hi),"曲","5回以上歌った曲がありません")+"</div>":"")+"<div class='hc'>"+homeSectionHeading("レパートリーの得点分布")+homeDistributionChart(d.all)+"</div></section></div>"}
function showRecentActivity(d,now=Date.now()){
  if(!d||!(d.plays>0)||historyDate(d.date)==="unknown")return false;
  const today=new Date(now+9*60*60*1000).toISOString().slice(0,10);
  const days=(Date.parse(today+"T00:00:00Z")-Date.parse(d.date+"T00:00:00Z"))/86400000;
  return days>=0&&days<=30;
}
function home(){if(guestName!==null)return guestHome();const d=dashboardCache.home,lo=dashboardCache.stableLo,hi=dashboardCache.stableHi;
return header("カラオケログ")+"<div class='home-new'>"+(!showRecentActivity(d)?"":"<section><h2>最近の活動</h2><div class='hc activity'>"+historyHomeLink(d.date)+homeMetricGrid([["歌った回数",d.plays,"回"],["自己ベスト更新",d.best.length,"曲"],["新しく歌った曲",d.fresh.length,"曲"]])+(d.fresh.length?"<hr style='border:0;border-top:1px solid #e1e7df;margin:16px 0'>"+homeSectionHeading("新しく歌った曲")+homeExpandableList("fresh",d.fresh,s=>"<div class='hr'>"+homeSongLabel(s)+"<strong class='hn big'>"+fmt(s.first.score)+"</strong></div>"):"")+"</div></section>")+"<section data-home-growth"+(!d.best.length&&!d.growth.length?" hidden":"")+"><h2>成長</h2>"+(d.best.length?"<div class='hc'>"+homeSectionHeading("自己ベスト更新")+homeExpandableList("best",d.best,s=>homeSongLabel(s)+"<div class='hr' style='margin-top:8px'><span style='color:#84918a'>"+fmt(s.old)+" → <strong class='hn big'>"+fmt(s.now)+"</strong></span><span class='delta'>+"+fmt(s.delta)+"</span></div>","曲","自己ベスト更新はありません")+"</div>":"")+(d.growth.length?"<div class='hc'>"+homeSectionHeading("上達した曲")+"<p class='home-condition'>10回以上・直近5回の平均点が前の5回より上昇</p>"+homeExpandableList("growth",d.growth,homeGrowthChart)+"</div>":"")+"</section><section><h2>実力</h2>"+(d.stable.length?"<div class='hc stable'>"+homeSectionHeading("安定して歌える曲")+"<p class='home-condition'>5回以上・直近5回の最低点が高い順</p>"+homeExpandableList("stable",d.stable,s=>homeScoreRangeChart(s,lo,hi),"曲","5回以上歌った曲がありません")+"</div>":"")+"<div class='hc'>"+homeSectionHeading("レパートリーの得点分布")+homeDistributionChart(d.all)+"</div></section><section><h2>選曲の傾向</h2><div class='hc'>"+homeSectionHeading("アーティスト・曲の割合")+homeDonutChart(d.all)+"</div></section></div>"}
function onActivationKey(action){
  return event=>{
    if(event.key==="Enter"||event.key===" "){
      event.preventDefault();
      action();
    }
  };
}
function bindHome(){if(state.page!=="home")return;const redraw=()=>renderAtScroll(window.scrollY);
app.querySelectorAll("[data-guest-detail]").forEach(b=>b.onclick=()=>{const bottom=b.classList.contains("guest-close");homeState.guestDetail=!homeState.guestDetail;if(!homeState.guestDetail){homeState.open.artists=false;homeState.artist=null;}redraw();const head=app.querySelector(".guest-selection-toggle");if(head){head.focus({preventScroll:true});if(bottom){const rect=head.getBoundingClientRect();if(rect.top<0||rect.bottom>window.innerHeight)head.scrollIntoView({block:"nearest"});}}});
app.querySelectorAll("[data-hf]").forEach(b=>b.onclick=()=>{const k=b.dataset.hf;homeState.open[k]=!homeState.open[k];if(k==="artists"&&!homeState.open[k])homeState.artist=null;redraw()});
app.querySelectorAll("[data-hmode]").forEach(b=>b.onclick=()=>{homeState.mode=b.dataset.hmode;if(homeState.artist==="__home_other__")homeState.artist=null;redraw()});
app.querySelectorAll("[data-ha]").forEach(b=>{b.onclick=()=>{const a=b.dataset.ha;homeState.artist=homeState.artist===a?null:a;redraw()};if(b.tagName.toLowerCase()!=="button")b.onkeydown=onActivationKey(()=>b.onclick())});
app.querySelectorAll("[data-hclear]").forEach(b=>b.onclick=()=>{homeState.artist=null;redraw()});
app.querySelectorAll("[data-htip]").forEach(b=>{b.onclick=()=>{const o=app.querySelector("[data-hout='"+b.dataset.htip+"']");if(o)o.textContent=b.dataset.hv};b.onkeydown=onActivationKey(()=>b.onclick())});
}

// Keep the internal ranking page key for existing navigation links.
const rankingState={sort:"max",query:"",info:false,owner:null};
const repertoireSortKey=uid=>"karaoke-repertoire-sort-v1:"+uid;
function loadRepertoireSort(uid){
  if(!uid)return "max";
  try{return localStorage.getItem(repertoireSortKey(uid))==="recent"?"recent":"max"}catch{return "max"}
}
function saveRepertoireSort(){
  if(guestName!==null||!rankingState.owner)return;
  try{localStorage.setItem(repertoireSortKey(rankingState.owner),rankingState.sort)}catch{}
}
function repertoireStats(items){
  return items.map(s=>({...s,recent:averageScore(s.records.slice(-5))}));
}
function repertoireItems(readings){
  const q=rankingState.query.trim();
  return dashboardCache.repertoire[rankingState.sort].filter(s=>!q||analysisSearchMatch(q,[s.song,s.artist],readings));
}
function repertoireCount(items){
  const total=songs.length;
  return rankingState.query.trim()?items.length+" / "+total+"曲":total+"曲";
}
function rankingRow(r){
  const active=k=>rankingState.sort===k?" is-metric":"";
  return "<button type='button' class='ranking-row ranking-song'"+analysisLink(r)+"><span class='ranking-title'><b>"+rankEscape(r.song)+"</b><small class='ranking-meta'>"+rankEscape(r.artist)+" · "+r.count+"回</small></span><strong class='ranking-max"+active("max")+"'>"+fmt(r.max)+"</strong><strong class='ranking-avg"+active("recent")+"'>"+fmt(r.recent)+"</strong><span class='ranking-chevron' aria-hidden='true'>›</span></button>";
}
function repertoireRows(items,readingState="ready"){
  if(items.length)return items.map(rankingRow).join("");
  const message=!songs.length?"集計対象の曲がありません":readingState==="pending"?"読み仮名を検索中…":readingState==="unavailable"?"読み仮名検索を利用できません。曲名・アーティスト名でお試しください。":"該当する曲がありません";
  return "<p class='ranking-empty' role='status'>"+message+"</p>";
}
function rankings(){
  const sort=rankingState.sort,items=repertoireItems(dashboardCache.repertoireReadings);
  const options=[["max","最高得点順"],["recent","直近平均順"]].map(([key,label])=>"<button type='button' data-rank-sort='"+key+"' aria-pressed='"+(sort===key)+"' class='"+(sort===key?"is-selected":"")+"'>"+label+"</button>").join("");
  const pending=dashboardCache.repertoireReadingState??"pending";
  return header("レパートリー")+"<section class='ranking-repertoire'><div class='ranking-sticky'><div class='ranking-controls'><div class='ranking-search'><input id='repertoireSearch' type='search' autocomplete='off' aria-label='曲名・アーティスト名を検索' placeholder='曲名・アーティスト名を検索' value='"+rankEscape(rankingState.query)+"'><button type='button' id='repertoireClear' aria-label='検索をクリア'"+(rankingState.query?"":" hidden")+">×</button></div><div class='ranking-sorts' aria-label='並び替え'>"+options+"</div><div class='ranking-summary'><span id='repertoireCount' aria-live='polite'>"+repertoireCount(items)+"</span><button type='button' class='ranking-info' id='repertoireInfo' aria-expanded='"+rankingState.info+"' aria-controls='repertoireExplanation'>直近平均：最大5回 <span aria-hidden='true'>ⓘ</span></button></div><p class='ranking-explanation' id='repertoireExplanation'"+(rankingState.info?"":" hidden")+">直近の最大5回の得点の平均です。5回未満は歌った全回の平均を表示します。</p></div><div class='ranking-head'><span>曲</span><span class='"+(sort==="max"?"is-metric":"")+"'>最高得点</span><span class='"+(sort==="recent"?"is-metric":"")+"'>直近平均</span><span></span></div></div><div class='ranking-table' id='repertoireRows'>"+repertoireRows(items,pending)+"</div></section>";
}
function bindRanking(){
  if(state.page!=="ranking")return;
  app.querySelectorAll("[data-rank-sort]").forEach(b=>b.onclick=()=>{
    if(!["max","recent"].includes(b.dataset.rankSort)||rankingState.sort===b.dataset.rankSort)return;
    rankingState.sort=b.dataset.rankSort;saveRepertoireSort();pageScroll.ranking=0;renderAtScroll(0);
  });
  const search=app.querySelector("#repertoireSearch"),clear=app.querySelector("#repertoireClear"),rows=app.querySelector("#repertoireRows"),count=app.querySelector("#repertoireCount"),info=app.querySelector("#repertoireInfo"),explanation=app.querySelector("#repertoireExplanation");
  if(!search||!clear||!rows||!count)return;
  const cache=dashboardCache;
  const isCurrent=()=>state.page==="ranking"&&dashboardCache===cache&&app.querySelector("#repertoireSearch")===search;
  const update=()=>{
    if(!isCurrent())return;
    const items=repertoireItems(cache.repertoireReadings);
    rows.innerHTML=repertoireRows(items,cache.repertoireReadingState??"pending");
    count.textContent=repertoireCount(items);
    clear.hidden=!rankingState.query;
    bindAnalysisLinks();
  };
  const change=()=>{
    rankingState.query=search.value;
    pageScroll.ranking=0;window.scrollTo?.(0,0);update();
  };
  search.oninput=e=>{if(!e?.isComposing)change()};
  search.oncompositionend=change;
  clear.onclick=()=>{search.value="";change();search.focus({preventScroll:true})};
  if(info&&explanation)info.onclick=()=>{rankingState.info=!rankingState.info;info.setAttribute("aria-expanded",String(rankingState.info));explanation.hidden=!rankingState.info};
  if(!cache.repertoireReadingJob){
    const options=cache.detailOptions,labels=options.flatMap(s=>[s.song,s.artist]);
    const hasEnglish=labels.some(label=>/[A-Za-z]/.test(label.normalize("NFKC")));
    cache.repertoireReadingState=hasEnglish?"pending":"ready";
    cache.repertoireReadingJob=Promise.resolve().then(()=>hasEnglish?globalThis.KaraokeAnalysisSearch?.prepare(options,labels):new Map()).then(result=>{
      cache.repertoireReadings=result;
      cache.repertoireReadingState=!hasEnglish||result?.size?"ready":"unavailable";
    },()=>{cache.repertoireReadingState="unavailable"});
  }
  cache.repertoireReadingJob.then(()=>{if(isCurrent()&&rankingState.query.trim())update()});
}
function scoreChartAxis(min,max){
  const lower=Math.max(0,min-1),upper=Math.min(100,max+1);
  const center=(min+max)/2;
  const candidates=[];
  for(const step of [2,5,10,20,25]){
    for(let lo=0;lo<=100;lo+=step){
      for(let intervals=3;intervals<=5;intervals++){
        const hi=lo+step*intervals;
        if(hi>100||hi-lo<10||lo>lower||hi<upper)continue;
        candidates.push({lo,hi,step});
      }
    }
  }
  candidates.sort((a,b)=>(a.hi-a.lo)-(b.hi-b.lo)||Math.abs((a.lo+a.hi)/2-center)-Math.abs((b.lo+b.hi)/2-center)||a.lo-b.lo);
  return candidates[0]||{lo:0,hi:100,step:25};
}
function chart(rs,byDate=false,average=averageScore(rs)){
  if(!rs.length)return "";
  let lo=Math.floor(Math.min(average,...rs.map(r=>r.score))-1),hi=Math.ceil(Math.max(average,...rs.map(r=>r.score))+1),w=320,h=150,p=24;
  const scale=byDate?null:scoreChartAxis(Math.min(average,...rs.map(r=>r.score)),Math.max(average,...rs.map(r=>r.score)));
  if(scale){lo=scale.lo;hi=scale.hi}
  const left=byDate?p:34,right=w-p,x=i=>left+i*(right-left)/Math.max(1,rs.length-1),y=s=>h-p-(s-lo)/(hi-lo)*(h-p*2),pts=rs.map((r,i)=>x(i)+","+y(r.score)).join(" ");
  const averageY=y(average),gridMid=Math.abs(averageY-h/2)>4?"<line class='grid' x1='"+p+"' y1='"+(h/2)+"' x2='"+(w-p)+"' y2='"+(h/2)+"'/>":"";
  const axisGrid=scale?Array.from({length:(hi-lo)/scale.step+1},(_,i)=>lo+i*scale.step).map(v=>"<line class='grid' x1='"+left+"' x2='"+right+"' y1='"+y(v)+"' y2='"+y(v)+"'/><text class='axis' x='"+(left-7)+"' y='"+y(v)+"' dominant-baseline='middle' text-anchor='end'>"+v+"</text>").join(""):"<line class='grid' x1='"+p+"' y1='"+p+"' x2='"+(w-p)+"' y2='"+p+"'/>"+gridMid+"<line class='grid' x1='"+p+"' y1='"+(h-p)+"' x2='"+(w-p)+"' y2='"+(h-p)+"'/>";
  const averageLine="<line class='chart-average-line' x1='"+left+"' y1='"+averageY+"' x2='"+(w-p)+"' y2='"+averageY+"'/><text class='chart-average-label' x='"+(w-p+3)+"' y='"+averageY+"' dominant-baseline='middle'>平均</text>";
  return "<div class='chart'><svg viewBox='0 0 "+w+" "+h+"' role='group' aria-label='"+(byDate?"日別平均点":"得点推移")+"、平均 "+fmt(average)+"点'>"+axisGrid+averageLine+"<polyline class='trend' points='"+pts+"'/>"+rs.map((r,i)=>"<g class='chart-point' role='button' tabindex='0' aria-pressed='false' aria-label='"+(byDate?rankEscape(displayDate(r.date))+" 平均点":(i+1)+"回目")+" "+fmt(r.score)+"点' data-chart-score='"+fmt(r.score)+"' data-chart-x='"+x(i)+"' data-chart-y='"+y(r.score)+"'><circle class='point-hit' cx='"+x(i)+"' cy='"+y(r.score)+"' r='16'/><circle class='point' cx='"+x(i)+"' cy='"+y(r.score)+"' r='3'/></g><text class='axis' x='"+x(i)+"' y='"+(h-5)+"' text-anchor='middle'>"+(byDate?((i===0||i===rs.length-1||i%Math.max(1,Math.ceil(rs.length/5))===0)?rankEscape(r.date.slice(5).replace("-","/")):""):(rs.length<=6||Array.from({length:6},(_,k)=>Math.round(k*(rs.length-1)/5)).includes(i)?i+1:""))+"</text>").join("")+"<g class='chart-tooltip' visibility='hidden' pointer-events='none'><rect width='70' height='23' rx='6'/><text x='35' y='15.5' text-anchor='middle'></text></g></svg></div>"
}
function bindChart(){
  const svg=app.querySelector(".chart svg");if(!svg)return;
  const points=[...svg.querySelectorAll(".chart-point")],tip=svg.querySelector(".chart-tooltip");
  const select=point=>{points.forEach(p=>{p.classList.toggle("is-selected",p===point);p.setAttribute("aria-pressed",String(p===point))});const x=Number(point.dataset.chartX),y=Number(point.dataset.chartY);tip.setAttribute("transform","translate("+Math.max(1,Math.min(249,x-35))+" "+Math.max(1,y-27)+")");tip.querySelector("text").textContent=point.dataset.chartScore;tip.setAttribute("visibility","visible")};
  svg.addEventListener("click",e=>{const target=e.target.closest(".chart-point");if(!target)return;const matrix=svg.getScreenCTM();if(!matrix){select(target);return}const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const pos=p.matrixTransform(matrix.inverse());const nearest=points.reduce((a,b)=>Math.hypot(Number(a.dataset.chartX)-pos.x,Number(a.dataset.chartY)-pos.y)<=Math.hypot(Number(b.dataset.chartX)-pos.x,Number(b.dataset.chartY)-pos.y)?a:b);select(nearest)});
  points.forEach(p=>p.addEventListener("keydown",onActivationKey(()=>select(p))));
}
function analysisSearchMatch(query,labels,readings){return globalThis.KaraokeAnalysisSearch?.matches(query,labels,readings)??labels.join(" ").toLocaleLowerCase("ja").includes(query.trim().toLocaleLowerCase("ja"))}
function pickerOptions(op,selected,query="",readings,emptyMessage="該当する曲がありません"){let q=query.trim(),rows=op.filter(x=>!q||analysisSearchMatch(q,[x.song,x.artist],readings)),groups=rows.reduce((a,x)=>{(a[x.artist]??=[]).push(x);return a},Object.create(null));return Object.keys(groups).sort((a,b)=>a.localeCompare(b,"ja")).map(a=>"<section class='artist-group'><h3>"+rankEscape(a)+"</h3>"+groups[a].slice().sort((x,y)=>x.song.localeCompare(y.song,"ja")).map(x=>{let yes=selected&&selected.artist===x.artist&&selected.song===x.song;return "<button class='select-option "+(yes?"selected":"")+"' data-song='"+rankEscape(JSON.stringify([x.artist,x.song]))+"'><span class='select-check'>"+(yes?"✓":"")+"</span><span>"+rankEscape(x.song)+"</span></button>"}).join("")+"</section>").join("")||"<p class='picker-empty' role='status'>"+rankEscape(emptyMessage)+"</p>"}
const analysisScopeFlags={all:false,artist:false,song:true};
const analysisState={scope:"song",artist:null,expanded:null,record:null,explanation:false,quality:false,reason:null};
function resetAnalysisDetails(){analysisState.expanded=null;analysisState.explanation=false;analysisState.quality=false;analysisState.reason=null}
function validateAnalysisDetails(model){
 if(!model.items.some(m=>m.now!==null)||!model.items.some(m=>m.key===analysisState.expanded)){analysisState.expanded=null;analysisState.explanation=false}
 if(!model.excluded)analysisState.quality=false;
 if(analysisState.reason!==model.practice?.key)analysisState.reason=null;
}

function analysisRedraw(){renderAtScroll(window.scrollY)}
function artistPickerOptions(options,selected,query="",readings,emptyMessage="該当するアーティストがありません"){
 const q=query.trim();
 return options.filter(a=>!q||analysisSearchMatch(q,[a],readings)).map(a=>{
  const yes=a===selected;
  return "<button type='button' class='select-option "+(yes?"selected":"")+"' data-analysis-artist='"+rankEscape(a)+"'><span class='select-check'>"+(yes?"✓":"")+"</span><span>"+rankEscape(a)+"</span></button>";
 }).join("")||"<p class='picker-empty' role='status'>"+rankEscape(emptyMessage)+"</p>";
}
function analysisPicker(scope,selected,options){
 const song=scope==="song";
 const title=song?selected.song:selected;
 const subtitle=song?"<small>"+rankEscape(selected.artist)+"</small>":"";
 const picker=song?pickerOptions(options,selected):artistPickerOptions(options,selected);
 return "<section class='detail-select analysis-select'><label>"+(song?"曲":"アーティスト")+"を選択</label><div class='custom-select'><button type='button' class='select-trigger' id='songTrigger' aria-expanded='false' aria-controls='analysisPickerMenu'><span class='selected-song'><b>"+rankEscape(title)+"</b>"+subtitle+"</span><span class='trigger-chevron'>⌄</span></button><div class='select-menu' id='analysisPickerMenu'><div class='song-search-wrap'><input id='songSearch' type='search' placeholder='"+(song?"曲名・アーティストを検索":"アーティストを検索")+"' aria-label='"+(song?"曲名・アーティストを検索":"アーティストを検索")+"'><button type='button' id='songSearchClear' class='song-search-clear' aria-label='検索文字を消去' hidden>×</button></div><div id='songOptions'>"+picker+"</div></div></div></section>";
}
function detail(){
 if(!analysisScopeFlags[analysisState.scope])analysisState.scope="song";
 const scope=analysisState.scope,op=dashboardCache.detailOptions,s=state.selected||op[0],artistOptions=dashboardCache.analysisArtists;
 const chosenArtist=analysisState.artist;
 const enabledModes=[["all","全曲"],["artist","アーティスト別"],["song","曲別"]].filter(([key])=>analysisScopeFlags[key]);
 const modes=enabledModes.length>1?"<div class='analysis-scope'>"+enabledModes.map(([key,label])=>"<button type='button' data-analysis-scope='"+key+"' aria-pressed='"+(scope===key)+"'>"+label+"</button>").join("")+"</div>":"";
 let html=header("分析")+modes;
 if(!op.length)return html+"<p class='picker-empty'>表示できる履歴がありません</p>";
 if(scope==="song")html+=analysisPicker(scope,s,op);
 else if(scope==="artist")html+=analysisPicker(scope,chosenArtist,artistOptions);
 const selection=scope==="song"?{model:s.analysisModel,rows:s.records,avg:s.avg,unique:1,chart:s.chartHtml}:scope==="artist"?dashboardCache.getArtistAnalysis(chosenArtist):dashboardCache.getAllAnalysis();
 if(!selection)return html+"<p class='picker-empty'>表示できる履歴がありません</p>";
 const model=selection.model,rows=selection.rows,one=rows.length===1;
 const primary=one?"<div><small>得点</small><strong>"+fmt(rows[0].score)+"</strong></div>":scope==="song"?"<div><small>最高得点</small><strong>"+fmt(s.max)+"</strong></div><div><small>通算平均点</small><strong>"+fmt(s.avg)+"</strong></div>":"<div><small>通算平均点</small><strong>"+fmt(selection.avg)+"</strong></div><div><small>曲数</small><strong>"+selection.unique+"<small style='display:inline'> 曲</small></strong></div>";
 const unique=one&&scope!=="song"?"<span>曲数 "+selection.unique+"曲</span>":"";
 html+="<section class='detail-summary'><div class='summary-scores"+(one?" analysis-single-score":"")+"'>"+primary+"</div><div class='analysis-summary-meta'><span>歌った回数 "+rows.length+"回</span>"+unique+"</div></section>";
 if(!one)html+="<section class='section'><h2>"+(scope==="song"?"得点推移":"日別平均点")+"</h2>"+(selection.chart||"<p class='analysis-note'>日付のある履歴がありません。</p>")+"</section>";
 if(scope==="song"&&guestName===null)validateAnalysisDetails(model);
 html+=KaraokeAnalysis.panel(model,scope,analysisState.expanded,guestName!==null,analysisState)+(guestName===null?KaraokeAnalysis.practicePanel(model,analysisState):"");
 if(scope==="song"&&guestName===null){
  html+="<section class='section'><h2>履歴</h2><div class='detail-list'><div class='detail-list-head'><span>日付</span><span>回数</span><span>得点</span><span aria-hidden='true'></span></div>"+s.detailRows.map(({r,i})=>analysisHistoryRow(r,i,s.max)).join("")+"</div></section>";
 }
 return html;
}
// Owner-only inline details reuse the same renderer as the history tab.
function analysisHistoryRow(r,i,max){
 const id=rankEscape(r.recordId),open=analysisState.record===r.recordId,date=displayDate(r.date)||"日付不明";
 const row="<button type='button' class='detail-record' data-analysis-record='"+id+"' aria-expanded='"+open+"' aria-label='"+rankEscape(date+"、"+(i+1)+"回目、"+fmt(r.score)+"点、採点詳細")+"'><span class='detail-date'>"+rankEscape(date)+"</span><span>"+(i+1)+"回目</span><b"+(r.score===max?" class='analysis-record-best'":"")+">"+fmt(r.score)+"</b><span class='analysis-chevron' aria-hidden='true'>⌄</span></button>";
 if(!open)return row;
 const at=r.sungAt&&r.date?date+" "+new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(r.sungAt)):date;
 return row+"<section class='history-record-detail analysis-song-record-detail'><p class='analysis-record-title'>"+rankEscape(at)+"・採点詳細"+(r.scoringMethod?" ／"+rankEscape(r.scoringMethod):"")+"</p>"+KaraokeAnalysis.recordDetail(r)+"<button type='button' class='analysis-history-close' data-analysis-record-close='"+id+"'><span aria-hidden='true'>⌃</span> 閉じる</button></section>";
}
function bindAnalysisRecords(){
 if(guestName!==null||state.page!=="detail"||analysisState.scope!=="song")return;
 const change=(id,close=false)=>{
  if(guestName!==null||state.page!=="detail"||analysisState.scope!=="song"||!state.selected?.records.some(r=>r.recordId===id&&r.isVisible!==false))return;
  if(close&&analysisState.record!==id)return;
  analysisState.record=analysisState.record===id?null:id;
  analysisRedraw();
  const row=[...app.querySelectorAll("[data-analysis-record]")].find(b=>b.dataset.analysisRecord===id);
  row?.focus({preventScroll:true});
  row?.scrollIntoView?.({block:"nearest",behavior:"auto"});
 };
 app.querySelectorAll("[data-analysis-record]").forEach(b=>b.onclick=()=>change(b.dataset.analysisRecord));
 app.querySelectorAll("[data-analysis-record-close]").forEach(b=>b.onclick=()=>change(b.dataset.analysisRecordClose,true));
}
function bindSongs(){
 app.querySelectorAll("[data-song]").forEach(b=>b.onclick=()=>{const selected=songs.find(s=>analysisKey(s)===b.dataset.song);if(!selected)return;state.selected=selected;resetAnalysisDetails();analysisState.record=null;analysisRedraw();app.querySelector("#songTrigger")?.focus({preventScroll:true})});
 app.querySelectorAll("[data-analysis-artist]").forEach(b=>b.onclick=()=>{analysisState.artist=b.dataset.analysisArtist;resetAnalysisDetails();analysisState.record=null;analysisRedraw();app.querySelector("#songTrigger")?.focus({preventScroll:true})});
}
// Track only this owner's current song. Native disclosures do not redraw the
// page; synchronously recording a summary activation also covers rapid taps
// before the browser's asynchronous toggle event arrives.
function bindAnalysisDisclosures(){
 if(guestName!==null||analysisState.scope!=="song"||state.page!=="detail")return;
 app.querySelectorAll("[data-analysis-disclosure]").forEach(d=>{
  const kind=d.dataset.analysisDisclosure;
  const current=()=>guestName===null&&analysisState.scope==="song"&&state.page==="detail"&&app.querySelector('[data-analysis-disclosure="'+kind+'"]')===d;
  const remember=()=>{
   if(!current())return;
   if(kind==="quality")analysisState.quality=d.open;
   if(kind==="explanation")analysisState.explanation=!!analysisState.expanded&&d.open;
   if(kind==="reason")analysisState.reason=d.open?state.selected?.analysisModel?.practice?.key??null:null;
  };
  d.querySelector("summary").onclick=e=>{if(!current())return;e.preventDefault();d.open=!d.open;remember()};
  d.ontoggle=remember;
 });
}
// One current picker controller; redraws and account switches discard the old one.
let activeAnalysisPicker=null;
function closeAnalysisPicker(restoreFocus=false){activeAnalysisPicker?.close(restoreFocus)}
document.addEventListener?.("click",event=>{
 const picker=activeAnalysisPicker;
 if(picker?.isOpen()&&!picker.root.contains(event.target))picker.close();
});
document.addEventListener?.("keydown",event=>{
 if(event.key==="Escape"&&activeAnalysisPicker?.isOpen()){event.preventDefault();closeAnalysisPicker(true)}
});
function bindAnalysis(){
 if(state.page!=="detail")return;
 app.querySelectorAll("[data-analysis-scope]").forEach(b=>b.onclick=()=>{if(!analysisScopeFlags[b.dataset.analysisScope]||analysisState.scope===b.dataset.analysisScope)return;analysisState.scope=b.dataset.analysisScope;resetAnalysisDetails();analysisState.record=null;analysisRedraw()});
 const trigger=app.querySelector("#songTrigger"),search=app.querySelector("#songSearch"),opts=app.querySelector("#songOptions"),clear=app.querySelector("#songSearchClear");
 if(trigger&&search&&opts&&clear){
  const root=trigger.parentElement,menu=app.querySelector("#analysisPickerMenu");
  const artist=analysisState.scope==="artist",options=artist?dashboardCache.analysisArtists:dashboardCache.detailOptions;
  const labels=artist?options:options.flatMap(s=>[s.song,s.artist]);
  const hasEnglish=labels.some(label=>/[A-Za-z]/.test(String(label).normalize("NFKC")));
  let readings,readingState=hasEnglish?"idle":"ready";
  const isCurrent=()=>app.querySelector("#songSearch")===search;
  const isOpen=()=>root.classList.contains("open");
  const updateOptions=()=>{
   if(!isCurrent())return;
   const query=search.value;
   clear.hidden=!query;
   const emptyMessage=readingState==="pending"||readingState==="idle"?"読み仮名を検索中…":readingState==="unavailable"?"読み仮名検索を利用できません。曲名・アーティスト名でお試しください。":artist?"該当するアーティストがありません":"該当する曲がありません";
   opts.innerHTML=artist?artistPickerOptions(options,analysisState.artist,query,readings,emptyMessage):pickerOptions(options,state.selected||options[0],query,readings,emptyMessage);
   bindSongs();
  };
  const prepareReadings=()=>{
   if(readingState!=="idle")return;
   readingState="pending";
   const finish=result=>{
    readings=result;
    readingState=result?.size?"ready":"unavailable";
    // Ignore stale results after navigation or a dataset replacement.
    if(isCurrent()&&isOpen()&&search.value.trim())updateOptions();
   };
   try{
    const job=globalThis.KaraokeAnalysisSearch?.prepare(options,labels);
    if(!job){finish(null);return}
    Promise.resolve(job).then(finish,()=>finish(null));
   }catch{finish(null)}
  };
  const resetQuery=()=>{
   const hadQuery=!!search.value;
   search.value="";clear.hidden=true;
   if(hadQuery)updateOptions();
   if(menu)menu.scrollTop=0;
  };
  const close=(restoreFocus=false)=>{
   if(!isOpen())return;
   root.classList.remove("open");trigger.setAttribute("aria-expanded","false");
   search.blur();resetQuery();
   if(restoreFocus)trigger.focus({preventScroll:true});
  };
  activeAnalysisPicker={root,isOpen,close};
  trigger.onclick=()=>{
   if(isOpen()){close(true);return}
   resetQuery();root.classList.add("open");trigger.setAttribute("aria-expanded","true");
   prepareReadings();
  };
  search.oninput=()=>{prepareReadings();updateOptions();if(menu)menu.scrollTop=0};
  clear.onclick=()=>{resetQuery();search.focus({preventScroll:true})};
 }
 bindSongs();bindAnalysisRecords();bindAnalysisDisclosures();
 app.querySelectorAll("[data-analysis-metric]").forEach(b=>b.onclick=()=>{const k=b.dataset.analysisMetric;if(guestName!==null||state.page!=="detail"||app.querySelector("[data-analysis-metric='"+k+"']")!==b)return;analysisState.expanded=analysisState.expanded===k?null:k;analysisState.explanation=false;analysisRedraw();app.querySelector("[data-analysis-metric='"+k+"']")?.focus({preventScroll:true})});
}

const historyState={open:null,hiddenOpen:null,hidden:false,swiped:null,detail:null,pending:null,notice:"",error:false};
function historyHomeLink(date){
  if(!date)return homeSectionHeading("前回のカラオケ",date);
  return "<div class='hr home-history-link' role='button' tabindex='0' data-history-date='"+escapeHomeText(date)+"'><h3>前回のカラオケ</h3><span class='date'>"+escapeHomeText(displayDate(date))+"<span class='home-history-chevron' aria-hidden='true'>›</span></span></div>";
}
function historyDate(value){
  const date=String(value??"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return "unknown";
  const parsed=new Date(date+"T00:00:00Z");
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===date?date:"unknown";
}
function historyData(input){
  const groups=new Map();
  input.forEach((r,i)=>{
    const flag=String(r.displayFlag??r.display_flag??r.visible??r.show??r["表示フラグ"]??1).trim().toLowerCase();
    if(!Number.isFinite(r.score)||r.score<0||r.score>100||["0","false"].includes(flag))return;
    const date=historyDate(r.date);
    if(!groups.has(date))groups.set(date,[]);
    groups.get(date).push({r,i});
  });
  return [...groups].sort(([a],[b])=>a==="unknown"?1:b==="unknown"?-1:b.localeCompare(a)).map(([date,items])=>{
    const rows=items.sort((a,b)=>Number(b.r.id)-Number(a.r.id)||b.i-a.i).map(x=>x.r);
    return {date,rows,max:Math.max(...rows.map(r=>r.score))};
  });
}
function historyOpenKey(){return historyState.hidden?"hiddenOpen":"open"}
function historyPage(){
  const hidden=historyState.hidden,groups=hidden?dashboardCache.hiddenHistory:dashboardCache.history,key=historyOpenKey();
  if(historyState[key]===null&&groups.length)historyState[key]=new Set([groups[0].date]);
  const importLink=guestName===null&&!hidden&&(!window.KaraokeCanUseFeature||window.KaraokeCanUseFeature('score_import'))?"<a class='account-trigger history-import-link' href='import-unified.html?v=8'>採点履歴の取り込み<span aria-hidden='true'>›</span></a>":"";
  const action="<div class='history-view-nav"+(hidden?" hidden-history-nav":"")+"'>"+importLink+"<button type='button' class='account-trigger history-view-trigger' data-history-view>"+(hidden?"‹ 戻る":"非表示の履歴 ›")+"</button>"+(hidden?"<button type='button' class='ranking-info' id='hiddenHistoryInfo' aria-expanded='false' aria-controls='hiddenHistoryExplanation'>非表示について <span aria-hidden='true'>ⓘ</span></button>":"")+"</div>";
  const notice="<p id='history-notice' role='status' class='history-notice"+(historyState.error?" is-error":"")+"'>"+escapeHomeText(historyState.notice)+"</p>";
  return header("カラオケログ")+action+(hidden?"<p class='ranking-explanation' id='hiddenHistoryExplanation' hidden>非表示にした履歴は通常履歴・集計・分析から除外されます。削除ではなく、再表示できます。</p>":"")+notice+"<section class='history-list'>"+(groups.length?groups.map(g=>{
    const open=historyState[key]?.has(g.date);
    return "<article class='history-card'><button type='button' class='history-day' data-history-toggle='"+escapeHomeText(g.date)+"' aria-expanded='"+Boolean(open)+"'><span class='history-day-label'><b>"+(g.date==="unknown"?"日付不明":escapeHomeText(displayDate(g.date)))+"</b><small>"+g.rows.length+"回</small></span><span class='history-day-score'><small>最高得点</small><strong>"+fmt(g.max)+"</strong></span><span class='history-chevron' aria-hidden='true'>⌄</span></button>"+(open?"<div class='history-rows'>"+g.rows.map(r=>{
      const id=escapeHomeText(r.recordId),revealed=historyState.swiped===r.recordId,working=historyState.pending?.recordId===r.recordId,disabled=!!historyState.pending||!revealed;
      return "<div class='history-swipe"+(revealed?" is-open":"")+"' data-history-record='"+id+"'><button type='button' class='history-action"+(hidden?" is-restore":"")+"' data-history-action='"+id+"' aria-hidden='"+!revealed+"' "+(disabled?"disabled":"")+">"+(working?"更新中…":hidden?"再表示":"非表示")+"</button><button type='button' class='history-row history-front' data-history-front='"+id+"' aria-expanded='"+(historyState.detail===r.recordId)+"' aria-label='"+escapeHomeText(r.song+" "+r.artist+" "+fmt(r.score)+"点、採点詳細を開く")+"'><span class='history-song'><b>"+escapeHomeText(r.song)+"</b><small>"+escapeHomeText(r.artist)+"</small></span><strong class='"+(r.score===g.max?"history-best":"")+"'>"+fmt(r.score)+"</strong></button></div><div class='history-record-detail' data-history-detail='"+id+"' "+(historyState.detail===r.recordId?"":"hidden")+"><p class='analysis-record-title'>"+escapeHomeText(r.sungAt&&r.date?displayDate(r.date)+" "+new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(r.sungAt)):displayDate(r.date))+"・採点詳細 "+(r.scoringMethod?"／"+escapeHomeText(r.scoringMethod):"")+"</p>"+KaraokeAnalysis.recordDetail(r)+"<button type='button' class='analysis-history-close' data-detail-close='"+id+"'><span aria-hidden='true'>⌃</span> 閉じる</button></div>";
    }).join("")+"</div>":"")+"</article>";
  }).join(""):"<p class='history-empty'>"+(hidden?"非表示の履歴はありません":"履歴がありません")+"</p>")+"</section>";
}
function resetHistoryView(){
  historyState.hidden=false;historyState.swiped=null;historyState.detail=null;historyState.notice="";historyState.error=false;
}
function setSwiped(id){
  historyState.swiped=id;
  app.querySelectorAll("[data-history-record]").forEach(row=>{
    const open=row.dataset.historyRecord===id,front=row.querySelector("[data-history-front]"),action=row.querySelector("[data-history-action]");
    row.classList.toggle("is-open",open);
    front.style.removeProperty("--history-offset");
    front.setAttribute("aria-expanded",String(historyState.detail===row.dataset.historyRecord));
    action.setAttribute("aria-hidden",String(!open));
    action.disabled=!open||!!historyState.pending;
  });
}
function setHistoryDetail(id){
 historyState.detail=id;
 app.querySelectorAll("[data-history-detail]").forEach(p=>p.hidden=p.dataset.historyDetail!==id);
 app.querySelectorAll("[data-history-front]").forEach(b=>b.setAttribute("aria-expanded",String(b.dataset.historyFront===id)));
}
async function changeVisibility(id){
  if(historyState.pending)return;
  const r=allRecords.find(x=>x.recordId===id);
  if(!r||!Number.isInteger(r.version))return;
  const pending={recordId:id},snapshot=allRecords,visible=!r.isVisible;
  historyState.pending=pending;historyState.notice="";historyState.error=false;
  if(state.page==="history")render();
  try{
    const result=await window.KaraokeSetRecordVisibility(id,visible,r.version);
    const nextVersion=typeof result==='number'?result:result.version;
    if(historyState.pending!==pending||allRecords!==snapshot)return;
    if(!Number.isInteger(nextVersion)||nextVersion<=r.version)throw Error("INVALID_VERSION");
    const restored=result.payload?globalThis.KaraokeOwnerProjection.hydrateOwner(result.payload):null;
    allRecords=restored?restored.records:allRecords.map(x=>x.recordId===id?{...x,isVisible:visible,version:nextVersion}:x);
    historyState.pending=null;historyState.swiped=null;historyState.detail=null;
    historyState.notice=r.song+"を"+(visible?"再表示":"非表示")+"しました。";
    rebuildDashboard(restored?.model);
    const scroll=window.scrollY;
    renderAtScroll(scroll);
  }catch(e){
    if(historyState.pending!==pending||allRecords!==snapshot)return;
    historyState.pending=null;historyState.error=true;
    historyState.notice=e.message==="VERSION_CONFLICT"?"別の画面で履歴が更新されています。ページを再読み込みしてください。":"更新できませんでした。再読み込みして確認してください。";
    if(state.page==="history")render();else window.alert(historyState.notice);
  }finally{
    if(historyState.pending===pending){historyState.pending=null;if(state.page==="history")render()}
  }
}
function bindSwipeRow(row){
  const front=row.querySelector("[data-history-front]"),action=row.querySelector("[data-history-action]"),id=row.dataset.historyRecord,width=84;
  let gesture=null,suppressClick=false;
  front.onpointerdown=e=>{
    if(historyState.pending||e.button!==0||!e.isPrimary)return;
    suppressClick=false;
    gesture={x:e.clientX,y:e.clientY,pointer:e.pointerId,base:historyState.swiped===id?-width:0,horizontal:false,cancelled:false};
  };
  front.onpointermove=e=>{
    if(!gesture||gesture.pointer!==e.pointerId||gesture.cancelled)return;
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    if(!gesture.horizontal){
      if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){gesture.cancelled=true;return}
      if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy))return;
      gesture.horizontal=true;suppressClick=true;setHistoryDetail(null);
      if(historyState.swiped!==id)setSwiped(null);
      try{front.setPointerCapture(e.pointerId)}catch{}
      front.classList.add("is-dragging");
    }
    front.style.setProperty("--history-offset",Math.max(-width,Math.min(0,gesture.base+dx))+"px");
  };
  front.onpointerup=e=>{
    if(!gesture||gesture.pointer!==e.pointerId)return;
    if(gesture.horizontal){
      const dx=e.clientX-gesture.x;
      front.classList.remove("is-dragging");
      setSwiped(gesture.base+dx<-width/2?id:null);
      suppressClick=true;
    }
    gesture=null;
  };
  front.onpointercancel=()=>{gesture=null;front.classList.remove("is-dragging");setSwiped(historyState.swiped);suppressClick=false};
  front.onclick=e=>{if(suppressClick){suppressClick=false;e.preventDefault();return}if(!historyState.pending){if(historyState.swiped!==null){setSwiped(null);return}setHistoryDetail(historyState.detail===id?null:id)}};
  action.onclick=()=>changeVisibility(id);
}
function bindHistory(){
  const link=app.querySelector("[data-history-date]");
  if(link){
    const go=()=>{rememberPageScroll();state.page="history";resetHistoryView();const date=historyDate(link.dataset.historyDate);(historyState.open??=new Set()).add(date);renderAtScroll(0)};
    link.onclick=go;
    link.onkeydown=onActivationKey(()=>go());
  }
  const info=app.querySelector('#hiddenHistoryInfo'),explanation=app.querySelector('#hiddenHistoryExplanation');
  if(info&&explanation)info.onclick=()=>{const expanded=info.getAttribute('aria-expanded')==='true';info.setAttribute('aria-expanded',String(!expanded));explanation.hidden=expanded};
  const view=app.querySelector("[data-history-view]");
  if(view)view.onclick=()=>{
    if(!historyState.hidden)rememberPageScroll();
    historyState.hidden=!historyState.hidden;historyState.swiped=null;historyState.detail=null;historyState.notice="";historyState.error=false;
    renderAtScroll(historyState.hidden?0:pageScroll.history);
  };
  app.querySelectorAll("[data-history-toggle]").forEach(b=>b.onclick=()=>{
    const date=b.dataset.historyToggle,scroll=window.scrollY,key=historyOpenKey();
    if(historyState[key].has(date))historyState[key].delete(date);else historyState[key].add(date);
    historyState.swiped=null;historyState.detail=null;renderAtScroll(scroll);
  });
  app.querySelectorAll("[data-history-record]").forEach(bindSwipeRow);
  app.querySelectorAll("[data-detail-close]").forEach(b=>b.onclick=()=>{
    const id=b.dataset.detailClose;
    if(historyState.detail!==id)return;
    setHistoryDetail(null);
    const front=[...app.querySelectorAll("[data-history-front]")].find(row=>row.dataset.historyFront===id);
    if(front){front.focus({preventScroll:true});front.scrollIntoView({block:"nearest",behavior:"auto"});}
  });
}

function currentScroll(){return Math.max(0,window.scrollY||0)}
function rememberPageScroll(){
  // Hidden history is a temporary subview; never overwrite the main list position.
  if(!(state.page==="history"&&historyState.hidden))pageScroll[state.page]=currentScroll();
}
function navigateToPage(page){
  const target=page==="songs"?"ranking":page;
  if(!Object.hasOwn(pageScroll,target)||(guestName!==null&&target==="history")||!pageAllowed(target))return;
  closeAnalysisPicker();
  if(target===state.page){
    if(target==="history"){historyState.swiped=null;historyState.detail=null;renderAtScroll(0)}
    else if(page==="songs")renderAtScroll(0);
    else window.scrollTo?.(0,0);
    if(!(state.page==="history"&&historyState.hidden))pageScroll[target]=0;
    return;
  }
  rememberPageScroll();
  if(state.page==="detail"){resetAnalysisDetails();analysisState.record=null}
  if(state.page==="history"||target==="history")resetHistoryView();
  state.page=target;
  renderAtScroll(pageScroll[target]);
}

function emptyDashboard(){
  const heading={home:"カラオケログ",ranking:"レパートリー",detail:"分析",history:"履歴"}[state.page]||"分析";
  const owner=guestName===null,first=owner&&allRecords.length===0;
  const messages={
    home:["まだ歌唱記録がありません","歌唱記録が追加されると、カラオケの記録や傾向が表示されます。"],
    ranking:["まだ表示できる曲がありません","歌唱記録が追加されると、曲ごとの得点が表示されます。"],
    detail:["まだ分析データがありません","歌唱記録が追加されると、得点の推移や歌唱傾向が表示されます。"],
    history:["カラオケの記録を始めよう","JOYSOUNDの採点履歴を取り込んで、得点の推移や歌の上達を確認しましょう。"]
  };
  const [title,description]=messages[state.page]||messages.home;
  return header(heading)+"<section class='first-import'><div class='first-import-icon' aria-hidden='true'>"+icon(state.page==="ranking"?"ranking":state.page==="detail"?"detail":"brand")+"</div><h2>"+(owner&&!first?"表示できる歌唱記録がありません":title)+"</h2><p>"+(owner&&!first?"表示対象の歌唱記録が追加されると、集計結果が表示されます。":description)+"</p>"+(first?"<a class='first-import-action' href='import-unified.html?v=8&amp;first=1'>採点履歴を取り込む</a>":"")+"</section>";
}
function renderPageContent(){
  if(!pageAllowed(state.page))return header("")+"<section class='first-import'>現在利用できる画面がありません。</section>";
  if(guestName===null&&allRecords.length===0)return emptyDashboard();
  if(state.page!=="history"&&!songs.length)return emptyDashboard();
  switch(state.page){
    case "home":return home();
    case "ranking":return rankings();
    case "history":return historyPage();
    default:return detail();
  }
}
function openSongAnalysis(key){
  if(state.page!=="home"&&state.page!=="ranking")return;
  const selected=dashboardCache?.detailOptions.find(s=>analysisKey(s)===key);
  if(!selected)return;
  state.selected=selected;
  analysisState.scope="song";resetAnalysisDetails();analysisState.record=null;
  // An explicit song shortcut starts the selected analysis at its top.
  pageScroll.detail=0;
  navigateToPage("detail");
}
function bindAnalysisLinks(){
  app.querySelectorAll("[data-open-analysis]").forEach(b=>b.onclick=()=>openSongAnalysis(b.dataset.openAnalysis));
}
function syntheticOwnerAllowed(){return guestName===null&&!previewOwner&&!!rankingState.owner&&!!window.KaraokeCanOpenSynthetic?.();}
window.KaraokeSyntheticOwnerAllowed=syntheticOwnerAllowed;
function openPracticeFromDashboard(current){
 const options=(dashboardCache?.detailOptions||[]).map(item=>({song:item.song,artist:item.artist,recordId:item.records.find(r=>r.recordId&&r.isVisible!==false)?.recordId||""})).filter(item=>item.recordId);
 try{sessionStorage.setItem("prc-v15-song-options",JSON.stringify(options));sessionStorage.setItem("prc-v15-origin",state.page==="detail"?"分析":"ホーム");}catch{}
 const selected=current?options.find(item=>item.song===current.song&&item.artist===current.artist):null;
 window.location.assign("practice-preview.html"+(selected?"#"+new URLSearchParams(selected):""));
}
function syncSyntheticEntry(){
  app.querySelectorAll('[data-prc-open]').forEach(el=>el.remove());
  if(!syntheticOwnerAllowed())return;
  if(state.page==="detail"&&analysisState.scope==="song"){
    const picker=app.querySelector(".analysis-select"),song=state.selected||dashboardCache?.detailOptions[0];
    if(picker&&song){
      const entry=document.createElement("button");entry.type="button";entry.dataset.prcOpen="";entry.className="prc-home-entry";entry.textContent="この曲を練習する";
      entry.onclick=()=>{if(entry.isConnected&&syntheticOwnerAllowed()&&state.page==="detail"&&analysisState.scope==="song"){
        const current=state.selected||dashboardCache?.detailOptions[0];
        if(current)openPracticeFromDashboard(current);
      }};picker.after(entry);
    }
  }
  if(state.page!=="home")return;
  const growth=app.querySelector('[data-home-growth]');
  const empty=app.querySelector('.content > .first-import');
  if(!growth&&!empty)return;
  const section=document.createElement('section');section.dataset.prcOpen='';section.className='prc-home-section';section.innerHTML='<h2>練習</h2><div class="hc prc-home-card"></div>';
  const entry=document.createElement('button');entry.type='button';entry.className='prc-home-entry';
  entry.innerHTML='<span class="prc-home-label"><span aria-hidden="true" class="prc-home-note">♫</span><span><strong>歌唱練習</strong><small>曲を選んで練習する</small></span></span><span aria-hidden="true">›</span>';
  entry.onclick=()=>{if(entry.isConnected&&state.page==="home"&&syntheticOwnerAllowed())openPracticeFromDashboard(null);};
  section.querySelector('.prc-home-card').append(entry);if(growth)growth.before(section);else empty.after(section);
}
window.KaraokeSyncSyntheticEntry=syncSyntheticEntry;
function bindNavigation(){
  app.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>navigateToPage(b.dataset.page));
  const targets=app.querySelector("[data-targets]");if(targets)targets.onclick=()=>{window.KaraokeSynthetic?.close();window.KaraokeOpenTargets?.();};
  const settings=app.querySelector("[data-account]");
  if(settings)settings.onclick=()=>window.KaraokeOpenSettings?.();
}
function renderAtScroll(scroll){
  render();
  window.scrollTo?.(0,Math.max(0,scroll||0));
}
function previewBar(){return "<div class='guest-preview-bar'><div class='guest-preview-label' tabindex='-1'><svg viewBox='0 0 24 24' width='20' height='20' stroke='currentColor' fill='none' stroke-width='1.6' aria-hidden='true'><path d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z'/><circle cx='12' cy='12' r='3'/></svg><div><strong>ゲスト表示中</strong>"+(previewOwner.isPublic?"":"<small>公開した場合の表示</small>")+"</div></div><button class='auth-action' type='button' data-preview-exit>終了</button></div>"}
let previewObserver=null;
function render(){
  if(!pageAllowed(state.page)){const next=Object.keys(featurePages).find(pageAllowed);if(next)state.page=next;}
  window.KaraokeSynthetic?.close();
  activeAnalysisPicker=null;
  previewObserver?.disconnect();previewObserver=null;
  app.innerHTML="<div class='content"+(previewOwner?" guest-preview-content":"")+"'>"+(previewOwner?previewBar():"")+renderPageContent()+"</div>"+nav();
  if(previewOwner){
    const bar=app.querySelector(".guest-preview-bar"),content=app.querySelector(".guest-preview-content");
    const measure=()=>{if(bar&&content)content.style.setProperty("--guest-preview-height",bar.getBoundingClientRect().height+"px")};
    measure();if(bar&&typeof ResizeObserver!=="undefined"){previewObserver=new ResizeObserver(measure);previewObserver.observe(bar)}
    const exit=app.querySelector("[data-preview-exit]");if(exit)exit.onclick=()=>window.KaraokeCloseGuestPreview?.();
  }
  syncSyntheticEntry();bindNavigation();bindAnalysisLinks();
  bindRanking();bindChart();bindHome();bindHistory();bindAnalysis();
}
// The RPC returns registration order (newest-first for the initial import).
// Adapt authorized rows to the existing dashboard's chronological record shape.

function rebuildDashboard(serverModel=null){
  const previous=state.selected;
  records=allRecords.filter(r=>r.isVisible);
  hiddenRecords=allRecords.filter(r=>!r.isVisible);
  const computed=serverModel??computeRecords(records,KaraokeAnalysis);
  songs=computed.songs;artists=computed.artists;
  const repertoire=repertoireStats(songs),sorted=Object.fromEntries(["max","recent"].map(key=>[key,rankItems(repertoire,key)]));
  const songsByArtist=groupBy(songs,s=>s.artist);
  const home=computed.home,donut={plays:groupHomeArtists(home.all,true),songs:groupHomeArtists(home.all,false)};
  const detailOptions=songs.slice().sort((x,y)=>x.artist.localeCompare(y.artist,"ja")||x.song.localeCompare(y.song,"ja"));
  for(const s of detailOptions){
    s.chartHtml=s.records.length>1?chart(s.records,false,s.avg):"";
    s.detailRows=s.records.map((r,i)=>({r,i})).sort((a,b)=>String(b.r.date||"").localeCompare(String(a.r.date||""))||b.i-a.i);
  }
  const analysisGroup=(ss,rs)=>{const days=KaraokeAnalysis.daily(rs),avg=rs.length?averageScore(rs):0;return {model:KaraokeAnalysis.aggregate(ss.map(s=>s.analysisModel)),rows:rs,avg,unique:ss.length,chart:days.length?chart(days,true,avg):""}};
  const analysisArtists=artists.map(a=>a.artist).sort((a,b)=>a.localeCompare(b,"ja"));
  const analysisByArtist=new Map();
  let analysisAll;
  const getArtistAnalysis=artist=>{if(!analysisByArtist.has(artist)){const a=artists.find(x=>x.artist===artist);if(a)analysisByArtist.set(artist,analysisGroup(songsByArtist.get(artist)||[],a.records))}return analysisByArtist.get(artist)};
  const getAllAnalysis=()=>analysisAll??(analysisAll=analysisGroup(songs,records));
  if(!analysisArtists.includes(analysisState.artist))analysisState.artist=analysisArtists[0]??null;
  dashboardCache={analysisArtists,getArtistAnalysis,getAllAnalysis,home,bins:buildScoreBins(home.all),donut,donutTotal:{plays:donut.plays.reduce((a,g)=>a+g.v,0),songs:donut.songs.reduce((a,g)=>a+g.v,0)},stableLo:home.stable.length?Math.max(0,Math.floor(Math.min(...home.stable.map(s=>s.min)))-1):0,stableHi:home.stable.length?Math.min(100,Math.ceil(Math.max(...home.stable.map(s=>s.max5)))+1):100,repertoire:sorted,detailOptions,history:historyData(records),hiddenHistory:historyData(hiddenRecords)};
  state.selected=(previous&&songs.find(x=>x.artist===previous.artist&&x.song===previous.song))||songs.filter(x=>x.records.length>1).slice().sort((a,b)=>b.max-a.max)[0]||songs.slice().sort((a,b)=>b.max-a.max)[0];
  if(previous?.artist!==state.selected?.artist||previous?.song!==state.selected?.song)resetAnalysisDetails();
  if(!state.selected?.records.some(r=>r.recordId===analysisState.record))analysisState.record=null;
}
function setRecords(input){
  if(guestName!==null)clearRecords();
  const scroll=app.hidden?0:currentScroll();
  guestName=null;
  allRecords=adaptRecords(input);
  historyState.pending=null;historyState.swiped=null;historyState.detail=null;
  rebuildDashboard();renderAtScroll(scroll);
}
function clearRecords(){
  window.KaraokeSynthetic?.close();
  previewObserver?.disconnect();previewObserver=null;previewOwner=null;
  guestName=null;
  allRecords=[];records=[];hiddenRecords=[];songs=[];artists=[];dashboardCache=null;state.page="home";state.selected=null;
  homeState.open={};homeState.mode="plays";homeState.artist=null;homeState.guestDetail=false;
  for(const page of Object.keys(pageScroll))pageScroll[page]=0;
  activeAnalysisPicker=null;
  Object.assign(rankingState,{sort:"max",query:"",info:false,owner:null});
  historyState.open=null;historyState.hiddenOpen=null;historyState.pending=null;analysisState.scope="song";analysisState.artist=null;resetAnalysisDetails();analysisState.record=null;resetHistoryView();app.replaceChildren();window.scrollTo?.(0,0);
}
function setGuestDashboard(payload,preview=null){
  clearRecords();previewOwner=preview;
  guestName=payload.displayName;
  const d=payload.dashboard;
  songs=d.songs.map(s=>({...s,records:s.scores.map(score=>({score})),analysisModel:{...s.analysis,items:s.analysis.items.map(m=>({...KaraokeAnalysis.metrics.find(x=>x.key===m.key),...m}))}}));
  const home=d.home;
  const repertoire=repertoireStats(songs),sorted=Object.fromEntries(["max","recent"].map(key=>[key,rankItems(repertoire,key)]));
  const donut={plays:groupHomeArtists(home.all,true),songs:groupHomeArtists(home.all,false)};
  for(const s of songs)s.chartHtml=s.records.length>1?chart(s.records,false,s.avg):"";
  dashboardCache={home,bins:buildScoreBins(home.all),donut,donutTotal:{plays:donut.plays.reduce((a,g)=>a+g.v,0),songs:donut.songs.reduce((a,g)=>a+g.v,0)},stableLo:home.stable.length?Math.max(0,Math.floor(Math.min(...home.stable.map(s=>s.min)))-1):0,stableHi:home.stable.length?Math.min(100,Math.ceil(Math.max(...home.stable.map(s=>s.max5)))+1):100,repertoire:sorted,detailOptions:songs,analysisArtists:[]};
  state.selected=songs.filter(s=>s.count>1).sort((a,b)=>b.max-a.max)[0]||songs.slice().sort((a,b)=>b.max-a.max)[0];
  renderAtScroll(0);
}
function setOwnerDashboard(payload,uid=null){
  if(guestName!==null||(rankingState.owner&&uid&&rankingState.owner!==uid))clearRecords();
  if(uid&&rankingState.owner!==uid){rankingState.owner=uid;rankingState.sort=loadRepertoireSort(uid)}
  const scroll=app.hidden?0:currentScroll();
  const restored=globalThis.KaraokeOwnerProjection.hydrateOwner(payload);
  guestName=null;allRecords=restored.records;
  historyState.pending=null;historyState.swiped=null;historyState.detail=null;
  rebuildDashboard(restored.model);renderAtScroll(scroll);
}
function openGuestPreview(name,isPublic){
  if(guestName!==null||!dashboardCache||historyState.pending||typeof name!=="string")return false;
  const model=computeRecords(allRecords.filter(r=>r.isVisible),globalThis.KaraokeGuestAnalysis);
  const payload={displayName:name,dashboard:globalThis.KaraokeGuestProjection.guestProjection(model)};
  const snapshot={isPublic,allRecords,records,hiddenRecords,songs,artists,dashboardCache,state:{...state},homeState:{...homeState},pageScroll:{...pageScroll},rankingState:{...rankingState},historyState:{...historyState},analysisState:{...analysisState}};
  try{setGuestDashboard(payload,snapshot);return true}catch(e){if(previewOwner)closeGuestPreview();throw e}
}
function closeGuestPreview(){
  if(!previewOwner)return false;
  const s=previewOwner;previewOwner=null;guestName=null;
  ({allRecords,records,hiddenRecords,songs,artists,dashboardCache}=s);
  for(const [target,saved] of [[state,s.state],[homeState,s.homeState],[pageScroll,s.pageScroll],[rankingState,s.rankingState],[historyState,s.historyState],[analysisState,s.analysisState]])Object.assign(target,saved);
  render();return true;
}
window.KaraokeDashboard={setRecords,clearRecords,setGuestDashboard,setOwnerDashboard,openGuestPreview,closeGuestPreview};

