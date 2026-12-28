import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {prepareConvertedPracticePitch} from "../prc-pitch-adapter.mjs";
import {loadPracticePitch} from "../prc-pitch-source.mjs";
const html=fs.readFileSync("practice-preview.html","utf8"),src=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const legacy={exports:{}};vm.runInNewContext(src,{module:legacy,globalThis:{}});
const doc={defaultView:{location:{origin:"https://chiuney.github.io"},KaraokeSynthetic:{pitch:legacy.exports}}};
const {preparePracticePitch}=await import("data:text/javascript;base64,"+Buffer.from(fs.readFileSync("prc-practice-pitch.js","utf8")).toString("base64"));
const id="abcdefghijk";
test("synthetic acquisition connects to guarded existing pitch model",async()=>{
 const transport=async path=>({ok:true,json:async()=>path.endsWith("info.json")?{analysis:{voice:[[[[440,0],400]]]}}:{song:{code:"abcdef012",permalink:"https://www.youtube.com/watch?v="+id,length:4,name:"Synthetic"},status:{melody:true}}});
 const converted=await loadPracticePitch(id,{authorized:true,transport});
 const review={videoId:id,lengthMs:4000,rightsVerified:true,alignmentVerified:true,publicationVerified:true,coverageVerified:true};
 for(const flag of ["rightsVerified","alignmentVerified","publicationVerified","coverageVerified"])assert.equal(prepareConvertedPracticePitch(doc,converted,{...review,[flag]:false},preparePracticePitch),null);
 const prepared=prepareConvertedPracticePitch(doc,converted,review,preparePracticePitch);
 assert.ok(prepared);assert.equal(prepared.song.length,4000);assert.equal(prepared.song.notes[0][2],69);
});
