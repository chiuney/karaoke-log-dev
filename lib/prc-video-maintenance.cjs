"use strict";
const {maintain}=require("./prc-video-lifecycle.cjs");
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
module.exports={runMaintenance};
