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
