const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const page=fs.readFileSync(path.join(__dirname,'../prc-uni35-comparison-page.js'),'utf8').replace(/^import .*;\n/gm,'');
async function harness(){
 const {createPracticeControlPolicy}=await import('../prc-practice-control-policy.js');
 let now=0,snap,handlers,ticks=0,seeks=[],destroyed=0;
 const el=()=>({value:'',checked:false,disabled:false,options:[],textContent:'',append(x){if(x instanceof Option)this.options.push(x)},replaceChildren(...x){this.options=x},addEventListener(){},querySelector(){return this}});
 class Option{constructor(text,value){this.value=value;this.text=text;this.disabled=false}}
 const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,el());return elements.get(id)};
 const document={getElementById:get,hidden:false,addEventListener(){}};
 const ctx={document,window:{addEventListener(){}},performance:{now:()=>now},Option,VIDEO_ID:'fixture',CANDIDATE_IDS:[1],queueMicrotask,AbortController,
 createComparisonAuth:()=>({allowed:()=>true,revoke(){},logout:async()=>{}}),
 createLimitedMaterialLoader:()=>({get:async()=>({id:1})}),createPracticeBridgeFrame:()=>({}),
 createPracticeControlPolicy:args=>createPracticeControlPolicy({...args,now:()=>now}),
 createPracticeBridge:args=>{handlers=args;return {player:{},read:()=>snap,canTransport:()=>true,destroy(){destroyed++},transport(){throw Error('unexpected transport')}}},
 createComparisonTrial:()=>({select(){},tick(){ticks++;return snap},seek(t){seeks.push(t);handlers.onCommand('seek',t)},destroy(){},rate(){},loop(){},configure(){}})};
 vm.runInNewContext(page,ctx);
 get('private-use').checked=true;await get('acquire').onclick();get('start').onclick();
 function sample(t,time,state=1,duration=323){now=t;snap={videoId:'fixture',time,state,duration,rate:1,rates:[1,2]};handlers.onSnapshot(snap)}
 sample(0,1);sample(400,1.4);sample(800,1.8);
 assert.equal(get('seek').disabled,false);
 return {sample,seek(t){get('seek').value=String(t);get('seek').onchange()},stale(){handlers.onStale()},get,ticks:()=>ticks,seeks,destroyed:()=>destroyed};
}
test('playing seek waits for target, tolerates buffering, and resumes without transport',async()=>{const h=await harness();const n=h.ticks();h.seek(50);assert.deepEqual(h.seeks,[50]);assert.equal(h.get('seek').disabled,true);h.sample(900,1.9);assert.equal(h.ticks(),n);h.sample(1000,1.9,3);assert.equal(h.ticks(),n);h.sample(1150,50.1);assert.equal(h.ticks(),n+1);assert.equal(h.get('seek').disabled,false);assert.equal(h.get('seek').value,'50.1');h.seek(10);h.sample(1250,10);assert.deepEqual(h.seeks,[50,10]);assert.equal(h.get('seek').value,'10');});
test('paused seek stays paused and updates only upon target',async()=>{const h=await harness();h.sample(900,1.9,2);h.seek(20);h.sample(1000,1.9,2);assert.equal(h.get('seek').disabled,true);h.sample(1100,20,2);assert.equal(h.get('seek').disabled,false);assert.equal(h.get('seek').value,'20');});
test('expired seek, changed duration, wrong state and stale clock fail closed',async()=>{for(const scenario of [h=>h.sample(2901,1.9,3),h=>h.sample(900,20,1,324),h=>h.sample(900,20,2),h=>h.stale()]){const h=await harness();h.seek(20);scenario(h);assert.match(h.get('status').textContent,/安全停止/);assert.equal(h.get('seek').disabled,true);assert.equal(h.destroyed(),1);}});
test('seek to an invalid target does not send a command',async()=>{const h=await harness();h.seek(999);assert.deepEqual(h.seeks,[]);assert.equal(h.get('seek').disabled,false);});
