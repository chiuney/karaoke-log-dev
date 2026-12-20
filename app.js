let allRecords=[],records=[],hiddenRecords=[],songs=[],artists=[],dashboardCache=null;const fmt=n=>Number(n).toFixed(3),state={page:"home",selected:null},app=document.querySelector("#app");
const icons={brand:"<path d='M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4'/>",home:"<path d='m3 10 9-7 9 7v10H3z'/><path d='M9 20v-7h6v7'/>",ranking:"<path d='M4 20V12h4v8M10 20V7h4v13M16 20V3h4v17'/>",detail:"<path d='M3 19h18M4 15l5-6 4 4 7-9'/><path d='M16 4h4v4'/>",history:"<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/>"};
function icon(name){return "<svg class='ui-icon' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>"+icons[name]+"</svg>"}
function displayDate(v){return String(v??"").replace(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/,(_,y,m,d)=>y+"/"+m+(d?"/"+d:""))}
function header(t,action=null){return "<header class='top'><div class='brand-mark'>"+icon("brand")+"</div><div class='header-text'><div class='eyebrow'>KARAOKE LOG</div><h1>"+t+"</h1></div>"+(action??"<button type='button' class='account-trigger' aria-label='設定' data-account>設定</button>")+"</header>"}
function nav(){return "<nav class='tabs tabs-four'>"+[["home","ホーム"],["ranking","ランキング"],["detail","分析"],["history","履歴"]].map(x=>"<button class='tab "+(state.page===x[0]?"active":"")+"' data-page='"+x[0]+"'>"+icon(x[0])+"<span>"+x[1]+"</span></button>").join("")+"</nav>"}
function card(l,v){return "<div class='score-card'><span>"+l+"</span><strong>"+fmt(v)+"</strong></div>"}
function bestDate(r){return r.records.filter(x=>x.score===r.max&&/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||""))).map(x=>x.date).sort().at(-1)||""}
function rankScore(r,showBestDate){let date=showBestDate?bestDate(r):"";return date?"<span class='score home-best-score'>"+fmt(r.max)+"<small>"+displayDate(date)+"</small></span>":"<span class='score'>"+fmt(r.max)+"</span>"}
function table(rs,k,showBestDate=false){return "<div class='table'>"+rs.map((r,i)=>"<div class='row'><span class='rank'>"+(i+1)+"</span><div class='primary'><b>"+rankEscape(k==="song"?r.song:r.artist)+"</b><small>"+(k==="song"?rankEscape(r.artist)+" · "+r.records.length+"回":r.records.length+"曲")+"</small></div>"+rankScore(r,showBestDate)+"</div>").join("")+"</div>"}

