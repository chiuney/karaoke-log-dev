import {test} from 'node:test';import assert from 'node:assert/strict';
import {mountPracticeLyricsFlow,rankLyricsCandidates} from '../prc-practice-lyrics-flow.js';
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
function fixture(items,{permitted=true,fail=new Set()}={}){
 const host=doc.createElement('main'),calls=[],refs=[];let auth=permitted;
 const flow=mountPracticeLyricsFlow({host,trackName:'Synthetic',artistName:'Example',allowed:()=>true,rightsApproved:()=>auth,automatic:true,onSection:()=>true,onReference:x=>refs.push(x),provider:{
  search:async()=>{calls.push('search');return items},
  getById:async id=>{calls.push(id);if(fail.has(id))throw Error('LYRIC_HTTP_ERROR');const m=items.find(x=>x.id===id);return {...m,plain:'架空テスト行 '+id,rows:m.hasSyncedLyrics?[{timeMs:1000,lines:['架空行 A']},{timeMs:2000,lines:['架空行 B']}]:null}}
 }});
 return {host,flow,calls,refs,revoke(){auth=false}};
}
test('metadata: near sync, normal variant, deterministic dedup and rejection',()=>{
 const arr=[meta(5,201,{albumName:'Live'}),meta(2,201),meta(1,199),meta(3,200,{instrumental:true}),meta(4,200,{artistName:'Other'}),meta(6,200,{hasSyncedLyrics:false}),meta(7,230),meta(1,199)];
 assert.deepEqual(rankLyricsCandidates(arr,'Synthetic','Example',200).map(x=>x.id),[1,2,5,6,7]);
});
test('multiple close candidates auto choose one, optional change and cancel',async()=>{
 const f=fixture([meta(2,201),meta(1,200)]);f.flow.update({duration:200,time:1.2});await idle();
 assert.deepEqual(f.calls,['search',1]);assert.ok(btn(f.host,'歌詞を変更'));assert.ok(!btn(f.host,'おすすめ'));
 assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));btn(f.host,'歌詞を変更').click();assert.ok(btn(f.host,'Album 2'));btn(f.host,'設定に戻る').click();assert.deepEqual(f.calls,['search',1]);
 btn(f.host,'歌詞を変更').click();btn(f.host,'Album 2').click();await idle();assert.deepEqual(f.calls,['search',1,2]);assert.equal(f.refs.at(-1),2);assert.ok(btn(f.host,'歌詞を変更'));
});
test('low confidence automatically displays plain text without enabled sync',async()=>{
 const f=fixture([meta(9,245),meta(8,240)]);f.flow.update({duration:200,time:1});await idle();
 assert.deepEqual(f.calls,['search',8]);assert.ok(flatten(f.host).some(x=>x.textContent==='架空テスト行 8'));assert.ok(!btn(f.host,'区間指定'));assert.ok(btn(f.host,'歌詞を変更'));
});
test('manual replacement failure retains the previous display',async()=>{
 const f=fixture([meta(1,200),meta(2,201)],{fail:new Set([2])});f.flow.update({duration:200,time:1.2});await idle();btn(f.host,'歌詞を変更').click();btn(f.host,'Album 2').click();await idle();assert.equal(f.refs.at(-1),1);assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));assert.ok(btn(f.host,'歌詞を変更'));
});
test('no match and authorization revocation',async()=>{
 const a=fixture([meta(1,200,{artistName:'Other'})]);a.flow.update({duration:200,time:1});await idle();assert.deepEqual(a.calls,['search']);assert.ok(!btn(a.host,'歌詞を変更'));
 const b=fixture([meta(2,200)]);b.flow.update({duration:200,time:1});await idle();b.revoke();b.flow.update({duration:200,time:2});assert.ok(!btn(b.host,'歌詞を変更'));assert.equal(b.refs.at(-1),null);
 const c=fixture([meta(2,200)],{permitted:false});c.flow.update({duration:200,time:1});await idle();assert.deepEqual(c.calls,[]);
});
test('modest duration difference uses real timing, no automatic section permission',async()=>{
 const f=fixture([meta(1,206),meta(2,204,{hasSyncedLyrics:false})]);
 f.flow.update({duration:200,time:1.2});await idle();
 assert.deepEqual(f.calls,['search',1]);assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
 assert.ok(!btn(f.host,'区間指定'));btn(f.host,'歌詞を0.5秒遅らせる').click();
 assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
 f.flow.update({duration:200,time:1.6});assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
});
test('large duration difference allows explicitly trying existing timing and returning to plain',async()=>{
 const f=fixture([meta(1,240)]);f.flow.update({duration:200,time:1.2});await idle();
 assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));btn(f.host,'仮同期を試す').click();
 assert.ok(flatten(f.host).some(x=>x.attrs['aria-current']==='true'));assert.ok(!btn(f.host,'区間指定'));
 btn(f.host,'同期なしで表示').click();assert.ok(!flatten(f.host).some(x=>x.attrs['aria-current']==='true'));
});
test('no real timing means no invented sync',async()=>{
 const f=fixture([meta(1,200,{hasSyncedLyrics:false})]);f.flow.update({duration:200,time:1.2});await idle();
 assert.ok(!btn(f.host,'仮同期'));assert.ok(!btn(f.host,'0.5秒'));
});
