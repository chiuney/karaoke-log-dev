// Isolated adapter; does not enable live acquisition or change the UI.
export function prepareConvertedPracticePitch(doc,converted,review,prepare){
 if(!converted||!review||typeof prepare!=="function")return null;
 if(review.rightsVerified!==true||review.alignmentVerified!==true||review.publicationVerified!==true||review.coverageVerified!==true)return null;
 if(review.videoId!==converted.videoId||review.lengthMs!==converted.lengthMs||!Number.isSafeInteger(converted.lengthMs)||converted.lengthMs<=0)return null;
 if(!Array.isArray(converted.records)||!converted.records.length||typeof converted.title!=="string")return null;
 const notes={schema:"prc-notes-v1",title:converted.title,coverage:"complete",videoId:converted.videoId,lengthMs:converted.lengthMs,timeUnit:"ms",pitchUnit:"midi",records:converted.records.map(({start,duration,pitch})=>({start,duration,pitch}))};
 return prepare(doc,converted.videoId,()=>({videoId:converted.videoId,lengthMs:converted.lengthMs,rightsVerified:true,alignmentVerified:true,publicationVerified:true,notes}));
}
