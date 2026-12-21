const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const S=require('../analysis-search.js');
const options=[
 {song:'Run Away',artist:'[Alexandros]'},
 {song:'Native Dancer',artist:'サカナクション'},
 {song:'Station',artist:'テスト'},
 {song:'スパークル',artist:'RADWIMPS'},
 {song:'車輪の唄',artist:'BUMP OF CHICKEN'}
];
test('analysis picker keeps partial original matches and handles kana, width and requested aliases',()=>{
 const matches=q=>options.filter(o=>S.matches(q,[o.song,o.artist])).map(o=>o.song);
 for(const q of ['あれくさんどろす','アレクサン','ＡＬＥＸ','[Alexandros]','ランナウェイ','らんなうぇい','run aw'])assert.deepEqual(matches(q),['Run Away'],q);
 assert.deepEqual(matches('さかな'),['Native Dancer']);
 assert.deepEqual(matches('ｽﾊﾟｰｸ'),['スパークル']);
 assert.deepEqual(matches('車輪'),['車輪の唄']);
 assert.deepEqual(matches(''),options.map(o=>o.song));
 assert.deepEqual(matches('不存在'),[]);
});
test('actual vendored eiyomi supplies generated partial readings to the existing pickers',async()=>{
 const {loadEiyomi}=await import('../vendor/eiyomi/js/src/eiyomi.js');
 const reader=await loadEiyomi();
 const readings=S.buildReadings(options.flatMap(o=>[o.song,o.artist]),reader);
 assert.ok(S.matches('ステー',['Station'],readings));
 assert.ok(S.matches('ねいてぃぶ',['Native Dancer'],readings));
 assert.ok(S.matches('ランアウェイ',['Run Away'],readings));
 assert.ok(S.matches('バンプ',['BUMP OF CHICKEN'],readings));
 assert.ok(!S.matches('ステー',['Station']));
 const ctx=vm.createContext({document:{querySelector:()=>({})},window:{},KaraokeAnalysisSearch:S,options,readings});
 for(const file of ['dashboard-core.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),ctx);
 const run=q=>{ctx.q=q;return vm.runInContext('pickerOptions(options,options[0],q,readings)',ctx)};
 assert.match(run('あれくさんどろす'),/Run Away/);
 assert.doesNotMatch(run('あれくさんどろす'),/Native Dancer/);
 assert.match(run('ランナウェイ'),/Run Away/);
 assert.match(run('ステー'),/Station/);
 assert.match(run('存在しない'),/該当する曲がありません/);
 assert.match(run(''),/selected/);
 assert.match(vm.runInContext('artistPickerOptions(["[Alexandros]","サカナクション"],"[Alexandros]","あれくさん",readings)',ctx),/\[Alexandros\]/);
});
