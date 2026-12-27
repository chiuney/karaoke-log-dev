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
 assert.throws(()=>m.createDirectYoutubeFrame(doc,'bad'));assert.match(html,/frame-src https:\/\/chiuney\.github\.io\/karaoke-log-dev\/practice-youtube-bridge\.html https:\/\/www\.youtube\.com\/embed\//);
 assert.match(html,/frame\.setAttribute\('sandbox','allow-scripts'\)/);
 assert.doesNotMatch(html,/<script[^>]+src="https?:/);
 for(const script of scripts){const hash=crypto.createHash('sha256').update(script).digest('base64');assert.ok(html.includes("'sha256-"+hash+"'"));}
});
test('home uses existing owner-guarded route and retains current header route',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
 assert.match(app,/if\(entry\.isConnected&&state\.page==="home"&&syntheticOwnerAllowed\(\)\)window\.location\.assign\('practice-preview\.html'\)/);
 assert.match(app,/if\(b\.isConnected&&syntheticOwnerAllowed\(\)\)window\.location\.assign\('practice-preview\.html'\)/);
 assert.match(app,/guestName===null&&!previewOwner&&!!rankingState\.owner&&!!window\.KaraokeCanOpenSynthetic/);
});
