const {test}=require("node:test"),a=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
const bridgeMod=import("../prc-practice-bridge.js"),panelMod=import("../prc-practice-panel.js"),flowMod=import("../prc-practice-lyrics-flow.js"),integrationMod=import("../prc-practice-integration.js");
const id="abcdefghijk",nonce="01234567-89ab-4cde-8fab-0123456789ab";
class Element {
 constructor(doc,tag){this.ownerDocument=doc;this.tag=tag;this.children=[];this.attrs={};this.dataset={};this.style={removeProperty:k=>delete this.style[k]};this.events={};this.clientHeight=100;this.scrollTop=0;this.offsetHeight=44;this.offsetTop=0;this.isConnected=true;}
 append(...els){for(const el of els){el.parent=this;el.offsetTop=this.children.length*44;this.children.push(el);}}
 replaceChildren(...els){for(const el of this.children)el.parent=null;this.children=[];this.append(...els);}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
 setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k];}removeAttribute(k){delete this.attrs[k];}
 addEventListener(k,fn,{signal}={}){this.events[k]=e=>{if(!signal?.aborted)fn(e);};}
 removeEventListener(k){delete this.events[k];}click(){if(!this.disabled)this.events.click?.();}
}
function mock(){
 let time=0;const sent=[],timers=new Map(),events={};let timerId=0;
 const win={location:{origin:"https://chiuney.github.io"},crypto:{randomUUID:()=>nonce},performance:{now:()=>time},
 addEventListener:(k,v)=>events[k]=v,removeEventListener:k=>delete events[k],
 setTimeout:(f)=>{timers.set(++timerId,f);return timerId;},clearTimeout:i=>timers.delete(i),
 setInterval:(f)=>{timers.set(++timerId,f);return timerId;},clearInterval:i=>timers.delete(i)};
 const source={postMessage:(...args)=>sent.push(args)};
 const doc={defaultView:win,hidden:false,createElement(t){const el=new Element(this,t);if(t==="iframe")el.contentWindow=source;return el;}};
 const receive=(d,origin="null",src=source)=>events.message?.({data:{session:nonce,...d},source:src,origin});
 const snap=(t=1)=>({op:"snapshot",videoId:id,time:t,duration:10,state:1,rate:1,rates:[.5,1]});
 return {win,doc,sent,timers,events,receive,snap,setTime:t=>time=t,source};
}
test("sandbox bridge accepts only bound opaque channel and valid fresh snapshots; default commands closed",async()=>{
 const {createPracticeBridgeFrame,createPracticeBridge}=await bridgeMod,m=mock();
 let ready=0,observed=0,stale=0,errors=[],control=false;
 const f=createPracticeBridgeFrame(m.doc),b=createPracticeBridge({frame:f,videoId:id,allowed:()=>true,commandAllowed:()=>control,onReady:()=>ready++,onSnapshot:()=>observed++,onStale:()=>stale++,onError:e=>errors.push(e)});
 a.equal(f.getAttribute("sandbox"),"allow-scripts");
 f.events.load();a.deepEqual(m.sent[0],[{session:nonce,op:"init2",value:id},"*"]);
 m.receive({op:"ready"},"https://chiuney.github.io");m.receive({op:"ready"},"null",{});m.receive({op:"ready",session:"wrong"});a.equal(ready,0);
 m.receive({op:"ready"});a.equal(ready,1);
 m.receive({...m.snap(),videoId:"zyxwvutsrqp"});m.receive({...m.snap(),duration:0});a.equal(observed,0);
 m.receive(m.snap());a.equal(observed,1);a.equal(b.player.getCurrentTime(),1);
 a.throws(()=>b.player.seekTo(0,true),/NOT_AUTHORIZED/);a.equal(m.sent.length,1);
 control=true;a.throws(()=>b.player.setPlaybackRate(2),/INVALID_COMMAND/);b.player.setPlaybackRate(.5);b.player.seekTo(0,true);a.deepEqual(m.sent.slice(1).map(x=>x[0].op),["rate","seek"]);
 m.setTime(600);a.equal(b.read(),null);for(const f of m.timers.values())f();a.equal(stale,1);a.throws(()=>b.player.seekTo(0,true),/NO_CLOCK/);
 f.events.load();a.deepEqual(errors,["BRIDGE_NAVIGATED"]);a.equal(m.timers.size,0);
});
test("bridge inline CSP hash matches and v2 rejects autoplay and wrong protocol",()=>{
 const html=fs.readFileSync(require("node:path").join(__dirname,"../practice-youtube-bridge.html"),"utf8"),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 a.ok(html.includes("'sha256-"+crypto.createHash("sha256").update(js).digest("base64")+"'"));
 const vm=require("node:vm"),sent=[],commands=[],events={},parent={postMessage:d=>sent.push(d)};let options;
 const player={getVideoUrl:()=>"https://www.youtube.com/watch?v="+id,getCurrentTime:()=>1,getDuration:()=>10,getPlayerState:()=>1,getPlaybackRate:()=>1,getAvailablePlaybackRates:()=>[.5,1],playVideo:()=>commands.push("play"),pauseVideo:()=>commands.push("pause"),seekTo:t=>commands.push(t),setPlaybackRate:r=>commands.push(r),destroy:()=>{}};
 const ctx={window:{origin:"null"},parent,URL,document:{hidden:false,createElement:()=>({}),head:{append(){}}},setTimeout:()=>1,clearTimeout(){},setInterval:()=>2,clearInterval(){},YT:{Player:function(_h,o){options=o;return player;}},addEventListener:(k,v)=>events[k]=v};
 vm.runInNewContext(js,ctx);
 const send=(op,value,origin="https://chiuney.github.io")=>events.message({source:parent,origin,data:{session:nonce,op,value}});
 send("init2",id,"https://wrong.example");a.equal(ctx.window.onYouTubeIframeAPIReady,undefined);send("init2",id);ctx.window.onYouTubeIframeAPIReady();options.events.onReady();
 a.equal(options.playerVars.autoplay,0);a.equal(sent[0].op,"ready");a.equal(sent[1].videoId,id);
 send("play",null);send("pause",null);send("rate",2);a.deepEqual(commands,[]);send("rate",.5);send("seek",2);a.deepEqual(commands,[.5,2]);
 ctx.document.hidden=true;send("seek",1);a.deepEqual(commands,[.5,2]);
});
test("panel A/B, pre-roll, delayed arming, stop and rate control",async()=>{
 const {mountPracticePanel}=await panelMod,m=mock(),host=m.doc.createElement("main"),calls=[];let enabled=false,control=true;
 const session={getState:()=>({enabled}),rates:()=>[.5,1],toggle:v=>{calls.push(["toggle",v]);enabled=v;},configure:v=>{calls.push(["configure",v]);return {loopStart:Math.max(0,v.start-v.lead)};},seek:v=>calls.push(["seek",v]),setRate:v=>calls.push(["rate",v])};
 const panel=mountPracticePanel({host,session,allowed:()=>true,controlAllowed:()=>control,now:()=>0});
 const section=host.children[0],[,,,options,,,,range,,,repeat]=section.children,[start,end]=range.children,[rateLabel,leadLabel]=options.children,rate=rateLabel.children[0],lead=leadLabel.children[0];
 const feed=t=>panel.feed({snapshot:{time:t,duration:10,rate:1,state:1},action:{type:"none"}});
 feed(4);start.click();feed(6);end.click();a.deepEqual(panel.getSelection(),{start:4,end:6,lead:0});
 lead.value="2";lead.events.change();repeat.click();a.deepEqual(calls.at(-1),["seek",2]);a.equal(enabled,false);
 feed(2.01);a.equal(enabled,true);repeat.click();a.equal(enabled,false);
 rate.value=".5";rate.events.change();a.deepEqual(calls.at(-1),["rate",.5]);
 control=false;feed(5);a.equal(repeat.disabled,true);a.equal(rate.disabled,true);
 a.equal(panel.setSection({start:7,end:null}),true);a.equal(panel.getSelection().end,null);
 panel.destroy();a.equal(host.children.length,0);
});
const flush=()=>new Promise(r=>setImmediate(r));
test("lyrics default-denied, metadata then explicit selection and timing confirmation, rights revocation clears",async()=>{
 const {mountPracticeLyricsFlow}=await flowMod,m=mock(),host=m.doc.createElement("main"),requests=[],sections=[],refs=[];let rights=false;
 const meta={id:7,trackName:"合成曲",artistName:"合成作者",albumName:"合成",duration:10,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true};
 const provider={search:async q=>{requests.push("search");return [meta,{...meta,id:8,trackName:"不一致"}];},getById:async id=>{requests.push(id);return {...meta,rows:[{timeMs:1000,lines:["合成行A"]},{timeMs:2000,lines:["合成行B"]}],plain:"合成行A\n合成行B"};}};
 const flow=mountPracticeLyricsFlow({host,trackName:meta.trackName,artistName:meta.artistName,allowed:()=>true,rightsApproved:()=>rights,provider,onSection:x=>sections.push(x),onReference:x=>refs.push(x)});
 const [,status,choices,display]=host.children[0].children;const position={time:1.2,duration:10};
 flow.update(position);await flush();a.deepEqual(requests,[]);a.match(status.textContent,/歌詞表示は利用できません/);
 rights=true;flow.update(position);await flush();a.deepEqual(requests,["search"]);a.equal(choices.children.length,1);
 choices.children[0].click();await flush();a.deepEqual(requests,["search",7]);a.equal(refs.at(-1),7);a.equal(display.children[0].children[1].tag,"p");
 choices.children[0].click();const lines=display.children[0].children[3].children;a.equal(lines[0].attrs["aria-current"],"true");lines[0].click();lines[0].click();a.deepEqual(sections[0],{start:1,end:2,requiresManualEnd:false});
 rights=false;flow.update(position);a.equal(display.children.length,0);a.equal(refs.at(-1),null);flow.destroy();a.equal(host.children.length,0);
});
test("integrated isolated composition defaults to no external commands/lyrics; manual fallback and abort cleanup",async()=>{
 const {mountRegisteredPractice}=await integrationMod,m=mock(),card=m.doc.createElement("div"),preview=m.doc.createElement("div"),signal=new AbortController();card.append(preview);
 let restored=0,requests=0;
 const stop=mountRegisteredPractice({card,preview,videoId:id,trackName:"合成",artistName:"合成",allowed:()=>true,signal:signal.signal,restoreNative:()=>restored++,lyricsProvider:{search(){requests++;}}});
 a.equal(typeof stop,"function");a.equal(preview.children.length,1);preview.children[0].events.load();m.receive({op:"ready"});m.receive(m.snap());
 const host=card.children[1],panel=host.children[0];a.equal(panel.children[10].disabled,true);a.equal(requests,0);a.equal(m.sent.length,1);
 host.children[1].click();a.equal(restored,1);a.equal(card.children.length,1);a.equal(preview.children.length,0);a.equal(m.timers.size,0);signal.abort();a.equal(restored,1);
});
test("existing video-picker only notifies after existing registration or successful confirmation",async()=>{
 const {mountVideoPicker}=await import("../prc-video-picker.js"),m=mock();
 const originalDoc=global.document,originalObserver=global.MutationObserver;
 global.document=m.doc;global.MutationObserver=class{observe(){}disconnect(){}};
 try{
  const calls=[],r=new AbortController(),host=m.doc.createElement("main"),preview=m.doc.createElement("div");
  const panel=mountVideoPicker(host,{api:{lookup:async()=>({kind:"candidates",candidateIds:[id]}),confirm:async()=>({videoId:id})},
   recordId:"synthetic",allowed:()=>true,signal:r.signal,preview,canConfirm:()=>true,onVideo:i=>calls.push(["video",i]),onRegistered:i=>calls.push(["registered",i])});
  await flush();a.deepEqual(calls,[["video",id]]);
  panel.children[1].children[1].click();await flush();a.deepEqual(calls,[["video",id],["registered",id]]);
  r.abort();a.equal(host.children.length,0);
  const next=new AbortController(),second=m.doc.createElement("main");
  mountVideoPicker(second,{api:{lookup:async()=>({kind:"registered",videoId:id})},recordId:"synthetic",allowed:()=>true,signal:next.signal,preview,canConfirm:()=>true,onVideo:i=>calls.push(["video2",i]),onRegistered:i=>calls.push(["registered2",i])});
  await flush();a.deepEqual(calls.slice(-2),[["video2",id],["registered2",id]]);next.abort();
 }finally{global.document=originalDoc;global.MutationObserver=originalObserver;}
});

