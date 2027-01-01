import {test} from 'node:test';import assert from 'node:assert/strict';
import {mountPracticeLyricsFlow} from '../prc-practice-lyrics-flow.js';
import {selectWithContext} from '../prc-video-context.js';
class Element{
 constructor(doc,tag){this.ownerDocument=doc;this.tag=tag;this.children=[];this.attrs={};this.style={removeProperty:k=>{delete this.style[k]}};this.listeners={};this.scrollTop=0;this.offsetHeight=44;this.clientHeight=100;}
 append(...els){for(const el of els){el.parent=this;el.offsetTop=this.children.length*44;this.children.push(el)}}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null}}
 replaceChildren(...els){for(const x of this.children)x.parent=null;this.children=[];this.append(...els)}
 insertBefore(el,before){el.parent=this;this.children.splice(this.children.indexOf(before),0,el)}
 get lastChild(){return this.children.at(-1)}
 setAttribute(k,v){this.attrs[k]=String(v)}
 removeAttribute(k){delete this.attrs[k]}
 addEventListener(t,f){this.listeners[t]=f}
 click(){this.listeners.click?.()}
}
const doc={createElementNS(ns,tag){return new Element(this,tag)},createElement(t){return new Element(this,t)}};
const meta=(id,duration,extra={})=>({id,duration,trackName:'Synthetic',artistName:'Example',albumName:'Album '+id,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true,...extra});
const flatten=x=>[x,...x.children.flatMap(flatten)];
const btn=(h,label)=>flatten(h).find(x=>x.tag==='button'&&(x.textContent?.includes(label)||x.attrs["aria-label"]?.includes(label)));
const idle=()=>new Promise(r=>setImmediate(r));
const videoId="abcdefghijk",verifiedChannels=[{channelId:"synthetic",artistName:"Example",reviewed:true}];
const video={id:videoId,status:{privacyStatus:"public",embeddable:true},snippet:{title:"Example - Synthetic (Original Version) (Official Audio)",channelId:"synthetic",liveBroadcastContent:"none"}};
function fixture(items,{permitted=true,fail=new Set(),metadata=video,recordOverride={}}={}){
 const host=doc.createElement('main'),calls=[],refs=[];let auth=permitted;
 const flow=mountPracticeLyricsFlow({host,videoId,getVideoMetadata:async()=>metadata,verifiedChannels,trackName:'Synthetic',artistName:'Example',allowed:()=>true,rightsApproved:()=>auth,automatic:true,onSection:()=>true,onReference:x=>refs.push(x),provider:{
  search:async()=>{calls.push('search');return items},
  getById:async id=>{calls.push(id);if(fail.has(id))throw Error('LYRIC_HTTP_ERROR');const m=items.find(x=>x.id===id);return {...m,plain:'架空テスト行 '+id,rows:m.hasSyncedLyrics?[{timeMs:1000,lines:['架空行 A']},{timeMs:2000,lines:['架空行 B']}]:null,...recordOverride}}
 }});
 return {host,flow,calls,refs,revoke(){auth=false}};
}
test('metadata: near sync, normal variant, deterministic dedup and rejection',()=>{
 const arr=[meta(5,201,{albumName:'Live'}),meta(2,201),meta(1,199),meta(3,200,{instrumental:true}),meta(4,200,{artistName:'Other'}),meta(6,200,{hasSyncedLyrics:false}),meta(7,230),meta(1,199)];
 const result=selectWithContext({context:{videoId,generation:1,duration:200,trackName:'Synthetic',artistName:'Example'},items:arr,retainFarForManual:true});
 assert.deepEqual(new Set(result.candidates.map(x=>x.id)),new Set([1,2,5,6,7]));assert.equal(result.selectedId,null);
});
test('ambiguous close candidates hold, explicit selection then change and cancel',async()=>{
 const f=fixture([meta(2,201),meta(1,200)]);f.flow.update({duration:200,time:1.2});await idle();
 assert.deepEqual(f.calls,['search']);assert.ok(btn(f.host,'Album 1'));btn(f.host,'Album 1').click();await idle();assert.deepEqual(f.calls,['search',1]);assert.ok(btn(f.host,'歌詞を変更'));assert.ok(!btn(f.host,'おすすめ'));
 assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));btn(f.host,'歌詞を変更').click();assert.ok(btn(f.host,'Album 2'));btn(f.host,'設定に戻る').click();assert.deepEqual(f.calls,['search',1]);
 btn(f.host,'歌詞を変更').click();btn(f.host,'Album 2').click();await idle();assert.deepEqual(f.calls,['search',1,2]);assert.equal(f.refs.at(-1),2);assert.ok(btn(f.host,'歌詞を変更'));
});
test('far candidates remain manual-only and display plain text when explicitly selected',async()=>{
 const f=fixture([meta(9,245),meta(8,240)]);f.flow.update({duration:200,time:1});await idle();
 assert.deepEqual(f.calls,['search']);btn(f.host,'Album 8').click();await idle();assert.deepEqual(f.calls,['search',8]);assert.ok(flatten(f.host).some(x=>x.textContent==='架空テスト行 8'));assert.ok(!btn(f.host,'区間指定'));assert.ok(btn(f.host,'歌詞を変更'));
});
test('manual replacement failure retains the previous display',async()=>{
 const f=fixture([meta(1,200),meta(2,201)],{fail:new Set([2])});f.flow.update({duration:200,time:1.2});await idle();btn(f.host,'Album 1').click();await idle();btn(f.host,'歌詞を変更').click();btn(f.host,'Album 2').click();await idle();assert.equal(f.refs.at(-1),1);assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));assert.ok(btn(f.host,'歌詞を変更'));
});
test('no match and authorization revocation',async()=>{
 const a=fixture([meta(1,200,{artistName:'Other'})]);a.flow.update({duration:200,time:1});await idle();assert.deepEqual(a.calls,['search']);assert.ok(!btn(a.host,'歌詞を変更'));
 const b=fixture([meta(2,200)]);b.flow.update({duration:200,time:1});await idle();b.revoke();b.flow.update({duration:200,time:2});assert.ok(!btn(b.host,'歌詞を変更'));assert.equal(b.refs.at(-1),null);
 const c=fixture([meta(2,200)],{permitted:false});c.flow.update({duration:200,time:1});await idle();assert.deepEqual(c.calls,[]);
});
test('modest duration difference uses real timing, no automatic section permission',async()=>{
 const f=fixture([meta(1,206),meta(2,204,{hasSyncedLyrics:false})]);
 f.flow.update({duration:200,time:1.2});await idle();
 assert.deepEqual(f.calls,['search']);btn(f.host,'Album 1').click();await idle();assert.deepEqual(f.calls,['search',1]);assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
 assert.ok(!btn(f.host,'区間指定'));btn(f.host,'歌詞を0.5秒遅らせる').click();
 assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
 f.flow.update({duration:200,time:1.6});assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
});
test('large duration difference allows explicitly trying existing timing and returning to plain',async()=>{
 const f=fixture([meta(1,240)]);f.flow.update({duration:200,time:1.2});await idle();btn(f.host,'Album 1').click();await idle();
 assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));btn(f.host,'仮同期を試す').click();
 assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));assert.ok(!btn(f.host,'区間指定'));
 btn(f.host,'同期なしで表示').click();assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
});
test('no real timing means no invented sync',async()=>{
 const f=fixture([meta(1,200,{hasSyncedLyrics:false})]);f.flow.update({duration:200,time:1.2});await idle();btn(f.host,'Album 1').click();await idle();
 assert.ok(!btn(f.host,'仮同期'));assert.ok(!btn(f.host,'0.5秒'));
});

