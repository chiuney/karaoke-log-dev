const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../import-unified.html'),'utf8');
const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import[^\n]+\n/,'');
const step2=html.match(/<section[^>]*data-step="2"[\s\S]*?<\/section>/)[0];

test('initial guide has four steps and the verified Safari diagram',()=>{
  assert.deepEqual([...html.matchAll(/<section[^>]*data-step="(\d)"/g)].map(m=>m[1]),['1','2','3','4']);
  assert.match(html,/<button id="setup"[^>]*>初回設定をする<\/button>/);
  assert.match(html,/<h2 id="step1-title"[^>]*>専用コードを発行する<\/h2>/);
  assert.equal((step2.match(/<figure class="guide-figure">/g)||[]).length,4);
  for(const cue of ['ブックマークに追加','ブックマークの追加先…','名前を「カラオケログ」にして保存','✓','長押し','編集','名前の下の欄','javascript:…','右上の「保存」','コードをもう一度コピー','既存のブックマークを編集','iOS 27・コンパクト','iOS 26・コンパクト'])assert.ok(step2.includes(cue),cue);
  assert.match(step2,/<details class="guide-safari-help">/);
  assert.doesNotMatch(step2,/example\.com/);
  assert.match(html,/<section[^>]*data-step="3"[\s\S]*?<a class="auth-action" href="https:\/\/utasuki\.joysound\.com\/utasuki\/login\/"[\s\S]*?<\/section>/);
});

async function setup({first=false,saved='',authenticated=true,clipboardFails=false,allowed=true}={}){
  const events=[],elements=new Map(),stored=new Map(saved?[['karaokeImportGuide:test',saved]]:[]);
  const get=id=>{
    if(!elements.has(id))elements.set(id,{id,hidden:false,disabled:false,value:'',textContent:'',dataset:{},className:'',classList:{toggle(){}},focus(){},select(){},setSelectionRange(){},showModal(){this.open=true},close(){this.open=false}});
    return elements.get(id);
  };
  const steps=Array.from({length:4},(_,i)=>({...get('step'+(i+1)),dataset:{step:String(i+1)}}));
  const progress=Array.from({length:4},(_,i)=>get('progress'+i));
  const document={getElementById:get,querySelector:s=>s[0]==='#'?get(s.slice(1)):get(s),querySelectorAll:s=>s==='[data-step]'?steps:progress};
  const session=authenticated?{user:{id:'test'}}:null;
  const ctx={document,location:{search:first?'?first=1':''},URLSearchParams,window:{scrollTo(){}},sessionStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},navigator:{clipboard:{writeText:async v=>{if(clipboardFails)throw Error('clipboard');events.push(['copy',v.startsWith('javascript:')])}}},setTimeout:()=>1,clearTimeout(){},createClient:()=>({auth:{getSession:async()=>({data:{session}})},rpc:async name=>{events.push(['rpc',name]);return {data:name==='get_my_features'?(allowed?['score_import']:[]):'dummy-test-token'}}})};
  get('guide').hidden=true;
  get('repeat').hidden=false;
  await vm.runInNewContext('(async()=>{'+script+'})()',ctx);
  return {get,steps,events,stored};
}

test('normal entry stays separate; issuing requires confirmation; four-step navigation remains available',async()=>{
  const h=await setup();
  const {get,steps,events}=h;
  assert.equal(get('guide').hidden,true);
  assert.equal(get('repeat').hidden,false);
  assert.deepEqual(events,[['rpc','get_my_features']]);
  get('setup').onclick();
  assert.equal(get('step-label').textContent,'STEP 1 / 4');
  assert.equal(get('next').hidden,true);
  get('issue').onclick();
  assert.equal(get('import-confirm').open,true);
  get('issue-cancel').onclick();
  assert.deepEqual(events,[['rpc','get_my_features']]);
  get('issue').onclick();
  await get('issue-confirm').onclick();
  assert.deepEqual(events,[['rpc','get_my_features'],['rpc','issue_import_token'],['copy',true]]);
  assert.equal(get('next').hidden,false);
  get('next').onclick();
  assert.equal(get('step-label').textContent,'STEP 2 / 4');
  assert.equal(get('copy-again').hidden,false);
  assert.deepEqual(steps.map(x=>x.hidden),[true,false,true,true]);
  await get('copy-again').onclick();
  assert.equal(events.filter(x=>x[1]==='issue_import_token').length,1);
  get('next').onclick();
  assert.equal(get('next').textContent,'実行方法を見る');
  assert.equal(get('next').className,'auth-primary');
  get('next').onclick();
  assert.equal(get('step-label').textContent,'STEP 4 / 4');
  assert.equal(get('next').hidden,true);
  for(let i=0;i<4;i++)get('back').onclick();
  assert.equal(get('repeat').hidden,false);
  assert.equal(get('guide').hidden,true);
});

test('resumed step 2 and clipboard failure retain the existing recovery paths',async()=>{
  const {get,events}=await setup({first:true,saved:'2'});
  assert.equal(get('step-label').textContent,'STEP 2 / 4');
  assert.match(get('copy-status').textContent,/前のステップで再発行/);
  assert.equal(get('copy-again').hidden,true);
  assert.deepEqual(events,[['rpc','get_my_features']]);
  const failed=await setup({clipboardFails:true});
  failed.get('setup').onclick();
  failed.get('issue').onclick();
  await failed.get('issue-confirm').onclick();
  assert.equal(failed.get('code').hidden,false);
  assert.match(failed.get('status').textContent,/手動でコピー/);
  const guest=await setup({authenticated:false});
  guest.get('setup').onclick();
  assert.equal(guest.get('issue').disabled,true);
  guest.get('issue').onclick();
  assert.deepEqual(guest.events,[]);
});

test('denied feature hides import guide',async()=>{const h=await setup({allowed:false,first:true});assert.equal(h.get('repeat').hidden,true);assert.equal(h.get('guide').hidden,true);assert.equal(h.get('issue').disabled,true);});
