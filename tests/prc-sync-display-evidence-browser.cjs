// Synthetic browser proof of the actual lyric flow's auto path and observed
// active/visible DOM transitions. Virtual media clock; no sound, real track,
// physical screen timing, live API, or production authorization changes.
const {chromium,webkit}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const modules=new Set(["prc-practice-lyrics-flow.js","prc-video-context.js","prc-lyrics-selector.js","prc-lyrics-identity.js","prc-ui-icons.js","prc-diagnostic.js","prc-lyrics-client.js","prc-practice-lyrics-view.js","prc-practice-core.js","prc-sync-evidence.js","prc-sync-comparison.js","prc-sync-measurement.js","prc-sync-observation.js"]);
const root=path.resolve(__dirname,"..");
const script=`<!doctype html><meta charset="utf-8"><main id="host"></main><script type="module">
import {mountPracticeLyricsFlow} from '/prc-practice-lyrics-flow.js';
import {prepareIndependentSample,evaluateFormalSyncEvidence} from '/prc-sync-evidence.js';
import {createSyncClockTrace} from '/prc-sync-observation.js';
window.run=async()=>{
 const videoId='abcdefghijk',durationSec=30,host=document.getElementById('host'),calls=[];
 // Independent invented reference is fixed before candidate lookup. These
 // values describe the modeled vocal events, not the candidate timestamps.
 const observedVocal=[1.1,2.1,3.1,4.1,5.1,6.1,11.1,12.1,13.1,14.1,15.1,16.1,21.1,22.1,23.1,24.1,25.1,26.1];
 const reference=observedVocal.map((second,i)=>({lineId:'sample-'+i,text:'Synthetic phrase '+i,vocalStartSec:second,elapsedMs:Math.round(second*1000)}));
 const plan=prepareIndependentSample({reference,videoId,durationSec,captureId:'fixture-vocal'});
 const candidateTimes=[1150,2150,3150,4150,5150,6150,11150,12150,13150,14150,15150,16150,21150,22150,23150,24150,25150,26150];
 const meta={id:71,trackName:'Synthetic Track',artistName:'Synthetic Artist',albumName:'Synthetic Release',duration:durationSec,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true};
 let releaseSelected;
 const provider={async search(){calls.push('search');return [meta];},getById(id){calls.push(id);return new Promise(resolve=>{releaseSelected=()=>resolve({...meta,plain:null,rows:candidateTimes.map((timeMs,i)=>({timeMs,lines:['Synthetic phrase '+i]})),syncIssue:null});});}};
 const flow=mountPracticeLyricsFlow({host,videoId,trackName:meta.trackName,artistName:meta.artistName,
 getVideoMetadata:async()=>({id:videoId,status:{privacyStatus:'public',embeddable:true},snippet:{title:'Synthetic Artist - Synthetic Track (Original Version) (Official Audio)',channelId:'fixture-reviewed',liveBroadcastContent:'none'},contentDetails:{duration:'PT30S'}}),
 verifiedChannels:[{channelId:'fixture-reviewed',artistName:meta.artistName,reviewed:true}],automatic:true,provider,allowed:()=>true,rightsApproved:()=>true,onSection:()=>true});
 flow.update({videoId,duration:durationSec,time:0});
 // During the selected GET, model a temporary loss of the player clock.
 // The single result must wait in memory with no active row, then apply
 // automatically on the original clock. No user correction or saved data.
 for(let i=0;i<10&&!releaseSelected;i++)await new Promise(r=>setTimeout(r,0));
 if(!releaseSelected)throw Error('FIXTURE_SELECTED_GET_NOT_STARTED');
 flow.update(null);releaseSelected();
 for(let i=0;i<10&&flow.getDecision().selectionState!=='waiting_clock';i++)await new Promise(r=>setTimeout(r,0));
 if(flow.getDecision().selectionState!=='waiting_clock'||flow.getDecision().selectedId!==null||host.querySelector('[aria-current="true"]'))throw Error('FIXTURE_CLOCK_NOT_HELD');
 flow.update({videoId,duration:durationSec,time:0,state:2,rate:1});
 const selected=flow.getDecision();
 if(selected.selectionState!=='auto_provisional'||selected.selectedId!==71)throw Error('FIXTURE_AUTO_SELECTION_NOT_READY');
 let ms=0;
 const clock=createSyncClockTrace({now:()=>ms,minGapMs:0});
 const captured=new Map(),byText=new Map(reference.map(r=>[r.text,r.lineId]));
 // Inspect actual DOM state and layout in the browser at each modeled clock
 // tick, rather than calling the selection algorithm or using LRC time for
 // displayed onset. A virtual tick is NOT real elapsed display/paint latency.
 for(ms=0;ms<=durationSec*1000;ms+=20){
  const sec=ms/1000;clock.add({videoId,duration:durationSec,time:sec,state:1,rate:1});
  flow.update({videoId,duration:durationSec,time:sec});
  const active=host.querySelectorAll('.prc-lyrics-line[aria-current="true"]');
  if(active.length>1)throw Error('MULTIPLE_ACTIVE_ROWS');
  const el=active[0];if(!el)continue;
  const lineId=byText.get(el.textContent);if(!lineId)throw Error('WRONG_DISPLAYED_LINE');
  const style=getComputedStyle(el),rect=el.getBoundingClientRect(),listRect=el.closest('.prc-lyrics-lines').getBoundingClientRect();
  if(el.hidden||style.display==='none'||style.visibility==='hidden'||!rect.width||!rect.height||rect.bottom<=listRect.top||rect.top>=listRect.bottom)throw Error('ACTIVE_ROW_NOT_VISIBLE');
  if(!captured.has(lineId))captured.set(lineId,{lineId,state:'observed',displayStartSec:sec,elapsedMs:ms,lineMatched:true});
 }
 clock.stop('player_ended');const t=clock.exportTrace();
 const uncertainty={clockMappingSec:0,eventResolutionSec:.02,avSkewSec:0};
 const shared={sourceKind:'synthetic',sourceAuthorized:true,independentObservation:true,methodVerified:true,clockMappingVerified:true,trace:t,uncertainty};
 const result=evaluateFormalSyncEvidence({videoId,durationSec,reference,plan,planCommittedBeforeCandidateReview:true,
 vocalCapture:{...shared,captureId:'fixture-vocal',referenceComplete:true},displayCapture:{...shared,captureId:'fixture-display',completeDisplayReviewed:true},
 displayRows:plan.sample.map(r=>captured.get(r.lineId)).filter(Boolean),manualCorrectionUsed:false,perSongPreparationUsed:false});
 // The view follows fresh media time rather than elapsed wall time across
 // pause/resume, backwards seek, rate changes and a loop-style return.
 // These explicit fixture snapshots are not real device playback commands.
 const row=()=>host.querySelector('.prc-lyrics-line[aria-current="true"]')?.textContent??null;
 const cases=[
  [4.2,1,1,'Synthetic phrase 3'],[4.2,2,1,'Synthetic phrase 3'],
  [4.2,1,1,'Synthetic phrase 3'],[2.2,1,1,'Synthetic phrase 1'],
  [3.2,1,1.5,'Synthetic phrase 2'],[5.2,1,1.5,'Synthetic phrase 4'],
  [2.2,1,1.5,'Synthetic phrase 1']
 ];
 for(const [time,state,rate,expected] of cases){flow.update({videoId,duration:durationSec,time,state,rate});if(row()!==expected)throw Error('FIXTURE_TRANSPORT_ROW_MISMATCH');}
 flow.update(null);if(row()!==null)throw Error('FIXTURE_STALE_ROW');
 flow.update({videoId,duration:durationSec,time:2.2,state:2,rate:1});if(row()!=='Synthetic phrase 1')throw Error('FIXTURE_CLOCK_RESTORE_ROW');
 flow.destroy();
 return {clockRecovery:true,transportSnapshots:cases.length+2,state:result.state,reason:result.reason,formalMeasurement:result.formalMeasurement,scope:result.scope,observedCount:result.observedCount,
  mae:result.meanAbsoluteError,max:result.maxAbsoluteError,uncertainty:result.observationUncertaintySec,calls,remaining:host.children.length};
};
</script>`;
(async()=>{
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(script);return;}
  const f=u.pathname.slice(1);
  if(!modules.has(f)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(fs.readFileSync(path.join(root,f)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  const engine=process.env.PRC_BROWSER_ENGINE==='webkit'?webkit:chromium;
  browser=await engine.launch({headless:true,...(engine===chromium&&process.env.PRC_CHROMIUM_PATH?{executablePath:process.env.PRC_CHROMIUM_PATH}:{}),...(engine===chromium?{args:["--no-sandbox"]}:{})});const page=await browser.newPage({viewport:{width:390,height:844}});
  const external=[];await page.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();external.push(r.request().url());return r.abort();});
  await page.goto(base);await page.waitForFunction(()=>typeof window.run==='function');
  const result=await page.evaluate(()=>window.run());
  assert.deepEqual(result.calls,['search',71]);assert.equal(result.clockRecovery,true);assert.equal(result.transportSnapshots,9);assert.equal(result.observedCount,15);assert.equal(result.state,'pass',JSON.stringify(result));
  assert.equal(result.scope,'synthetic');assert.equal(result.formalMeasurement,false);assert.ok(result.mae+result.uncertainty<=.3);assert.ok(result.max+result.uncertainty<=.7);
  assert.equal(result.remaining,0);assert.deepEqual(external,[]);
  console.log('PRC synthetic browser display evidence: '+JSON.stringify(result)+' external requests 0');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
