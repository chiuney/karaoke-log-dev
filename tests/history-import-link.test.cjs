const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),guestAnalysis=require('../guest-analysis.js');
const {ownerProjection}=require('../owner-projection.js'),{guestProjection}=require('../guest-projection.js');
const fixture=[
 {id:'visible',title:'Sample',artist:'Example',score:90,is_visible:true,date_precision:'date',sung_date:'2026-12-01',registration_no:1,version:1},
 {id:'hidden',title:'Hidden',artist:'Example',score:85,is_visible:false,date_precision:'date',sung_date:'2026-12-02',registration_no:2,version:1}
];
const importClass=/\bhistory-import-link\b/;
const normalLink=/<a class='account-trigger history-import-link' href='import-unified\.html\?v=8'>採点履歴の取り込み<span aria-hidden='true'>›<\/span><\/a>/;
function harness(rows=fixture){
 let html='',historyView=null,info=null,explanation=null;
 const app={
  hidden:false,
  get innerHTML(){return html},
  set innerHTML(value){html=value;historyView=value.includes('data-history-view')?{}:null;info=value.includes("id='hiddenHistoryInfo'")?{expanded:'false',getAttribute(){return this.expanded},setAttribute(_k,v){this.expanded=v}}:null;explanation=info?{hidden:true}:null},
  querySelector:sel=>sel==='[data-history-view]'?historyView:sel==='#hiddenHistoryInfo'?info:sel==='#hiddenHistoryExplanation'?explanation:null,
  querySelectorAll:()=>[],
  replaceChildren(){this.innerHTML=''}
 };
 const ctx=vm.createContext({document:{querySelector:()=>app},scrollY:0,scrollTo(_x,y){ctx.scrollY=y},
  localStorage:{getItem:()=>null},KaraokeAnalysis:analysis,KaraokeGuestAnalysis:guestAnalysis,KaraokeGuestProjection:{guestProjection}});
 ctx.window=ctx;
 for(const file of ['dashboard-core.js','owner-projection.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),ctx);
 const run=source=>vm.runInContext(source,ctx);
 function owner(input){
  const records=core.adaptRecords(input);
  ctx.payload=ownerProjection(records,core.computeRecords(records,analysis));
  run('setOwnerDashboard(payload,"test-owner")');
 }
 function guest(input){
  ctx.payload={displayName:'Guest',dashboard:guestProjection(core.computeRecords(core.adaptRecords(input).filter(r=>r.isVisible),guestAnalysis))};
  run('setGuestDashboard(payload)');
 }
 owner(rows);
 return {run,owner,guest,html:()=>html,navigate:page=>{ctx.page=page;run('navigateToPage(page)')},toggle:()=>historyView.onclick(),info:()=>info,explanation:()=>explanation};
}

test('owner normal history adds exactly one native link before the existing hidden-history control',()=>{
 const h=harness();h.navigate('history');const html=h.html();
 const row=html.match(/<div class='history-view-nav'>(.*?)<\/div>/)[1];
 assert.match(row,normalLink);
 assert.match(row,/<button type='button' class='account-trigger history-view-trigger' data-history-view>非表示の履歴 ›<\/button>$/);
 assert.ok(row.indexOf('history-import-link')<row.indexOf('data-history-view'));
 assert.equal((html.match(/history-import-link/g)||[]).length,1);
 assert.doesNotMatch(row,/first=1|target=|onclick=|javascript:/);
 assert.match(html,/data-history-front='visible'/);
});

test('hidden history keeps back control and toggles explanation; normal history restores the link',()=>{
 const h=harness();h.navigate('history');h.toggle();
 assert.ok(h.run('historyState.hidden'));
 assert.doesNotMatch(h.html(),importClass);
 assert.match(h.html(),/<div class='history-view-nav hidden-history-nav'><button type='button' class='account-trigger history-view-trigger' data-history-view>‹ 戻る<\/button><button type='button' class='ranking-info' id='hiddenHistoryInfo' aria-expanded='false' aria-controls='hiddenHistoryExplanation'>非表示について/);
 assert.match(h.html(),/<p class='ranking-explanation' id='hiddenHistoryExplanation' hidden>非表示にした履歴は通常履歴・集計・分析から除外されます。削除ではなく、再表示できます。<\/p>/);
 assert.equal(h.explanation().hidden,true);
 h.info().onclick();assert.equal(h.info().expanded,'true');assert.equal(h.explanation().hidden,false);
 h.info().onclick();assert.equal(h.info().expanded,'false');assert.equal(h.explanation().hidden,true);
 assert.match(h.html(),/data-history-front='hidden'/);
 h.toggle();
 assert.equal(h.run('historyState.hidden'),false);
 assert.match(h.html(),normalLink);
});

test('owner with only hidden records still sees normal-import link in the normal history empty list',()=>{
 const h=harness(fixture.map(row=>({...row,is_visible:false})));
 h.navigate('history');
 assert.match(h.html(),normalLink);
 assert.match(h.html(),/<p class='history-empty'>履歴がありません<\/p>/);
 assert.doesNotMatch(h.html(),/first-import-action|data-history-front=/);
 h.toggle();
 assert.doesNotMatch(h.html(),importClass);
});

test('owner with zero records keeps the existing initial setup path on all four tabs',()=>{
 const h=harness([]);
 for(const page of ['home','ranking','detail','history']){
  h.navigate(page);
  assert.match(h.html(),/<a class='first-import-action' href='import-unified\.html\?v=8&amp;first=1'>採点履歴を取り込む<\/a>/);
  assert.doesNotMatch(h.html(),importClass);
 }
});

test('owner other tabs and guest view do not expose the new link; returning to owner restores it',()=>{
 const h=harness();
 for(const page of ['home','ranking','detail']){
  h.navigate(page);assert.doesNotMatch(h.html(),importClass);
 }
 h.navigate('history');assert.match(h.html(),normalLink);
 h.guest(fixture);
 for(const page of ['home','ranking','detail']){
  h.navigate(page);assert.doesNotMatch(h.html(),/history-import-link|data-page='history'|data-account/);
 }
 h.navigate('history');assert.equal(h.run('state.page'),'detail');
 assert.doesNotMatch(h.html(),importClass);
 h.owner(fixture);h.navigate('history');assert.match(h.html(),normalLink);
 h.run('clearRecords()');assert.equal(h.html(),'');
});

test('owner guest preview (public and private) hides the link and restores normal history',()=>{
 const h=harness();h.navigate('history');
 for(const published of [false,true]){
  assert.equal(h.run('openGuestPreview("Sample Guest",'+published+')'),true);
  for(const page of ['home','ranking','detail']){
   h.navigate(page);assert.doesNotMatch(h.html(),/history-import-link|data-page='history'|data-account/);
  }
  h.navigate('history');assert.equal(h.run('state.page'),'detail');
  assert.equal(h.run('closeGuestPreview()'),true);
  assert.equal(h.run('state.page'),'history');
  assert.match(h.html(),normalLink);
 }
});

test('login gate and existing settings entry remain separate; app and CSS cache keys match',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const gate=html.slice(html.indexOf('<main id="gate"'),html.indexOf('<main id="app"'));
 assert.doesNotMatch(gate,/history-import-link|import-unified\.html/);
 assert.match(html,/<main id="app" class="app-shell" hidden><\/main>/);
 assert.match(html,/<main id="account" class="app-shell settings-shell" hidden>/);
 assert.match(html,/<a class="settings-row" href="import-unified\.html\?v=8">採点履歴の取り込み <span>›<\/span><\/a>/);
 assert.match(html,/auth\.css\?v=admin-cycle-map-v1/);
 assert.match(html,/<script src="app\.js\?v=rev215-shared-video-v1"><\/script>/);
 assert.match(html,/styles\.css\?v=rev215-shared-video-v1/);
 assert.match(html,/prc-synthetic\.css\?v=rev215-shared-video-v1/);
});
