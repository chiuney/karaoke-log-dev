const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),{guestProjection}=require('../guest-projection.js');
function setup(rows){
 const app={replaceChildren(){},querySelector(){return null},querySelectorAll(){return []}};
 const ctx=vm.createContext({document:{querySelector:()=>app},window:{},KaraokeAnalysis:analysis});
 for(const file of ['dashboard-core.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),ctx);
 vm.runInContext('render=()=>{}',ctx);
 ctx.payload={displayName:'Guest',dashboard:guestProjection(core.computeRecords(core.adaptRecords(rows),analysis))};
 vm.runInContext('setGuestDashboard(payload)',ctx);
 return code=>vm.runInContext(code,ctx);
}
const rows=Array.from({length:12},(_,i)=>({id:'private-'+i,registration_no:i+1,is_visible:i!==11,artist:i<6?'Alpha':i<9?'Beta':'Gamma',title:i<6?'One':i<9?'Two':'Three',score:80+i,date_precision:'date',sung_date:'2026-12-'+String(i+1).padStart(2,'0')}));
test('guest summary and compact selection use visible repertoire and hide growth',()=>{
 const run=setup(rows),html=run('home()');
 assert.match(html,/曲数/);assert.match(html,/アーティスト数/);assert.match(html,/歌った回数/);
 assert.match(html,/90\.000/);assert.match(html,/data-open-analysis/);
 assert.match(html,/Alpha<\/span><span>6回<\/span><span>54\.5%/);
 assert.ok(html.indexOf('guest-summary')<html.indexOf('選曲の傾向'));
 assert.ok(html.indexOf('選曲の傾向')<html.indexOf('<h2>実力'));
 assert.doesNotMatch(html,/<h2>成長|自己ベスト更新|上達した曲|data-hmode/);
 assert.equal(run('dashboardCache.repertoire.max.length'),3);
});
test('expanded detail replaces compact rows and retains mode until target reset',()=>{
 const run=setup(rows);
 const html=run('homeState.guestDetail=true;homeState.mode="songs";home()');
 assert.match(html,/アーティスト・曲の割合/);assert.match(html,/data-hmode/);assert.match(html,/guest-close/);
 assert.doesNotMatch(html,/guest-artist-row/);
 assert.equal(run('homeState.guestDetail=false;home();homeState.mode'),'songs');
 assert.equal(run('setGuestDashboard(payload);homeState.guestDetail'),false);
 assert.equal(run('homeState.mode'),'plays');
});
test('empty guest summary has no invalid navigation or detail toggle',()=>{
 const run=setup([]),html=run('home()');
 assert.match(html,/—/);assert.doesNotMatch(html,/data-open-analysis|data-guest-detail|NaN|Infinity/);
});

test('expanded artist list hides only its guest collapse control',()=>{
 const run=setup(rows);
 const expr='homeExpandableList("artists",[1,2,3,4],String,"アーティスト")';
 assert.match(run(expr),/残り1アーティストを表示/);
 run('homeState.open.artists=true');
 assert.doesNotMatch(run(expr),/data-hf/);
 run('guestName=null');
 assert.match(run(expr),/閉じる/);
});
