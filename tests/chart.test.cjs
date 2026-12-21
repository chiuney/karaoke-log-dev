const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"..");
const fake={innerHTML:"",querySelectorAll:()=>[],querySelector:()=>null,replaceChildren(){this.innerHTML=""}};
const ctx=vm.createContext({console,Intl,document:{querySelector:()=>fake},scrollY:0,scrollTo(){},alert(){}});ctx.window=ctx;
for(const p of ["analysis.js","dashboard-core.js","app.js"])vm.runInContext(fs.readFileSync(path.join(root,p),"utf8"),ctx);
const run=code=>vm.runInContext(code,ctx);
function checkAverage(html,expected,y){
 assert.match(html,/class='chart-average-line'/);
 assert.ok(html.includes("、平均 "+expected.toFixed(3)+"点"));
 const match=html.match(/class='chart-average-line' x1='[^']+' y1='([^']+)' x2='[^']+' y2='([^']+)'/);
 assert.ok(match);assert.equal(match[1],match[2]);assert.ok(Math.abs(Number(match[1])-y)<1e-8);
}
checkAverage(run('chart([{score:80},{score:90}])'),85,75);
checkAverage(run('chart([{score:90},{score:90}])'),90,75);
checkAverage(run('chart([{date:"2026-12-01",score:90},{date:"2026-12-02",score:80}],true,86.66666666666667)'),86.66666666666667,126-(86.66666666666667-79)/12*102);
checkAverage(run('chart([{date:"2026-12-01",score:90}],true,70)'),70,126-(70-69)/22*102);
assert.equal(run("chart([])"),"");
console.log("Average line coordinate, weighted average, flat scores, and empty chart: passed");