test("A/B availability, clearing, observed-state subscription and manual versus lyric selection",async()=>{
 const {mountPracticePanel}=await panelMod,m=mock(),host=m.doc.createElement("main");
 let edits=0,notifications=0,enabled=false;
 const session={getState:()=>({enabled}),rates:()=>[.5,1],toggle:v=>enabled=v,configure:v=>v,seek(){},setRate(){}};
 const panel=mountPracticePanel({host,session,allowed:()=>true,controlAllowed:()=>false,onRangeEdit:()=>edits++});
 const [,,clock,options,,,,range,,clear,repeat]=host.children[0].children,[aButton,bButton]=range.children;
 const unsub=panel.subscribe(()=>notifications++);
 a.equal(aButton.disabled,true);a.equal(bButton.disabled,true);a.equal(clear.disabled,true);
 const feed=(time,state=2)=>panel.feed({snapshot:{time,duration:10,rate:1,state},action:{type:"none"}});
 feed(2);a.equal(aButton.disabled,false);a.equal(bButton.disabled,true);const count=notifications;
 feed(2.2);a.equal(notifications,count);a.equal(clock.textContent,"0:02 / 0:10");
 aButton.click();a.equal(edits,1);a.equal(bButton.disabled,true);feed(3);a.equal(bButton.disabled,false);bButton.click();
 a.equal(edits,2);a.equal(panel.getSaveableSection().end,3);a.equal(repeat.disabled,true);a.equal(options.children[0].children[0].disabled,true);
 a.equal(panel.setSection({start:4,end:5},{fromLyrics:true}),true);a.equal(edits,2);
 a.equal(panel.setSection({start:5,end:6}),true);a.equal(edits,3);
 clear.click();a.equal(edits,4);a.deepEqual(panel.getSelection(),{start:null,end:null,lead:0});a.equal(clear.disabled,true);
 feed(10);a.equal(aButton.disabled,true);panel.feed({snapshot:null});a.equal(bButton.disabled,true);unsub();const last=notifications;feed(1);a.equal(notifications,last);panel.destroy();
});