const rankEscape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hs={open:{},mode:"plays",artist:null,scroll:0};
const hx=rankEscape, hd=r=>/^\d{4}-\d{2}-\d{2}$/.test(String(r.date||"")), ho=(a,b)=>String(a.date||"").localeCompare(String(b.date||""))||a.id-b.id, averageScore=rs=>rs.reduce((a,r)=>a+r.score,0)/rs.length;
const hn=(a,b)=>{const cmp=(x,y)=>Number(!/^[a-z]/i.test(x))-Number(!/^[a-z]/i.test(y))||x.localeCompare(y,"ja");return cmp(a.artist,b.artist)||cmp(a.song||"",b.song||"")};
function groupBy(items,key){const map=new Map();for(const item of items){const k=key(item);if(!map.has(k))map.set(k,[]);map.get(k).push(item)}return map}
function homeData(input){
 const valid=input.filter(r=>Number.isFinite(r.score)&&r.score>=0&&r.score<=100&&!["0","false"].includes(String(r.displayFlag??r.display_flag??r.visible??r.show??r["表示フラグ"]??1)));
 const date=valid.filter(hd).map(r=>r.date).sort().at(-1)||"",map=groupBy(valid,analysisKey),fresh=[],best=[],growth=[],stable=[];
 const all=[...map.values()].map(rs=>{rs.sort(ho);return {song:rs[0].song,artist:rs[0].artist,rs,count:rs.length,max:Math.max(...rs.map(r=>r.score)),avg:averageScore(rs)}});
 all.forEach(s=>{const today=s.rs.filter(r=>hd(r)&&r.date===date),prior=s.rs.filter(r=>hd(r)&&r.date<date);
 if(today.length){if(!prior.length){if(s.rs.every(hd))fresh.push({...s,first:today[0]})}else{const old=Math.max(...prior.map(r=>r.score)),now=Math.max(...today.map(r=>r.score));if(now>old)best.push({...s,old,now,delta:now-old})}}
 const last=s.rs.slice(-5);if(s.count>=10){const recent=averageScore(last),before=averageScore(s.rs.slice(-10,-5));if(recent>before)growth.push({...s,recent,before,delta:recent-before,ten:s.rs.slice(-10)})}
 if(s.count>=5){const min=Math.min(...last.map(r=>r.score)),max5=Math.max(...last.map(r=>r.score));stable.push({...s,min,max5,recent:averageScore(last),range:max5-min})}});
 fresh.sort((a,b)=>ho(a.first,b.first)||hn(a,b));best.sort((a,b)=>b.delta-a.delta||hn(a,b));growth.sort((a,b)=>b.delta-a.delta||hn(a,b));stable.sort((a,b)=>b.min-a.min||b.recent-a.recent||hn(a,b));
 return {all,date,fresh,best,growth,stable,plays:valid.filter(r=>hd(r)&&r.date===date).length};
}
const hstyle="<style>.home-new{display:grid;gap:20px}.home-new h2{font-size:18px;margin:0 0 10px}.home-new h3{font-size:15px;margin:0 0 12px}.home-new .hc{background:var(--surface,#fff);border:1px solid var(--line,#e1e7df);border-radius:16px;padding:16px;margin-bottom:10px;min-width:0}.home-new .hr{display:flex;align-items:center;justify-content:space-between;gap:8px}.home-new .hr>div:first-child{min-width:0;overflow-wrap:anywhere}.home-new .hm{display:block;color:var(--muted,#687971);font-size:11px;margin-top:3px}.home-new .hn{color:var(--accent,#244b43);font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}.home-new .hg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;text-align:center;margin:12px 0}.home-new .hg strong{font-size:clamp(14px,4vw,22px)}.home-new .hg small{font-size:10px;color:var(--muted,#687971)}.home-new .hi{padding:12px 0;border-bottom:1px solid var(--line,#e1e7df)}.home-new .hi:last-child{border-bottom:0}.home-new button{border:0;background:none;color:var(--accent,#507c6b);cursor:pointer;font:inherit}.home-new .hf{width:100%;padding:12px;font-size:13px}.home-new .mode{padding:9px;border-radius:8px;flex:1;font-size:13px}.home-new .mode.on{background:#e7efe9;color:#244b43;font-weight:600}.home-new .artist{width:100%;text-align:left;padding:9px 0;color:inherit}.home-new svg{display:block;width:100%;height:auto;overflow:visible}.home-new .delta{color:#507c6b;font-weight:600}.home-new .tip{font-size:12px;color:#244b43;text-align:center;min-height:18px}.home-new .legend{display:flex;justify-content:center;gap:12px;font-size:11px;color:#687971;flex-wrap:wrap}.home-new .sub{padding-left:15px;font-size:12px}.home-new .date{font-size:12px;color:#687971}.home-new .zero{color:#687971;font-size:13px;padding:8px 0}.home-new [data-htip],.home-new [data-ha]{cursor:pointer}.home-new .big{font-size:19px}.home-new .unit{font-size:10px;margin-left:2px} .home-new{gap:16px;margin-top:16px}.home-new h2{font-size:19px;margin-bottom:8px}.home-new h3{font-size:14px;margin:0 0 6px}.home-new .hc{padding:13px 16px;margin-bottom:8px}.home-new .hi{padding:8px 0}.home-new .hg{margin:8px 0}.home-new .hf{padding:8px}.home-new .activity .hg strong{font-size:27px}.home-new .activity .hg>div{display:flex;flex-direction:column-reverse;align-items:center;gap:3px}.home-new .activity .hg br{display:none}.home-new .delta{font-size:19px}.home-new .subgroup{background:#f1f5f1;border-radius:8px;padding:8px 10px}.home-new .sub{padding:5px 0;display:grid;grid-template-columns:minmax(0,1fr) 42px 48px;gap:5px}.home-new .sub span:not(:first-child){text-align:right;white-space:nowrap}.home-new .artist>strong{white-space:nowrap;flex-shrink:0}.home-new .artist{gap:8px}.home-new .stable .hg{margin:4px 0}.home-new .stable .hg strong{font-size:16px}.home-new .stable .hi{padding:8px 0}.home-new .legend span{color:var(--muted,#687971)!important}</style>";
function hh(t,d=""){return "<div class='hr'><h3>"+t+"</h3><span class='date'>"+hx(displayDate(d))+"</span></div>"}
function ht(s,c=false){return "<div><b>"+hx(s.song)+"</b><span class='hm'>"+hx(s.artist)+(c?" · "+s.count+"回":"")+"</span>"+"</div>"}
function hg(items){return "<div class='hg'>"+items.map(([l,v,u])=>"<div><small>"+l+"</small><br><strong class='hn'>"+v+(u?"<span class='unit'>"+u+"</span>":"")+"</strong></div>").join("")+"</div>"}
function hl(k,a,fn,u="曲"){return a.length?a.slice(0,hs.open[k]?a.length:3).map((r,i)=>"<div class='hi'>"+fn(r,i)+"</div>").join("")+(a.length>3?"<button class='hf' data-hf='"+k+"' aria-expanded='"+!!hs.open[k]+"'>"+(hs.open[k]?"閉じる ⌃":"残り"+(a.length-3)+u+"を表示 ⌄")+"</button>":""):"<div class='zero'>0"+u+"</div>"}
function hline(s,i){const vs=s.ten.map(r=>r.score),lo=Math.max(0,Math.floor(Math.min(...vs))-1),hi=Math.min(100,Math.ceil(Math.max(...vs))+1),x=j=>28+j*30,y=v=>94-(v-lo)/Math.max(1,hi-lo)*78;
return "<div class='hr'>"+ht(s,true)+"<span class='delta'>+"+fmt(s.delta)+"</span></div>"+hg([["通算平均",fmt(s.avg)],["前の5回",fmt(s.before)],["直近5回",fmt(s.recent)]])+"<svg viewBox='0 0 320 116'><rect x='163' y='5' width='151' height='90' rx='4' fill='#e7efe9'/>"+[lo,(lo+hi)/2,hi].map(v=>"<line x1='25' x2='314' y1='"+y(v)+"' y2='"+y(v)+"' stroke='#dce4df' stroke-dasharray='3 4'/><text x='21' y='"+(y(v)+3)+"' font-size='9' text-anchor='end' fill='#687971'>"+v+"</text>").join("")+"<polyline fill='none' stroke='#507c6b' stroke-width='2' points='"+vs.map((v,j)=>x(j)+","+y(v)).join(" ")+"'/>"+vs.map((v,j)=>"<g role='button' tabindex='0' data-htip='g"+i+"' data-hv='"+fmt(v)+"点'><circle cx='"+x(j)+"' cy='"+y(v)+"' r='13' fill='transparent'/><circle cx='"+x(j)+"' cy='"+y(v)+"' r='3' fill='#507c6b'/></g>").join("")+"<text x='88' y='111' font-size='10' text-anchor='middle' fill='#687971'>前の5回</text><text x='238' y='111' font-size='10' text-anchor='middle' fill='#507c6b'>直近5回</text></svg><div class='tip' data-hout='g"+i+"'></div>"}
function hrange(s,lo,hi){const x=v=>12+(v-lo)/Math.max(1,hi-lo)*296,step=Math.max(1,Math.ceil((hi-lo)/10)),ticks=[];for(let v=lo;v<=hi;v+=step)ticks.push(v);if(ticks.at(-1)!==hi)ticks.push(hi);
return "<div class='hr'>"+ht(s,true)+"<div style='text-align:right'><span class='hm'>直近5回平均</span><strong class='hn big'>"+fmt(s.recent)+"</strong></div></div><svg viewBox='0 0 320 52'><line x1='12' x2='308' y1='17' y2='17' stroke='#e3e8e3' stroke-width='5' stroke-linecap='round'/><line x1='"+x(s.min)+"' x2='"+x(s.max5)+"' y1='17' y2='17' stroke='#91b4a3' stroke-width='7' stroke-linecap='round'/><circle cx='"+x(s.recent)+"' cy='17' r='5' fill='#244b43' stroke='white'/>"+ticks.map(v=>"<text x='"+x(v)+"' y='43' font-size='9' text-anchor='middle' fill='#687971'>"+v+"</text>").join("")+"</svg>"+hg([["最低点",fmt(s.min)],["最高得点",fmt(s.max5)],["得点差",fmt(s.range)]])}
function hbins(all){const bins=new Map();all.forEach(s=>{for(const [k,v] of [["m",s.max],["a",s.avg]]){const n=Math.floor(v);if(!bins.has(n))bins.set(n,{m:0,a:0});bins.get(n)[k]++}});return bins}
function hdist(all){if(!all.length)return "<div class='zero'>0曲</div>";const bins=dashboardCache.bins,lo=Math.min(...bins.keys()),hi=Math.max(...bins.keys()),n=hi-lo+1,w=286/n,top=Math.max(1,...[...bins.values()].flatMap(b=>[b.m,b.a])),y=v=>158-v/top*125;
return "<div class='legend'><span><b style='color:#507c6b'>■</b> 最高得点</span><span><b style='color:#91a89c'>■</b> 通算平均点</span></div><svg viewBox='0 0 320 190'><text x='2' y='12' font-size='9' fill='#687971'>曲数</text>"+[...new Set([0,Math.ceil(top/2),top])].map(v=>"<line x1='25' x2='315' y1='"+y(v)+"' y2='"+y(v)+"' stroke='#dce4df'/><text x='21' y='"+(y(v)+3)+"' font-size='9' text-anchor='end' fill='#687971'>"+v+"</text>").join("")+Array.from({length:n},(_,i)=>{const b=bins.get(lo+i)||{m:0,a:0},x=27+i*w;return "<g role='button' tabindex='0' data-htip='dist' data-hv='"+(lo+i)+"点帯：最高得点 "+b.m+"曲／通算平均点 "+b.a+"曲'><rect x='"+x+"' y='22' width='"+w+"' height='140' fill='transparent'/><rect x='"+(x+w*.08)+"' y='"+y(b.m)+"' width='"+w*.4+"' height='"+(158-y(b.m))+"' fill='#507c6b'/><rect x='"+(x+w*.52)+"' y='"+y(b.a)+"' width='"+w*.4+"' height='"+(158-y(b.a))+"' fill='#b9ccc0'/>"+["m","a"].map((k,j)=>b[k]?"<text x='"+(x+w*(j?.72:.28))+"' y='"+(y(b[k])-3)+"' font-size='"+Math.min(8,w*.38)+"' text-anchor='middle' fill='#687971'>"+b[k]+"</text>":"").join("")+"<text x='"+(x+w/2)+"' y='173' font-size='"+Math.min(9,w*.65)+"' text-anchor='middle' fill='#687971'>"+(lo+i)+"</text></g>"}).join("")+"<text x='315' y='188' font-size='9' text-anchor='end' fill='#687971'>得点帯</text></svg><div class='tip' data-hout='dist'></div>"}
function hcolor(name){let h=0;for(const c of name)h=(Math.imul(h,31)+c.codePointAt(0))>>>0;return h%360}
function hgroups(all,plays){const map=groupBy(all,s=>s.artist);return [...map].map(([artist,ss])=>({artist,ss:ss.sort((a,b)=>(plays?b.count-a.count:0)||hn(a,b)),v:ss.reduce((a,s)=>a+(plays?s.count:1),0)})).sort((a,b)=>b.v-a.v||hn(a,b))}
function hdonut(all){if(!all.length)return "<div class='zero'>0曲</div>";const plays=hs.mode==="plays",groups=dashboardCache.donut[hs.mode],total=dashboardCache.donutTotal[hs.mode],isSmall=g=>Number((g.v/total*100).toFixed(1))<=2,small=groups.filter(isSmall),other={artist:"その他",key:"__home_other__",v:small.reduce((a,g)=>a+g.v,0),ss:[]},chart=groups.filter(g=>!isSmall(g)).concat(small.length?[other]:[]),selected=hs.artist===other.key?(small.length?other:null):chart.find(g=>g.artist===hs.artist),unit=plays?"回":"曲";let pos=0,outer=0;
if(selected&&chart.indexOf(selected)>=3)hs.open.artists=true;
const arc=(r,width,start,v,color,g)=>{const c=2*Math.PI*r,len=v/total*c,d=Math.max(0,len-Math.min(1,len*.12));return "<circle role='button' tabindex='0' aria-label='"+hx(g.artist)+"' data-ha='"+hx(g.key||g.artist)+"' cx='160' cy='145' r='"+r+"' fill='none' stroke='"+color+"' stroke-width='"+width+"' stroke-dasharray='"+d+" "+(c-d)+"' stroke-dashoffset='"+(-start/total*c)+"' transform='rotate(-90 160 145)' opacity='"+(!selected||selected===g||(g===other&&small.includes(selected))?1:.18)+"'/>"};
const rings=chart.map(g=>{if(g===other){const a=arc(78,34,pos,g.v,"#929b97",g)+arc(118,36,outer,g.v,"#c0c7c3",g);pos+=g.v;outer+=g.v;return a;}const hue=hcolor(g.artist),inner=arc(78,34,pos,g.v,"hsl("+hue+" 30% 43%)",g);pos+=g.v;return inner+g.ss.map(s=>{const v=plays?s.count:1,c=arc(118,36,outer,v,"hsl("+hue+" 32% "+(48+hcolor(s.song)%29)+"%)",g);outer+=v;return c}).join("")}).join("");
return "<div class='hr'><button class='mode "+(plays?"on":"")+"' data-hmode='plays'>歌った回数</button><button class='mode "+(!plays?"on":"")+"' data-hmode='songs'>曲数</button></div><svg viewBox='0 0 320 290'>"+rings+"<text x='160' y='123' text-anchor='middle' font-size='"+(selected?Math.min(11,Math.max(5,105/(selected.artist.length*.65))):11)+"' fill='#687971'>"+(selected?hx(selected.artist):plays?"歌った回数":"レパートリー")+"</text><text x='160' y='160' text-anchor='middle' font-size='32' font-weight='600' fill='#244b43'>"+(selected?selected.v:total)+"</text><text x='160' y='180' text-anchor='middle' font-size='11' fill='#687971'>"+unit+(selected?" · "+(selected.v/total*100).toFixed(1)+"%":"")+"</text></svg><div class='legend'>内側：アーティスト　外側：曲</div>"+"<h3 style='margin-top:16px'>アーティスト別内訳</h3>"+hl("artists",chart,g=>g===other?"<button class='artist hr' data-ha='"+other.key+"'><div><b style='color:#929b97'>●</b> その他<span class='hm'>"+small.length+"組 · "+other.v+unit+"</span></div><strong>"+(other.v/total*100).toFixed(1)+"% "+(selected===other?"⌃":"⌄")+"</strong></button>"+(selected===other?"<div class='subgroup'>"+small.map(g=>"<div class='sub'><span>"+hx(g.artist)+"</span><span>"+g.v+unit+"</span><span>"+(g.v/total*100).toFixed(1)+"%</span></div>").join("")+"</div>":"")+"":"<button class='artist hr' data-ha='"+hx(g.artist)+"'><div><b style='color:hsl("+hcolor(g.artist)+" 30% 43%)'>●</b> "+hx(g.artist)+"<span class='hm'>"+g.v+unit+"</span></div><strong>"+(g.v/total*100).toFixed(1)+"% "+(selected===g?"⌃":"⌄")+"</strong></button>"+(selected===g?"<div class='subgroup'>"+g.ss.map(s=>"<div class='sub'><span>"+hx(s.song)+"</span><span>"+(plays?s.count+"回":"")+"</span><span>"+((plays?s.count:1)/total*100).toFixed(1)+"%</span></div>").join("")+"</div>":""),"アーティスト")+(selected?"<button class='hf' data-hclear>選択解除</button>":"")}
function home(){const d=dashboardCache.home,lo=dashboardCache.stableLo,hi=dashboardCache.stableHi;
return header("カラオケ記録")+hstyle+"<div class='home-new'><section><h2>最近の活動</h2><div class='hc activity'>"+historyHomeLink(d.date)+hg([["歌った回数",d.plays,"回"],["自己ベスト更新",d.best.length,"曲"],["新しく歌った曲",d.fresh.length,"曲"]])+"<hr style='border:0;border-top:1px solid #e1e7df;margin:16px 0'>"+hh("新しく歌った曲")+hl("fresh",d.fresh,s=>"<div class='hr'>"+ht(s)+"<strong class='hn big'>"+fmt(s.first.score)+"</strong></div>")+"</div></section><section><h2>成長</h2><div class='hc'>"+hh("自己ベスト更新")+hl("best",d.best,s=>ht(s)+"<div class='hr' style='margin-top:8px'><span style='color:#84918a'>"+fmt(s.old)+" → <strong class='hn big'>"+fmt(s.now)+"</strong></span><span class='delta'>+"+fmt(s.delta)+"</span></div>")+"</div>"+(d.growth.length?"<div class='hc'>"+hh("上達した曲")+hl("growth",d.growth,hline)+"</div>":"")+"</section><section><h2>実力</h2><div class='hc stable'>"+hh("安定して歌える曲")+hl("stable",d.stable,s=>hrange(s,lo,hi))+"</div><div class='hc'>"+hh("レパートリーの得点分布")+hdist(d.all)+"</div></section><section><h2>選曲の傾向</h2><div class='hc'>"+hh("アーティスト・曲の割合")+hdonut(d.all)+"</div></section></div>"}
function bindHome(){if(state.page!=="home")return;const redraw=()=>{hs.scroll=window.scrollY;render();window.scrollTo(0,hs.scroll)};
app.querySelectorAll("[data-hf]").forEach(b=>b.onclick=()=>{const k=b.dataset.hf;hs.open[k]=!hs.open[k];if(k==="artists"&&!hs.open[k])hs.artist=null;redraw()});
app.querySelectorAll("[data-hmode]").forEach(b=>b.onclick=()=>{hs.mode=b.dataset.hmode;if(hs.artist==="__home_other__")hs.artist=null;redraw()});
app.querySelectorAll("[data-ha]").forEach(b=>{b.onclick=()=>{const a=b.dataset.ha;hs.artist=hs.artist===a?null:a;redraw()};if(b.tagName.toLowerCase()!=="button")b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();b.onclick()}}});
app.querySelectorAll("[data-hclear]").forEach(b=>b.onclick=()=>{hs.artist=null;redraw()});
app.querySelectorAll("[data-htip]").forEach(b=>{b.onclick=()=>{const o=app.querySelector("[data-hout='"+b.dataset.htip+"']");if(o)o.textContent=b.dataset.hv};b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();b.onclick()}}});
}

