// Isolated conversion only. No network, persistence or real-song catalog.
export function convertPitchFrames(segments, {radius=5}={}) {
 if (!Array.isArray(segments)||!segments.length||!Number.isInteger(radius)||radius<0||radius>5) throw new Error("invalid input");
 const raw=[];
 for(const segment of segments){
  if(!Array.isArray(segment)||!Array.isArray(segment[0]))throw new Error("invalid segment");
  const hz=segment[0][0],count=segment[1];
  if(!Number.isFinite(hz)||hz<0||!Number.isSafeInteger(count)||count<1||raw.length+count>360000)throw new Error("invalid segment");
  const pitch=hz===0?null:69+12*Math.log2(hz/440);
  if(pitch!==null&&(Math.round(pitch)<0||Math.round(pitch)>127))throw new Error("invalid pitch");
  for(let i=0;i<count;i++)raw.push(pitch);
 }
 const bars=[];
 for(let i=0;i<raw.length;i++){
  let pitch=null;
  if(raw[i]!==null){
   const values=raw.slice(Math.max(0,i-radius),i+radius+1).filter(v=>v!==null).sort((a,b)=>a-b);
   pitch=Math.round(values[Math.floor(values.length/2)]);
  }
  const last=bars[bars.length-1];
  if(last&&last.pitch===pitch)last.duration+=10;
  else bars.push({start:i*10,duration:10,pitch});
 }
 return {lengthMs:raw.length*10,records:bars.filter(b=>b.pitch!==null)};
}

// Provisional conservative D rule: only contiguous equal-pitch neighbors.
// No rest bridging; no cascading corrections.
export function correctIsolatedPitch(converted) {
 const source=converted.records;
 const records=[];
 let corrected=0, correctedDurationMs=0;
 for(let i=0;i<source.length;i++){
  const n=source[i],a=source[i-1],b=source[i+1];
  const replace=a&&b&&a.start+a.duration===n.start&&n.start+n.duration===b.start&&a.pitch===b.pitch&&n.duration<=100&&Math.abs(n.pitch-a.pitch)>=6;
  const next={...n,pitch:replace?a.pitch:n.pitch};
  if(replace){corrected++;correctedDurationMs+=n.duration;}
  const last=records[records.length-1];
  if(last&&last.pitch===next.pitch&&last.start+last.duration===next.start)last.duration+=next.duration;
  else records.push(next);
 }
 return {lengthMs:converted.lengthMs,records,corrected,correctedDurationMs};
}

// Experimental E: fold only short octave-like excursions with stable anchors.
// Independent of D; never bridge rests or cascade corrections.
export function correctOctavePitch(converted){
 const source=converted.records,records=[];
 let corrected=0,correctedDurationMs=0;
 for(let i=0;i<source.length;i++){
  const n=source[i],a=source[i-1],b=source[i+1];
  let pitch=n.pitch;
  if(a&&b&&a.start+a.duration===n.start&&n.start+n.duration===b.start&&a.duration>=200&&b.duration>=200&&n.duration<=200&&Math.abs(a.pitch-b.pitch)<=2){
   const candidates=[n.pitch-24,n.pitch-12,n.pitch+12,n.pitch+24].filter(p=>p>=0&&p<=127&&Math.abs(p-a.pitch)<=1&&Math.abs(p-b.pitch)<=1);
   if(candidates.length===1){pitch=candidates[0];corrected++;correctedDurationMs+=n.duration;}
  }
  const last=records[records.length-1];
  if(last&&last.pitch===pitch&&last.start+last.duration===n.start)last.duration+=n.duration;
  else records.push({...n,pitch});
 }
 return {lengthMs:converted.lengthMs,records,corrected,correctedDurationMs};
}
