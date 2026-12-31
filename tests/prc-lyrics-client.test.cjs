const {test}=require("node:test"),a=require("node:assert/strict");
const mod=import("../prc-lyrics-client.js");
const meta={id:42,trackName:"架空曲",artistName:"架空作者",albumName:"架空盤",duration:180,instrumental:false,hasPlainLyrics:true,hasSyncedLyrics:true};
const record={...meta,plainLyrics:"架空の朝",syncedLyrics:"[00:01]架空の朝\n[00:03]架空の夜",lyricsfile:"unused"};
const response=(data,status=200,headers={"Content-Type":"application/json"})=>new Response(JSON.stringify(data),{status,headers});
test("default rights gate blocks all network",async()=>{
 const {createLyricsClient:c}=await mod;let calls=0;
 const x=c({fetchImpl:()=>{calls++;throw Error("not expected");}});
 await a.rejects(x.search({trackName:"架空曲",artistName:"架空作者"}),/LYRIC_RIGHTS_NOT_APPROVED/);
 await a.rejects(x.getById(42),/LYRIC_RIGHTS_NOT_APPROVED/);a.equal(calls,0);
});
test("metadata-only search then selected ID; no credentials or durable lyric data",async()=>{
 const {createLyricsClient:c}=await mod;const requests=[];
 const x=c({rightsApproved:()=>true,fetchImpl:async(url,opts)=>{requests.push({url,opts});return response(url.includes("search?")?[{...meta,plainLyrics:"ignored"}]:record);}});
 const results=await x.search({trackName:"架空曲",artistName:"架空作者"});a.deepEqual(results,[meta]);a.equal("plainLyrics" in results[0],false);
 const lyric=await x.getById(results[0].id);a.equal(lyric.rows[0].lines[0],"架空の朝");a.equal("lyricsfile" in lyric,false);
 a.equal(new URL(requests[0].url).pathname,"/api/v2/search");a.equal(new URL(requests[0].url).searchParams.get("track_name"),"架空曲");
 a.equal(requests[1].url,"https://lrclib.net/api/get/42");
 for(const {opts} of requests){a.equal(opts.credentials,"omit");a.equal(opts.cache,"no-store");a.equal(opts.redirect,"error");a.equal(opts.referrerPolicy,"no-referrer");a.equal(opts.method,"GET");a.ok(opts.headers["Lrclib-Client"]);}
});
test("mismatched ID, invalid content type, absent result, malformed metadata",async()=>{
 const {createLyricsClient:c}=await mod;
 for(const [res,error] of [[response({...record,id:43}),/LYRIC_ID_MISMATCH/],[response(record,200,{"Content-Type":"text/html"}),/LYRIC_INVALID_CONTENT_TYPE/],[response({},404),/LYRIC_NOT_FOUND/],[response({...record,duration:"180"}),/INVALID_LYRIC_METADATA/]]){
  const x=c({rightsApproved:()=>true,fetchImpl:async()=>res});await a.rejects(x.getById(42),error);
 }
});
test("honors Retry-After, prevents concurrent request, no automatic retry",async()=>{
 const {createLyricsClient:c}=await mod;let clock=0,calls=0;
 const x=c({rightsApproved:()=>true,now:()=>clock,fetchImpl:async()=>++calls===1?response({},429,{"Retry-After":"2"}):response(record)});
 await a.rejects(x.getById(42),/LYRIC_RATE_LIMIT/);clock=1999;await a.rejects(x.getById(42),/LYRIC_RETRY_LATER/);a.equal(calls,1);
 clock=2000;a.equal((await x.getById(42)).id,42);
 let resolve;const y=c({rightsApproved:()=>true,fetchImpl:()=>new Promise(r=>resolve=r)});
 const p=y.getById(42);await a.rejects(y.getById(42),/LYRIC_REQUEST_BUSY/);resolve(response(record));await p;
});
test("a hidden Retry-After fails closed; rights revocation and abort discard results",async()=>{
 const {createLyricsClient:c}=await mod;let calls=0;
 const x=c({rightsApproved:()=>true,fetchImpl:async()=>{calls++;return response({},503);}});
 await a.rejects(x.getById(42),/LYRIC_UNAVAILABLE/);await a.rejects(x.getById(42),/LYRIC_RETRY_LATER/);a.equal(calls,1);
 let allowed=true;const y=c({rightsApproved:()=>allowed,fetchImpl:async()=>{allowed=false;return response(record);}});
 await a.rejects(y.getById(42),/LYRIC_RIGHTS_NOT_APPROVED/);
 const controller=new AbortController(),z=c({rightsApproved:()=>true,fetchImpl:async()=>{controller.abort();return response(record);}});
 await a.rejects(z.getById(42,{signal:controller.signal}),{name:"AbortError"});
});
test("plain lyrics fallback and instrumental, no generated timing",async()=>{
 const {createLyricsClient:c}=await mod;
 for(const [extra,syncIssue,plain] of [[{syncedLyrics:null},null,"架空の朝"],[{syncedLyrics:"broken"},"INVALID_LRC_LINE","架空の朝"],[{instrumental:true},null,null]]){
  const x=c({rightsApproved:()=>true,fetchImpl:async()=>response({...record,...extra})});
  const data=await x.getById(42);a.equal(data.rows,null);a.equal(data.syncIssue,syncIssue);a.equal(data.plain,plain);
 }
});

test("single bounded normalized search preserves punctuation without fallback requests",async()=>{
 const {createLyricsClient:c}=await mod;let urls=[];
 const x=c({rightsApproved:()=>true,fetchImpl:async(url)=>{urls.push(url);return response([meta]);}});
 await x.search({trackName:"  ＡＲＣ   (夜)  ",artistName:" ＢＡＮＤ  "});
 a.equal(urls.length,1);a.equal(new URL(urls[0]).searchParams.get("track_name"),"ARC (夜)");a.equal(new URL(urls[0]).searchParams.get("artist_name"),"BAND");
});
