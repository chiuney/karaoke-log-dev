const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../analysis.js'),S=require('../analysis-search.js');
const fixture=[
 {id:1,title:'Station',artist:'Example',score:80,is_visible:true,date_precision:'date',sung_date:'2026-12-01',registration_no:1,version:1},
 {id:2,title:'Station',artist:'Example',score:90,is_visible:true,date_precision:'date',sung_date:'2026-12-02',registration_no:2,version:1},
 {id:3,title:'Run Away',artist:'[Alexandros]',score:94,is_visible:true,date_precision:'date',sung_date:'2026-12-02',registration_no:3,version:1},
 {id:4,title:'Hidden',artist:'Other',score:99,is_visible:false,date_precision:'date',sung_date:'2026-12-02',registration_no:4,version:1}
];
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function harness({prepare=()=>Promise.resolve(new Map([['Station',['ステーション']]]))}={}){
 const listeners={},scroll={scrollY:0,scrollTo(_x,y){this.scrollY=y}};
 const createNode=(extra={})=>({hidden:false,value:'',innerHTML:'',attributes:{},focus(){this.focused=true},blur(){this.blurred=true},setAttribute(k,v){this.attributes[k]=v},...extra});
 let nodes={},markup='',renders=0;
 const app={
  hidden:false,querySelector:key=>nodes[key]??null,querySelectorAll:()=>[],
  get innerHTML(){return markup},
  set innerHTML(value){
   markup=value;renders++;scroll.scrollY=0;nodes={};
   if(value.includes("id='repertoireSearch'")){
    nodes['#repertoireSearch']=createNode();
    nodes['#repertoireClear']=createNode({hidden:true});
    nodes['#repertoireRows']=createNode();nodes['#repertoireCount']=createNode();
    nodes['#repertoireInfo']=createNode();nodes['#repertoireExplanation']=createNode({hidden:true});
   }
   if(value.includes("id='songTrigger'")){
    const classes=new Set(),root={classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)},contains:target=>Object.values(nodes).includes(target)};
    nodes['#songTrigger']=createNode({parentElement:root,attributes:{'aria-expanded':'false'}});
    nodes['#songSearch']=createNode();nodes['#songSearchClear']=createNode({hidden:true});
    nodes['#songOptions']=createNode();nodes['#analysisPickerMenu']=createNode({scrollTop:0});
   }
   if(value.includes('data-history-view'))nodes['[data-history-view]']=createNode();
   if(value.includes('data-history-date'))nodes['[data-history-date]']=createNode({dataset:{historyDate:'2026-12-02'}});
  },
  replaceChildren(){this.innerHTML=''}
 };
 const storage=new Map();
 const context=vm.createContext({localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},document:{querySelector:()=>app,addEventListener:(name,fn)=>{listeners[name]=fn}},window:scroll,KaraokeAnalysis:A,KaraokeAnalysisSearch:{...S,prepare},fixture});
 for(const file of ['dashboard-core.js','owner-projection.js','app.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),context);
 const run=source=>vm.runInContext(source,context),value=source=>JSON.parse(JSON.stringify(run(source)));
 run('setRecords(fixture)');
 const navigate=page=>{context.nextPage=page;run('navigateToPage(nextPage)')};
 const query=text=>{const node=nodes['#songSearch'];node.value=text;node.oninput()};
 return {run,value,app,scroll,navigate,query,storage,nodes:()=>nodes,renders:()=>renders,clickOutside:()=>listeners.click({target:{}}),escape:()=>{let prevented=false;listeners.keydown({key:'Escape',preventDefault(){prevented=true}});return prevented}};
}

test('each tab starts at the top then restores its own scroll; active tab returns to top',()=>{
 const h=harness(),{navigate,scroll,run,value}=h;
 scroll.scrollY=810;run('homeState.open.best=true');
 navigate('ranking');assert.equal(scroll.scrollY,0);
 scroll.scrollY=420;run('rankingState.query="Example"; rankingState.sort="recent"');
 navigate('detail');assert.equal(scroll.scrollY,0);
 scroll.scrollY=230;run('state.selected=songs.find(s=>s.song==="Run Away")');
 navigate('history');assert.equal(scroll.scrollY,0);
 scroll.scrollY=135;run('historyState.open.add("2026-12-01");historyState.swiped="1";historyState.detail="1"');
 navigate('home');assert.equal(scroll.scrollY,810);assert.equal(run('homeState.open.best'),true);
 navigate('ranking');assert.equal(scroll.scrollY,420);assert.deepEqual(value('[rankingState.query,rankingState.sort]'),['Example','recent']);
 navigate('detail');assert.equal(scroll.scrollY,230);assert.equal(run('state.selected.song'),'Run Away');
 navigate('history');assert.equal(scroll.scrollY,135);assert.ok(run('historyState.open.has("2026-12-01")'));assert.deepEqual(value('[historyState.swiped,historyState.detail]'),[null,null]);
 navigate('history');assert.equal(scroll.scrollY,0);assert.ok(run('historyState.open.has("2026-12-01")'));
 navigate('home');navigate('home');assert.equal(scroll.scrollY,0);assert.equal(run('homeState.open.best'),true);
 navigate('ranking');navigate('home');assert.equal(scroll.scrollY,0);
});

test('hidden history scroll never replaces normal history scroll',()=>{
 const h=harness();h.navigate('history');h.scroll.scrollY=340;
 h.nodes()['[data-history-view]'].onclick();assert.ok(h.run('historyState.hidden'));assert.equal(h.scroll.scrollY,0);
 h.scroll.scrollY=66;h.navigate('home');h.navigate('history');
 assert.equal(h.run('historyState.hidden'),false);assert.equal(h.scroll.scrollY,340);
 h.nodes()['[data-history-view]'].onclick();h.scroll.scrollY=88;h.nodes()['[data-history-view]'].onclick();
 assert.equal(h.scroll.scrollY,340);assert.equal(h.run('historyState.hidden'),false);
});

test('home recent-history shortcut opens the requested date and retains home scroll',()=>{
 const h=harness();h.scroll.scrollY=500;h.nodes()['[data-history-date]'].onclick();
 assert.equal(h.run('state.page'),'history');assert.equal(h.scroll.scrollY,0);assert.ok(h.run('historyState.open.has("2026-12-02")'));
 h.navigate('home');assert.equal(h.scroll.scrollY,500);
});

test('same-owner refresh retains current tab, selected song and scroll; guest switches reset all',()=>{
 const h=harness();h.navigate('ranking');h.scroll.scrollY=400;h.navigate('detail');
 h.run('state.selected=songs.find(s=>s.song==="Run Away")');h.scroll.scrollY=175;
 h.run('setOwnerDashboard(KaraokeOwnerProjection.ownerProjection(allRecords,computeRecords(allRecords,KaraokeAnalysis)))');assert.equal(h.run('state.page'),'detail');assert.equal(h.run('state.selected.song'),'Run Away');assert.equal(h.scroll.scrollY,175);
 h.run('homeState.open.best=true;rankingState.sort="recent";rankingState.query="private";historyState.open=new Set(["2026-12-01"]);setGuestDashboard({displayName:"Guest A",dashboard:{songs:[],artists:[],home:{all:[],best:[],growth:[],stable:[]}}})');
 assert.equal(h.run('guestName'),'Guest A');assert.equal(h.run('state.page'),'home');assert.equal(h.scroll.scrollY,0);
 assert.deepEqual(h.value('Object.values(pageScroll)'),[0,0,0,0]);assert.deepEqual(h.value('homeState.open'),{});assert.deepEqual(h.value('[rankingState.sort,rankingState.query]'),['max','']);assert.equal(h.run('historyState.open'),null);
 h.navigate('history');assert.equal(h.run('state.page'),'home');assert.doesNotMatch(h.app.innerHTML,/data-page='history'/);
 h.scroll.scrollY=200;h.navigate('ranking');h.run('setGuestDashboard({displayName:"Guest B",dashboard:{songs:[],artists:[],home:{all:[],best:[],growth:[],stable:[]}}})');
 assert.equal(h.run('state.page'),'home');assert.equal(h.scroll.scrollY,0);assert.deepEqual(h.value('Object.values(pageScroll)'),[0,0,0,0]);
 h.run('setRecords(fixture)');assert.equal(h.run('guestName'),null);assert.equal(h.run('state.page'),'home');assert.match(h.app.innerHTML,/data-page='history'/);
});

test('picker matches directly while readings pending, then updates to generated readings or true empty',async()=>{
 let resolve,prepares=0;
 const h=harness({prepare:()=>{prepares++;return new Promise(r=>resolve=r)}});
 h.navigate('detail');const n=h.nodes();assert.ok(n['#songSearchClear'].hidden);
 n['#songTrigger'].onclick();assert.equal(n['#songTrigger'].attributes['aria-expanded'],'true');
 h.query('あれくさんどろす');assert.match(n['#songOptions'].innerHTML,/Run Away/);
 h.query('ステーション');assert.match(n['#songOptions'].innerHTML,/読み仮名を検索中/);assert.doesNotMatch(n['#songOptions'].innerHTML,/該当する曲がありません/);
 resolve(new Map([['Station',['ステーション']]]));await flush();
 assert.match(n['#songOptions'].innerHTML,/Station/);
 h.query('存在しない');assert.match(n['#songOptions'].innerHTML,/該当する曲がありません/);
 assert.equal(prepares,1);assert.equal(n['#songSearchClear'].hidden,false);
 n['#songSearchClear'].onclick();assert.equal(n['#songSearch'].value,'');assert.ok(n['#songSearchClear'].hidden);assert.match(n['#songOptions'].innerHTML,/Station/);assert.match(n['#songOptions'].innerHTML,/Run Away/);
 h.query('Run');h.clickOutside();assert.equal(n['#songTrigger'].attributes['aria-expanded'],'false');assert.equal(n['#songSearch'].value,'');
 n['#songTrigger'].onclick();h.query('Run');assert.ok(h.escape());assert.equal(n['#songTrigger'].attributes['aria-expanded'],'false');assert.ok(n['#songTrigger'].focused);
 n['#songTrigger'].onclick();h.query('Run');h.scroll.scrollY=500;h.navigate('detail');assert.equal(h.scroll.scrollY,0);assert.equal(n['#songTrigger'].attributes['aria-expanded'],'false');assert.equal(n['#songSearch'].value,'');
});

test('failed reading index leaves ordinary matching operational and never claims a complete search',async()=>{
 const h=harness({prepare:()=>Promise.reject(new Error('worker failed'))});h.navigate('detail');const n=h.nodes();
 n['#songTrigger'].onclick();h.query('ステーション');await flush();
 assert.match(n['#songOptions'].innerHTML,/読み仮名検索を利用できません/);assert.doesNotMatch(n['#songOptions'].innerHTML,/該当する曲がありません/);
 h.query('run aw');assert.match(n['#songOptions'].innerHTML,/Run Away/);
});

test('late reading result does not update a replaced picker after tab or account switch',async()=>{
 const jobs=[];const h=harness({prepare:()=>new Promise(resolve=>jobs.push(resolve))});
 h.navigate('detail');let old=h.nodes();old['#songTrigger'].onclick();h.query('ステーション');
 h.navigate('home');const before=old['#songOptions'].innerHTML;h.navigate('detail');const fresh=h.nodes();fresh['#songTrigger'].onclick();h.query('ステーション');
 jobs[0](new Map([['Station',['ステーション']]]));await flush();
 assert.equal(old['#songOptions'].innerHTML,before);assert.match(fresh['#songOptions'].innerHTML,/読み仮名を検索中/);
 h.run('clearRecords()');const beforeClear=fresh['#songOptions'].innerHTML;
 jobs[1](new Map([['Station',['ステーション']]]));await flush();
 assert.equal(fresh['#songOptions'].innerHTML,beforeClear);assert.equal(h.app.innerHTML,'');
});


test('repertoire query updates without a full render, respects IME, clear and late readings',async()=>{
 let resolve;const h=harness({prepare:()=>new Promise(r=>resolve=r)});
 h.navigate('ranking');await flush();const n=h.nodes(),renders=h.renders(),search=n['#repertoireSearch'];
 search.value='ステーション';search.oninput({isComposing:true});
 assert.equal(h.run('rankingState.query'),'');
 search.oncompositionend();assert.equal(h.renders(),renders);
 assert.match(n['#repertoireRows'].innerHTML,/読み仮名を検索中/);
 assert.equal(n['#repertoireCount'].textContent,'0 / 2曲');
 resolve(new Map([['Station',['ステーション']]]));await flush();
 assert.match(n['#repertoireRows'].innerHTML,/Station/);assert.equal(n['#repertoireCount'].textContent,'1 / 2曲');
 search.value='あれくさんどろす';search.oninput();
 assert.match(n['#repertoireRows'].innerHTML,/Run Away/);assert.doesNotMatch(n['#repertoireRows'].innerHTML,/Station/);
 n['#repertoireInfo'].onclick();assert.equal(n['#repertoireExplanation'].hidden,false);
 n['#repertoireClear'].onclick();assert.equal(search.value,'');assert.ok(search.focused);
 assert.equal(n['#repertoireCount'].textContent,'2曲');assert.equal(h.renders(),renders);
});

test('repertoire sort is stored per owner, reset for guests and restored on owner return',()=>{
 const h=harness();
 h.run('const ownerPayload=KaraokeOwnerProjection.ownerProjection(allRecords,computeRecords(allRecords,KaraokeAnalysis));setOwnerDashboard(ownerPayload,"A");rankingState.sort="recent";saveRepertoireSort()');
 assert.equal(h.storage.get('karaoke-repertoire-sort-v1:A'),'recent');
 h.run('clearRecords();setOwnerDashboard(ownerPayload,"B")');assert.equal(h.run('rankingState.sort'),'max');
 h.run('clearRecords();setOwnerDashboard(ownerPayload,"A")');assert.equal(h.run('rankingState.sort'),'recent');
 h.run('setGuestDashboard({displayName:"Guest",dashboard:{songs:[],artists:[],home:{all:[],best:[],growth:[],stable:[]}}});rankingState.sort="max";saveRepertoireSort()');
 assert.equal(h.storage.get('karaoke-repertoire-sort-v1:A'),'recent');
 h.run('setOwnerDashboard(ownerPayload,"A")');assert.equal(h.run('rankingState.sort'),'recent');
});

test('repertoire ignores late readings after switching to another dataset',async()=>{
 let resolve;const h=harness({prepare:()=>new Promise(r=>resolve=r)});
 h.navigate('ranking');await flush();const n=h.nodes();
 n['#repertoireSearch'].value='ステーション';n['#repertoireSearch'].oninput();
 const before=n['#repertoireRows'].innerHTML;
 h.run('clearRecords()');resolve(new Map([['Station',['ステーション']]]));await flush();
 assert.equal(n['#repertoireRows'].innerHTML,before);assert.equal(h.app.innerHTML,'');
});

test('generic input and clear purge owner cross-analysis input',()=>{const h=harness();h.run('ownerCrossInput=[{id:"private"}];setRecords(fixture)');assert.equal(h.run('ownerCrossInput'),null);h.run('ownerCrossInput=[{id:"private"}];clearRecords()');assert.equal(h.run('ownerCrossInput'),null)});
