import {test} from 'node:test';import assert from 'node:assert/strict';
import {createRepeatController} from '../prc-practice-core.js';
import {createYoutubePracticeSession} from '../prc-youtube-session.js';
import {sanitize} from '../prc-diagnostic.js';
const id='aaaaaaaaaaa',spec={videoId:id,start:60,end:65,duration:180};
function fixture(){const r=createRepeatController({maxGapMs:500,sampledCrossing:true});r.configure(spec);r.enable();return r;}
const snap=(time,state=1,extra={})=>({videoId:id,time,state,duration:180,rate:2,allowed:true,...extra});
test('bridge cadence at 2x crosses once, then waits for observed return',()=>{
 const r=fixture();r.observe(snap(64.7),0);assert.deepEqual(r.observe(snap(65.5),416),{type:'seek',time:60});
 assert.equal(r.observe(snap(65.5,3),700).type,'none');assert.equal(r.observe(snap(60.1),1000).type,'none');assert.equal(r.getState().pending,false);
});
test('transient buffering and requalification keep request but issue no seeks',()=>{
 const r=fixture();r.observe(snap(62),0);
 assert.equal(r.observe(snap(62,3,{suspend:true}),300).type,'suspended');
 assert.equal(r.observe(snap(62,3,{suspend:true}),4300).type,'suspended');
 assert.equal(r.observe(snap(62.2,1,{suspend:true}),4600).type,'suspended');
 assert.equal(r.observe(snap(63),5000).type,'none');assert.equal(r.getState().enabled,true);
 r.observe(snap(64.7),6000);assert.equal(r.observe(snap(65.5),6416).type,'seek');
});
test('suspension aborts on timeout, identity, hidden, outside or pause',()=>{
 for(const [s,t] of [[snap(62,3,{suspend:true}),8500],[snap(62,3,{suspend:true,videoId:'bbbbbbbbbbb'}),500],[snap(62,3,{suspend:true,hidden:true}),500],[snap(70,3,{suspend:true}),500],[snap(62,2,{suspend:true}),500],[snap(62,3,{suspend:true,duration:181}),500]]){
  const r=fixture();r.observe(snap(62),0);r.observe(snap(62,3,{suspend:true}),300);assert.equal(r.observe(s,t).type,'disabled');assert.equal(r.getState().enabled,false);
 }
});
test('session never seeks while gate false and recovers on fresh stable observations',()=>{
 let s=snap(62),now=0,gate=true;const actions=[];
 const player={getVideoUrl:()=> 'https://www.youtube.com/watch?v='+id,getCurrentTime:()=>s.time,getDuration:()=>s.duration,getPlayerState:()=>s.state,getPlaybackRate:()=>s.rate,seekTo:t=>actions.push(t)};
 const session=createYoutubePracticeSession({player,videoId:id,allowed:()=>true,visible:()=>true,contentControlAllowed:()=>gate,now:()=>now,sampledBridge:true});
 session.configure(spec);session.toggle(true);session.tick();gate=false;s=snap(62,3);now=300;assert.equal(session.tick().action.type,'suspended');assert.deepEqual(actions,[]);
 s=snap(63);now=4000;assert.equal(session.tick().action.type,'suspended');gate=true;now=4300;session.tick();s=snap(64.7);now=5000;session.tick();s=snap(65.5);now=5416;assert.equal(session.tick().action.type,'seek');assert.deepEqual(actions,[60]);
});
test('diagnostic allowlist rejects content and identifiers',()=>{
 assert.deepEqual(sanitize('lyrics_candidate',{index:0,duration:200,delta:5,hasSynced:true,hasPlain:true,id:123,text:'synthetic',token:'secret'}),{type:'lyrics_candidate',index:0,duration:200,delta:5,hasSynced:true,hasPlain:true});
 assert.deepEqual(sanitize('lyrics_alignment',{hasRows:true,offsetMs:500,plain:'synthetic',id:5}),{type:'lyrics_alignment',hasRows:true,offsetMs:500});
});
test('explicit resume retains repeat through paused, buffering and playing while gate requalifies',()=>{
 const r=fixture();r.observe(snap(62,2),0);
 assert.equal(r.prepareResume(snap(62,2),100),true);
 assert.equal(r.observe(snap(62,2,{suspend:true}),150).type,'suspended');
 assert.equal(r.observe(snap(62,3,{suspend:true}),350).type,'suspended');
 assert.equal(r.observe(snap(62.1,1,{suspend:true}),700).type,'suspended');
 assert.equal(r.observe(snap(63),1200).type,'none');assert.equal(r.getState().enabled,true);
 r.observe(snap(64.7),2200);assert.equal(r.observe(snap(65.5),2616).type,'seek');
});
test('explicit resume accepts first playing sample without a preceding buffering snapshot',()=>{
 const r=fixture();r.observe(snap(62,2),0);assert.equal(r.prepareResume(snap(62,2),100),true);
 assert.equal(r.observe(snap(62.2,1,{suspend:true}),300).type,'suspended');
 assert.equal(r.observe(snap(63),800).type,'none');assert.equal(r.getState().enabled,true);
});
test('resume fails closed if outside, changed duration or identity, timeout, revoked access or pause after progress',()=>{
 for(const [s,t] of [[snap(66,1,{suspend:true}),500],[snap(62,1,{suspend:true,duration:181}),500],[snap(62,1,{videoId:'bbbbbbbbbbb'}),500],[snap(62,2,{suspend:true}),8201],[snap(62,1,{allowed:false}),500],[snap(62,1,{hidden:true}),500]]){
  const r=fixture();r.observe(snap(62,2),0);r.prepareResume(snap(62,2),100);assert.equal(r.observe(s,t).type,'disabled');
 }
 const r=fixture();r.observe(snap(62,2),0);r.prepareResume(snap(62,2),100);r.observe(snap(62.2,1,{suspend:true}),200);
 assert.equal(r.observe(snap(62.2,2,{suspend:true}),300).type,'disabled');
});
test('resume cannot be armed by invalid position or non-paused snapshot',()=>{
 const r=fixture();for(const s of [snap(66,2),snap(62),snap(62,2,{duration:181}),snap(62,2,{allowed:false})])assert.equal(r.prepareResume(s,0),false);
 // Still fails closed on unauthorized playing state with no explicit resume.
 assert.equal(r.observe(snap(62,1,{suspend:true}),10).type,'disabled');
});
test('bridge session resumes in-range paused repeat without automatic command until requalified',()=>{
 let s=snap(62,2),now=0,gate=true;const actions=[];
 const player={getVideoUrl:()=> 'https://www.youtube.com/watch?v='+id,getCurrentTime:()=>s.time,getDuration:()=>s.duration,getPlayerState:()=>s.state,getPlaybackRate:()=>s.rate,seekTo:t=>actions.push(t)};
 const session=createYoutubePracticeSession({player,videoId:id,allowed:()=>true,visible:()=>true,contentControlAllowed:()=>gate,now:()=>now,sampledBridge:true});
 session.configure(spec);session.toggle(true);session.tick();now=100;assert.equal(session.noteResume(),true);
 gate=false;s=snap(62,2);now=150;assert.equal(session.tick().action.type,'suspended');s=snap(62.2);now=450;assert.equal(session.tick().action.type,'suspended');assert.deepEqual(actions,[]);
 gate=true;s=snap(63);now=1000;session.tick();assert.equal(session.getState().enabled,true);s=snap(64.7);now=2000;session.tick();s=snap(65.5);now=2416;assert.equal(session.tick().action.type,'seek');assert.deepEqual(actions,[60]);
});
