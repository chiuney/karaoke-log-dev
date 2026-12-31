const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),html=read('index.html'),auth=read('auth.js');
const guard=auth.match(/function developmentAllowed\(\)\{[^\n]+\}/)?.[0],render=auth.match(/function renderSettings\(page\)\{[\s\S]*?\n\}/)?.[0];
assert.ok(guard&&render);
function env(overrides={}){
 const nodes=new Map(),el=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:''});return nodes.get(id)};
 el('issue').hidden=false;const button=el('settings-development-entry'),dialog={hidden:false};
 const ctx={ready:true,currentUser:'fixture',settingsOpen:true,loadingUser:null,previewActive:false,dialog,el,status(){},window:{scrollTo(){}},loadDeletion(){},settingsPage:'menu',...overrides};
 vm.createContext(ctx);vm.runInContext(guard+'\n'+render,ctx);return{ctx,el,button};
}
test('administrator can open and close the development page',()=>{
 const {ctx,el,button}=env();ctx.renderSettings('menu');assert.equal(button.hidden,false);
 ctx.renderSettings('development');assert.equal(el('settings-development').hidden,false);assert.equal(el('settings-menu').hidden,true);assert.equal(el('settings-title').textContent,'開発管理');
 ctx.renderSettings('menu');assert.equal(el('settings-development').hidden,true);
});
test('member without admin permission cannot restore development history route',()=>{
 const {ctx,el,button}=env();el('issue').hidden=true;ctx.renderSettings('development');assert.equal(ctx.settingsPage,'menu');assert.equal(el('settings-development').hidden,true);assert.equal(button.hidden,true);
});
test('unauthenticated, pending, closed or preview contexts are denied',()=>{
 for(const override of [{ready:false},{currentUser:null},{loadingUser:'fixture'},{settingsOpen:false},{previewActive:true},{dialog:{hidden:true,querySelector:()=>({})}}]){
  const {ctx,el}=env(override);ctx.renderSettings('development');assert.equal(ctx.settingsPage,'menu');assert.equal(el('settings-development').hidden,true);
 }
});
test('static development UI is hidden initially and mocks are noninteractive',()=>{
 assert.match(html,/<button id="settings-development-entry" class="settings-row" data-settings-page="development" hidden>/);
 const block=html.split('<section id="settings-development" hidden>')[1].split('<section id="settings-deletion" hidden>')[0];
 for(const s of ['普段','カラオケ前','カラオケ中','カラオケ後','共通基盤','最終更新','完成イメージ（操作不可）'])assert.ok(block.includes(s),s);
 assert.equal((block.match(/<input type="radio" name="dev-cycle-scenario" id="cycle-choice-[012]"\s*(?:checked)?\s*>/g)||[]).length,3);
 assert.doesNotMatch(block.replace(/<input type="radio" name="dev-cycle-scenario" id="cycle-choice-[012]"\s*(?:checked)?\s*>/g,''),/<(?:a|button|input|script|iframe|form)\b|https?:\/\//i);
 assert.match(auth,/if\(\(page==='development'\|\|page==='features'\)&&!developmentAllowed\(\)\)return;/);
 assert.match(auth,/el\('settings-development'\)\.hidden=true/);
 assert.match(auth,/\['settings-menu','settings-name','share-settings','settings-invite','settings-development','settings-features'\]/);
});
test('updated cache versions',()=>{
 assert.match(html,/auth\.css\?v=startup-splash-v12/);assert.match(html,/entry\.js\?v=startup-splash-v12/);
 assert.match(read('entry.js'),/auth\.js\?v=startup-splash-v12/);
});
