"use strict";
const {maintain,lifecycle}=require("./prc-video-lifecycle.cjs");
// Repository must atomically compare song_id, video_id and youtube_checked_at.
// Retirement must remove YouTube data and retain only local song retirement state.
async function runMaintenance({repository,refresh,clock=Date.now,limit=50}){
 if(!Number.isInteger(limit)||limit<1||limit>100)throw new Error("invalid_limit");
 const now=clock();
 const rows=await repository.listDue(new Date(now-25*86400000).toISOString(),limit);
 const counts={checked:0,updated:0,retired:0,retry:0,conflict:0};
 for(const row of rows){
  counts.checked++;
  const result=await maintain(row,{refresh,now});
  if(result.action==="retry"){counts.retry++;continue;}
  if(result.action==="keep")continue;
  const changed=result.action==="delete"?await repository.retireIfCurrent(row):await repository.refreshIfCurrent(row,result.youtube_checked_at);
  if(!changed)counts.conflict++;
  else if(result.action==="delete")counts.retired++;
  else counts.updated++;
 }
 return counts;
}
// Process distinct ordered pages; temporary failures are left for tomorrow,
// not fetched repeatedly within this run. Batch lookup uses at most 50 IDs.
async function runMaintenanceAll({repository,refreshBatch,clock=Date.now,limit=50,maxPages=50,budgetMs=90000}){
 if(!Number.isInteger(limit)||limit<1||limit>50||!Number.isInteger(maxPages)||maxPages<1||maxPages>100||!Number.isFinite(budgetMs)||budgetMs<1)throw Error("invalid_limit");
 const now=clock(),cutoff=new Date(now-25*86400000).toISOString();
 const counts={checked:0,updated:0,retired:0,retry:0,conflict:0,pages:0,complete:false};
 let cursor;
 for(let page=0;page<maxPages&&clock()-now<budgetMs;page++){
  const rows=await repository.listDue(cutoff,limit,cursor);
  if(!rows.length){counts.complete=true;break;}
  const due=rows.filter(row=>lifecycle(row.youtube_checked_at,now)==="refresh");
  let found=null;
  if(due.length)try{found=await refreshBatch(due.map(row=>row.video_id));}catch{/* transient errors never extend validity */}
  for(let i=0;i<rows.length;i+=5){
   const group=rows.slice(i,i+5);
   await Promise.all(group.map(async row=>{
    counts.checked++;
    const result=await maintain(row,{now,refresh:async id=>{if(!found)throw Error("retry");return found.get(id)??null;}});
    if(result.action==="retry"){counts.retry++;return;}
    if(result.action==="keep")return;
    const changed=result.action==="delete"?await repository.retireIfCurrent(row):await repository.refreshIfCurrent(row,result.youtube_checked_at);
    if(!changed)counts.conflict++;
    else if(result.action==="delete")counts.retired++;
    else counts.updated++;
   }));
  }
  counts.pages++;cursor=rows.at(-1);
  if(rows.length<limit){counts.complete=true;break;}
 }
 return counts;
}
module.exports={runMaintenance,runMaintenanceAll};
