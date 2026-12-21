const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),{guestProjection}=require('../guest-projection.js');
test('guest renders all public tabs without private history or dates',()=>{
 const app={replaceChildren(){},querySelector(){return null},querySelectorAll(){return []}};
 const ctx=vm.createContext({document:{querySelector:()=>app},window:{},KaraokeAnalysis:analysis});
 for(const file of ['dashboard-core.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),ctx);
 vm.runInContext('render=()=>{}',ctx);
 const rows=Array.from({length:12},(_,i)=>({id:'PRIVATE-'+i,registration_no:i+1,is_visible:i!==11,artist:'Artist',title:i===11?'PRIVATE-SONG':'Song',score:80+i,date_precision:'date',sung_date:'2026-12-'+String(i+1).padStart(2,'0')}));
 ctx.payload={displayName:'<Guest>',dashboard:guestProjection(core.computeRecords(core.adaptRecords(rows),analysis))};
 vm.runInContext('setGuestDashboard(payload)',ctx);
 for(const page of ['home','ranking','detail']){
  ctx.page=page;
  const html=vm.runInContext('state.page=page;renderPageContent()+nav()',ctx);
  assert.ok(html.includes('&lt;Guest&gt;のカラオケログ'));
  assert.doesNotMatch(html,/PRIVATE-|2026-12-|最近の活動|練習ポイント|data-account|data-page=['"]history/);
 }
 assert.equal(vm.runInContext('allRecords.length',ctx),0);
});
