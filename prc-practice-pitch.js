// Deliberately empty: no real-song notes are available for redistribution.
// Entries may be added only after separate review of publication rights,
// exact video version, time alignment and the supplied data. No fetching or
// guessing melodies, no personal/private note files in this public catalog.
const approvedPairs=Object.freeze([]);
export function approvedPracticePitchPair(id){
 return approvedPairs.find(pair=>pair.videoId===id)??null;
}

let widgetCounter=0;
export function preparePracticePitch(doc,videoId,lookup=approvedPracticePitchPair){
 const model=doc.defaultView?.KaraokeSynthetic?.pitch;
 if(!model||doc.defaultView.location.origin!=="https://chiuney.github.io")return null;
 try{
  const pair=lookup(videoId);
  if(!pair||pair.videoId!==videoId||pair.rightsVerified!==true||pair.alignmentVerified!==true||pair.publicationVerified!==true)return null;
  const song=model.importYoutubeNotes(pair.notes,videoId);
  if(song.length!==pair.lengthMs)return null;
  return {model,song,widgetId:++widgetCounter,origin:doc.defaultView.location.origin};
 }catch{return null;}
}

export function mountPracticePitch({doc,card,frame,videoId,pitch,allowed}){
 // No new controls or status text for unavailable data or unavailable clock.
 const win=doc.defaultView,svgNS="http://www.w3.org/2000/svg";
 const bars=doc.createElementNS(svgNS,"svg");
 bars.setAttribute("viewBox","0 0 320 160");bars.setAttribute("role","img");bars.setAttribute("aria-label","音程バー");
 bars.classList.add("prc-simple-pitch");bars.setAttribute("data-prc-pitch","");
 bars.setAttribute("hidden","");card.prepend(bars);
 let disposed=false,sync=null;
 const hide=()=>{bars.setAttribute("hidden","");bars.replaceChildren();};
 try{
  const {song,model,widgetId}=pitch;
  let low=127,high=0;
  for(const note of song.notes){low=Math.min(low,note[2]);high=Math.max(high,note[2]);}
  const min=low-1,max=high+1,y=p=>12+(max-p)/(max-min)*136;
  const update=snapshot=>{
   if(disposed||!allowed()||!frame.isConnected||!model.syncNotesMatch(song,snapshot,videoId)||
     ![0,1,2,5].includes(snapshot.state)||snapshot.time<0||snapshot.time>snapshot.duration){hide();return;}
   const t=snapshot.time*1000,span=8000,left=t-span/4,scale=320/span;
   const frag=doc.createDocumentFragment();
   const shape=(tag,attrs)=>{const el=doc.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));frag.append(el);};
   for(let p=min;p<=max;p++)shape("line",{x1:0,x2:320,y1:y(p),y2:y(p),class:"prc-grid"});
   // Existing 8-second viewport, 25% playhead, no invented beat/rhythm data.
   for(const [start,duration,pitch] of song.notes){
    if(start+duration<=left||start>=left+span)continue;
    const a=Math.max(start,left),b=Math.min(start+duration,left+span);
    shape("rect",{x:(a-left)*scale,y:y(pitch)-3,width:(b-a)*scale,height:6,rx:2,class:start<=t&&t<start+duration?"prc-note active":"prc-note"});
   }
   shape("line",{x1:80,x2:80,y1:0,y2:160,class:"prc-playhead"});
   bars.replaceChildren(frag);bars.removeAttribute("hidden");
  };
  sync=model.createYoutubeSync(frame,videoId,widgetId,{add:(...a)=>win.addEventListener(...a),remove:(...a)=>win.removeEventListener(...a),setInterval:(...a)=>win.setInterval(...a),clearInterval:t=>win.clearInterval(t),now:()=>win.performance.now()},update);
 }catch{disposed=true;sync?.destroy();bars.remove();}
 return ()=>{disposed=true;sync?.destroy();bars.remove();};
}
