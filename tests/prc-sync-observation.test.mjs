import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectSuppliedCandidateIds,createSyncClockTrace} from '../prc-sync-observation.js';
const record=(id,shift=0)=>({id,trackName:'Synthetic title',artistName:'Synthetic artist',albumName:'Synthetic album',duration:90,instrumental:false,rows:[{timeMs:1000+shift,lines:['synthetic text']},{timeMs:5000+shift,lines:[]},{timeMs:8000+shift,lines:['synthetic repeated']}]});
const inspect=(options={})=>inspectSuppliedCandidateIds({ids:[1,2,3],trackName:'Synthetic title',artistName:'Synthetic artist',getById:async id=>record(id,id===3?100:0),allowed:()=>true,...options});
test('bounded single sequence, opaque fingerprints and exact duplicate grouping',async()=>{
 const called=[];const r=await inspect({getById:async id=>{called.push(id);return record(id,id===3?100:0);}});
 assert.deepEqual(called,[1,2,3]);assert.deepEqual(r.groups.map(g=>g.ids),[[1,2],[3]]);
 assert.equal(r.groups[0].rows[1].lineHashes.length,0);assert.equal(r.candidates[0].lineCount,2);
 assert.ok(!JSON.stringify(r).includes('synthetic text'));assert.equal(r.formalMeasurement,false);
});
test('provider failure stops, no retry or extra call; partial evidence kept',async()=>{
 const called=[];const r=await inspect({getById:async id=>{called.push(id);if(id===2)throw Error('LYRIC_RATE_LIMIT');return record(id);}});
 assert.equal(r.state,'stopped');assert.equal(r.inspectedCount,1);assert.deepEqual(called,[1,2]);
});
test('reject unauthorized access and loss after request without hashing response',async()=>{
 let allowed=false,n=0;
 let r=await inspect({allowed:()=>allowed,getById:async id=>{n++;return record(id);}});
 assert.equal(n,0);assert.equal(r.state,'stopped');
 allowed=true;r=await inspect({allowed:()=>allowed,getById:async id=>{n++;allowed=false;return record(id);}});
 assert.equal(n,1);assert.equal(r.inspectedCount,0);
});
test('identity mismatch stops and non-usable lyrics never count as usable',async()=>{
 let r=await inspect({getById:async id=>({...record(id),artistName:'Different artist'})});
 assert.equal(r.reason,'CANDIDATE_METADATA_MISMATCH');assert.equal(r.inspectedCount,0);
 r=await inspect({getById:async id=>({...record(id),rows:null})});assert.equal(r.groups.length,0);assert.equal(r.candidates[0].state,'unusable');
});
test('duplicate ids and more than eight fail before requests',async()=>{
 let n=0;for(const ids of [[1,1],Array.from({length:9},(_,i)=>i+1)])await assert.rejects(inspect({ids,getById:async()=>{n++;}}),/INVALID_INSPECTION/);
 assert.equal(n,0);
});
test('clock trace preserves gaps, seek and rate change; no claim about vocal timing',()=>{
 let t=1000;const trace=createSyncClockTrace({now:()=>t});const s={videoId:'abcdefghijk',duration:90,time:0,state:1,rate:1};
 assert.ok(trace.add(s));t+=30;assert.ok(trace.add({...s,time:.03}));t+=70;trace.add({...s,time:.1});t+=700;trace.add({...s,time:.8});t+=100;trace.add({...s,time:15});t+=100;trace.add({...s,time:15.1,rate:.75});
 const r=trace.exportTrace();assert.equal(r.samples.length,5);assert.deepEqual(r.samples.map(v=>v.discontinuity),[false,false,true,true,true]);assert.equal(r.formalMeasurement,false);
});
test('invalid identity and bounded sample size stop trace',()=>{
 let t=0;const s={videoId:'abcdefghijk',duration:90,time:0,state:1,rate:1};
 let trace=createSyncClockTrace({now:()=>t});trace.add(s);t+=100;assert.equal(trace.add({...s,videoId:'lmnopqrstuv'}),false);assert.equal(trace.exportTrace().reason,'identity_or_clock_changed');
 trace=createSyncClockTrace({now:()=>t,maxSamples:2,minGapMs:0});trace.add(s);t++;trace.add(s);t++;assert.equal(trace.add(s),false);assert.equal(trace.exportTrace().reason,'sample_limit');
});
import {compareOpaqueCandidateGroups,planIndependentSample} from '../prc-sync-comparison.js';
import {createHash} from 'node:crypto';
test('opaque records reuse independent time comparison without exporting actual text',async()=>{
 const reference=Array.from({length:18},(_,i)=>({lineId:'obs-'+i,text:'synthetic '+i,vocalStartSec:1+i*5}));
 const raw={id:1,trackName:'Synthetic title',artistName:'Synthetic artist',albumName:'Synthetic album',duration:90,instrumental:false,rows:reference.map(r=>({timeMs:Math.round((r.vocalStartSec+.25)*1000),lines:[r.text]}))};
 const inspection=await inspect({ids:[1],getById:async()=>raw});
 const hashed=reference.map(r=>({...r,text:createHash('sha256').update(r.text.normalize('NFC').trim()).digest('hex')}));
 const sampleIds=planIndependentSample({reference:hashed,duration:90}).map(r=>r.lineId);
 const result=compareOpaqueCandidateGroups({reference:hashed,duration:90,sampleIds,inspection});
 assert.equal(result.groups[0].summary.meanAbsoluteDataErrorSec,.25);
 assert.equal(result.groups[0].summary.observed,15);
 assert.equal(result.formalMeasurement,false);assert.ok(!JSON.stringify(result).includes('synthetic'));
 assert.throws(()=>compareOpaqueCandidateGroups({reference,duration:90,sampleIds,inspection}),/INVALID_FINGERPRINT/);
});
import {mountSyncObservationView} from '../prc-sync-observation-view.js';
function viewFixture(){
 const nodes=Object.fromEntries(['sync-observation','sync-prepare','sync-clock-only','sync-stop','sync-result','sync-clock','sync-status','sync-player'].map(id=>[id,{hidden:false,disabled:false,textContent:'',replaceChildren(...children){this.children=children;}}]));
 const events={},timers=new Map();let timerId=0;const doc={getElementById:id=>nodes[id],hidden:false,defaultView:{performance:{now:()=>0},setTimeout(fn,ms){const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);}},addEventListener:(k,v)=>events[k]=v,removeEventListener:k=>delete events[k]};
 let r={song:'Synthetic title',artist:'Synthetic artist'},permitted=true,auth=0,body=0,frame=0,destroyed=0,config=null;
 const view=mountSyncObservationView({doc,fixture:{trackName:r.song,artistName:r.artist,ids:[1],videoId:'abcdefghijk',expectedDuration:90},record:()=>r,allowed:()=>permitted,
 reauthorize:async()=>auth++,createProvider:()=>({getById:async id=>{body++;return record(id);}}),createFrame:()=>{frame++;return {remove(){}};},createBridge:c=>{config=c;return {destroy(){destroyed++;}};}});
 return {view,nodes,events,doc,timers,get state(){return {auth,body,frame,destroyed,config};},deny(){permitted=false;r=null;view.reset();}};
}
test('observation view only starts after authorized user action, never commands player',async()=>{
 const f=viewFixture();assert.equal(f.state.frame,0);assert.equal(f.state.body,0);
 await f.nodes['sync-prepare'].onclick();assert.equal(f.state.auth,1);assert.equal(f.state.body,1);assert.equal(f.state.frame,1);
 assert.equal(f.state.config.commandAllowed(),false);assert.equal(f.state.config.transportAllowed(),false);
 assert.equal(f.nodes['sync-result'].disabled,true);
 f.state.config.onSnapshot({videoId:'abcdefghijk',duration:90,time:0,state:1,rate:1});
 assert.match(f.nodes['sync-clock'].textContent,/0\.000/);
 f.state.config.onSnapshot({videoId:'abcdefghijk',duration:90,time:90,state:0,rate:1});
 assert.equal(f.state.destroyed,1);assert.equal(f.nodes['sync-result'].disabled,false);
 await f.nodes['sync-prepare'].onclick();assert.equal(f.state.body,1);
});
test('view blocks loss of authorization and hides/discards evidence',async()=>{
 const f=viewFixture();f.deny();await f.nodes['sync-prepare'].onclick();
 assert.equal(f.state.body,0);assert.equal(f.nodes['sync-observation'].hidden,true);assert.equal(f.nodes['sync-result'].disabled,true);
});
test('view stops bridge on visibility loss and keeps incomplete evidence separate',async()=>{
 const f=viewFixture();await f.nodes['sync-prepare'].onclick();f.doc.hidden=true;f.events.visibilitychange();
 assert.equal(f.state.destroyed,1);assert.equal(f.nodes['sync-result'].disabled,false);
 assert.match(f.nodes['sync-status'].textContent,/停止/);
});

