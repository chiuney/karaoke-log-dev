const {test}=require("node:test"),a=require("node:assert/strict");
const mod=import("../prc-practice-owner-trial.js"),videoId="abcdefghijk";
const snap=(time=60,state=1,extra={})=>({videoId,duration:180,time,state,rate:1,...extra});
test("owner trial requires explicit current content confirmation; disarms stale, changed, ended or unexpected buffering",async()=>{
 const {createOwnerTrialPolicy}=await mod,p=createOwnerTrialPolicy({videoId});
 a.equal(p.allows(snap()),false);a.equal(p.activate(snap(0,3)),false);a.equal(p.activate(snap()),true);
 a.equal(p.allows(snap()),true);a.equal(p.observe(snap(60,3)),false);a.equal(p.active(),false);
 for(const x of [null,snap(60,0),snap(60,1,{duration:181}),snap(60,1,{videoId:"zzzzzzzzzzz"})]){
  a.equal(p.activate(snap()),true);a.equal(p.observe(x),false);a.equal(p.active(),false);a.equal(p.allows(snap()),false);
 }
});
test("bounded recovery remains possible after explicit official seek; no indefinite buffering permission",async()=>{
 const {createOwnerTrialPolicy}=await mod;let time=0;const p=createOwnerTrialPolicy({videoId,now:()=>time});
 p.activate(snap());p.command("seek",58);time=100;a.equal(p.observe(snap(60,3)),true);
 time=700;a.equal(p.observe(snap(58.2)),true);time=800;a.equal(p.observe(snap(58.2,3)),false);
 p.activate(snap());p.command("seek",58);time=3000;a.equal(p.observe(snap(60,3)),false);
 p.activate(snap());p.stop();a.equal(p.active(),false);
});
