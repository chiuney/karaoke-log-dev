import test from "node:test";
import assert from "node:assert/strict";
import {loadPracticePitch} from "../prc-pitch-source.mjs";
const id="abcdefghijk";
const response=data=>({ok:true,status:200,json:async()=>data});
test("authorization and invalid IDs stop before transport",async()=>{
 let calls=0;const transport=async()=>{calls++;};
 await assert.rejects(loadPracticePitch(id,{transport}),/not authorized/);
 await assert.rejects(loadPracticePitch("bad",{authorized:true,transport}),/invalid video ID/);
 assert.equal(calls,0);
});
test("two-stage acquisition uses matching video and synthetic frames",async()=>{
 const paths=[];
 const transport=async(path,options)=>{
  paths.push(path);assert.equal(options.credentials,"omit");
  return paths.length===1?response({song:{code:"abcdef012",permalink:"https://www.youtube.com/watch?v="+id,length:0.1,name:"Synthetic"},status:{melody:true}}):response({analysis:{voice:[[[[440,0],10]]]}});
 };
 const result=await loadPracticePitch(id,{authorized:true,transport});
 assert.equal(result.lengthMs,100);
 assert.deepEqual(result.records,[{start:0,duration:100,pitch:69}]);
 assert.deepEqual(paths,["/songs/www.youtube.com%2Fwatch%3Fv%3Dabcdefghijk?format=json","/songs/abcdef012/info.json"]);
});
test("404 stops acquisition",async()=>{
 let calls=0;
 await assert.rejects(loadPracticePitch(id,{authorized:true,transport:async()=>{calls++;return {ok:false,status:404};}}),/HTTP 404/);
 assert.equal(calls,1);
});
