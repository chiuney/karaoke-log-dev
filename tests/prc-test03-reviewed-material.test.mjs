import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewedLocalMaterialGate} from '../prc-test03-reviewed-material.js';
const v='abcdefghijk',v2='zyxwvutsrqp',id=123;
const meta={id,trackName:'Fixture track',artistName:'Fixture artist',albumName:'Fixture album',duration:240,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:false};
const lead={id,videoId:v,mode:'comparison_only',canMeasure:false,apiDuration:240,lyricDuration:240};
const pair={videoId:v,evaluation:{state:'advisory',selectedId:null,productSelectionAllowed:false,candidates:[lead]}};
const result={state:'advisory',practicalSyncStatus:'unconfirmed',selectedId:null,productSelectionAllowed:false,lyricsMetadata:[meta],results:[pair]};
const src={...meta,syncedLyrics:'[00:01.00]fixture one\n[00:05.00]fixture two'};
const args={videoId:v,lyricId:id,raw:JSON.stringify(src),playerDuration:240};
const make=(r=result,overrides={})=>createReviewedLocalMaterialGate({getAuthorizedEvaluation:()=>r,allowed:()=>true,rightsApproved:()=>true,sourceReviewed:()=>true,...overrides});
test('local material uses the explicit reviewed pair, never a fixed previous-song ID',()=>{
 const m=make().prepare(args);
 assert.equal(m.id,id);assert.equal(m.videoId,v);assert.equal(m.rowCount,2);
 assert.equal(m.mode,'comparison_only');assert.equal(m.canMeasure,false);
 assert.equal(m.selectedId,null);assert.equal(m.productSelectionAllowed,false);
 assert.equal(m.recordingIdentityVerified,false);assert.equal(m.practicalSyncStatus,'unconfirmed');
});
test('reject missing permission or changed evaluation, and never accept a previously fixed ID',()=>{
 for(const key of ['allowed','rightsApproved','sourceReviewed'])assert.throws(()=>make(result,{[key]:()=>false}).prepare(args));
 for(const patch of [{videoId:v2},{lyricId:1883831},{playerDuration:243}])assert.throws(()=>make().prepare({...args,...patch}));
 let calls=0;assert.throws(()=>make(result,{getAuthorizedEvaluation:()=>++calls===1?result:{...result}}).prepare(args));
});
test('reject mismatched source metadata, missing or invalid rows, and timestamps outside recording',()=>{
 for(const patch of [{id:321},{trackName:'Other'},{artistName:'Other'},{albumName:'Other version'},{duration:241},{instrumental:true},{syncedLyrics:''},{syncedLyrics:'bad'},{syncedLyrics:'[04:00.00]fixture'}]){
  assert.throws(()=>make().prepare({...args,raw:JSON.stringify({...src,...patch})}));
 }
});
test('reject unsupported or ambiguous pair and restricted gate',()=>{
 for(const r of [{...result,state:'hold'},{...result,productSelectionAllowed:true},{...result,lyricsMetadata:[meta,meta]},{...result,results:[pair,pair]},
  {...result,results:[{...pair,evaluation:{...pair.evaluation,candidates:[{...lead,canMeasure:true}]}}]},
  {...result,results:[{...pair,evaluation:{...pair.evaluation,candidates:[lead,lead]}}]}]){
  assert.throws(()=>make(r).prepare(args));
 }
});
