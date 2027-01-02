// Local, authorized parsed-row comparison only. Never publish the returned key.
// Identity includes NFC/trim-normalized text, exact milliseconds, order,
// repeated lines and timed empty boundaries. No metadata-only inference.
export function syncedRowIdentityKey(rows,duration){
 if(!Number.isFinite(duration)||duration<=0||duration>3600||!Array.isArray(rows)||!rows.length||rows.length>500)return null;
 let prior=-1,count=0,nonempty=0;
 const normalized=[];
 for(const row of rows){
  if(!row||!Number.isSafeInteger(row.timeMs)||row.timeMs<0||row.timeMs<=prior||row.timeMs>duration*1000||
    !Array.isArray(row.lines))return null;
  prior=row.timeMs;const lines=[];
  for(const raw of row.lines){
   if(typeof raw!=='string'||raw.length>1000||!raw.normalize('NFC').trim())return null;
   if(++count>500)return null;lines.push(raw.normalize('NFC').trim());
  }
  if(lines.length)nonempty++;
  normalized.push([row.timeMs,lines]);
 }
 return nonempty?JSON.stringify(normalized):null;
}