test('unverified ad-duration clocks and early end stay out of trace; valid track resumes',async()=>{
 const f=viewFixture();await f.nodes['sync-prepare'].onclick();const snap=f.state.config.onSnapshot;
 snap({videoId:'abcdefghijk',duration:15,time:2,state:1,rate:1});
 assert.match(f.nodes['sync-status'].textContent,/待機中/);assert.equal(f.state.destroyed,0);
 snap({videoId:'abcdefghijk',duration:15,time:15,state:0,rate:1});
 assert.equal(f.state.destroyed,0);
 snap({videoId:'abcdefghijk',duration:90,time:0,state:1,rate:1});
 assert.match(f.nodes['sync-status'].textContent,/観測中/);assert.equal(f.state.body,1);
 snap({videoId:'abcdefghijk',duration:90,time:5,state:0,rate:1});assert.equal(f.state.destroyed,0);
 f.state.config.onStale();assert.match(f.nodes['sync-status'].textContent,/待機中/);
 snap({videoId:'abcdefghijk',duration:90,time:5,state:1,rate:1});assert.match(f.nodes['sync-status'].textContent,/再開/);
 snap({videoId:'abcdefghijk',duration:90,time:90,state:0,rate:1});assert.equal(f.state.destroyed,1);assert.equal(f.timers.size,0);
});
test('clock-only mode reuses prior candidate evidence without provider calls; bounded wait stops safely',async()=>{
 const f=viewFixture();await f.nodes['sync-clock-only'].onclick();assert.equal(f.state.body,0);assert.equal(f.state.auth,1);assert.equal(f.state.frame,1);
 f.state.config.onStale();const timer=[...f.timers.values()].find(x=>x.ms===180000);assert.ok(timer);timer.fn();
 assert.equal(f.state.destroyed,1);assert.equal(f.nodes['sync-result'].disabled,false);assert.equal(f.timers.size,0);
 await f.nodes['sync-prepare'].onclick();assert.equal(f.state.body,0);
});
test('trace marks a short interrupted interval as discontinuous, excluding the untrusted clock',()=>{
 let t=0;const trace=createSyncClockTrace({now:()=>t});const s={videoId:'abcdefghijk',duration:90,time:0,state:1,rate:1};trace.add(s);t=20;trace.interrupt('unverified_media_clock');t=40;trace.add({...s,time:.04});
 const r=trace.exportTrace();assert.equal(r.interruptions.length,1);assert.equal(r.samples.length,2);assert.equal(r.samples[1].discontinuity,true);assert.equal(r.formalMeasurement,false);
});

