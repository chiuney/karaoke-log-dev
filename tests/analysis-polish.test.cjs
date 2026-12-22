const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const A=require('../analysis.js'),core=require('../dashboard-core.js'),{guestProjection}=require('../guest-projection.js'),O=require('../owner-projection.js');
const scoring=(values=[34,24,7.5,14,4.5])=>Object.fromEntries(A.metrics.map((m,i)=>[m.key,values[i]]));
function row(i,date,values,extra={}){
 const d=scoring(values);return {id:i,recordId:String(i),date,score:Object.values(d).reduce((a,b)=>a+b,0),scoringMethod:'分析採点マスター',scoringDetails:d,isVisible:true,...extra};
}
const date=i=>'2026-12-'+String(i).padStart(2,'0');

test('owner list uses five fixed square schematics, preserves values, and guest keeps the original 0–100 bars',()=>{
 const model=A.songModel([row(1,date(1))]);
 const html=A.panel(model,'song',null);
 assert.equal((html.match(/class="analysis-metric-icon" viewBox="0 0 34 34" aria-hidden="true"/g)||[]).length,5);
 assert.doesNotMatch(html,/analysis-attainment|aria-expanded="true"|比較なし/);
 assert.match(html,/達成率<\/small>/);
 assert.match(html,/85\.0%<\/strong><small>34\.000 \/ 40点/);
 assert.doesNotMatch(html,/analysis-diagram/);
 assert.match(A.panel(model,'song','pitch'),/analysis-expanded.*練習のコツ.*data-analysis-disclosure="explanation">.*音程とは.*analysis-contrast.*analysis-diagram/);
 assert.match(A.panel(model,'song','technique'),/analysis-expanded.*練習のコツ.*テクニックとは.*ビブラート.*analysis-diagram/);
 const guest=A.panel(model,'song',null,true);
 assert.equal((guest.match(/class="analysis-attainment"/g)||[]).length,5);
 assert.deepEqual([...guest.matchAll(/style="width:([\d.]+)%"/g)].map(m=>Number(m[1])),[85,80,75,14000/150,90]);
 assert.doesNotMatch(guest,/analysis-metric-icon|data-analysis-disclosure|data-analysis-metric/);
 const extreme=A.panel(A.songModel([row(1,date(1),[0,30,0,15,5])]),'song',null);
 assert.match(extreme,/0\.0%<\/strong><small>0\.000 \/ 40点/);assert.match(extreme,/100\.0%<\/strong><small>30\.000 \/ 30点/);
 assert.deepEqual(extreme.match(/<svg class="analysis-metric-icon".*?<\/svg>/g),html.match(/<svg class="analysis-metric-icon".*?<\/svg>/g));
});
test('comparison names the actual earliest/latest windows and their counts, not the preceding window',()=>{
 const model=A.songModel(Array.from({length:12},(_,i)=>row(i+1,date(i+1),[25+i,24,8,12,4])));
 const html=A.panel(model,'song','pitch');
 assert.match(html,/達成率：直近5回の平均/);
 assert.doesNotMatch(html,/analysis-comparison-summary/);
 assert.match(html,/初期5回の平均.*直近5回の平均.*\+7\.000点.*日付のある分析対象を比較.*練習のコツ.*音程とは/);
 assert.match(html,/初期5回の平均 <b>27\.000点<\/b>/);
 assert.match(html,/直近5回の平均 <b>34\.000点<\/b>/);
 assert.match(html,/\+7\.000点/);
});
test('reference comparisons and unavailable comparisons never imply confirmed growth',()=>{
 const same=A.songModel([row(1,date(1)),row(2,date(1)),row(3,date(1)),row(4,date(1))]);
 assert.match(A.panel(same,'song','pitch'),/analysis-reference.*参考比較<\/b>.*analysis-comparison-values.*同日の参考比較/);
 assert.doesNotMatch(A.panel(same,'song','pitch'),/class="analysis-status up"/);
 const sparse=A.songModel([row(1,date(1)),row(2,date(2))]);
 assert.match(A.panel(sparse,'song','pitch'),/参考比較<\/b>.*初回.*最終回.*日付のある記録が少ないため参考比較/);
 assert.match(A.panel(sparse,'song','pitch'),/日付のある記録が少ないため参考比較/);
 const undated=A.songModel([row(1,''),row(2,'')]);
 assert.match(A.panel(undated,'song','pitch'),/日付のある分析対象の記録が2回以上必要/);
 const partial=A.songModel([row(1,date(1)),row(2,date(2),undefined,{scoringMethod:'別方式'})]);
 assert.match(A.panel(partial,'song','pitch'),/達成率：分析対象1回/);
 assert.match(A.panel(partial,'song','pitch'),/分析対象外 1件/);
 const excluded=A.songModel([row(1,date(1),undefined,{scoringMethod:'別方式'})]);
 const empty=A.panel(excluded,'song',null);
 assert.match(empty,/分析できる採点詳細がありません。.*data-analysis-disclosure="quality">.*分析対象外 1件/);
 assert.doesNotMatch(empty,/data-analysis-metric|analysis-metric-icon/);assert.equal(A.practicePanel(excluded),'');
 assert.doesNotMatch(A.panel(excluded,'song',null,true),/分析対象外|data-analysis-disclosure/);
});
test('practice explanations identify actual baselines without promising score gains',()=>{
 const relative=A.songModel([row(1,date(1))]);
 assert.equal(relative.practice.key,'stability');
 assert.match(A.practicePanel(relative),/80\.0%<\/b><small>達成率<\/small>.*その高さを保つことを意識する。.*data-analysis-disclosure="reason">.*選出理由/);
 assert.match(A.practicePanel(relative),/80\.0%（24\.000 \/ 30点）.*中央値 85\.0% との差 5\.0ポイント.*達成率の差×配点/);
 const history=A.songModel(Array.from({length:10},(_,i)=>row(i+1,date(i+1),[35,i<5?27:26,9,14,4])));
 assert.equal(history.practice.key,'stability');
 assert.match(A.practicePanel(history),/1\.000点<\/b><small>項目別の上位3回平均との差<\/small>/);
 assert.match(A.practicePanel(history),/直近5回の平均は26\.000点、項目別上位3回の平均は27\.000点.*得点差が最も大きい/);
 const aggregate=A.aggregate([history,relative]);
 assert.match(A.practicePanel(aggregate),/上位3回平均との差を算出できる曲/);
 assert.doesNotMatch(A.practicePanel(aggregate),/直近\d回の平均は/);
 assert.equal(A.practicePanel(A.songModel([])),'');
});