const rankingState={mode:"song",sort:{song:"max",artist:"max"},expanded:null};
function rankStats(r){return {...r,avg:averageScore(r.records),count:r.records.length,unique:new Set(r.records.map(x=>x.song)).size,date:bestDate(r)}}
function rankItems(items,sort){return items.slice().sort((a,b)=>b[sort]-a[sort]||String(a.song||a.artist).localeCompare(String(b.song||b.artist),"ja")||a.artist.localeCompare(b.artist,"ja"))}
function rankingRow(r,i,mode,sort,child=false){
  const parent=mode==="artist"&&!child,open=parent&&rankingState.expanded===r.artist,active=k=>sort===k?" is-metric":"";
  const meta=parent?r.unique+"曲":child?"":rankEscape(r.artist);
  const name=rankEscape(parent?r.artist:r.song);
  const tag=parent?"button":"div",attrs=parent?" type='button' data-rank-artist='"+rankEscape(r.artist)+"' aria-expanded='"+open+"'":"";
  return "<"+tag+" class='ranking-row"+(parent?" ranking-parent":"")+(open?" is-open":"")+(child?" ranking-child":"")+"'"+attrs+"><span class='ranking-position'>"+(child?"":i+1)+"</span><b class='ranking-title'>"+name+(parent?" <span class='ranking-chevron' aria-hidden='true'>"+(open?"⌃":"⌄")+"</span>":"")+"</b><strong class='ranking-max"+active("max")+"'>"+fmt(r.max)+"</strong><strong class='ranking-avg"+active("avg")+"'>"+fmt(r.avg)+"</strong><small class='ranking-meta'>"+meta+"</small><small class='ranking-date'>"+displayDate(r.date)+"</small><small class='ranking-count"+active("count")+"'>"+r.count+"回</small></"+tag+">";
}
function rankings(){
  const mode=rankingState.mode,sort=rankingState.sort[mode],items=dashboardCache.ranks[mode][sort];
  if(rankingState.expanded!==null&&!artists.some(a=>a.artist===rankingState.expanded))rankingState.expanded=null;
  const options=(list,value,attr)=>list.map(([key,label])=>"<button type='button' "+attr+"='"+key+"' aria-pressed='"+(value===key)+"' class='"+(value===key?"is-selected":"")+"'>"+label+(attr==="data-rank-sort"&&value===key?" <span aria-hidden='true'>↓</span>":"")+"</button>").join("");
  return header("ランキング")+"<section class='ranking-controls'><div class='ranking-modes' aria-label='ランキングの種類'>"+options([["song","曲別"],["artist","アーティスト別"]],mode,"data-rank-mode")+"</div><div class='ranking-sorts' aria-label='並び替え'>"+options([["max","最高得点"],["avg","平均点"],["count","回数"]],sort,"data-rank-sort")+"</div></section><section class='ranking-table'><div class='ranking-head'><span>順位</span><span>"+(mode==="song"?"曲":"アーティスト")+"</span><span class='"+(sort==="max"?"is-metric":"")+"'>最高得点</span><span class='"+(sort==="avg"?"is-metric":"")+"'>平均点</span></div>"+items.map((r,i)=>rankingRow(r,i,mode,sort)+(mode==="artist"&&rankingState.expanded===r.artist?dashboardCache.artistSongs.get(r.artist)[sort].map((s,j)=>rankingRow(s,j,mode,sort,true)).join(""):"")).join("")+"</section>";
}
function bindRanking(){
  app.querySelectorAll("[data-rank-mode]").forEach(b=>b.onclick=()=>{rankingState.mode=b.dataset.rankMode;render()});
  app.querySelectorAll("[data-rank-sort]").forEach(b=>b.onclick=()=>{rankingState.sort[rankingState.mode]=b.dataset.rankSort;render()});
  app.querySelectorAll("[data-rank-artist]").forEach(b=>b.onclick=()=>{rankingState.expanded=rankingState.expanded===b.dataset.rankArtist?null:b.dataset.rankArtist;render()});
}
function chart(rs,byDate=false,average=averageScore(rs)){
  if(!rs.length)return "";
  let lo=Math.floor(Math.min(average,...rs.map(r=>r.score))-1),hi=Math.ceil(Math.max(average,...rs.map(r=>r.score))+1),w=320,h=150,p=24,x=i=>p+i*(w-p*2)/Math.max(1,rs.length-1),y=s=>h-p-(s-lo)/(hi-lo)*(h-p*2),pts=rs.map((r,i)=>x(i)+","+y(r.score)).join(" ");
  const averageY=y(average),gridMid=Math.abs(averageY-h/2)>4?"<line class='grid' x1='"+p+"' y1='"+(h/2)+"' x2='"+(w-p)+"' y2='"+(h/2)+"'/>":"";
  const averageLine="<line class='chart-average-line' x1='"+p+"' y1='"+averageY+"' x2='"+(w-p)+"' y2='"+averageY+"'/><text class='chart-average-label' x='"+(w-p+3)+"' y='"+averageY+"' dominant-baseline='middle'>平均</text>";
  return "<div class='chart'><svg viewBox='0 0 "+w+" "+h+"' role='group' aria-label='"+(byDate?"日別平均点":"得点推移")+"、平均 "+fmt(average)+"点'><line class='grid' x1='"+p+"' y1='"+p+"' x2='"+(w-p)+"' y2='"+p+"'/>"+gridMid+"<line class='grid' x1='"+p+"' y1='"+(h-p)+"' x2='"+(w-p)+"' y2='"+(h-p)+"'/>"+averageLine+"<polyline class='trend' points='"+pts+"'/>"+rs.map((r,i)=>"<g class='chart-point' role='button' tabindex='0' aria-pressed='false' aria-label='"+(byDate?rankEscape(displayDate(r.date))+" 平均点":(i+1)+"回目")+" "+fmt(r.score)+"点' data-chart-score='"+fmt(r.score)+"' data-chart-x='"+x(i)+"' data-chart-y='"+y(r.score)+"'><circle class='point-hit' cx='"+x(i)+"' cy='"+y(r.score)+"' r='16'/><circle class='point' cx='"+x(i)+"' cy='"+y(r.score)+"' r='3'/></g><text class='axis' x='"+x(i)+"' y='"+(h-5)+"' text-anchor='middle'>"+(byDate?((i===0||i===rs.length-1||i%Math.max(1,Math.ceil(rs.length/5))===0)?rankEscape(r.date.slice(5).replace("-","/")):""):(i+1))+"</text>").join("")+"<g class='chart-tooltip' visibility='hidden' pointer-events='none'><rect width='70' height='23' rx='6'/><text x='35' y='15.5' text-anchor='middle'></text></g></svg></div>"
}
function bindChart(){
  const svg=app.querySelector(".chart svg");if(!svg)return;
  const points=[...svg.querySelectorAll(".chart-point")],tip=svg.querySelector(".chart-tooltip");
  const select=point=>{points.forEach(p=>{p.classList.toggle("is-selected",p===point);p.setAttribute("aria-pressed",String(p===point))});const x=Number(point.dataset.chartX),y=Number(point.dataset.chartY);tip.setAttribute("transform","translate("+Math.max(1,Math.min(249,x-35))+" "+Math.max(1,y-27)+")");tip.querySelector("text").textContent=point.dataset.chartScore;tip.setAttribute("visibility","visible")};
  svg.addEventListener("click",e=>{const target=e.target.closest(".chart-point");if(!target)return;const matrix=svg.getScreenCTM();if(!matrix){select(target);return}const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const pos=p.matrixTransform(matrix.inverse());const nearest=points.reduce((a,b)=>Math.hypot(Number(a.dataset.chartX)-pos.x,Number(a.dataset.chartY)-pos.y)<=Math.hypot(Number(b.dataset.chartX)-pos.x,Number(b.dataset.chartY)-pos.y)?a:b);select(nearest)});
  points.forEach(p=>p.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select(p)}}));
}
function pickerOptions(op,selected,query=""){let q=query.trim().toLocaleLowerCase("ja"),rows=op.filter(x=>!q||(x.song+" "+x.artist).toLocaleLowerCase("ja").includes(q)),groups=rows.reduce((a,x)=>{(a[x.artist]??=[]).push(x);return a},Object.create(null));return Object.keys(groups).sort((a,b)=>a.localeCompare(b,"ja")).map(a=>"<section class='artist-group'><h3>"+rankEscape(a)+"</h3>"+groups[a].slice().sort((x,y)=>x.song.localeCompare(y.song,"ja")).map(x=>{let yes=selected&&selected.artist===x.artist&&selected.song===x.song;return "<button class='select-option "+(yes?"selected":"")+"' data-song='"+rankEscape(JSON.stringify([x.artist,x.song]))+"'><span class='select-check'>"+(yes?"✓":"")+"</span><span>"+rankEscape(x.song)+"</span></button>"}).join("")+"</section>").join("")||"<p class='picker-empty'>該当する曲がありません</p>"}
const analysisScopeFlags={all:false,artist:false,song:true};
const analysisState={scope:"song",artist:null,expanded:null};
const analysisKey=s=>JSON.stringify([s.artist,s.song]);
function analysisRedraw(){const scroll=window.scrollY;render();window.scrollTo(0,scroll)}
function artistPickerOptions(options,selected,query=""){
 const q=query.trim().toLocaleLowerCase("ja");
 return options.filter(a=>!q||a.toLocaleLowerCase("ja").includes(q)).map(a=>{
  const yes=a===selected;
  return "<button type='button' class='select-option "+(yes?"selected":"")+"' data-analysis-artist='"+rankEscape(a)+"'><span class='select-check'>"+(yes?"✓":"")+"</span><span>"+rankEscape(a)+"</span></button>";
 }).join("")||"<p class='picker-empty'>該当するアーティストがありません</p>";
}
function analysisPicker(scope,selected,options){
 const song=scope==="song";
 const title=song?selected.song:selected;
 const subtitle=song?"<small>"+rankEscape(selected.artist)+"</small>":"";
 const picker=song?pickerOptions(options,selected):artistPickerOptions(options,selected);
 return "<section class='detail-select analysis-select'><label>"+(song?"曲":"アーティスト")+"を選択</label><div class='custom-select'><button type='button' class='select-trigger' id='songTrigger' aria-expanded='false' aria-controls='analysisPickerMenu'><span class='selected-song'><b>"+rankEscape(title)+"</b>"+subtitle+"</span><span class='trigger-chevron'>⌄</span></button><div class='select-menu' id='analysisPickerMenu'><div class='song-search-wrap'><input id='songSearch' type='search' placeholder='"+(song?"曲名・アーティストを検索":"アーティストを検索")+"' aria-label='"+(song?"曲名・アーティストを検索":"アーティストを検索")+"'></div><div id='songOptions'>"+picker+"</div></div></div></section>";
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
 const primary=one?"<div><small>得点</small><strong>"+fmt(rows[0].score)+"</strong></div>":scope==="song"?"<div><small>最高得点</small><strong>"+fmt(s.max)+"</strong></div><div><small>平均点</small><strong>"+fmt(s.avg)+"</strong></div>":"<div><small>平均点</small><strong>"+fmt(selection.avg)+"</strong></div><div><small>曲数</small><strong>"+selection.unique+"<small style='display:inline'> 曲</small></strong></div>";
 const unique=one&&scope!=="song"?"<span>曲数 "+selection.unique+"曲</span>":"";
 html+="<section class='detail-summary'><div class='summary-scores"+(one?" analysis-single-score":"")+"'>"+primary+"</div><div class='analysis-summary-meta'><span>歌った回数 "+rows.length+"回</span>"+unique+"</div></section>";
 if(!one)html+="<section class='section'><h2>"+(scope==="song"?"得点推移":"日別平均点")+"</h2>"+(selection.chart||"<p class='analysis-note'>日付のある履歴がありません。</p>")+"</section>";
 html+=KaraokeAnalysis.panel(model,scope,analysisState.expanded)+KaraokeAnalysis.practicePanel(model);
 if(scope==="song"){
  html+="<section class='section'><h2>履歴</h2><div class='detail-list'><div class='detail-list-head'><span>日付</span><span>回数</span><span>得点</span></div>"+s.detailRows.map(({r,i})=>"<div class='detail-record'><span class='detail-date'>"+rankEscape(displayDate(r.date))+"</span><span>"+(i+1)+"回目</span><b>"+fmt(r.score)+"</b></div>").join("")+"</div></section>";
 }
 return html;
}
function bindSongs(){
 app.querySelectorAll("[data-song]").forEach(b=>b.onclick=()=>{state.selected=songs.find(s=>analysisKey(s)===b.dataset.song);analysisState.expanded=null;analysisRedraw()});
 app.querySelectorAll("[data-analysis-artist]").forEach(b=>b.onclick=()=>{analysisState.artist=b.dataset.analysisArtist;analysisState.expanded=null;analysisRedraw()});
}
function bindAnalysis(){
 if(state.page!=="detail")return;
 app.querySelectorAll("[data-analysis-scope]").forEach(b=>b.onclick=()=>{if(!analysisScopeFlags[b.dataset.analysisScope]||analysisState.scope===b.dataset.analysisScope)return;analysisState.scope=b.dataset.analysisScope;analysisState.expanded=null;analysisRedraw()});
 const trigger=app.querySelector("#songTrigger"),search=app.querySelector("#songSearch"),opts=app.querySelector("#songOptions");
 if(trigger)trigger.onclick=()=>trigger.setAttribute("aria-expanded",String(trigger.parentElement.classList.toggle("open")));
 if(search&&opts)search.oninput=()=>{
  opts.innerHTML=analysisState.scope==="artist"?artistPickerOptions(dashboardCache.analysisArtists,analysisState.artist,search.value):pickerOptions(dashboardCache.detailOptions,state.selected||dashboardCache.detailOptions[0],search.value);
  bindSongs();
 };
 bindSongs();
 app.querySelectorAll("[data-analysis-metric]").forEach(b=>b.onclick=()=>{const k=b.dataset.analysisMetric;analysisState.expanded=analysisState.expanded===k?null:k;analysisRedraw();app.querySelector("[data-analysis-metric='"+k+"']")?.focus({preventScroll:true})});
}

