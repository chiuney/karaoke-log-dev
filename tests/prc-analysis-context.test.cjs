const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const html=fs.readFileSync('practice-preview.html','utf8');
const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
function display(hash){const el={hidden:true,textContent:''};vm.runInNewContext(script,{location:{hash},URLSearchParams,document:{getElementById:()=>el}});return el;}
test('song context round trip and literal rendering',()=>{const song='曲 & <b> # +';const artist='アーティスト';assert.deepEqual(display('#'+new URLSearchParams({song,artist})),{hidden:false,textContent:song+' ／ '+artist});});
test('direct entry and malformed context remain hidden',()=>{for(const hash of ['', '#song=x','#song=x&artist=%00','#song='+ 'x'.repeat(301)+'&artist=y'])assert.equal(display(hash).hidden,true);});
test('context script CSP hash matches',()=>{assert.ok(html.includes("'sha256-"+crypto.createHash('sha256').update(script).digest('base64')+"'"));});