test('unverified video metadata is preserved as manual candidate, never automatically fetched',async()=>{const f=fixture([meta(1,200)],{metadata:null});f.flow.update({duration:200,time:1.2});await idle();assert.deepEqual(f.calls,['search']);assert.equal(f.flow.getDecision().selectionState,'needs_review');btn(f.host,'Album 1').click();await idle();assert.deepEqual(f.calls,['search',1]);assert.equal(f.flow.getDecision().syncState,'provisional');});
test('transient clock loss after search begins does not repeat lookup or discard the current metadata',async()=>{
 let release;const host=doc.createElement('main'),calls=[];
 const flow=mountPracticeLyricsFlow({host,videoId,trackName:'Synthetic',artistName:'Example',allowed:()=>true,rightsApproved:()=>true,automatic:true,onSection:()=>true,
 getVideoMetadata:async()=>{calls.push("metadata");return null;},provider:{search:()=>{calls.push("search");return new Promise(r=>release=r);},getById:()=>assert.fail("not automatic")}});
 flow.update({duration:200,time:1});await idle();flow.update(null);release([meta(1,200)]);await idle();
 assert.deepEqual(calls,["metadata","search"]);flow.update({duration:200,time:2});await idle();assert.deepEqual(calls,["metadata","search"]);assert.equal(flow.getDecision().selectionState,"needs_review");flow.destroy();
});
test('obsolete metadata after destroy never triggers search or lyric fetch',async()=>{
 let release;const host=doc.createElement('main'),calls=[];
 const flow=mountPracticeLyricsFlow({host,videoId,trackName:'Synthetic',artistName:'Example',allowed:()=>true,rightsApproved:()=>true,automatic:true,onSection:()=>true,
 getVideoMetadata:()=>new Promise(r=>release=r),provider:{search:()=>calls.push("search"),getById:()=>assert.fail()}});
 flow.update({duration:200,time:1});flow.destroy();release(video);await idle();assert.deepEqual(calls,[]);assert.equal(flow.getDecision().selectedId,null);
});


