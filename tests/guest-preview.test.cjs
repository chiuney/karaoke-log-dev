const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const core=require('../dashboard-core.js'),analysis=require('../analysis.js'),owner=require('../owner-projection.js'),guest=require('../guest-projection.js');
const fixture=Array.from({length:13},(_,i)=>({id:'PRIVATE-ID-'+i,registration_no:i+1,is_visible:i!==12,artist:'Artist',title:i===12?'PRIVATE-SONG':'Song',score:80+i,date_precision:'datetime',sung_date:'2026-12-'+String(i+1).padStart(2,'0'),sung_at:'2026-12-'+String(i+1).padStart(2,'0')+'T13:00:00+09:00',scoring_method:'分析採点マスター',scoring_details:{pitch:32,stability:24,long_tone:8,dynamics:12,technique:4}}));
const model=rows=>core.computeRecords(core.adaptRecords(rows),analysis);
const payload=rows=>owner.ownerProjection(core.adaptRecords(rows),model(rows));
function harness(){
 const app={replaceChildren(){},querySelector(){return null},querySelectorAll(){return []}};
 const ctx=vm.createContext({document:{querySelector:()=>app},window:{},KaraokeAnalysis:analysis});
 for(const file of ['dashboard-core.js','owner-projection.js','guest-projection.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),ctx);
 const run=s=>vm.runInContext(s,ctx);
 run('render=()=>{}');
 return {ctx,run,load(rows=fixture,uid='owner'){ctx.payload=payload(rows);ctx.uid=uid;run('setOwnerDashboard(payload,uid)')},guest(rows=fixture){ctx.guestPayload={displayName:'<Guest>',dashboard:guest.guestProjection(model(rows))};run('setGuestDashboard(guestPayload)')},html(page){ctx.page=page;return run('state.page=page;renderPageContent()+nav()')}};
}
test('preview uses the same public renderer and projection as an actual guest, except its label',()=>{
 const h=harness();h.guest();const actual=['home','ranking','detail'].map(p=>h.html(p));h.load();
 assert.equal(h.run('openGuestPreview("<Guest>")'),true);
 assert.equal(h.run('window.KaraokeDashboard.isGuestPreview()'),true);
 for(const [i,p] of ['home','ranking','detail'].entries()){
  const html=h.html(p);
  assert.equal(html.replace('ゲスト表示（プレビュー）','KARAOKE LOG'),actual[i]);
  assert.doesNotMatch(html,/PRIVATE-|2026-12-|練習ポイント|最近の活動|data-account|data-page=['"]history/);
 }
 assert.equal(h.run('allRecords.length'),0);
 assert.equal(h.run('closeGuestPreview()'),true);
 assert.equal(h.run('previewOwner'),null);
 assert.equal(h.run('allRecords.length'),fixture.length);
 assert.match(h.html('history'),/2026\/12/);
});
test('same-user refresh updates the preview and its return snapshot; account changes clear it',()=>{
 const h=harness();h.load();h.run('openGuestPreview("Owner")');
 h.load(fixture.slice(0,3));
 assert.equal(h.run('window.KaraokeDashboard.isGuestPreview()'),true);
 assert.equal(h.run('songs[0].count'),3);
 h.run('closeGuestPreview()');assert.equal(h.run('allRecords.length'),3);
 h.run('openGuestPreview("Owner")');h.load(fixture.slice(0,1),'other');
 assert.equal(h.run('previewOwner'),null);assert.equal(h.run('guestName'),null);assert.equal(h.run('allRecords.length'),1);
});
test('logout, external guest, and empty owner cannot retain another owner snapshot',()=>{
 const h=harness();h.load();h.run('openGuestPreview("Owner");clearRecords()');
 assert.equal(h.run('previewOwner'),null);assert.equal(h.run('closeGuestPreview()'),false);
 h.load();h.run('openGuestPreview("Owner")');h.guest();
 assert.equal(h.run('previewOwner'),null);assert.equal(h.run('openGuestPreview("Owner")'),false);
 h.load([]);assert.equal(h.run('openGuestPreview("Owner")'),true);
 assert.match(h.html('home'),/ゲスト表示（プレビュー）/);
 assert.equal(h.run('closeGuestPreview()'),true);
 assert.match(h.html('home'),/カラオケの記録を始めよう/);
});
test('share settings copy distinguishes displayed detail and date privacy',()=>{
 const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const share=html.split('<section id="share-settings" hidden>')[1].split('</section>')[0];
 assert.match(share,/ゲストへの公開範囲/);assert.match(share,/歌った日時は公開されず/);assert.match(share,/各回の採点詳細や練習ポイントは本人画面でのみ/);
 assert.ok(html.indexOf('guest-projection.js')<html.indexOf('app.js'));
});
test('target menu switches only the local owner preview and never reveals it to guests',()=>{
 const nodes=new Map(),node=()=>({children:[],append(...xs){this.children.push(...xs)},replaceChildren(){this.children=[]},showModal(){this.open=true},close(){this.open=false}});
 const el=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 let preview=false,redirects=0,blocked=false;
 const window={KaraokeTargets:{createTargets:()=>({list:()=>[]})},KaraokeDashboard:{isGuestPreview:()=>preview},KaraokeOpenGuestPreview:()=>{if(blocked)return false;preview=true;return true},KaraokeCloseGuestPreview:()=>{preview=false;return true}};
 const ctx=vm.createContext({window,document:{getElementById:el,createElement:node},URL,location:{href:'https://example.test/',assign(){redirects++},reload(){redirects++}},localStorage:{},sessionStorage:{getItem:()=>null,removeItem(){throw Error('unexpected storage write')}}});
 vm.runInContext(fs.readFileSync(require.resolve('../target-menu.js'),'utf8').replace('export function','function'),ctx);
 const run=s=>vm.runInContext(s,ctx),choices=()=>el('targets-list').children;
 run('configureTargets({guestMode:false,canOwn:true});window.KaraokeOpenTargets()');
 assert.equal(choices().length,2);assert.equal(choices()[0].disabled,true);
 blocked=true;choices()[1].onclick();assert.equal(el('targets').open,true);assert.match(el('targets-status').textContent,/再試行/);
 blocked=false;choices()[1].onclick();assert.equal(preview,true);assert.equal(el('targets').open,false);
 run('window.KaraokeOpenTargets()');assert.equal(choices()[1].disabled,true);choices()[0].onclick();assert.equal(preview,false);assert.equal(redirects,0);
 run('configureTargets({guestMode:true,canOwn:true});window.KaraokeOpenTargets()');assert.equal(choices().length,1);
 run('configureTargets({guestMode:true,canOwn:false});window.KaraokeOpenTargets()');assert.equal(choices().length,0);
});
