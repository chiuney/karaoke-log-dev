// Manual isolated-only public HTTP smoke. No login, real song, mutation,
// secret key, or production request. Do not include in general CI.
const {spawnSync}=require("node:child_process"),fs=require("node:fs"),path=require("node:path"),a=require("node:assert/strict");
if(process.argv.length!==3||process.argv[2]!=="--confirm-isolated"){
 console.error("Run only with --confirm-isolated");process.exit(2);
}
const origin="https://mpewcakridmkfwefcilm.supabase.co",url=origin+"/rest/v1/rpc/prc_practice_state";
const access=fs.readFileSync(path.join(__dirname,"../practice-access.js"),"utf8");
const key=access.match(/isolated\?'(sb_publishable_[A-Za-z0-9_-]+)'/)?.[1];
a.ok(key,"Isolated publishable key missing");
function curl(args){
 const r=spawnSync("curl",["-sS","--max-time","10",...args],{encoding:"utf8"});
 if(r.status!==0)throw Error("Isolated HTTP request failed ("+r.status+")");
 return r.stdout;
}
const options=curl(["-D","-","-o","/dev/null","-X","OPTIONS",url,"-H","Origin: https://chiuney.github.io","-H","Access-Control-Request-Method: POST","-H","Access-Control-Request-Headers: apikey,authorization,content-type,x-client-info"]);
a.match(options,/HTTP\/\S+ 200\b/i);
a.match(options,/access-control-allow-origin:\s*(\*|https:\/\/chiuney\.github\.io)/i);
a.match(options,/access-control-allow-headers:[^\r\n]*authorization/i);
a.match(options,/access-control-allow-methods:[^\r\n]*POST/i);
const body={p_record_id:"d5b80000-0000-4000-8000-000000000011",p_video_id:"abcdefghijk",p_action:"load",p_expected_revision:null,p_payload:{}};
const response=curl(["-w","\n%{http_code}","-X","POST",url,"-H","apikey: "+key,"-H","content-type: application/json","--data",JSON.stringify(body)]);
const split=response.lastIndexOf("\n"),code=response.slice(split+1),data=JSON.parse(response.slice(0,split));
a.equal(code,"401");a.equal(data.code,"42501");a.match(data.message,/permission denied for function prc_practice_state/i);
console.log(JSON.stringify({project:"karaoke-log-test",cors:200,unauthenticated:401,dbCode:data.code,authenticated:"not tested",mutations:0}));
