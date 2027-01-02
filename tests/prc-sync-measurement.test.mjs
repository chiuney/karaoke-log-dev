
import test from 'node:test';
import assert from 'node:assert/strict';
import {assessSyncMeasurement} from '../prc-sync-measurement.js';
const rows=Array.from({length:15},(_,i)=>({section:['early','middle','late'][Math.floor(i/5)],lineId:'synthetic-'+i,vocalStartSec:10+i*3,displayStartSec:10+i*3+0.2,lineMatched:true}));
const options={rows,observationUncertaintySec:0.05,independentVocalObservation:true,displayObservation:true,measurementMethodVerified:true,manualCorrectionUsed:false,perSongPreparationUsed:false};
test('formal computation requires independently measured inputs and fifteen unique rows',()=>{
 assert.equal(assessSyncMeasurement(options).state,'pass');
 assert.ok(Math.abs(assessSyncMeasurement(options).meanAbsoluteError-0.2)<1e-9);
 for(const k of ['independentVocalObservation','displayObservation','measurementMethodVerified'])assert.equal(assessSyncMeasurement({...options,[k]:false}).state,'not_measured');
 assert.equal(assessSyncMeasurement({...options,rows:rows.slice(0,14)}).state,'not_measured');
 assert.equal(assessSyncMeasurement({...options,rows:[...rows.slice(0,14),rows[13]]}).state,'not_measured');
});
test('line mismatch, correction and preparation fail',()=>{
 for(const key of ['manualCorrectionUsed','perSongPreparationUsed'])assert.equal(assessSyncMeasurement({...options,[key]:true}).state,'fail');
 const bad=rows.map((row,i)=>i===0?{...row,lineMatched:false}:row);
 assert.equal(assessSyncMeasurement({...options,rows:bad}).state,'fail');
});
test('uncertainty cannot turn a borderline result into a pass',()=>{
 const borderline=rows.map(row=>({...row,displayStartSec:row.vocalStartSec+0.29}));
 assert.equal(assessSyncMeasurement({...options,rows:borderline}).state,'inconclusive');
 const bad=rows.map((row,i)=>i===0?{...row,displayStartSec:row.vocalStartSec+1.2}:row);
 assert.equal(assessSyncMeasurement({...options,rows:bad}).state,'fail');
});

test('v0.2 directional limits and uncertainty',()=>{
 const at=(delta)=>rows.map((r,i)=>i===0?{...r,displayStartSec:r.vocalStartSec+delta}:r);
 for(const delta of [-0.71,0.51])assert.equal(assessSyncMeasurement({...options,rows:at(delta),observationUncertaintySec:0}).state,'fail');
 for(const delta of [-0.7,0.5])assert.equal(assessSyncMeasurement({...options,rows:at(delta),observationUncertaintySec:0}).state,'pass');
 assert.equal(assessSyncMeasurement({...options,observationUncertaintySec:0.101}).state,'not_measured');
 assert.equal(assessSyncMeasurement({...options,rows:rows.map(r=>({...r,displayStartSec:r.vocalStartSec+0.301})),observationUncertaintySec:0}).state,'fail');
});
test('v0.2 accepts additional independently observed lines',()=>{
 const extra=['early','middle','late'].map((section,i)=>({...rows[i],section,lineId:'extra-'+i}));
 const result=assessSyncMeasurement({...options,rows:[...rows,...extra]});
 assert.equal(result.state,'pass');
 assert.ok(Math.abs(result.meanAbsoluteError-0.2)<1e-9);
});

test('100 ms uncertainty accepts only floating-point boundary noise, not genuine excess',()=>{
 for(const uncertainty of [.099999999999,.1,.1+.1*Number.EPSILON,.1+5e-13]){
  const result=assessSyncMeasurement({...options,observationUncertaintySec:uncertainty});
  assert.notEqual(result.state,'not_measured');
  assert.equal(result.observationUncertaintySec,Math.min(uncertainty,.1));
 }
 for(const uncertainty of [.1+2e-12,.100000001,.1001,.101,-Number.EPSILON,NaN,Infinity]){
  assert.equal(assessSyncMeasurement({...options,observationUncertaintySec:uncertainty}).state,'not_measured');
 }
});
