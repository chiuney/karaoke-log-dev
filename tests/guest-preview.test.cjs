const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),guestAnalysis=require('../guest-analysis.js'),projection=require('../guest-projection.js');
test('private/public owner preview uses the same guest renderer and restores owner state',()=>{
 const app={replaceChildren(){},querySelector(){return null},querySelectorAll(){return []}};
 const ctx=vm.createContext({document:{querySelector:()=>app},window:{scrollTo(){}},KaraokeAnalysis:analysis,KaraokeGuestAnalysis:guestAnalysis,KaraokeGuestProjection:projection});
 for(const file of ['dashboard-core.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),ctx);
 const rows=Array.from({length:15},(_,i)=>({id:'PRIVATE-'+i,registration_no:i+1,is_visible:i!==14,artist:'Artist',title:i===14?'PRIVATE-HIDDEN':i%2?'Song':'Second',score:88,date_precision:'date',sung_date:'2026-12-'+String(i+1).padStart(2,'0'),scoring_method:'分析採点マスター',scoring_details:{pitch:35,stability:26,long_tone:9,dynamics:14,technique:4}}));
 ctx.rows=rows;ctx.publicPayload={displayName:'Test',dashboard:projection.guestProjection(core.computeRecords(core.adaptRecords(rows.filter(r=>r.is_visible)),guestAnalysis))};
 const run=s=>vm.runInContext(s,ctx);
 run('setGuestDashboard(publicPayload)');
 const publicHtml={};for(const page of ['home','ranking','detail']){ctx.page=page;publicHtml[page]=run('state.page=page;renderPageContent()+nav()').replace(/<button[^>]*data-targets[\s\S]*?<\/button>/,'')}
 for(const isPublic of [false,true]){
  ctx.isPublic=isPublic;run('setRecords(rows); state.page="history";rankingState.query="saved";homeState.open={test:true};');
  assert.equal(run('openGuestPreview("Test",isPublic)'),true);assert.equal(run('state.page'),'home');assert.equal(run('allRecords.length'),0);
  assert.match(app.innerHTML,/ゲスト表示中/);assert.match(app.innerHTML,/data-preview-exit/);assert.equal(app.innerHTML.includes('公開した場合の表示'),!isPublic);
  for(const page of ['home','ranking','detail']){ctx.page=page;const html=run('state.page=page;renderPageContent()+nav()');assert.equal(html,publicHtml[page]);assert.doesNotMatch(html,/PRIVATE-|2026-12-|data-account|data-targets|data-page=['"]history/)}
  assert.equal(run('closeGuestPreview()'),true);assert.equal(run('state.page'),'history');assert.equal(run('allRecords.length'),15);assert.equal(run('rankingState.query'),'saved');assert.equal(run('homeState.open.test'),true);
 }
});
