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
checkAverage(run('chart([{score:80},{score:90}])'),85,126-(85-75)/20*102);
checkAverage(run('chart([{score:90},{score:90}])'),90,126-(90-84)/10*102);
checkAverage(run('chart([{date:"2026-12-01",score:90},{date:"2026-12-02",score:80}],true,86.66666666666667)'),86.66666666666667,126-(86.66666666666667-79)/12*102);
checkAverage(run('chart([{date:"2026-12-01",score:90}],true,70)'),70,126-(70-69)/22*102);
assert.equal(run("chart([])"),"");
for(const [min,max] of [[0,0],[100,100],[0,100],[86.5,91.087],[89.1,89.5],[75.2,92.3],[95,99.2],[45,95]]){
 const scale=run(`scoreChartAxis(${min},${max})`);
 assert.ok(scale.lo>=0&&scale.hi<=100&&scale.hi-scale.lo>=10);
 assert.ok(scale.lo<=Math.max(0,min-1)&&scale.hi>=Math.min(100,max+1));
 const count=(scale.hi-scale.lo)/scale.step+1;
 assert.ok(Number.isInteger(count)&&count>=4&&count<=6);
 const html=run(`chart([{score:${min}},{score:${max}}])`);
 const ticks=[...html.matchAll(/class='axis' x='27' y='([^']+)' dominant-baseline='middle' text-anchor='end'>(\d+)<\/text>/g)];
 assert.equal(ticks.length,count);
 ticks.forEach((t,i)=>{assert.equal(Number(t[2]),scale.lo+i*scale.step);assert.ok(Math.abs(Number(t[1])-(126-i*102/(count-1)))<1e-8)});
 checkAverage(html,(min+max)/2,126-((min+max)/2-scale.lo)/(scale.hi-scale.lo)*102);
 assert.equal((html.match(/class='chart-point'/g)||[]).length,2);
}
console.log("Average line, score axis boundaries, ticks, flat scores, and empty chart: passed");
