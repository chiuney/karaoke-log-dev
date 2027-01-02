const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/../prc-sync-b-calibration.html','utf8');
const source=html.split('<script type="module">')[1].split('</script>')[0];
async function setup(){
 let t=0,next=null;
 const el=Object.fromEntries(['start','stop','save','flash','status'].map(id=>[id,{disabled:false,className:'',textContent:''}]));
 class Audio {
  constructor(){this.state='running';this.sampleRate=44100;this.destination={}}
  get currentTime(){return t/1000}
  async resume(){}
  async close(){}
  createOscillator(){return {frequency:{value:0},connect(){},start(){},stop(){}}}
  createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){}}}
 }
 const sandbox=vm.createContext({window:{AudioContext:Audio},document:{hidden:false,getElementById:id=>el[id],addEventListener(){}},crypto:{randomUUID:()=> '12345678-1234-1234-1234-123456789abc'},performance:{now:()=>t},requestAnimationFrame:cb=>(next=cb,1),cancelAnimationFrame:()=>{next=null}});
 vm.runInContext(source,sandbox);
 await el.start.onclick();
 function frame(at){assert.ok(next,'callback queued');t=at;const cb=next;next=null;cb()}
 function read(){return JSON.parse(vm.runInContext('JSON.stringify(run)',sandbox))}
 return {frame,read,el};
}
(async()=>{
 let s=await setup();
 for(let t=10;t<=6000;t+=10)s.frame(t);
 let r=s.read();assert.equal(r.reason,'completed');assert.equal(r.frameTiming.maxCallbackGapMs,10);assert.equal(r.frameTiming.missed,null);assert.equal(r.frameTiming.callbackCount,600);assert.equal(r.formalMeasurement,false);assert.equal(r.avSkewVerified,false);console.log('PASS normal diagnostic');
 s=await setup();s.frame(1008);s.frame(1158);s.frame(2008);s.frame(3025);r=s.read();
 assert.equal(r.reason,'visual_event_missed');assert.deepEqual(r.frameTiming.missed.dueIds,[3]);assert.deepEqual(r.frameTiming.missed.unclosedIds,[2]);assert.equal(r.frameTiming.missed.callbackGapMs,1017);assert.equal(r.events[1].visualOffCallbackMs,null);console.log('PASS pending-off then next event, synthetic pattern consistent with live report');
 s=await setup();s.frame(1101);r=s.read();assert.equal(r.reason,'visual_event_missed');assert.deepEqual(r.frameTiming.missed.overdueIds,[1]);assert.equal(r.frameTiming.missed.callbackGapMs,1101);console.log('PASS overdue');
 s=await setup();s.frame(2400);r=s.read();assert.equal(r.reason,'visual_event_missed');assert.deepEqual(r.frameTiming.missed.dueIds,[1,2]);assert.deepEqual(r.frameTiming.missed.overdueIds,[1,2]);console.log('PASS multiple overdue');
 s=await setup();s.frame(1000);s.el.stop.onclick();r=s.read();assert.equal(r.reason,'user_stopped');assert.equal(r.frameTiming.missed,null);assert.equal(r.frameTiming.callbackCount,1);console.log('PASS manual stop');
 console.log('5/5 deterministic simulation; physical/browser measurements 0');
})().catch(e=>{console.error(e);process.exitCode=1})
