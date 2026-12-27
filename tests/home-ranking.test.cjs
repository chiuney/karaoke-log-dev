const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../analysis.js'),core=require('../dashboard-core.js'),{guestProjection}=require('../guest-projection.js');
const title="Song <&>'\"", artist="B's <name>";
const row=(id,title,artist,score,day,is_visible=true)=>({id,title,artist,score,is_visible,date_precision:'date',sung_date:'2026-12-'+String(day).padStart(2,'0'),registration_no:id,version:1});
const fixture=[
 ...Array.from({length:10},(_,i)=>row(i+1,title,'A',80+i,i+1)),
 row(11,title,artist,95,10),row(12,'Earlier best','C',97,3),row(13,'Earlier best','C',82,10),
 row(14,'Hidden','A',99,10,false)
];
const key=(artist,song)=>JSON.stringify([artist,song]);
const unescapeEntities=value=>value.replace(/&(amp|lt|gt|quot|#39);/g,(_,e)=>({'amp':'&','lt':'<','gt':'>','quot':'"','#39':"'"})[e]);
function harness(input=fixture){
 const win={scrollY:0,scrollTo(_x,y){this.scrollY=y}};
 let markup='',buttons=[];
 const app={
  hidden:false,querySelector:()=>null,
  querySelectorAll(selector){
   const attr=selector.slice(1,-1);
   const field=attr.replace(/^data-/,'').replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
   return buttons.filter(b=>Object.hasOwn(b.dataset,field));
  },
  get innerHTML(){return markup},
  set innerHTML(value){
   markup=value;win.scrollY=0;
   buttons=[...value.matchAll(/<button\b([^>]*)>/g)].map(m=>{
    const dataset={};
    for(const a of m[1].matchAll(/data-([a-z-]+)='([^']*)'/g))dataset[a[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=unescapeEntities(a[2]);
    return {dataset,tagName:'BUTTON'};
   });
  },
  replaceChildren(){this.innerHTML=''}
 };
 const ctx=vm.createContext({document:{querySelector:()=>app,addEventListener(){}},window:win,KaraokeAnalysis:A,input});
 for(const f of ['dashboard-core.js','owner-projection.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+f),'utf8'),ctx);
 const run=src=>vm.runInContext(src,ctx),value=src=>JSON.parse(JSON.stringify(run(src)));
 run('setRecords(input)');
 function nav(page){ctx.targetPage=page;run('navigateToPage(targetPage)')}
 function click(field,v){const b=buttons.find(b=>b.dataset[field]===v);assert.ok(b?.onclick,'bound control '+field+': '+v);b.onclick()}
 return {app,win,run,value,ctx,nav,click,buttons:()=>buttons};
}

test('H01: home links use a full artist/title key for new, improved and stable tracks; direct analysis opens at top',()=>{
 const h=harness();
 const links=h.buttons().map(b=>b.dataset.openAnalysis).filter(Boolean);
 assert.equal(links.filter(x=>x===key('A',title)).length,3); // best, growth, stable
 assert.equal(links.filter(x=>x===key(artist,title)).length,1); // fresh
 assert.doesNotMatch(h.app.innerHTML,/data-open-analysis='[^']*Hidden/);
 assert.match(h.app.innerHTML,/Song &lt;&amp;&gt;&#39;&quot;/);
 h.run('homeState.open.best=true; pageScroll.detail=333;analysisState.expanded="pitch"');
 h.win.scrollY=500;h.click('openAnalysis',key(artist,title));
 assert.equal(h.run('state.page'),'detail');
 assert.deepEqual(h.value('[state.selected.artist,state.selected.song,analysisState.scope,analysisState.expanded]'),[artist,title,'song',null]);
 assert.equal(h.win.scrollY,0);
 h.nav('home');assert.equal(h.win.scrollY,500);assert.equal(h.run('homeState.open.best'),true);
 h.click('openAnalysis',key('A',title));assert.equal(h.run('state.selected.artist'),'A');
});

test('R01: repertoire opens analysis while preserving search, sort and scroll',()=>{
 const h=harness();h.nav('ranking');
 assert.match(h.app.innerHTML,/レパートリー/);
 h.click('rankSort','recent');assert.equal(h.win.scrollY,0);
 h.ctx.query=title;h.run('rankingState.query=query;renderAtScroll(0)');
 h.win.scrollY=221;h.click('openAnalysis',key('A',title));
 assert.equal(h.run('state.selected.artist'),'A');assert.equal(h.win.scrollY,0);
 h.nav('ranking');assert.equal(h.win.scrollY,221);
 assert.deepEqual(h.value('[rankingState.query,rankingState.sort]'),[title,'recent']);
 h.click('openAnalysis',key(artist,title));assert.equal(h.run('state.selected.artist'),artist);
 h.nav('ranking');assert.equal(h.win.scrollY,221);
});

test('H02/H03: accurate empty messages, existing 0-new-song suppression and condition labels',()=>{
 const h=harness([row(1,'Only song','A',80,1),row(2,'Only song','A',79,2)]);
 assert.match(h.app.innerHTML,/<section data-home-growth hidden>/);
 assert.doesNotMatch(h.app.innerHTML,/自己ベスト更新はありません/);
 assert.doesNotMatch(h.app.innerHTML,/5回以上歌った曲がありません|<h3>安定して歌える曲<\/h3>/);
 assert.doesNotMatch(h.app.innerHTML,/<h3>新しく歌った曲<\/h3>|<h3>上達した曲<\/h3>/);
 const growth=harness();
 assert.match(growth.app.innerHTML,/10回以上・直近5回の平均点が前の5回より上昇/);
 assert.match(growth.app.innerHTML,/5回以上・直近5回の最低点が高い順/);
 assert.equal(growth.run('dashboardCache.home.stable.length'),1);
 const hidden=harness([row(3,'Hidden','B',99,3,false)]);
 assert.match(hidden.app.innerHTML,/表示できる歌唱記録がありません/);
 assert.doesNotMatch(hidden.app.innerHTML,/first-import-action|data-open-analysis=/);
});

test('R02: highest and recent-five mean use visible chronological scores; search does not truncate',()=>{
 const h=harness();h.nav('ranking');
 assert.doesNotMatch(h.app.innerHTML,/順位|達成日|アーティスト別|data-rank-mode|data-rank-artist/);
 assert.match(h.app.innerHTML,/3曲/);
 const summary=h.value('dashboardCache.repertoire.max.map(s=>[s.artist,s.max,s.recent,s.count])');
 assert.deepEqual(summary,[['C',97,89.5,2],[artist,95,95,1],['A',89,87,10]]);
 assert.match(h.app.innerHTML,/>87\.000</);
 h.click('rankSort','recent');
 assert.deepEqual(h.value('repertoireItems().map(s=>s.artist)'),[artist,'C','A']);
 assert.equal(h.run('songs.find(s=>s.artist==="A").avg'),84.5);
 const many=harness(Array.from({length:58},(_,i)=>row(i+1,'Song '+i,'A',80,1)));
 many.nav('ranking');assert.equal(many.buttons().filter(b=>b.dataset.openAnalysis).length,58);
});

test('R03: no results differ from all-hidden and zero-record onboarding',()=>{
 const h=harness();h.nav('ranking');h.run('rankingState.query="not found";dashboardCache.repertoireReadingState="ready";renderAtScroll(0)');
 assert.match(h.app.innerHTML,/0 \/ 3曲/);assert.match(h.app.innerHTML,/該当する曲がありません/);
 const hidden=harness([row(1,'Hidden','A',99,1,false)]);
 hidden.nav('ranking');assert.match(hidden.app.innerHTML,/表示できる歌唱記録がありません/);
 assert.doesNotMatch(hidden.app.innerHTML,/first-import-action/);
 assert.doesNotMatch(hidden.app.innerHTML,/data-open-analysis=/);
 const zero=harness([]);zero.nav('ranking');assert.match(zero.app.innerHTML,/採点履歴を取り込む/);
});

test('invalid/hidden keys and stale clicks from other tabs cannot select a song',()=>{
 const h=harness();h.ctx.invalid=key('A','Hidden');
 h.run('openSongAnalysis(invalid)');assert.equal(h.run('state.page'),'home');
 h.nav('history');h.ctx.valid=key('A',title);
 h.run('openSongAnalysis(valid)');assert.equal(h.run('state.page'),'history');
});

test('guest shortcuts remain limited to public projections without owner-only date or history',()=>{
 const h=harness();h.ctx.payload={displayName:'Guest',dashboard:guestProjection(core.computeRecords(core.adaptRecords(fixture),A))};
 h.run('setGuestDashboard(payload)');h.nav('ranking');
 assert.doesNotMatch(h.app.innerHTML,/ranking-date-label|2026\/12\/|data-page='history'|Hidden/);
 h.click('openAnalysis',key(artist,title));assert.equal(h.run('state.selected.artist'),artist);
 assert.doesNotMatch(h.app.innerHTML,/2026\/12\/|data-page='history'|detail-record|練習ポイント/);
 h.nav('home');assert.match(h.app.innerHTML,/data-open-analysis/);
 h.click('openAnalysis',key('A',title));assert.equal(h.run('state.selected.artist'),'A');
 assert.equal(h.run('allRecords.length'),0);
});

test('repertoire sticky group contains only search, sorting, count and column headings, with rows outside',()=>{
 const h=harness();
 const check=()=>{
  h.nav('ranking');
  const markup=h.app.innerHTML;
  const sticky=markup.match(/<div class='ranking-sticky'>([\s\S]*?)<\/div><div class='ranking-table' id='repertoireRows'>/);
  assert.ok(sticky);
  for(const token of ['repertoireSearch','data-rank-sort','repertoireCount','repertoireInfo','ranking-head'])assert.ok(sticky[1].includes(token),token);
  assert.doesNotMatch(sticky[1],/unified-header|data-open-analysis|class='tabs/);
  assert.match(markup,/<\/header><section class='ranking-repertoire'><div class='ranking-sticky'>/);
  assert.match(markup,/<div class='ranking-table' id='repertoireRows'><button/);
  h.nav('home');assert.doesNotMatch(h.app.innerHTML,/ranking-sticky/);
  h.nav('detail');assert.doesNotMatch(h.app.innerHTML,/ranking-sticky/);
 };
 check();
 h.ctx.payload={displayName:'Guest',dashboard:guestProjection(core.computeRecords(core.adaptRecords(fixture),A))};
 h.run('setGuestDashboard(payload)');check();
});

test('repertoire uses document sticky positioning with an opaque safe-area offset below navigation',()=>{
 const css=fs.readFileSync(require.resolve('../styles/ranking.css'),'utf8');
 const sticky=css.match(/\.ranking-sticky\s*\{([^}]+)\}/)[1];
 assert.match(sticky,/position:\s*sticky/);
 assert.match(sticky,/top:\s*env\(safe-area-inset-top,\s*0px\)/);
 assert.match(sticky,/background:\s*var\(--paper\)/);
 assert.doesNotMatch(sticky,/overflow\s*:|position:\s*fixed/);
 const nav=fs.readFileSync(require.resolve('../styles/layout.css'),'utf8');
 assert.ok(Number(sticky.match(/z-index:\s*(\d+)/)[1])<Number(nav.match(/\.tabs\s*\{[^}]*z-index:\s*(\d+)/)[1]));
});