test('validated auto candidate fetches once; invalid fetched rows retain plain lyrics without retry',async()=>{
 const metadata={...video,contentDetails:{duration:'PT3M20S'}};
 const f=fixture([meta(1,200)],{metadata});f.flow.update({time:1.2,duration:200,videoId});await idle();
 assert.deepEqual(f.calls,['search',1]);assert.equal(f.flow.getDecision().selectionState,'auto_provisional');assert.equal(f.flow.getDecision().selectedId,1);
 btn(f.host,'歌詞を変更').click();assert.deepEqual(f.calls,['search',1]);assert.equal(btn(f.host,'Album 1').attrs['aria-pressed'],'true');
 f.flow.update({time:2,duration:203,videoId});assert.equal(f.flow.getDecision().selectedId,null);assert.deepEqual(f.calls,['search',1]);
 const bad=fixture([meta(1,200)],{metadata,recordOverride:{rows:[{timeMs:1000,lines:['架空行 A']}]}});
 bad.flow.update({time:1,duration:200,videoId});await idle();
 assert.deepEqual(bad.calls,['search',1]);assert.equal(bad.flow.getDecision().selectedId,1);assert.equal(bad.flow.getDecision().syncState,'none');assert.ok(flatten(bad.host).some(x=>x.textContent==='架空テスト行 1'));assert.ok(!flatten(bad.host).some(x=>x.attrs['aria-current']==='true'));assert.equal(bad.flow.getDecision().selectionState,'needs_review');assert.equal(bad.flow.getDecision().decision.selectedId,null);assert.equal(bad.flow.getDecision().decision.candidates[0].reviewReason,'INVALID_FETCHED_SYNC');
 bad.flow.update({time:2,duration:200,videoId});await idle();assert.deepEqual(bad.calls,['search',1]);
});
test('similar candidates remain individual choices until selected records establish same rows',async()=>{
 const f=fixture([meta(1,200),meta(2,200,{albumName:'Album 1'})]);f.flow.update({time:1,duration:200});await idle();
 const selectButtons=()=>flatten(f.host).filter(x=>x.tag==='button'&&x.textContent?.includes('Album 1'));
 assert.ok(flatten(f.host).some(x=>x.tag==='details'));assert.equal(selectButtons().length,2);
 selectButtons()[0].click();await idle();btn(f.host,'歌詞を変更').click();selectButtons()[1].click();await idle();
 btn(f.host,'歌詞を変更').click();assert.equal(selectButtons().length,1);assert.equal(selectButtons()[0].attrs['aria-pressed'],'true');
 assert.deepEqual(f.calls,['search',1,2]);assert.deepEqual(f.flow.getDecision().decision.candidates[0].duplicateIds,[1,2]);
 f.flow.update({time:3,duration:200,videoId:'zzzzzzzzzzz'});assert.equal(f.flow.getDecision().selectedId,null);assert.deepEqual(f.calls,['search',1,2]);
});

