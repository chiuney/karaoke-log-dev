import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateBeforeRegistration} from '../prc-video-context.js';
const context={videoId:'abcdefghijk',generation:1,trackName:'Example',artistName:'Artist'};
const response={state:'ok',generation:1,videoId:context.videoId,video:{id:context.videoId,status:{privacyStatus:'public',embeddable:true},snippet:{title:'Artist - Example',channelId:'example',liveBroadcastContent:'none'},contentDetails:{duration:'PT5M23S'}}};
test('valid API duration permits advisory evaluation only',()=>{
 const r=evaluateBeforeRegistration({context,response,items:[]});
 assert.equal(r.state,'advisory');assert.equal(r.selectedId,null);assert.equal(r.requiresPlayerVerification,true);
});
test('missing or invalid duration holds evaluation',()=>{
 for(const duration of [null,'PT','PT0S','invalid']){
 const r=evaluateBeforeRegistration({context,response:{...response,video:{...response.video,contentDetails:{duration}}},items:[]});
 assert.equal(r.state,'hold');assert.equal(r.selectedId,null);
 }
});
test('missing context holds evaluation',()=>assert.equal(evaluateBeforeRegistration({response,items:[]}).state,'hold'));
