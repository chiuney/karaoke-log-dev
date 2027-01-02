const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts','prc-b-calibration');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const html=fs.readFileSync(path.join(root,'prc-sync-b-calibration.html'));
 const server=http.createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)}else res.writeHead(404).end()});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const name=process.env.PRC_BROWSER_ENGINE||'chromium';let browser;
 try{
  const engine=name==='webkit'?webkit:chromium;
  browser=await engine.launch({headless:true,...(name==='chromium'?{args:['--no-sandbox']}:{})});
  const tags=new Set();
  for(const scenario of ['normal','stopped','overdue','multiple_due']){
   const page=await browser.newPage({acceptDownloads:true});const errors=[],external=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();external.push(r.request().url());return r.abort()});
   await page.addInitScript(()=>{
    window.scheduled=[];
    const Audio=window.AudioContext||window.webkitAudioContext;
    const original=Audio.prototype.createOscillator;
    Audio.prototype.createOscillator=function(){const osc=original.call(this),start=osc.start;
      osc.start=function(time){window.scheduled.push({time,frequency:osc.frequency.value});return start.call(this,time)};return osc};
   });
   await page.goto(base);await page.locator('#start').click();
   await page.waitForFunction(()=>window.scheduled.length===5,{},{timeout:5000});
   const scheduled=await page.evaluate(()=>window.scheduled);
   const tag=await page.locator('#status').textContent();assert.match(tag,/^[a-f0-9-]{36}$/);
   assert.ok(!tags.has(tag));tags.add(tag);
   if(scenario==='stopped')await page.locator('#stop').click();
   if(scenario==='overdue'||scenario==='multiple_due'){
    await page.evaluate(ms=>{const until=performance.now()+ms;while(performance.now()<until){}},scenario==='overdue'?1350:2400);
   }
   await page.locator('#save').waitFor({state:'visible'});
   await page.waitForFunction(()=>!document.querySelector('#save').disabled,{},{timeout:10000});
   const download=page.waitForEvent('download');await page.locator('#save').click();
   const file=await (await download).path();const log=JSON.parse(fs.readFileSync(file,'utf8'));
   fs.writeFileSync(path.join(out,name+'-'+scenario+'.json'),JSON.stringify({log,scheduled,errors,external},null,2));
   assert.equal(log.tag,tag);assert.equal(log.schema,'prc-b-calibration-diagnostic-v1');assert.equal(log.formalMeasurement,false);assert.equal(log.avSkewVerified,false);assert.equal(log.stopped,true);
   assert.equal(log.events.length,5);assert.equal(scheduled.length,5);
   assert.deepEqual(log.events.map(e=>e.id),[1,2,3,4,5]);
   for(const [i,e] of log.events.entries()){assert.equal(scheduled[i].time,e.scheduledAudioSec);assert.equal(scheduled[i].frequency,900+i*100)}
   if(scenario==='normal'){
    assert.equal(log.reason,'completed');
    for(const e of log.events){assert.ok(e.visualCallbackMs>=e.plannedPerformanceMs);assert.ok(e.visualCallbackMs-e.plannedPerformanceMs<=100);assert.ok(e.visualOffCallbackMs-e.visualCallbackMs>=150)}
   }else if(scenario==='stopped')assert.equal(log.reason,'user_stopped');
   else assert.equal(log.reason,'visual_event_missed');
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log(JSON.stringify({engine:name,scenario,result:'PASS',reason:log.reason,visualEvents:log.events.filter(e=>e.visualOffCallbackMs!==null).length,scheduledAudio:scheduled.length,formalMeasurement:false}));
   await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