// When the bridge is temporarily unqualified, the chosen response must wait
// for the same clock rather than losing initial auto selection or re-fetching.
function deferredChoiceFixture(){
 const host=doc.createElement('main'),calls=[],refs=[];let release,requestSignal,allowed=true;
 const m=meta(1,200),value={...m,plain:'synthetic only',rows:[{timeMs:1000,lines:['A']},{timeMs:2000,lines:['B']}]};
 const flow=mountPracticeLyricsFlow({host,videoId,trackName:'Synthetic',artistName:'Example',allowed:()=>true,rightsApproved:()=>allowed,automatic:true,onSection:()=>true,onReference:id=>refs.push(id),verifiedChannels,
  getVideoMetadata:async()=>({...video,contentDetails:{duration:'PT3M20S'}}),provider:{search:async()=>{calls.push('search');return [m];},getById:(id,{signal})=>{calls.push(id);requestSignal=signal;return new Promise(r=>release=r);}}});
 return {host,flow,calls,refs,revoke(){allowed=false},release:()=>release(value),aborted:()=>requestSignal.aborted};
}
const clock=(time,duration=200,id=videoId)=>({videoId:id,time,duration,state:1,rate:1,allowed:true});
test('selected auto body waits for recovered identical clock with no repeat GET or manual input',async()=>{
 const f=deferredChoiceFixture();f.flow.update(clock(0));await idle();
 assert.deepEqual(f.calls,['search',1]);f.flow.update(null);f.release();await idle();
 assert.equal(f.flow.getDecision().selectionState,'waiting_clock');assert.equal(f.flow.getDecision().selectedId,null);assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
 f.flow.update(clock(2.2));assert.equal(f.flow.getDecision().selectionState,'auto_provisional');assert.equal(f.flow.getDecision().selectedId,1);
 assert.equal(flatten(f.host).find(x=>x.attrs['aria-current']==='true')?.textContent,'B');
 f.flow.update(null);assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
 f.flow.update(clock(1.2));assert.equal(flatten(f.host).find(x=>x.attrs['aria-current']==='true')?.textContent,'A');
 assert.deepEqual(f.calls,['search',1]);f.flow.destroy();
});
test('a changed duration invalidates in-flight auto selection even if original duration returns',async()=>{
 const f=deferredChoiceFixture();f.flow.update(clock(0));await idle();f.flow.update(clock(0,203));
 assert.equal(f.aborted(),true);f.flow.update(clock(1));f.release();await idle();
 assert.equal(f.flow.getDecision().selectedId,null);assert.equal(f.flow.getDecision().selectionState,'needs_review');assert.deepEqual(f.calls,['search',1]);f.flow.destroy();
});
test('a deferred selected body is discarded on changed duration, wrong video, revoked access or destroy',async()=>{
 for(const invalidate of [f=>f.flow.update(clock(2,203)),f=>f.flow.update(clock(2,200,'zzzzzzzzzzz')),f=>{f.revoke();f.flow.update(clock(2));},f=>f.flow.destroy()]){
  const f=deferredChoiceFixture();f.flow.update(clock(0));await idle();f.flow.update(null);f.release();await idle();
  assert.equal(f.flow.getDecision().selectionState,'waiting_clock');invalidate(f);
  f.flow.update(clock(2));await idle();assert.equal(f.flow.getDecision().selectedId,null);assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
  assert.deepEqual(f.calls,['search',1]);f.flow.destroy();
 }
});
test('out-of-range, denied and oversized clocks never start selection or apply a waiting body',async()=>{
 const f=deferredChoiceFixture();for(const s of [clock(-1),clock(201),clock(0,3601),{...clock(0),allowed:false}])f.flow.update(s);
 await idle();assert.deepEqual(f.calls,[]);
 f.flow.update(clock(0));await idle();f.flow.update(clock(-1));f.release();await idle();
 assert.equal(f.flow.getDecision().selectedId,null);assert.equal(f.flow.getDecision().selectionState,'waiting_clock');
 f.flow.update(clock(1.1));assert.equal(f.flow.getDecision().selectedId,1);assert.deepEqual(f.calls,['search',1]);f.flow.destroy();
});
test('failed manual change from automatic selection preserves origin and duration invalidation',async()=>{
 const f=fixture([meta(1,200),meta(2,220)],{metadata:{...video,contentDetails:{duration:'PT3M20S'}},fail:new Set([2])});
 f.flow.update(clock(1.2));await idle();assert.equal(f.flow.getDecision().selectionState,'auto_provisional');
 btn(f.host,'歌詞を変更').click();btn(f.host,'Album 2').click();await idle();
 assert.equal(f.flow.getDecision().selectionState,'auto_provisional');assert.equal(f.flow.getDecision().selectedId,1);
 f.flow.update(clock(1.2,203));assert.equal(f.flow.getDecision().selectedId,null);assert.deepEqual(f.calls,['search',1,2]);
 f.flow.destroy();
});