function records(){
 return [
 {id:'first',title:'Song',artist:'Artist',is_visible:true,score:89.5,date_precision:'datetime',sung_date:date(1),sung_at:'2026-12-01T03:10:00Z',registration_no:1,version:1,scoring_method:'分析採点マスター',scoring_details:{...scoring([35,26,9,14.5,5]),kobushi_count:0,shakuri_count:2}},
 {id:'second',title:'Song',artist:'Artist',is_visible:true,score:90,date_precision:'date',sung_date:date(2),registration_no:2,version:1,scoring_method:'分析採点マスター',scoring_details:{...scoring([36,26,9,14,5]),vibrato_count:7}},
 {id:'no-detail',title:'Song',artist:'Artist',is_visible:true,score:81,date_precision:'date',sung_date:date(3),registration_no:3,version:1},
 {id:'hidden-private',title:'Song',artist:'Artist',is_visible:false,score:100,date_precision:'date',sung_date:date(4),registration_no:4,version:1,scoring_details:scoring([40,30,10,15,5])},
 {id:'different-song',title:'Other',artist:'Artist',is_visible:true,score:90,date_precision:'date',sung_date:date(5),registration_no:5,version:1,scoring_details:scoring([36,26,9,14,5])}
 ];
}
function harness(){
 let nodes={},markup='';
 const node=(k,v)=>({dataset:{[k]:v},focus(){this.focused=true},scrollIntoView(){this.scrolled=true}});
 const app={
  hidden:false,querySelector(selector){const m=selector.match(/^\[data-([^=]+)=['"](.+)['"]\]$/);return m?nodes['[data-'+m[1]+']']?.find(n=>Object.values(n.dataset)[0]===m[2])||null:null},querySelectorAll:selector=>nodes[selector]||[],replaceChildren(){this.innerHTML=''},
  get innerHTML(){return markup},set innerHTML(v){markup=v;nodes={};for(const [attr,key] of [['analysis-record','analysisRecord'],['analysis-record-close','analysisRecordClose'],['analysis-metric','analysisMetric'],['analysis-disclosure','analysisDisclosure']]){
   nodes['[data-'+attr+']']=[...v.matchAll(new RegExp('data-'+attr+'=[\'"]([^\'"]+)[\'"]([^>]*)>','g'))].map(m=>{
    const n=node(key,m[1]);if(attr==='analysis-disclosure'){n.open=/\sopen\b/.test(m[2]);n.summary={};n.querySelector=s=>s==='summary'?n.summary:null;}
    return n;
   });
  }}
 };
 let writes=0;
 const ctx=vm.createContext({document:{querySelector:()=>app},window:{scrollY:13,scrollTo(){},KaraokeSetRecordVisibility(){writes++}},KaraokeAnalysis:A,KaraokeOwnerProjection:O,fixture:records()});
 for(const f of ['dashboard-core.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+f),'utf8'),ctx);
 const run=s=>vm.runInContext(s,ctx);run('setRecords(fixture);navigateToPage("detail")');
 return {ctx,run,app,nodes:()=>nodes,writes:()=>writes,click(id){nodes['[data-analysis-record]'].find(n=>n.dataset.analysisRecord===id).onclick()}};
}
test('owner foldouts are independent, only one row opens, and parent closure clears its explanation',()=>{
 const h=harness();
 const metric=key=>h.app.querySelector('[data-analysis-metric="'+key+'"]');
 const details=kind=>h.app.querySelector('[data-analysis-disclosure="'+kind+'"]');
 const toggle=kind=>{const d=details(kind);assert.ok(d);d.summary.onclick({preventDefault(){}});return d};
 assert.equal(details('quality').open,false);assert.equal(details('reason').open,false);
 toggle('quality');toggle('reason');metric('pitch').onclick();
 assert.equal(metric('pitch').focused,true);assert.equal(details('quality').open,true);assert.equal(details('reason').open,true);assert.equal(details('explanation').open,false);
 toggle('explanation');assert.equal(h.run('analysisState.explanation'),true);
 metric('stability').onclick();assert.equal(h.run('analysisState.expanded'),'stability');assert.equal(details('explanation').open,false);
 assert.equal((h.app.innerHTML.match(/class="analysis-expanded"/g)||[]).length,1);
 toggle('explanation');metric('stability').onclick();assert.equal(details('explanation'),null);
 metric('stability').onclick();assert.equal(details('explanation').open,false);assert.equal(details('reason').open,true);assert.equal(details('quality').open,true);
 toggle('explanation');h.run('setOwnerDashboard(KaraokeOwnerProjection.ownerProjection(allRecords,computeRecords(allRecords,KaraokeAnalysis)))');
 assert.equal(details('explanation').open,true);assert.equal(details('quality').open,true);assert.equal(details('reason').open,true);
 // The same song with a changed recommendation discards only the old reason.
 h.run('fixture=fixture.map(r=>["first","second"].includes(r.id)?{...r,score:86,scoring_details:{pitch:32,stability:27,long_tone:9,dynamics:13.5,technique:4.5}}:r);setRecords(fixture)');
 assert.equal(details('reason').open,false);assert.equal(details('explanation').open,true);assert.equal(details('quality').open,true);
 const stale=details('quality');const staleRow=metric('stability');
 h.run('navigateToPage("home");navigateToPage("detail")');
 assert.equal(h.run('analysisState.expanded'),null);assert.equal(details('quality').open,false);assert.equal(details('reason').open,false);
 stale.ontoggle();staleRow.onclick();assert.equal(h.run('analysisState.quality'),false);assert.equal(h.run('analysisState.expanded'),null);
 toggle('quality');toggle('reason');metric('pitch').onclick();toggle('explanation');
 h.run('navigateToPage("ranking");openSongAnalysis(analysisKey(songs.find(s=>s.song==="Other")))');
 assert.equal(h.run('analysisState.expanded'),null);assert.equal(h.run('analysisState.quality'),false);assert.equal(h.run('analysisState.reason'),null);
 assert.equal(h.writes(),0);
});
test('owner history retains newest-first rows, best score and one expandable record, reuses exact detail renderer',()=>{
 const h=harness();
 assert.deepEqual(h.nodes()['[data-analysis-record]'].map(n=>n.dataset.analysisRecord),['no-detail','second','first']);
 assert.match(h.app.innerHTML,/data-analysis-record='second'[^>]*>.*?<b class='analysis-record-best'>90\.000<\/b>/);
 assert.doesNotMatch(h.app.innerHTML,/hidden-private|採点内訳/);
 h.click('first');
 assert.match(h.app.innerHTML,/2026\/12\/01 12:10・採点詳細/);
 assert.ok(h.app.innerHTML.includes(A.recordDetail(core.adaptRecords(records()).find(r=>r.recordId==='first'))));
 assert.match(h.app.innerHTML,/data-analysis-record='first' aria-expanded='true'/);
 assert.equal(h.nodes()['[data-analysis-record]'].find(n=>n.dataset.analysisRecord==='first').focused,true);
 h.click('second');
 assert.equal((h.app.innerHTML.match(/class='history-record-detail analysis-song-record-detail'/g)||[]).length,1);
 assert.match(h.app.innerHTML,/data-analysis-record='first' aria-expanded='false'/);
 const close=h.nodes()['[data-analysis-record-close]'][0];close.onclick();
 assert.equal(h.run('analysisState.record'),null);assert.doesNotMatch(h.app.innerHTML,/採点内訳/);
 assert.equal(h.nodes()['[data-analysis-record]'].find(n=>n.dataset.analysisRecord==='second').scrolled,true);
 h.click('no-detail');assert.match(h.app.innerHTML,/採点詳細がありません/);
 h.click('no-detail');assert.doesNotMatch(h.app.innerHTML,/採点詳細がありません/);
 assert.equal(h.writes(),0);
});
test('refresh validates selected record; tab, song and log switches clear private detail; guest only sees aggregate bars',()=>{
 const h=harness();h.click('first');
 h.run('setOwnerDashboard(KaraokeOwnerProjection.ownerProjection(allRecords,computeRecords(allRecords,KaraokeAnalysis)))');
 assert.equal(h.run('analysisState.record'),'first');
 h.run('fixture=fixture.map(r=>r.id==="first"?{...r,is_visible:false}:r);setRecords(fixture)');
 assert.equal(h.run('analysisState.record'),null);assert.doesNotMatch(h.app.innerHTML,/data-analysis-record='first'/);
 h.click('second');h.run('navigateToPage("home");navigateToPage("detail")');assert.equal(h.run('analysisState.record'),null);
 h.click('second');const stale=h.nodes()['[data-analysis-record]'].find(n=>n.dataset.analysisRecord==='second');
 h.run('navigateToPage("ranking");openSongAnalysis(analysisKey(songs.find(s=>s.song==="Other")))');
 assert.equal(h.run('analysisState.record'),null);stale.onclick();assert.equal(h.run('analysisState.record'),null);
 h.ctx.guest={displayName:'Guest',dashboard:guestProjection(core.computeRecords(core.adaptRecords(records()),A))};
 h.run('setGuestDashboard(guest);navigateToPage("detail")');
 assert.match(h.app.innerHTML,/analysis-attainment/);
 assert.doesNotMatch(h.app.innerHTML,/data-analysis-record|採点内訳|練習ポイント|hidden-private|2026\/12/);
 stale.onclick();assert.equal(h.run('analysisState.record'),null);
 h.run('clearRecords()');assert.equal(h.run('analysisState.record'),null);
});
