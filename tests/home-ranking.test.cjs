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

test('R01: song ranking and expanded artist child open analysis while preserving ranking mode, sort, expansion and scroll',()=>{
 const h=harness();h.nav('ranking');
 h.click('rankSort','avg');h.win.scrollY=221;h.click('openAnalysis',key('A',title));
 assert.equal(h.run('state.selected.artist'),'A');assert.equal(h.win.scrollY,0);
 h.nav('ranking');assert.equal(h.win.scrollY,221);assert.equal(h.run('rankingState.sort.song'),'avg');
 h.click('rankMode','artist');h.click('rankSort','count');h.click('rankArtist',artist);
 assert.equal(h.run('state.page'),'ranking');assert.equal(h.run('rankingState.expanded'),artist);
 h.win.scrollY=402;h.click('openAnalysis',key(artist,title));
 assert.equal(h.run('state.selected.artist'),artist);assert.equal(h.win.scrollY,0);
 h.nav('ranking');assert.equal(h.win.scrollY,402);
 assert.deepEqual(h.value('[rankingState.mode,rankingState.sort.artist,rankingState.expanded]'),['artist','count',artist]);
 h.click('rankArtist',artist);assert.equal(h.run('rankingState.expanded'),null);
});

test('H02/H03: accurate empty messages, existing 0-new-song suppression and condition labels',()=>{
 const h=harness([row(1,'Only song','A',80,1),row(2,'Only song','A',79,2)]);
 assert.match(h.app.innerHTML,/自己ベスト更新はありません/);
 assert.match(h.app.innerHTML,/5回以上歌った曲がありません/);
 assert.doesNotMatch(h.app.innerHTML,/<h3>新しく歌った曲<\/h3>|<h3>上達した曲<\/h3>/);
 const growth=harness();
 assert.match(growth.app.innerHTML,/10回以上・直近5回の平均点が前の5回より上昇/);
 assert.match(growth.app.innerHTML,/5回以上・直近5回の最低点が高い順/);
 assert.equal(growth.run('dashboardCache.home.stable.length'),1);
 const hidden=harness([row(3,'Hidden','B',99,3,false)]);
 assert.equal((hidden.app.innerHTML.match(/表示できる曲がありません/g)||[]).length,2);
});

test('R02: displayed date is the date of the highest score, not the last play',()=>{
 const h=harness();h.nav('ranking');
 assert.match(h.app.innerHTML,/<small class='ranking-date-label'>達成日<\/small>/);
 const rendered=h.run('rankingRow(songs.find(s=>s.song==="Earlier best"),0,"song","max")');
 assert.match(rendered,/<small class='ranking-date'>2026\/12\/03<\/small>/);
 assert.doesNotMatch(rendered,/2026\/12\/10/);
 assert.match(rendered,/>97\.000</);
 h.click('rankMode','artist');
 assert.match(h.app.innerHTML,/<small class='ranking-date-label'>達成日<\/small>/);
});

test('R03: all-hidden ranking distinguishes songs/artists; zero records retain import onboarding',()=>{
 const h=harness([row(1,'Hidden','A',99,1,false)]);
 h.nav('ranking');assert.match(h.app.innerHTML,/表示できる曲がありません/);
 assert.doesNotMatch(h.app.innerHTML,/data-open-analysis=/);
 h.click('rankMode','artist');assert.match(h.app.innerHTML,/表示できるアーティストがありません/);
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
