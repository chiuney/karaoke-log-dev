"use strict";
const DAY=86400000;
// UTC elapsed time, not calendar day-of-month. Invalid timestamps fail closed.
function lifecycle(checkedAt,now=Date.now()){
 const checked=typeof checkedAt==="string"?Date.parse(checkedAt):NaN;
 if(!Number.isFinite(checked)||!Number.isFinite(now)||checked>now)return "expire";
 const age=now-checked;
 return age>=30*DAY?"expire":age>=25*DAY?"refresh":"keep";
}
// Never change the mapped video ID. A failed refresh must not extend its lifetime.
async function maintain(record,{refresh,now=Date.now()}){
 const action=lifecycle(record.youtube_checked_at,now);
 if(action==="expire")return {action:"delete"};
 if(action==="keep")return {action:"keep"};
 let video;
 try{video=await refresh(record.video_id);}catch{return {action:"retry"};}
 if(!video||video.id!==record.video_id)return {action:"delete"};
 return {action:"update",youtube_checked_at:new Date(now).toISOString()};
}
module.exports={lifecycle,maintain};
