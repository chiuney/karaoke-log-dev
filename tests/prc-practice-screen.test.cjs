const {test}=require("node:test"),a=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
const bridgeMod=import("../prc-practice-bridge.js"),panelMod=import("../prc-practice-panel.js"),flowMod=import("../prc-practice-lyrics-flow.js"),integrationMod=import("../prc-practice-integration.js");
const id="abcdefghijk",nonce="01234567-89ab-4cde-8fab-0123456789ab";
class Element {
 constructor(doc,tag){this.ownerDocument=doc;this.tag=tag;this.children=[];this.attrs={};this.dataset={};this.style={removeProperty:k=>delete this.style[k],setProperty:(k,v)=>this.style[k]=v};this.events={};this.clientHeight=100;this.scrollTop=0;this.offsetHeight=44;this.offsetTop=0;this.isConnected=true;}
 append(...els){for(const el of els){el.remove();el.parent=this;el.offsetTop=this.children.length*44;this.children.push(el);}}
 get parentNode(){return this.parent;}get lastChild(){return this.children.at(-1);} 
 insertBefore(el,before){el.remove();el.parent=this;this.children.splice(this.children.indexOf(before),0,el);}
 get textContent(){return this.children.length?this.children.map(x=>x.textContent??"").join(""):this._text;}set textContent(v){this._text=v;this.children=[];}
 replaceChildren(...els){for(const el of this.children)el.parent=null;this.children=[];this.append(...els);}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
 setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k];}removeAttribute(k){delete this.attrs[k];}
 addEventListener(k,fn,{signal}={}){this.events[k]=e=>{if(!signal?.aborted)fn(e);};}
 removeEventListener(k){delete this.events[k];}click(){if(!this.disabled)this.events.click?.();}
}
const all=e=>[e,...e.children.flatMap(all)];
const cls=(e,name)=>all(e).find(x=>x.className?.split(" ").includes(name));
const label=(e,name)=>all(e).find(x=>x.attrs["aria-label"]===name);
const text=(e,name)=>all(e).find(x=>x.tag==="button"&&x.textContent===name);
const rateBtn=(e,value)=>all(e).find(x=>x.dataset.rate===String(value));
const enter=(e,value)=>{e.value=String(value);e.events.input();};
const startEdit=e=>{const change=text(e,"範囲を変更"),choose=text(e,"練習範囲を選ぶ");(change&&!change.parent.hidden?change:choose).click();text(e,"範囲を指定する").click();};
const setDraft=(e,start,end)=>{const a0=label(e,"練習範囲の開始位置"),b0=label(e,"練習範囲の終了位置");enter(b0,end);enter(a0,start);enter(b0,end);};
const finishEdit=e=>text(e,"範囲を確定").click();
const clock=e=>cls(e,"prc-session-clock");
const rangeLabel=e=>cls(e,"prc-session-range-status");
function mock(){
 let time=0;const sent=[],timers=new Map(),events={};let timerId=0;
 const win={location:{origin:"https://chiuney.github.io"},crypto:{randomUUID:()=>nonce},performance:{now:()=>time},
 addEventListener:(k,v)=>events[k]=v,removeEventListener:k=>delete events[k],
 setTimeout:(f)=>{timers.set(++timerId,f);return timerId;},clearTimeout:i=>timers.delete(i),
 setInterval:(f)=>{timers.set(++timerId,f);return timerId;},clearInterval:i=>timers.delete(i)};
 const source={postMessage:(...args)=>sent.push(args)};
 const doc={defaultView:win,hidden:false,addEventListener(){},createElementNS(ns,t){return this.createElement(t);},createElement(t){const el=new Element(this,t);if(t==="iframe")el.contentWindow=source;return el;}};
 const receive=(d,origin="https://chiuney-karaoke-player.github.io",src=source)=>events.message?.({data:{session:nonce,...d},source:src,origin});
 const snap=(t=1)=>({op:"snapshot",videoId:id,time:t,duration:10,state:1,rate:1,rates:[.5,1]});
 return {win,doc,sent,timers,events,receive,snap,setTime:t=>time=t,source};
}
test("sandbox bridge accepts only bound dedicated-origin channel and valid fresh snapshots; default commands closed",async()=>{
 const {createPracticeBridgeFrame,createPracticeBridge}=await bridgeMod,m=mock();
 let ready=0,observed=0,stale=0,errors=[],control=false;
 const f=createPracticeBridgeFrame(m.doc),b=createPracticeBridge({frame:f,videoId:id,allowed:()=>true,commandAllowed:()=>control,onReady:()=>ready++,onSnapshot:()=>observed++,onStale:()=>stale++,onError:e=>errors.push(e)});
 a.equal(f.getAttribute("sandbox"),"allow-scripts allow-same-origin");
 a.equal(f.src,"https://chiuney-karaoke-player.github.io/practice-youtube-bridge-v5.html");
 f.events.load();a.deepEqual(m.sent[0],[{session:nonce,op:"init4",value:id},"https://chiuney-karaoke-player.github.io"]);
 m.receive({op:"ready"},"https://chiuney.github.io");m.receive({op:"ready"},"null");m.receive({op:"ready"},"https://chiuney-karaoke-player.github.io",{});m.receive({op:"ready",session:"wrong"});a.equal(ready,0);
 m.receive({op:"ready"});a.equal(ready,1);
 m.receive({...m.snap(),videoId:"zyxwvutsrqp"});m.receive({...m.snap(),duration:0});a.equal(observed,0);
 m.receive(m.snap());a.equal(observed,1);a.equal(b.player.getCurrentTime(),1);
 a.throws(()=>b.player.seekTo(0,true),/NOT_AUTHORIZED/);a.throws(()=>b.player.pauseVideo(),/NOT_AUTHORIZED/);a.equal(m.sent.length,1);
 control=true;a.throws(()=>b.player.setPlaybackRate(2),/INVALID_COMMAND/);b.player.setPlaybackRate(.5);b.player.seekTo(0,true);a.deepEqual(m.sent.slice(1).map(x=>x[0].op),["rate","seek"]);
 a.throws(()=>b.player.playVideo(),/NOT_CONTROLLABLE/);b.player.pauseVideo();m.receive({...m.snap(),state:2});b.player.playVideo();a.deepEqual(m.sent.slice(-2).map(x=>x[0].op),["pause","play"]);
 m.setTime(600);a.equal(b.read(),null);[...m.timers.values()].at(-1)();a.equal(stale,1);a.throws(()=>b.player.seekTo(0,true),/NO_CLOCK/);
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
test("panel time draft, pre-roll, delayed arming, stop and observed rate control",async()=>{
 const {mountPracticePanel}=await panelMod,m=mock(),host=m.doc.createElement("main"),calls=[];let enabled=false,control=true;
 const session={getState:()=>({enabled}),rates:()=>[.5,1],toggle:v=>{calls.push(["toggle",v]);enabled=v;},configure:v=>{calls.push(["configure",v]);return {loopStart:Math.max(0,v.start-v.lead)};},seek:v=>calls.push(["seek",v]),setRate:v=>calls.push(["rate",v])};
 const panel=mountPracticePanel({host,session,allowed:()=>true,controlAllowed:()=>control,now:()=>0});
 const repeat=all(host).find(x=>x.dataset.prcRepeat===""),lead=label(host,"助走"),rate=rateBtn(host,.5),unavailable=rateBtn(host,.75);
 const feed=(t,r=1)=>panel.feed({snapshot:{time:t,duration:10,rate:r,state:1},action:{type:"none"}});
 feed(4);startEdit(host);setDraft(host,4,6);finishEdit(host);a.deepEqual(panel.getSelection(),{start:4,end:6,lead:0});
 lead.value="2";lead.events.change();repeat.click();a.deepEqual(calls.at(-1),["seek",2]);a.equal(enabled,false);
 feed(2.01);a.equal(enabled,true);repeat.click();a.equal(enabled,false);
 a.equal(unavailable.disabled,true);rate.click();a.deepEqual(calls.at(-1),["rate",.5]);a.equal(rate.getAttribute("aria-pressed"),"false");a.equal(rate.dataset.pending,"true");
 feed(2.01,.5);a.equal(rate.getAttribute("aria-pressed"),"true");a.equal(rate.dataset.pending,"false");
 control=false;feed(5,.5);a.equal(repeat.disabled,true);a.equal(rate.disabled,true);const before=calls.length;rateBtn(host,1).click();a.equal(calls.length,before);
 a.equal(panel.setSection({start:7,end:null}),true);a.equal(panel.getSelection().end,null);
 panel.destroy();a.equal(host.children.length,0);
});
const flush=()=>new Promise(r=>setImmediate(r));
test("lyrics default-denied, metadata then explicit selection and timing confirmation, rights revocation clears",async()=>{
 const {mountPracticeLyricsFlow}=await flowMod,m=mock(),host=m.doc.createElement("main"),requests=[],sections=[],refs=[];let rights=false;
 const meta={id:7,trackName:"合成曲",artistName:"合成作者",albumName:"合成",duration:10,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true};
 const provider={search:async q=>{requests.push("search");return [meta,{...meta,id:8,trackName:"不一致"}];},getById:async id=>{requests.push(id);return {...meta,rows:[{timeMs:1000,lines:["合成行A"]},{timeMs:2000,lines:["合成行B"]}],plain:"合成行A\n合成行B"};}};
 const flow=mountPracticeLyricsFlow({host,videoId:id,trackName:meta.trackName,artistName:meta.artistName,allowed:()=>true,rightsApproved:()=>rights,provider,onSection:x=>sections.push(x),onReference:x=>refs.push(x)});
 const [,display,status,settings]=host.children[0].children,body=cls(host,"prc-settings-body"),choices=body.children[1];const position={time:1.2,duration:10};
 flow.update(position);await flush();a.deepEqual(requests,[]);a.match(status.textContent,/歌詞表示は利用できません/);
 rights=true;flow.update(position);await flush();a.deepEqual(requests,["search"]);a.equal(choices.children.length,2);
 const candidate=choices.children[0].children.find(x=>x.tag==="button");a.ok(candidate);a.equal(candidate.attrs["aria-pressed"],"false");candidate.click();await flush();a.deepEqual(requests,["search",7]);a.equal(refs.at(-1),7);a.equal(cls(display,"prc-lyrics-lines").tag,"div");
 choices.children[0].click();const lines=cls(display,"prc-lyrics-lines").children;a.equal(lines[0].attrs["aria-current"],"true");a.equal(flow.beginSelection(),true);lines[0].click();text(display,"歌詞範囲を確定").click();a.deepEqual(sections[0],{start:1,end:2,requiresManualEnd:false});
 rights=false;flow.update(position);a.equal(display.children.length,0);a.equal(refs.at(-1),null);flow.destroy();a.equal(host.children.length,0);
});
test("integrated isolated composition defaults to no external commands/lyrics; automatic error fallback and abort cleanup",async()=>{
 const {mountRegisteredPractice}=await integrationMod,m=mock(),card=m.doc.createElement("div"),preview=m.doc.createElement("div"),signal=new AbortController();card.append(preview);
 let restored=0,requests=0;
 const stop=mountRegisteredPractice({card,preview,videoId:id,trackName:"合成",artistName:"合成",allowed:()=>true,signal:signal.signal,restoreNative:()=>restored++,lyricsProvider:{search(){requests++;}}});
 a.equal(typeof stop,"function");a.equal(preview.children.length,1);preview.children[0].events.load();m.receive({op:"ready"});m.receive(m.snap());
 const host=card.children[1],panel=host.children[0];a.equal(all(panel).find(x=>x.dataset.prcRepeat==="").disabled,true);a.equal(requests,0);a.equal(m.sent.length,1);
 a.ok(!host.children.some(x=>x.textContent==="標準プレーヤーに戻す"));m.receive({op:"error",code:"API_LOAD"});a.equal(restored,1);a.equal(card.children.length,1);a.equal(preview.children.length,0);a.equal(m.timers.size,0);signal.abort();a.equal(restored,1);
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
  panel.children[2].children[1].click();await flush();a.deepEqual(calls,[["video",id],["registered",id]]);
  r.abort();a.equal(host.children.length,0);
  const next=new AbortController(),second=m.doc.createElement("main");
  mountVideoPicker(second,{api:{lookup:async()=>({kind:"registered",videoId:id})},recordId:"synthetic",allowed:()=>true,signal:next.signal,preview,canConfirm:()=>true,onVideo:i=>calls.push(["video2",i]),onRegistered:i=>calls.push(["registered2",i])});
  await flush();a.deepEqual(calls.slice(-2),[["video2",id],["registered2",id]]);next.abort();
 }finally{global.document=originalDoc;global.MutationObserver=originalObserver;}
});

test("range availability, draft cancel, observed-state subscription and manual versus lyric selection",async()=>{
 const {mountPracticePanel}=await panelMod,m=mock(),host=m.doc.createElement("main");let edits=0,notifications=0,enabled=false;
 const session={getState:()=>({enabled}),rates:()=>[.5,1],toggle:v=>enabled=v,configure:v=>v,seek(){},setRate(){}};
 const panel=mountPracticePanel({host,session,allowed:()=>true,controlAllowed:()=>false,onRangeEdit:()=>edits++});
 const clear=text(host,"範囲をリセット"),repeat=all(host).find(x=>x.dataset.prcRepeat==="");
 const unsub=panel.subscribe(()=>notifications++);
 a.equal(text(host,"範囲を指定する").disabled,true);a.equal(clear.disabled,true);
 const feed=(time,state=2)=>panel.feed({snapshot:{time,duration:10,rate:1,state},action:{type:"none"}});
 feed(2);a.equal(text(host,"範囲を指定する").disabled,false);a.equal(text(host,"歌詞から選ぶ").disabled,true);const count=notifications;
 feed(2.2);a.equal(notifications,count);a.deepEqual(clock(host).children.map(x=>x.textContent),["0:02","0:10"]);
 startEdit(host);setDraft(host,2,3);finishEdit(host);a.equal(edits,1);a.equal(panel.getSaveableSection().end,3);a.equal(repeat.disabled,true);a.equal(rateBtn(host,.5).disabled,true);
 startEdit(host);setDraft(host,4,6);text(host,"キャンセル").click();a.deepEqual(panel.getSelection(),{start:2,end:3,lead:0});a.equal(edits,1);
 a.equal(panel.setSection({start:4,end:5},{fromLyrics:true}),true);a.equal(edits,1);
 a.equal(panel.setSection({start:5,end:6}),true);a.equal(edits,2);
 clear.click();a.equal(edits,3);a.deepEqual(panel.getSelection(),{start:null,end:null,lead:0});a.equal(clear.disabled,true);
 feed(10);panel.feed({snapshot:null});a.equal(text(host,"範囲を指定する").disabled,true);unsub();const prev=notifications;feed(1);a.equal(notifications,prev);panel.destroy();
});

test("v3 real bridge sends bounded stage diagnostics and accepts only state-matched explicit transport; v2 unchanged",()=>{
 const html=fs.readFileSync(require("node:path").join(__dirname,"../practice-youtube-bridge.html"),"utf8"),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const vm=require("node:vm"),sent=[],commands=[],events={},parent={postMessage:d=>sent.push(d)};let options,state=2,duration=0;
 const player={getVideoUrl:()=>"https://www.youtube.com/watch?v="+id,getCurrentTime:()=>1,getDuration:()=>duration,getPlayerState:()=>state,getPlaybackRate:()=>1,getAvailablePlaybackRates:()=>[.5,1],playVideo:()=>{commands.push("play");state=1;},pauseVideo:()=>{commands.push("pause");state=2;},seekTo:t=>commands.push(t),setPlaybackRate:r=>commands.push(r),destroy:()=>{}};
 const ctx={window:{origin:"null"},parent,URL,document:{hidden:false,createElement:()=>({}),head:{append(){}}},setTimeout:()=>1,clearTimeout(){},setInterval:()=>2,clearInterval(){},YT:{Player:function(_h,o){options=o;return player;}},addEventListener:(k,v)=>events[k]=v};
 vm.runInNewContext(js,ctx);
 const send=(op,value,origin="https://chiuney.github.io")=>events.message({source:parent,origin,data:{session:nonce,op,value}});
 send("init3",id);a.deepEqual(sent.map(d=>d.code),["API_LOADING"]);ctx.window.onYouTubeIframeAPIReady();options.events.onReady();
 a.equal(options.playerVars.autoplay,0);a.ok(sent.some(d=>d.code==="WAIT_DURATION"));a.deepEqual(commands,[]);
 send("play",null);a.deepEqual(commands,[]);duration=10;options.events.onStateChange();a.ok(sent.some(d=>d.op==="snapshot"));
 send("pause",null);a.deepEqual(commands,[]);send("play",null,"https://wrong.example");a.deepEqual(commands,[]);
 send("play",null);send("play",null);send("pause",null);a.deepEqual(commands,["play","pause"]);ctx.document.hidden=true;send("play",null);a.deepEqual(commands,["play","pause"]);
});
test("bridge reports the exact last authenticated stage on timeout and integration restores with diagnostic",async()=>{
 const {createPracticeBridgeFrame,createPracticeBridge}=await bridgeMod,m=mock();let status=[],error;
 const frame=createPracticeBridgeFrame(m.doc);
 createPracticeBridge({frame,videoId:id,allowed:()=>true,onStatus:x=>status.push(x),onError:x=>error=x});
 frame.events.load();m.receive({op:"status",code:"API_LOADING"},"https://wrong.test");a.deepEqual(status,["INIT_SENT"]);
 m.receive({op:"status",code:"API_LOADING"});a.deepEqual(status,["INIT_SENT","API_LOADING"]);m.receive({op:"status",code:"FORGED_DETAIL"});a.equal(status.at(-1),"API_LOADING");
 [...m.timers.values()][0]();a.equal(error,"BRIDGE_TIMEOUT_API_LOADING");
 const {mountRegisteredPractice}=await integrationMod,n=mock(),card=n.doc.createElement("div"),preview=n.doc.createElement("div"),signal=new AbortController();card.append(preview);let restored=[];
 mountRegisteredPractice({card,preview,videoId:id,trackName:"合成",artistName:"合成",allowed:()=>true,signal:signal.signal,restoreNative:(...args)=>restored.push(args)});
 preview.children[0].events.load();n.receive({op:"status",code:"API_LOADING"});n.receive({op:"error",code:"API_LOAD"});
 a.deepEqual(restored,[["API_LOAD","API_LOADING"]]);a.equal(preview.children.length,0);a.equal(n.timers.size,0);signal.abort();
});
test("owner one-tap transport before practice control, stable clock and gate loss",async()=>{
 const {mountRegisteredPractice}=await integrationMod,m=mock(),card=m.doc.createElement("div"),preview=m.doc.createElement("div"),signal=new AbortController();card.append(preview);
 mountRegisteredPractice({card,preview,videoId:id,trackName:"合成",artistName:"合成",allowed:()=>true,signal:signal.signal,restoreNative(){},ownerTrial:true});
 preview.children[0].events.load();m.receive({op:"ready"});m.receive({...m.snap(0),state:-1});
 const host=card.children[1],panel=host.children[0],play=cls(panel,"prc-v15-play");
 a.equal(play.disabled,false);play.click();a.equal(m.sent.at(-1)[0].op,"transport_play");
 m.setTime(10);m.receive(m.snap(0));m.setTime(410);m.receive(m.snap(.4));m.setTime(810);m.receive(m.snap(.8));
 const rate=rateBtn(panel,.5);a.equal(rate.disabled,false);
 play.click();a.equal(m.sent.at(-1)[0].op,"transport_pause");
 m.receive({...m.snap(.8),state:2});
 startEdit(panel);setDraft(panel,.8,6);label(panel,"開始位置 +1秒").click();label(panel,"終了位置 +1秒").click();finishEdit(panel);a.match(rangeLabel(panel).textContent,/0:01.*0:07/);
 startEdit(panel);m.receive({...m.snap(6),state:3});a.equal(play.disabled,true);a.equal(rate.disabled,true);
 signal.abort();a.equal(preview.children.length,0);
});
test("catalog uses only authenticated owner dashboard data, excludes hidden records, deduplicates and never reads a production sessionStorage song list",async()=>{
 const vm=require("node:vm"),source=fs.readFileSync(require("node:path").join(__dirname,"../practice-access.js"),"utf8");
 const functions=source.slice(source.indexOf("const RECORD="),source.indexOf("function clearPractice"));
 const r1="12345678-1234-1234-1234-123456789abc",r2="12345678-1234-1234-1234-123456789abd",r3="12345678-1234-1234-1234-123456789abe";
 let calls=0,readStorage=0;
 const ctx={isolated:false,catalog:null,catalogController:null,client:{supabaseUrl:"https://fixture.invalid"},publishableKey:"synthetic",revision:1,document:{hidden:false},sessionStorage:{getItem(){readStorage++;throw Error("must not read");}},AbortController,setTimeout,clearTimeout,fetch:async(url,options)=>{
  calls++;a.equal(url,"https://fixture.invalid/functions/v1/owner-dashboard");a.match(options.headers.authorization,/^Bearer synthetic/);return {ok:true,json:async()=>({records:[{recordId:r1,song:"合成曲",artist:"合成作者",isVisible:true},{recordId:r2,song:"合成曲",artist:"合成作者",isVisible:true},{recordId:r3,song:"非表示",artist:"合成作者",isVisible:false}]})};}};
 const get=vm.runInNewContext(functions+"\n;ownSongOptions",ctx);
 const session={user:{id:"owner"},access_token:"synthetic"};const result=await get(session,r2,1);
 a.equal(result.length,1);a.equal(result[0].recordId,r2);a.equal(readStorage,0);
 await get(session,r1,1);a.equal(calls,1);await get({...session,user:{id:"second"}},r1,1);a.equal(calls,2);
 await a.rejects(get({access_token:"synthetic"},r1,1),/CATALOG_AUTH_REQUIRED/);
});

test("registered video exposes direct YouTube link, no custom menu or unsupported URL form",async()=>{
 const {mountVideoPicker}=await import("../prc-video-picker.js"),m=mock(),host=m.doc.createElement("main"),preview=m.doc.createElement("div"),signal=new AbortController();
 const oldDoc=global.document,oldObserver=global.MutationObserver;global.document=m.doc;global.MutationObserver=class{observe(){}disconnect(){}};
 try{
  const reloads=[];
  const panel=mountVideoPicker(host,{api:{lookup:async()=>({kind:"registered",videoId:id})},recordId:"synthetic",allowed:()=>true,signal:signal.signal,preview,canConfirm:()=>true,onVideo(){},uiActions:{reloadVideo:v=>reloads.push(v)}});
  await flush();const link=panel.children[4],manual=panel.children[5];
  a.equal(link.hidden,false);a.equal(link.href,"https://www.youtube.com/watch?v="+id);a.equal(cls(panel,"prc-v15-menu"),undefined);a.equal(manual.hidden,true);a.deepEqual(reloads,[]);
 }finally{signal.abort();global.document=oldDoc;global.MutationObserver=oldObserver;}
});


test("v4 bridge runs only on the dedicated origin and exact parent, enforces nonce and no autoplay",()=>{
 const html=fs.readFileSync(require("node:path").join(__dirname,"../practice-youtube-bridge-v4.html"),"utf8"),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 a.ok(html.includes("'sha256-"+crypto.createHash("sha256").update(js).digest("base64")+"'"));
 const vm=require("node:vm"),sent=[],commands=[],events={},parent={postMessage:(d,o)=>sent.push([d,o])};let options;
 const host="https://chiuney-karaoke-player.github.io",root="https://chiuney.github.io";
 const player={getVideoUrl:()=>"https://www.youtube.com/watch?v="+id,getCurrentTime:()=>1,getDuration:()=>10,getPlayerState:()=>2,getPlaybackRate:()=>1,getAvailablePlaybackRates:()=>[.5,1],playVideo:()=>commands.push("play"),pauseVideo:()=>commands.push("pause"),seekTo:t=>commands.push(t),setPlaybackRate:r=>commands.push(r),destroy:()=>{}};
 const ctx={window:{origin:"null"},parent,URL,document:{hidden:false,createElement:()=>({}),head:{append(){}}},setTimeout:()=>1,clearTimeout(){},setInterval:()=>2,clearInterval(){},YT:{Player:function(_h,o){options=o;return player;}},addEventListener:(k,v)=>events[k]=v};
 vm.runInNewContext(js,ctx);a.equal(events.message,undefined);
 ctx.window.origin=root;vm.runInNewContext(js,ctx);a.equal(events.message,undefined);
 ctx.window.origin=host;vm.runInNewContext(js,ctx);
 const send=(op,value,origin=root,source=parent,session=nonce)=>events.message({source,origin,data:{session,op,value}});
 send("init3",id,"https://wrong.example");send("init3",id,root,{});send("init2",id);send("init3",id,root,parent,"bad");a.equal(ctx.window.onYouTubeIframeAPIReady,undefined);
 send("init3",id);ctx.window.onYouTubeIframeAPIReady();options.events.onReady();a.equal(options.playerVars.origin,host);a.equal(options.playerVars.autoplay,0);a.ok(sent.some(([d])=>d.op==="ready"));a.ok(sent.every(([,o])=>o===root));
 send("rate",.5,"https://wrong.example");send("play",null,root,parent,"bad");a.deepEqual(commands,[]);send("rate",.5);send("play",null);a.deepEqual(commands,[.5,"play"]);
 ctx.document.hidden=true;send("seek",1);a.deepEqual(commands,[.5,"play"]);
});

test("v5 child direct transport starts from unstarted; no autoplay, no forged commands, sample is read-only",()=>{
 const html=fs.readFileSync(require("node:path").join(__dirname,"../practice-youtube-bridge-v5.html"),"utf8"),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 a.ok(html.includes("'sha256-"+crypto.createHash("sha256").update(js).digest("base64")+"'"));
 const vm=require("node:vm"),sent=[],commands=[],events={},parent={postMessage:(d,o)=>sent.push([d,o])};let options,state=-1;
 const host="https://chiuney-karaoke-player.github.io",root="https://chiuney.github.io";
 const player={getVideoUrl:()=>"https://www.youtube.com/watch?v="+id,getCurrentTime:()=>0,getDuration:()=>10,getPlayerState:()=>state,getPlaybackRate:()=>1,getAvailablePlaybackRates:()=>[.5,1],playVideo:()=>{commands.push("play");state=1;},pauseVideo:()=>{commands.push("pause");state=2;},seekTo:t=>commands.push(t),setPlaybackRate:r=>commands.push(r),destroy:()=>{}};
 const ctx={window:{origin:host},parent,URL,document:{hidden:false,createElement:()=>({}),head:{append(){}}},setTimeout:()=>1,clearTimeout(){},setInterval:()=>2,clearInterval(){},YT:{Player:function(_h,o){options=o;return player;}},addEventListener:(k,v)=>events[k]=v};
 vm.runInNewContext(js,ctx);const send=(op,value,origin=root,source=parent,session=nonce)=>events.message({source,origin,data:{session,op,value}});
 send("init3",id);a.equal(ctx.window.onYouTubeIframeAPIReady,undefined);send("init4",id);ctx.window.onYouTubeIframeAPIReady();options.events.onReady();a.equal(options.playerVars.autoplay,0);
 send("transport_play",null,"https://wrong.example");send("transport_play",null,root,parent,"wrong");send("sample",null);a.deepEqual(commands,[]);
 a.ok(sent.some(([d])=>d.op==="snapshot"));
 send("transport_play",null);send("transport_play",null);send("transport_pause",null);a.deepEqual(commands,["play","pause"]);
 options.events.onAutoplayBlocked();a.ok(sent.some(([d])=>d.code==="PLAY_BLOCKED"));
 ctx.document.hidden=true;send("transport_play",null);a.deepEqual(commands,["play","pause"]);
});
test("control policy does not arm without clock advance, loses gate on stale and re-arms only after new stable playback",async()=>{
 const {createPracticeControlPolicy}=await import("../prc-practice-control-policy.js");let now=0;const policy=createPracticeControlPolicy({videoId:id,now:()=>now});
 const observe=(t,time,state=1,duration=10)=>{now=t;return policy.observe({videoId:id,time,state,duration});};
 a.equal(observe(0,0),false);a.equal(observe(900,0),false);a.equal(observe(1000,.1),false);a.equal(observe(1050,.15),true);
 a.equal(observe(1100,.2),true);a.equal(policy.observe(null),false);a.equal(policy.active(),false);
 a.equal(observe(1200,1),false);a.equal(observe(1600,1.4),false);a.equal(observe(2000,1.8),true);
 a.equal(observe(2100,1.8,3),false);a.equal(policy.active(),false);
 a.equal(observe(2200,1.8,2),false);
});
test("authorized automatic lyrics retrieves one matching duration, shows timed lines without manual file or timing step",async()=>{
 const {mountPracticeLyricsFlow}=await flowMod,m=mock(),host=m.doc.createElement("main"),requests=[];
 const meta={id:7,trackName:"合成曲",artistName:"合成作者",albumName:"合成",duration:10,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true};
 let rights=false;
 const provider={search:async()=>{requests.push("search");return [meta,{...meta,id:8,duration:99}];},getById:async id=>{requests.push(id);return {...meta,rows:[{timeMs:1000,lines:["合成行A"]},{timeMs:2000,lines:["合成行B"]}],plain:"合成行A\n合成行B"};}};
 const flow=mountPracticeLyricsFlow({host,videoId:id,getVideoMetadata:async()=>({id,contentDetails:{duration:"PT10S"},status:{privacyStatus:"public",embeddable:true},snippet:{title:meta.artistName+" - "+meta.trackName+" (Original Version) (Official Audio)",channelId:"synthetic-review",liveBroadcastContent:"none"}}),verifiedChannels:[{channelId:"synthetic-review",artistName:meta.artistName,reviewed:true}],trackName:meta.trackName,artistName:meta.artistName,allowed:()=>true,rightsApproved:()=>rights,provider,automatic:true,onSection(){}});
 flow.update({time:1.2,duration:10});await flush();a.deepEqual(requests,[]);
 rights=true;flow.update({time:1.2,duration:10});await flush();await flush();
 const [,display,status,settings]=host.children[0].children,body=cls(host,"prc-settings-body"),choices=body.children[1];
 a.deepEqual(requests,["search",7]);a.equal(cls(display,"prc-lyrics-lines").children[0].attrs["aria-current"],"true");
 a.match(status.textContent,/同期は目安/);a.ok(choices.children.length>=1);
 flow.update({time:2.2,duration:10});a.equal(cls(display,"prc-lyrics-lines").children[1].attrs["aria-current"],"true");
 rights=false;flow.update({time:2.2,duration:10});a.equal(display.children.length,0);flow.destroy();
});
test("existing trial selection ranks near candidates; manual alternatives remain available",async()=>{
 const {mountPracticeLyricsFlow}=await flowMod,m=mock(),host=m.doc.createElement("main"),requests=[];
 const meta={id:7,trackName:"合成曲",artistName:"合成作者",albumName:"合成",duration:10,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true};
 const provider={search:async()=>{requests.push("search");return [meta,{...meta,id:8,duration:11}];},getById:async id=>{requests.push(id);return {...meta,id,rows:[{timeMs:1000,lines:["合成行A"]},{timeMs:2000,lines:["合成行B"]}],plain:"合成"};}};
 const flow=mountPracticeLyricsFlow({host,videoId:id,trackName:meta.trackName,artistName:meta.artistName,allowed:()=>true,rightsApproved:()=>true,provider,automatic:true,onSection(){}});
 flow.update({time:1.2,duration:10});await flush();await flush();a.deepEqual(requests,["search"]);const choices=cls(host,"prc-settings-body").children[1];const alternatives=choices.children[0].children.filter(x=>x.tag==="button");a.equal(alternatives.length,2);a.equal(choices.children.length,2);alternatives[0].click();await flush();a.deepEqual(requests,["search",7]);a.ok(choices.children.some(b=>b.textContent==="歌詞を変更"));flow.destroy();
});


async function int02Harness(){
 const {mountRegisteredPractice}=await integrationMod,m=mock(),card=m.doc.createElement("div"),preview=m.doc.createElement("div"),signal=new AbortController(),restored=[];
 card.append(preview);
 mountRegisteredPractice({card,preview,videoId:id,trackName:"合成",artistName:"合成",allowed:()=>true,signal:signal.signal,restoreNative:(...v)=>restored.push(v),ownerTrial:true});
 preview.children[0].events.load();m.receive({op:"ready"});
 const sample=(ms,time,state=1,duration=10)=>{m.setTime(ms);m.receive({...m.snap(time),state,duration});};
 sample(0,1);sample(400,1.4);sample(800,1.8);
 const controls=cls(card,"prc-v15-controls"),seek=label(controls,"再生位置"),play=cls(controls,"prc-v15-play"),rate=rateBtn(controls,.5);
 const move=value=>{seek.value=String(value);seek.events.change();},commands=()=>m.sent.map(x=>x[0]).filter(x=>["seek","rate","play","pause","transport_play","transport_pause"].includes(x.op));
 a.equal(seek.disabled,false);
 return {m,signal,sample,move,seek,play,rate,controls,commands,preview,restored};
}
test("INT-02 manual seek waits for fresh target, locks transport and rate, then allows another seek",async()=>{
 const h=await int02Harness();
 h.move(5);a.equal(h.seek.disabled,true);a.equal(h.play.disabled,true);a.equal(h.rate.disabled,true);
 h.sample(900,1.9);h.sample(1000,1.9,3);a.equal(h.seek.disabled,true);
 h.move(8);a.deepEqual(h.commands().map(x=>[x.op,x.value]),[["seek",5]]);
 h.sample(1150,5.1);a.equal(h.seek.disabled,false);a.equal(h.seek.value,"5.1");
 h.move(3);h.sample(1250,3);a.equal(h.seek.value,"3");
 a.deepEqual(h.commands().map(x=>[x.op,x.value]),[["seek",5],["seek",3]]);
 h.signal.abort();a.equal(h.preview.children.length,0);
});
test("INT-02 paused manual seek preserves paused state and never starts playback",async()=>{
 const h=await int02Harness();h.sample(900,1.9,2);h.move(5);h.sample(1000,1.9,2);a.equal(h.seek.disabled,true);
 h.sample(1100,5,2);a.equal(h.seek.disabled,false);a.equal(h.seek.value,"5");a.deepEqual(h.commands().map(x=>x.op),["seek"]);h.signal.abort();
});
test("INT-02 failed recovery or lifecycle abort clears practice and cannot send further commands",async()=>{
 for(const fail of [h=>h.sample(2901,1.9,3),h=>h.sample(1000,5,2),h=>h.sample(1000,5,1,11),h=>{h.m.setTime(1500);[...h.m.timers.values()].at(-1)();}]){
  const h=await int02Harness();h.move(5);fail(h);a.equal(h.restored[0][0],"SEEK_CLOCK_UNAVAILABLE");a.equal(h.preview.children.length,0);a.equal(h.m.timers.size,0);h.move(6);a.deepEqual(h.commands().map(x=>x.op),["seek"]);
 }
 const h=await int02Harness();h.move(5);h.signal.abort();h.sample(1000,5);a.equal(h.preview.children.length,0);a.equal(h.restored.length,0);a.deepEqual(h.commands().map(x=>x.op),["seek"]);
});
test("INT-02 range start seek arms only after recovery; paused playback remains paused and range survives release",async()=>{
 const h=await int02Harness(),repeat=all(h.controls).find(x=>x.dataset.prcRepeat==="");
 h.sample(900,2,2);startEdit(h.controls);setDraft(h.controls,2,6);finishEdit(h.controls);h.sample(1000,6,2);
 repeat.click();a.equal(h.seek.disabled,true);a.equal(repeat.disabled,true);
 h.sample(1100,6,2);a.equal(repeat.disabled,true);h.sample(1200,2,2);
 a.equal(repeat.getAttribute("aria-pressed"),"true");a.equal(repeat.disabled,false);
 repeat.click();a.equal(repeat.getAttribute("aria-pressed"),"false");a.match(rangeLabel(h.controls).textContent,/0:02.*0:06/);
 a.deepEqual(h.commands().map(x=>[x.op,x.value]),[["seek",2]]);
 h.signal.abort();
});

test("UIUX-02 recent interval clamps to zero, uses observed clock, and preserves range on release",async()=>{
 const {mountPracticePanel}=await panelMod,m=mock(),host=m.doc.createElement("main"),calls=[];let enabled=false;
 const session={getState:()=>({enabled}),rates:()=>[1],toggle:v=>{enabled=v;},configure:v=>{calls.push(["configure",v]);return {loopStart:v.start};},seek:v=>calls.push(["seek",v]),setRate(){}};
 const panel=mountPracticePanel({host,session,allowed:()=>true,controlAllowed:()=>true,now:()=>0});
 const feed=t=>panel.feed({snapshot:{time:t,duration:30,rate:1,state:2},action:{type:"none"}});
 feed(0);text(host,"練習範囲を選ぶ").click();a.equal(text(host,"今のところをもう一度（直前10秒）").disabled,true);
 feed(4);text(host,"今のところをもう一度（直前10秒）").click();a.deepEqual(panel.getSelection(),{start:0,end:4,lead:0});a.deepEqual(calls.at(-1),["seek",0]);a.equal(enabled,false);
 feed(0);a.equal(enabled,true);text(host,"繰り返し解除").click();a.equal(enabled,false);a.deepEqual(panel.getSelection(),{start:0,end:4,lead:0});
 feed(29);text(host,"範囲を変更").click();text(host,"今のところをもう一度（直前10秒）").click();a.deepEqual(panel.getSelection(),{start:19,end:29,lead:0});
 panel.destroy();
});

test("UIUX-02 lyric final phrase requires explicit end, cancellation retains old range, full extent clamped",async()=>{
 const {mountPracticePanel}=await panelMod,m=mock(),host=m.doc.createElement("main");
 const session={getState:()=>({enabled:false}),rates:()=>[1],toggle(){},configure(){},seek(){a.fail("range editing must not seek");},setRate(){}};
 const panel=mountPracticePanel({host,session,allowed:()=>true,controlAllowed:()=>true,canSelectLyrics:()=>true,onSelectLyrics:()=>true});
 panel.feed({snapshot:{time:80,duration:100,rate:1,state:2},action:{type:"none"}});
 panel.setSection({start:20,end:30});text(host,"範囲を変更").click();text(host,"歌詞から選ぶ").click();
 a.equal(panel.acceptLyricSection({start:99,end:null}),true);a.equal(text(host,"範囲を確定").disabled,true);a.deepEqual(panel.getSelection(),{start:20,end:30,lead:0});
 text(host,"キャンセル").click();a.deepEqual(panel.getSelection(),{start:20,end:30,lead:0});
 text(host,"範囲を変更").click();text(host,"歌詞から選ぶ").click();panel.acceptLyricSection({start:99,end:null});
 label(host,"終了位置 +1秒").click();a.equal(text(host,"範囲を確定").disabled,false);finishEdit(host);a.deepEqual(panel.getSelection(),{start:99,end:100,lead:0});
 startEdit(host);text(host,"曲全体を表示").click();a.equal(label(host,"練習範囲の開始位置").min,"0");a.equal(label(host,"練習範囲の終了位置").max,"100");
 enter(label(host,"練習範囲の開始位置"),-1);enter(label(host,"練習範囲の終了位置"),101);finishEdit(host);a.deepEqual(panel.getSelection(),{start:0,end:100,lead:0});panel.destroy();
});
