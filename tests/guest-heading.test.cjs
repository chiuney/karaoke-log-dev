const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../guest-entry.js'),'utf8').replaceAll('export ','');
for(const [kind,code,error] of [['private',403,'SHARE_PRIVATE'],['expired',404,'SHARE_EXPIRED'],['network',500,'']]){
 test(kind+' retains registered name and resets on clear',async()=>{
 const nodes=new Map(),el=id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id)};
 let name='友達';
 const ctx=vm.createContext({document:{getElementById:el},sessionStorage:{setItem(){},removeItem(){}},window:{KaraokeTargetName:()=>name,KaraokeRemoveTarget:()=>{name=undefined},KaraokeDashboard:{clearRecords(){}}},fetch:async()=>({status:code,ok:false,json:async()=>({error})})});
 vm.runInContext(source,ctx);
 await vm.runInContext('openGuest("12345678-1234-4234-8234-123456789abc")',ctx);
 assert.equal(el('auth-heading').textContent,'友達のカラオケログ');
 vm.runInContext('clearGuest()',ctx);
 assert.equal(el('auth-heading').textContent,'カラオケログの共有');
 name=undefined;
 await vm.runInContext('openGuest("12345678-1234-4234-8234-123456789abc")',ctx);
 assert.equal(el('auth-heading').textContent,'カラオケログの共有');
 });
}
