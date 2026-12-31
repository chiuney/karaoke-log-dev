// Build the isolated Deno bundle from the same reviewed CJS decision modules.
// No generated source is independently edited; fail on unsupported require/export.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const modules=['prc-video-http','prc-video-server','prc-shared-video','prc-recording-declarations','prc-video-lifecycle','prc-video-candidate','prc-video-repository','prc-video-rpc-repository','prc-youtube-api'];
const out=process.argv[2]||'.prc-isolated-build';
await mkdir(out,{recursive:true});
for(const name of modules){
 const source=await readFile(path.join('lib',name+'.cjs'),'utf8');
 const body=source.replace(/^"use strict";\s*/,'').replace(/^const (\{[^\n]+\})=require\("\.\/([a-z0-9-]+)\.cjs"\);$/gm,(_,bindings,dependency)=>{
  if(!modules.includes(dependency))throw Error('unbundled dependency '+dependency);
  return 'import '+bindings+' from "./'+dependency+'.js";';
 }).replace(/^module\.exports=(\{[^\n]+\});$/gm,'export $1;');
 if(/\brequire\s*\(|\bmodule\.exports\b/.test(body)||!/^export \{/m.test(body))throw Error('unsupported CJS '+name);
 await writeFile(path.join(out,name+'.js'),body);
}
await writeFile(path.join(out,'index.ts'),await readFile('server/prc-isolated-candidates-edge.ts','utf8'));