const historyState={open:null,hiddenOpen:null,hidden:false,swiped:null,detail:null,pending:null,notice:"",error:false};
function historyHomeLink(date){
  if(!date)return hh("前回のカラオケ",date);
  return "<div class='hr home-history-link' role='button' tabindex='0' data-history-date='"+hx(date)+"'><h3>前回のカラオケ</h3><span class='date'>"+hx(displayDate(date))+"<span class='home-history-chevron' aria-hidden='true'>›</span></span></div>";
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
  const action="<button type='button' class='account-trigger history-view-trigger' data-history-view>"+(hidden?"戻る":"非表示 "+hiddenRecords.length+"件")+"</button>";
  const notice="<p id='history-notice' role='status' class='history-notice"+(historyState.error?" is-error":"")+"'>"+hx(historyState.notice)+"</p>";
  return header(hidden?"非表示の履歴":"履歴",action)+notice+"<section class='history-list'>"+(groups.length?groups.map(g=>{
    const open=historyState[key]?.has(g.date);
    return "<article class='history-card'><button type='button' class='history-day' data-history-toggle='"+hx(g.date)+"' aria-expanded='"+Boolean(open)+"'><span class='history-day-label'><b>"+(g.date==="unknown"?"日付不明":hx(displayDate(g.date)))+"</b><small>"+g.rows.length+"回</small></span><span class='history-day-score'><small>最高得点</small><strong>"+fmt(g.max)+"</strong></span><span class='history-chevron' aria-hidden='true'>⌄</span></button>"+(open?"<div class='history-rows'>"+g.rows.map(r=>{
      const id=hx(r.recordId),revealed=historyState.swiped===r.recordId,working=historyState.pending?.recordId===r.recordId,disabled=!!historyState.pending||!revealed;
      return "<div class='history-swipe"+(revealed?" is-open":"")+"' data-history-record='"+id+"'><button type='button' class='history-action"+(hidden?" is-restore":"")+"' data-history-action='"+id+"' aria-hidden='"+!revealed+"' "+(disabled?"disabled":"")+">"+(working?"更新中…":hidden?"再表示":"非表示")+"</button><button type='button' class='history-row history-front' data-history-front='"+id+"' aria-expanded='"+(historyState.detail===r.recordId)+"' aria-label='"+hx(r.song+" "+r.artist+" "+fmt(r.score)+"点、採点詳細を開く")+"'><span class='history-song'><b>"+hx(r.song)+"</b><small>"+hx(r.artist)+"</small></span><strong class='"+(r.score===g.max?"history-best":"")+"'>"+fmt(r.score)+"</strong></button></div><div class='history-record-detail' data-history-detail='"+id+"' "+(historyState.detail===r.recordId?"":"hidden")+"><p class='analysis-record-title'>"+hx(r.sungAt&&r.date?displayDate(r.date)+" "+new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(r.sungAt)):displayDate(r.date))+"・採点詳細 "+(r.scoringMethod?"／"+hx(r.scoringMethod):"")+"</p>"+KaraokeAnalysis.recordDetail(r)+"<button type='button' class='analysis-history-close' data-detail-close='"+id+"'><span aria-hidden='true'>⌃</span> 閉じる</button></div>";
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
    const nextVersion=await window.KaraokeSetRecordVisibility(id,visible,r.version);
    if(historyState.pending!==pending||allRecords!==snapshot)return;
    if(!Number.isInteger(nextVersion)||nextVersion<=r.version)throw Error("INVALID_VERSION");
    allRecords=allRecords.map(x=>x.recordId===id?{...x,isVisible:visible,version:nextVersion}:x);
    historyState.pending=null;historyState.swiped=null;historyState.detail=null;
    historyState.notice=r.song+"を"+(visible?"再表示":"非表示")+"しました。";
    rebuildDashboard();
    const scroll=window.scrollY;
    render();window.scrollTo(0,scroll);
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
    const go=()=>{hs.scroll=window.scrollY;state.page="history";resetHistoryView();const date=historyDate(link.dataset.historyDate);(historyState.open??=new Set()).add(date);render();window.scrollTo(0,0)};
    link.onclick=go;
    link.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();go()}};
  }
  const view=app.querySelector("[data-history-view]");
  if(view)view.onclick=()=>{historyState.hidden=!historyState.hidden;historyState.swiped=null;historyState.detail=null;historyState.notice="";historyState.error=false;render();window.scrollTo(0,0)};
  app.querySelectorAll("[data-history-toggle]").forEach(b=>b.onclick=()=>{
    const date=b.dataset.historyToggle,scroll=window.scrollY,key=historyOpenKey();
    if(historyState[key].has(date))historyState[key].delete(date);else historyState[key].add(date);
    historyState.swiped=null;historyState.detail=null;render();window.scrollTo(0,scroll);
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

function render(){app.innerHTML="<div class='content'>"+(state.page==="home"?home():state.page==="ranking"?rankings():state.page==="history"?historyPage():detail())+"</div>"+nav();app.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{const previousPage=state.page;if(state.page==="home")hs.scroll=window.scrollY;if(b.dataset.page==="songs"){rankingState.mode="song";state.page="ranking"}else state.page=b.dataset.page;if(state.page==="history"||previousPage==="history")resetHistoryView();render();if(state.page==="home")window.scrollTo(0,hs.scroll);else if(state.page==="history"&&previousPage!=="history")window.scrollTo(0,0)});bindRanking();bindChart();bindHome();bindHistory();bindAnalysis();const settings=app.querySelector("[data-account]");if(settings)settings.onclick=()=>window.KaraokeOpenSettings?.()}
// The RPC returns registration order (newest-first for the initial import).
// Adapt authorized rows to the existing dashboard's chronological record shape.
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
function rebuildDashboard(){
  const previous=state.selected;
  records=allRecords.filter(r=>r.isVisible);
  hiddenRecords=allRecords.filter(r=>!r.isVisible);
  const group=key=>[...groupBy(records,key).values()];
  songs=group(analysisKey).map(rs=>rankStats({artist:rs[0].artist,song:rs[0].song,records:rs,max:Math.max(...rs.map(r=>r.score))}));
  artists=group(r=>r.artist).map(rs=>rankStats({artist:rs[0].artist,records:rs,max:Math.max(...rs.map(r=>r.score))}));
  const sorted=items=>Object.fromEntries(["max","avg","count"].map(key=>[key,rankItems(items,key)]));
  const songsByArtist=groupBy(songs,s=>s.artist);
  const artistSongs=new Map(artists.map(a=>[a.artist,sorted(songsByArtist.get(a.artist)||[])]));
  const home=homeData(records),donut={plays:hgroups(home.all,true),songs:hgroups(home.all,false)};
  const detailOptions=songs.slice().sort((x,y)=>x.artist.localeCompare(y.artist,"ja")||x.song.localeCompare(y.song,"ja"));
  for(const s of detailOptions){
    s.chartHtml=s.records.length>1?chart(s.records,false,s.avg):"";s.analysisModel=KaraokeAnalysis.songModel(s.records);
    s.detailRows=s.records.map((r,i)=>({r,i})).sort((a,b)=>String(b.r.date||"").localeCompare(String(a.r.date||""))||b.i-a.i);
  }
  const analysisGroup=(ss,rs)=>{const days=KaraokeAnalysis.daily(rs),avg=rs.length?averageScore(rs):0;return {model:KaraokeAnalysis.aggregate(ss.map(s=>s.analysisModel)),rows:rs,avg,unique:ss.length,chart:days.length?chart(days,true,avg):""}};
  const analysisArtists=artists.map(a=>a.artist).sort((a,b)=>a.localeCompare(b,"ja"));
  const analysisByArtist=new Map();
  let analysisAll;
  const getArtistAnalysis=artist=>{if(!analysisByArtist.has(artist)){const a=artists.find(x=>x.artist===artist);if(a)analysisByArtist.set(artist,analysisGroup(songsByArtist.get(artist)||[],a.records))}return analysisByArtist.get(artist)};
  const getAllAnalysis=()=>analysisAll??(analysisAll=analysisGroup(songs,records));
  if(!analysisArtists.includes(analysisState.artist))analysisState.artist=analysisArtists[0]??null;
  dashboardCache={analysisArtists,getArtistAnalysis,getAllAnalysis,home,bins:hbins(home.all),donut,donutTotal:{plays:donut.plays.reduce((a,g)=>a+g.v,0),songs:donut.songs.reduce((a,g)=>a+g.v,0)},stableLo:home.stable.length?Math.max(0,Math.floor(Math.min(...home.stable.map(s=>s.min)))-1):0,stableHi:home.stable.length?Math.min(100,Math.ceil(Math.max(...home.stable.map(s=>s.max5)))+1):100,ranks:{song:sorted(songs),artist:sorted(artists)},artistSongs,detailOptions,history:historyData(records),hiddenHistory:historyData(hiddenRecords)};
  state.selected=(previous&&songs.find(x=>x.artist===previous.artist&&x.song===previous.song))||songs.filter(x=>x.records.length>1).slice().sort((a,b)=>b.max-a.max)[0]||songs.slice().sort((a,b)=>b.max-a.max)[0];
}
function setRecords(input){
  allRecords=adaptRecords(input);
  historyState.pending=null;historyState.swiped=null;historyState.detail=null;
  rebuildDashboard();render();
}
function clearRecords(){
  allRecords=[];records=[];hiddenRecords=[];songs=[];artists=[];dashboardCache=null;state.page="home";state.selected=null;
  hs.open={};hs.mode="plays";hs.artist=null;hs.scroll=0;
  rankingState.mode="song";rankingState.sort={song:"max",artist:"max"};rankingState.expanded=null;
  historyState.open=null;historyState.hiddenOpen=null;historyState.pending=null;analysisState.scope="song";analysisState.artist=null;analysisState.expanded=null;resetHistoryView();app.replaceChildren();
}
window.KaraokeDashboard={setRecords,clearRecords};