test('automatic plain fallback is invalidated when original video duration changes',async()=>{
 const f=fixture([meta(1,200)],{metadata:{...video,contentDetails:{duration:'PT3M20S'}},recordOverride:{rows:[{timeMs:1000,lines:['A']}]}});
 f.flow.update(clock(1));await idle();
 assert.equal(f.flow.getDecision().selectedId,1);
 assert.equal(f.flow.getDecision().syncState,'none');
 f.flow.update(clock(2,203));
 assert.equal(f.flow.getDecision().selectedId,null);
 assert.equal(f.refs.at(-1),null);
 assert.deepEqual(f.calls,['search',1]);
 f.flow.destroy();
});

test('B-2 synthetic clock inputs select exact lyric boundaries, seek and repeat without stale highlighting',async()=>{
 const f=fixture([meta(1,200)],{metadata:{...video,contentDetails:{duration:'PT3M20S'}}});
 f.flow.update(clock(0));await idle();
 const cases=[
 ['before first',.999,1,1,null],['first boundary',1,1,1,'架空行 A'],
 ['before second',1.999,1,1,'架空行 A'],['second boundary',2,1,1,'架空行 B'],
 ['backward seek',1.2,1,1,'架空行 A'],['paused',1.2,2,1,'架空行 A'],
 ['resume',1.2,1,1,'架空行 A'],['half speed',1.999,1,.5,'架空行 A'],
 ['half speed boundary',2,1,.5,'架空行 B'],['repeat return',1,1,1,'架空行 A'],
 ['seek before lyrics',.5,1,1,null]];
 for(const [label,time,state,rate,expected] of cases){
  f.flow.update({...clock(time),state,rate});
  const actual=flatten(f.host).filter(x=>x.attrs['aria-current']==='true').map(x=>x.textContent);
  assert.deepEqual(actual,expected===null?[]:[expected],label);
  console.log(JSON.stringify({scope:'B-2 synthetic input',label,time,state,rate,expected,actual}));
 }
 f.flow.update(clock(2,200,'zzzzzzzzzzz'));
 assert.equal(f.flow.getDecision().selectedId,null);
 assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
 f.flow.destroy();
});
