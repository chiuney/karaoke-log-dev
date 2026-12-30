const {test}=require("node:test"),a=require("node:assert/strict");
const mod=import("../prc-practice-lyrics-view.js"),core=import("../prc-practice-core.js");
class Element{
 constructor(doc,tag){this.ownerDocument=doc;this.tag=tag;this.children=[];this.attrs={};this.style={removeProperty:k=>{delete this.style[k];}};this.scrollTop=0;this.clientHeight=100;this.offsetHeight=44;this.offsetTop=0;this.listeners={};}
 append(...els){for(const el of els){el.parent=this;el.offsetTop=this.children.length*44;this.children.push(el);}}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
 setAttribute(k,v){this.attrs[k]=String(v);}
 removeAttribute(k){delete this.attrs[k];}
 addEventListener(type,fn,{signal}={}){this.listeners[type]=()=>{if(!signal?.aborted)fn();};}
 click(){this.listeners.click?.();}
}
const doc={createElementNS(ns,tag){return this.createElement(tag);},createElement(tag){return new Element(this,tag);}};
test("view uses text content, selects one/multiple rows, and never assumes last lyrics end",async()=>{
 const {mountPracticeLyrics:m}=await mod,{parseSyncedLyrics:p}=await core;
 const host=doc.createElement("main"),selected=[];
 const rows=p("[00:01]<img src=x>\n[00:02]架空行\n[00:03]\n[00:04]最後");
 const view=m({host,rows,duration:10,allowed:()=>true,onSection:x=>selected.push(x)});
 const [heading,,list,,,status]=host.children[0].children;const [first,second,last]=list.children;
 a.equal(heading.textContent,"歌詞");a.equal(first.textContent,"<img src=x>");a.equal(first.children.length,0);
 first.click();second.click();a.deepEqual(selected[0],{start:1,end:3,requiresManualEnd:false});a.equal(second.attrs["aria-pressed"],"true");
 last.click();last.click();a.deepEqual(selected[1],{start:4,end:null,requiresManualEnd:true});a.match(status.textContent,/手動/);
 view.clearSelection();a.equal(last.attrs["aria-pressed"],"false");view.destroy();a.equal(host.children.length,0);
});
test("highlight and follow, blank lines clear current, rights revocation removes view",async()=>{
 const {mountPracticeLyrics:m}=await mod,{parseSyncedLyrics:p}=await core;
 const host=doc.createElement("main");let allowed=true;
 const rows=p("[00:01]a\n[00:02]b\n[00:03]\n[00:04]c\n[00:05]d\n[00:06]e");
 const view=m({host,rows,duration:12,allowed:()=>allowed,onSection:()=>{}});
 const list=host.children[0].children[2];
 view.setPosition(2.5);a.equal(list.children[1].attrs["aria-current"],"true");
 view.setPosition(3.1);a.equal(list.children[1].attrs["aria-current"],undefined);
 view.setPosition(6.5);a.equal(list.children[4].attrs["aria-current"],"true");a.ok(list.scrollTop>0);
 view.setFollow(false);list.scrollTop=0;view.setPosition(5.1);a.equal(list.scrollTop,0);
 allowed=false;view.setPosition(4.5);a.equal(host.children.length,0);
});
test("plain fallback literal and default-denied view",async()=>{
 const {mountPracticeLyrics:m}=await mod,host=doc.createElement("main");
 a.throws(()=>m({host,plain:"x",duration:2,allowed:()=>false,onSection:()=>{}}),/LYRIC_VIEW_NOT_AUTHORIZED/);
 const view=m({host,plain:"<b>架空歌詞</b>",duration:2,allowed:()=>true,onSection:()=>{}});
 a.equal(host.children[0].children[1].textContent,"<b>架空歌詞</b>");view.destroy();a.equal(host.children.length,0);
});

test("lyrics selection suspends follow; explicit button resumes current line without losing selection",async()=>{
 const {mountPracticeLyrics:m}=await mod,{parseSyncedLyrics:p}=await core;
 const host=doc.createElement("main"),rows=p(Array.from({length:8},(_,i)=>"[00:0"+i+"]合成行"+i).join("\n"));
 const view=m({host,rows,duration:10,allowed:()=>true,onSection:()=>{}});
 const [,,list,,,,details]=host.children[0].children,follow=details.children[1];
 a.equal(follow.attrs["aria-pressed"],"true");
 list.children[0].click();a.equal(follow.attrs["aria-pressed"],"false");a.equal(list.children[0].attrs["aria-pressed"],"true");
 view.setPosition(7);a.equal(list.scrollTop,0);a.equal(list.children[7].attrs["aria-current"],"true");
 follow.click();a.equal(follow.attrs["aria-pressed"],"true");a.ok(list.scrollTop>0);a.equal(list.children[0].attrs["aria-pressed"],"true");
 view.clearSelection();a.equal(list.children[0].attrs["aria-pressed"],"false");view.destroy();
});
