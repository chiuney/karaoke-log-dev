"use strict";
// Reproduce the flat ESM sources previously deployed manually. No credentials.
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const modules=["prc-video-candidate","prc-shared-video","prc-video-lifecycle","prc-video-repository","prc-video-rpc-repository","prc-video-server","prc-video-http","prc-youtube-api","prc-video-maintenance","prc-maintenance-http"];
function convert(source){
 const out=source.replace(/^const (\{[^\n]+\})=require\("\.\/([^"]+)\.cjs"\);$/gm,'import $1 from "./$2.js";').replace(/^module\.exports=(\{[^\n]+\});$/gm,"export $1;");
 if(/(?:\brequire\s*\(|module\.exports)/.test(out))throw Error("unconverted_commonjs");
 return out;
}
function build(entry){
 if(!["video","maintenance"].includes(entry))throw Error("invalid_entry");
 const sources=modules.map(name=>({name:name+".js",content:convert(fs.readFileSync(path.join(root,"lib",name+".cjs"),"utf8"))}));
 return [{name:"index.ts",content:fs.readFileSync(path.join(root,"edge","prc-"+entry+"-index.ts"),"utf8")},...sources];
}
if(require.main===module)process.stdout.write(JSON.stringify(build(process.argv[2])));
module.exports={build,convert};