test('small backward media clock step is not treated as continuous',()=>{
 let t=0;const trace=createSyncClockTrace({now:()=>t});const s={videoId:'abcdefghijk',duration:90,time:.392,state:1,rate:1};trace.add(s);t=91;trace.add({...s,time:.211});assert.equal(trace.exportTrace().samples[1].discontinuity,true);
});

test('near-end unverified clock retains last verified timestamp and saves incomplete result after ten seconds',async()=>{
 const f=viewFixture();await f.nodes['sync-clock-only'].onclick();const s={videoId:'abcdefghijk',duration:90,time:89.97,state:1,rate:1};
 f.state.config.onSnapshot(s);f.state.config.onStale();
 assert.match(f.nodes['sync-clock'].textContent,/89\.970.*現在時刻未確認/);
 const timer=[...f.timers.values()].find(x=>x.ms===10000);assert.ok(timer);assert.equal(f.state.destroyed,0);
 timer.fn();assert.equal(f.state.destroyed,1);assert.equal(f.nodes['sync-result'].disabled,false);assert.match(f.nodes['sync-status'].textContent,/正式測定未完了/);assert.equal(f.state.body,0);
});
test('near-end wait cancels if independently verified player end arrives',async()=>{
 const f=viewFixture();await f.nodes['sync-clock-only'].onclick();const s={videoId:'abcdefghijk',duration:90,time:89.97,state:1,rate:1};
 f.state.config.onSnapshot(s);f.state.config.onStale();assert.ok([...f.timers.values()].some(x=>x.ms===10000));
 f.state.config.onSnapshot({...s,time:90,state:0});assert.equal(f.state.destroyed,1);assert.equal(f.timers.size,0);assert.match(f.nodes['sync-status'].textContent,/時刻観測終了/);
});
