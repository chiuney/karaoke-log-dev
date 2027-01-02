const {test}=require("node:test"),a=require("node:assert/strict");
const mod=import("../prc-practice-lyrics-view.js"),core=import("../prc-practice-core.js");
class Element{
 constructor(doc,tag){this.ownerDocument=doc;this.tag=tag;this.children=[];this.attrs={};this.style={removeProperty:k=>{delete this.style[k];}};this.scrollTop=0;this.clientHeight=100;this.offsetHeight=44;this.offsetTop=0;this.listeners={};}
 append(...els){for(const el of els){el.parent=this;el.offsetTop=this.children.length*44;this.children.push(el);}}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
 setAttribute(k,v){this.attrs[k]=String(v);}
 removeAttribute(k){delete this.attrs[k];}
 addEventListener(type,fn,{signal}={}){this.listeners[type]=e=>{if(!signal?.aborted)fn(e);};}
 click(){if(!this.disabled)this.listeners.click?.();}
}
const doc={createElementNS(ns,tag){return this.createElement(tag);},createElement(tag){return new Element(this,tag);}};
const all=e=>[e,...e.children.flatMap(all)],cls=(e,c)=>all(e).find(x=>x.className?.split(" ").includes(c)),button=(e,t)=>all(e).find(x=>x.tag==="button"&&x.textContent===t);
test("view renders literal text, selects one/multiple rows explicitly, and never assumes last lyrics end",async()=>{
 const {mountPracticeLyrics:m}=await mod,{parseSyncedLyrics:p}=await core,host=doc.createElement("main"),selected=[];
 const rows=p("[00:01]<img src=x>\n[00:02]架空行\n[00:03]\n[00:04]最後");
 const view=m({host,rows,duration:10,allowed:()=>true,onSection:x=>selected.push(x)});
 const list=cls(host,"prc-lyrics-lines"),[first,second,last]=list.children;
 a.equal(first.textContent,"<img src=x>");a.equal(first.children.length,0);first.click();a.deepEqual(selected,[]);
 a.equal(view.beginSelection(),true);first.click();second.click();a.equal(second.attrs["aria-pressed"],"true");button(host,"歌詞範囲を確定").click();a.deepEqual(selected[0],{start:1,end:3,requiresManualEnd:false});
 view.beginSelection();last.click();button(host,"歌詞範囲を確定").click();a.deepEqual(selected[1],{start:4,end:null,requiresManualEnd:true});
 view.clearSelection();a.equal(last.attrs["aria-pressed"],"false");view.destroy();a.equal(host.children.length,0);
});
test("four phrases, blank lines clear current, manual scrolling does not seek, rights revocation removes view",async()=>{
 const {mountPracticeLyrics:m}=await mod,{parseSyncedLyrics:p}=await core,host=doc.createElement("main");let allowed=true,seeks=0;
 const rows=p("[00:01]a\n[00:02]b\n[00:03]\n[00:04]c\n[00:05]d\n[00:06]e\n[00:07]f");
 const view=m({host,rows,duration:12,allowed:()=>allowed,onSection:()=>{},onSeekPhrase:()=>{seeks++;}});
 const list=cls(host,"prc-lyrics-lines");
 view.setPosition(4.1);a.equal(list.children[2].attrs["aria-current"],"true");a.deepEqual(list.children.filter(x=>!x.hidden).map(x=>x.textContent),["b","c","d","e"]);
 view.setPosition(3.1);a.equal(list.children[2].attrs["aria-current"],undefined);
 list.listeners.wheel();a.equal(view.getFollow(),false);a.equal(list.children.filter(x=>!x.hidden).length,6);a.equal(seeks,0);
 list.listeners.touchstart({touches:[{clientX:10,clientY:60}]});list.listeners.touchmove({touches:[{clientX:10,clientY:10}]});list.listeners.touchend();a.equal(seeks,0);
 list.scrollTop=0;view.setPosition(5.1);a.equal(list.scrollTop,0);button(host,"再生位置に戻る").click();a.equal(view.getFollow(),true);a.equal(seeks,0);
 allowed=false;view.setPosition(4.5);a.equal(host.children.length,0);
});
test("plain fallback literal, no sync selection, and default-denied view",async()=>{
 const {mountPracticeLyrics:m}=await mod,host=doc.createElement("main");
 a.throws(()=>m({host,plain:"x",duration:2,allowed:()=>false,onSection:()=>{}}),/LYRIC_VIEW_NOT_AUTHORIZED/);
 const view=m({host,plain:"<b>架空歌詞</b>",duration:2,allowed:()=>true,onSection:()=>{}});
 a.equal(cls(host,"prc-uiux-plain-lyrics").textContent,"<b>架空歌詞</b>");a.equal(view.beginSelection(),false);a.equal(cls(host,"prc-lyrics-follow"),undefined);view.destroy();a.equal(host.children.length,0);
});
test("lyrics selection suspends follow; cancel and rights gate prevent unapproved range commits",async()=>{
 const {mountPracticeLyrics:m}=await mod,{parseSyncedLyrics:p}=await core;
 const host=doc.createElement("main"),rows=p(Array.from({length:8},(_,i)=>"[00:0"+i+"]合成行"+i).join("\n"));let allowed=false,commits=0;
 const view=m({host,rows,duration:10,allowed:()=>true,canSelectSection:()=>allowed,onSection:()=>{commits++;}});
 const list=cls(host,"prc-lyrics-lines");a.equal(view.beginSelection(),false);allowed=true;
 view.beginSelection();a.equal(view.getFollow(),false);list.children[0].click();a.equal(list.children[0].attrs["aria-pressed"],"true");
 view.setPosition(7);a.equal(list.children[7].attrs["aria-current"],"true");button(host,"キャンセル").click();a.equal(view.getFollow(),true);a.equal(commits,0);
 view.beginSelection();list.children[1].click();allowed=false;button(host,"歌詞範囲を確定").click();a.equal(commits,0);view.setPosition(6);a.equal(view.getFollow(),true);view.destroy();
});
