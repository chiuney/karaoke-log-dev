const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync(path.join(__dirname,'../practice-preview.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const sandbox={module:{exports:{}},URL};vm.runInNewContext(scripts[0],sandbox);
const m=sandbox.module.exports,id='AbC_123-xYz';
test('YouTube URL/ID parser accepts only supported HTTPS video forms',()=>{
 for(const value of [id,'  '+id+'  ','https://www.youtube.com/watch?v='+id+'&si=x','https://m.youtube.com/watch?v='+id,'https://youtu.be/'+id+'?si=x','https://youtube.com/shorts/'+id,'https://www.youtube.com/live/'+id,'https://www.youtube.com/embed/'+id]) assert.equal(m.parseYouTubeVideoId(value),id,value);
 for(const value of ['',null,'1214466','https://youtube.com.evil.example/watch?v='+id,'https://www.youtube.com@evil.example/watch?v='+id,'http://www.youtube.com/watch?v='+id,'https://www.youtube.com:444/watch?v='+id,'https://www.youtube.com/watch?v='+id+'&v=wrong','https://youtu.be/'+id+'/other','https://www.youtube.com/playlist?list='+id,'javascript:alert(1)','https://evil.example/'+id]) assert.equal(m.parseYouTubeVideoId(value),null,String(value));
});
test('direct remote iframe retains native controls, no autoplay or app-origin script',()=>{
 const attrs={};const frame={style:{},setAttribute(k,v){attrs[k]=v;}};const doc={createElement(tag){assert.equal(tag,'iframe');return frame;}};
 assert.equal(m.createDirectYoutubeFrame(doc,id),frame);
 const url=new URL(frame.src);assert.equal(url.origin,'https://www.youtube.com');assert.equal(url.pathname,'/embed/'+id);assert.equal(url.searchParams.get('controls'),'1');assert.equal(url.searchParams.get('autoplay'),'0');assert.equal(url.searchParams.get('playsinline'),'1');assert.equal(frame.referrerPolicy,'strict-origin-when-cross-origin');
 assert.equal(attrs.sandbox,'allow-scripts allow-same-origin');assert.doesNotMatch(attrs.sandbox,/allow-top-navigation|allow-popups|allow-forms/);
 assert.throws(()=>m.createDirectYoutubeFrame(doc,'bad'));assert.match(html,/frame-src https:\/\/chiuney\.github\.io\/karaoke-log-dev\/practice-youtube-bridge\.html https:\/\/chiuney-karaoke-player\.github\.io\/practice-youtube-bridge-v5\.html https:\/\/www\.youtube\.com\/embed\/;/);
 assert.match(html,/frame\.setAttribute\('sandbox','allow-scripts'\)/);
 assert.doesNotMatch(html,/<script[^>]+src="https?:/);
 for(const script of scripts){const hash=crypto.createHash('sha256').update(script).digest('base64');assert.ok(html.includes("'sha256-"+hash+"'"));}
});
test('home uses owner-guarded card and removes header shortcut',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
 assert.match(app,/if\(entry\.isConnected&&state\.page==="home"&&syntheticOwnerAllowed\(\)\)openPracticeFromDashboard\(null\)/);
 assert.doesNotMatch(app,/if\(b\.isConnected&&syntheticOwnerAllowed\(\)\)window\.location\.assign\('practice-preview\.html'\)/);
 assert.match(app,/prc-home-card/);assert.match(app,/曲を選んで練習する/);
 assert.match(app,/guestName===null&&!previewOwner&&!!rankingState\.owner&&!!window\.KaraokeCanOpenSynthetic/);
});

function makeTransport(){
 const handlers=new Map(),frameHandlers=new Map(),sent=[];let now=0,interval=null,cleared=false;
 const contentWindow={postMessage(data,origin){sent.push([JSON.parse(data),origin]);}};
 const frame={contentWindow,addEventListener(t,h){frameHandlers.set(t,h);},removeEventListener(t,h){if(frameHandlers.get(t)===h)frameHandlers.delete(t);}};
 const env={add(t,h){handlers.set(t,h)},remove(t,h){if(handlers.get(t)===h)handlers.delete(t)},now:()=>now,setInterval(h){interval=h;return 1},clearInterval(){cleared=true;interval=null}};
 const events=[],sync=m.createYoutubeSync(frame,id,7,env,x=>events.push(x));
 const deliver=(info,opts={})=>handlers.get('message')?.({origin:opts.origin??'https://www.youtube.com',source:opts.source??contentWindow,data:JSON.stringify({event:opts.event??'infoDelivery',id:opts.id??7,channel:'widget',info})});
 return {sync,deliver,sent,events,load:()=>frameHandlers.get('load')?.(),tick:ms=>{now+=ms;interval?.()},isCleared:()=>cleared,handlers};
}
test('direct clock listens only to fixed remote origin; no script loaded or commands sent',()=>{
 const attrs={};const frame={style:{},setAttribute(k,v){attrs[k]=v;}};const doc={createElement(){return frame;}};
 const f=m.createDirectYoutubeFrame(doc,id,{origin:'https://chiuney.github.io',id:7});const url=new URL(f.src);
 assert.equal(url.searchParams.get('enablejsapi'),'1');assert.equal(url.searchParams.get('origin'),'https://chiuney.github.io');assert.equal(url.searchParams.get('widgetid'),'7');
 assert.throws(()=>m.createDirectYoutubeFrame(doc,id,{origin:'https://evil.example',id:7}));
 const x=makeTransport();x.load();assert.equal(x.sent[0][1],'https://www.youtube.com');assert.equal(x.sent[0][0].event,'listening');assert.equal(x.sent[0][0].id,7);
 const init={videoData:{video_id:id},currentTime:1,duration:32,playerState:1};
 x.deliver(init,{origin:'https://evil.example'});x.deliver(init,{source:{}});x.deliver(init,{id:8});assert.equal(x.sync.read().received,false);
 x.deliver(init,{event:'initialDelivery'});assert.equal(x.sync.read().received,true);assert.equal(x.sync.read().time,1);
 x.deliver({currentTime:4});assert.equal(x.sync.read().time,4);
 x.deliver({playerState:2,currentTime:5});x.tick(5000);assert.equal(x.sync.read().time,5);assert.equal(x.sync.read().stale,false);
 x.deliver({playerState:1,currentTime:10});x.tick(4000);assert.equal(x.sync.read().stale,true);
 x.deliver({currentTime:18});assert.equal(x.sync.read().stale,false);assert.equal(x.sync.read().time,18);
 x.deliver({videoData:{video_id:'Other123456'},currentTime:2,duration:32});assert.equal(x.sync.read().received,false);
 x.sync.destroy();assert.equal(x.handlers.size,0);assert.equal(x.isCleared(),true);
});
test('paired local data requires same video ID, timing, and fresh actual sample',()=>{
 const input={schema:'prc-notes-v1',title:'合成試験',coverage:'complete',lengthMs:32000,timeUnit:'ms',pitchUnit:'midi',records:[{start:0,duration:400,pitch:60}],videoId:id};
 const song=m.importYoutubeNotes(input,id);assert.throws(()=>m.importYoutubeNotes({...input,videoId:'Other123456'},id));assert.throws(()=>m.importYoutubeNotes({...input,videoId:undefined},id));
 const snapshot={time:0.2,duration:32,videoId:id,received:true,stale:false};assert.equal(m.syncNotesMatch(song,snapshot,id),true);
 for(const patch of [{stale:true},{received:false},{videoId:'Other123456'},{duration:34},{time:null}])assert.equal(m.syncNotesMatch(song,{...snapshot,...patch},id),false);
});
test('missing clock response indicates timeout and keeps native player available',()=>{
 const x=makeTransport();for(let i=0;i<30;i++)x.tick(1000);assert.equal(x.sync.read().timedOut,true);assert.equal(x.sent.length,30);x.sync.refresh();assert.equal(x.sync.read().timedOut,false);x.sync.destroy();
});
