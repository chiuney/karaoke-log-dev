const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const A=require('../analysis.js');
const context=vm.createContext({document:{querySelector:()=>({})},window:{},KaraokeAnalysis:A});
// Keep the December fixtures within the recent-activity window regardless of run date.
vm.runInContext('Date.now=()=>Date.parse("2026-12-11T03:00:00Z")',context);
vm.runInContext(fs.readFileSync(require.resolve('../dashboard-core.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(require.resolve('../app.js'),'utf8'),context);
const run=(source)=>JSON.parse(JSON.stringify(vm.runInContext(source,context)));
const fixture=[
{id:1,artist:'A',title:'Song',score:80,is_visible:true,date_precision:'date',sung_date:'2026-12-01',registration_no:1,version:1},
{id:2,artist:'A',title:'Song',score:90,is_visible:true,date_precision:'date',sung_date:'2026-12-02',registration_no:2,version:1},
{id:3,artist:'B',title:'Song',score:95,is_visible:true,date_precision:'date',sung_date:'2026-12-02',registration_no:3,version:1},
{id:4,artist:'A',title:'Hidden',score:99,is_visible:false,date_precision:'date',sung_date:'2026-12-02',registration_no:4,version:1}
];
context.fixture=fixture;
assert.deepEqual(run('allRecords=adaptRecords(fixture); rebuildDashboard(); [records.length,hiddenRecords.length,songs.length,artists.length]'),[3,1,2,2]);
assert.deepEqual(run('dashboardCache.repertoire.max.map(s=>[s.artist,s.max,s.avg,s.count])'),[['B',95,95,1],['A',90,85,2]]);
assert.deepEqual(run('[dashboardCache.home.plays,dashboardCache.home.best.length,dashboardCache.home.best[0].delta,dashboardCache.home.fresh.length]'),[2,1,10,1]);
assert.deepEqual(run('dashboardCache.history.map(g=>[g.date,g.rows.length,g.max])'),[['2026-12-02',2,95],['2026-12-01',1,80]]);
assert.equal(run('detail().includes("data-analysis-scope")'),false);
assert.equal(run('detail().includes("songTrigger")'),true);
assert.equal(run('analysisScopeFlags.all=true; detail().includes("data-analysis-scope")'),true);
assert.equal(run('analysisScopeFlags.all=false; allRecords=[]; rebuildDashboard(); detail().includes("表示できる履歴がありません")'),true);
console.log('dashboard regression assertions passed');

let aggregateCalls=0;
context.KaraokeAnalysis={...A,aggregate:(...args)=>{aggregateCalls++;return A.aggregate(...args)}};
run('allRecords=adaptRecords(fixture); rebuildDashboard(); true');
assert.equal(aggregateCalls,0);
assert.equal(run('dashboardCache.getAllAnalysis()===dashboardCache.getAllAnalysis()'),true);
assert.equal(aggregateCalls,1);
assert.equal(run('dashboardCache.getArtistAnalysis("A")===dashboardCache.getArtistAnalysis("A")'),true);
assert.equal(aggregateCalls,2);
assert.equal(run('dashboardCache.getArtistAnalysis("B").unique'),1);
assert.equal(aggregateCalls,3);
run('rebuildDashboard(); true');
assert.equal(aggregateCalls,3);
assert.equal(run('dashboardCache.getAllAnalysis().unique'),2);
assert.equal(aggregateCalls,4);
console.log('lazy aggregate cache assertions passed');

assert.deepEqual(run('(()=>{let calls=0,prevented=0;const handler=onActivationKey(()=>calls++);for(const key of ["Enter"," ","Escape","Tab"])handler({key,preventDefault:()=>prevented++});return [calls,prevented]})()'),[2,2]);
console.log('keyboard activation assertions passed');

assert.equal(run('allRecords=adaptRecords(Array.from({length:10},(_,i)=>({...fixture[0],id:i+1,registration_no:i+1,sung_date:"2026-12-"+String(i+1).padStart(2,"0"),score:80+i}))); rebuildDashboard(); dashboardCache.home.growth.length'),1);
assert.equal(run('home().includes("上達した曲")'),true);

assert.equal(run('allRecords=[]; rebuildDashboard(); ["home","ranking","detail","history"].every(page=>{state.page=page;return renderPageContent().includes("採点履歴を取り込む")&&renderPageContent().includes("import-unified.html?v=8&amp;first=1")})'),true);
assert.equal(run('allRecords=adaptRecords([fixture[3]]); rebuildDashboard(); state.page="home"; renderPageContent().includes("first-import-action")'),false);
assert.equal(run('allRecords=adaptRecords(fixture); rebuildDashboard(); state.page="home"; renderPageContent().includes("最近の活動")'),true);
