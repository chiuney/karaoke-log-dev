const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto");
const html=fs.readFileSync("practice-preview.html","utf8"),src=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const legacy={exports:{}};vm.runInNewContext(src,{module:legacy,globalThis:{}});
const m=legacy.exports,load=()=>import("data:text/javascript;base64,"+Buffer.from(fs.readFileSync("prc-practice-pitch.js","utf8")).toString("base64"));
const id="aaaaaaaaaaa",raw={schema:"prc-notes-v1",title:"試験曲",coverage:"complete",videoId:id,lengthMs:4000,timeUnit:"ms",pitchUnit:"midi",records:[{start:0,duration:500,pitch:60}]};
const pair={videoId:id,lengthMs:4000,rightsVerified:true,alignmentVerified:true,publicationVerified:true,notes:raw};
const doc={defaultView:{location:{origin:"https://chiuney.github.io"},KaraokeSynthetic:{pitch:m}}};
test("empty catalog and absent or inexact approved pair never enable sync",async()=>{
 const {preparePracticePitch,approvedPracticePitchPair}=await load();
 assert.equal(approvedPracticePitchPair(id),null);assert.equal(preparePracticePitch(doc,id),null);
 for(const patch of [{rightsVerified:false},{alignmentVerified:false},{publicationVerified:false},{videoId:"bbbbbbbbbbb"},{lengthMs:3999},{notes:{...raw,videoId:"bbbbbbbbbbb"}},{notes:{...raw,coverage:"partial"}},{notes:{...raw,records:[{start:0,duration:500,pitch:130}]}}]){
  assert.equal(preparePracticePitch(doc,id,()=>({...pair,...patch})),null);
 }
 assert.equal(preparePracticePitch({defaultView:{...doc.defaultView,location:{origin:"https://example.test"}}},id,()=>pair),null);
 const x=preparePracticePitch(doc,id,()=>pair);assert.ok(x);assert.equal(x.song.length,4000);assert.equal(x.song.notes[0][2],60);
 assert.ok(preparePracticePitch(doc,id,()=>pair).widgetId>x.widgetId);
});
test("legacy inline sync export and CSP remain valid in both HTML entries",()=>{
 for(const name of ["practice-preview.html","practice-isolated.html"]){
  const source=fs.readFileSync(name,"utf8"),script=source.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(source.includes("sha256-"+crypto.createHash("sha256").update(script).digest("base64")));
  assert.match(script,/pitch:Object\.freeze\(\{importYoutubeNotes,syncNotesMatch,createYoutubeSync\}\)/);
  assert.match(source,name==='practice-isolated.html'?/practice-access\.js\?v=prc-isolated-eval-v1/:/practice-access\.js\?v=prc-unified-v5/);
  if(name==='practice-isolated.html')assert.match(source,/connect-src https:\/\/mpewcakridmkfwefcilm\.supabase\.co https:\/\/lrclib\.net\/api\/v2\/search;/);
  assert.equal(/connect-src[^;]*https:\/\/lrclib\.net(?: |;)/.test(source),name==="practice-preview.html");
 }
});
