// Explicit public allowlist; never serialize internal calculations.
(function(root){
'use strict';
const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));
const songKeys=['artist','song','count','max','avg'];
function guestProjection(model){
 const {home,songs}=model;
 return {
  home:{all:home.all.map(s=>pick(s,songKeys)),stable:home.stable.map(s=>pick(s,['artist','song','count','min','max5','recent','range']))},
  songs:songs.map(s=>({...pick(s,songKeys),scores:s.records.map(r=>r.score),analysis:{...pick(s.analysisModel,['recordCount','label']),items:s.analysisModel.items.map(m=>({...pick(m,['key','name','max','now','trend']),referenceComparison:s.analysisModel.k>=2&&m.referenceComparison}))}}))
 };
}
const api={guestProjection};
if(typeof module!=='undefined')module.exports=api;else root.KaraokeGuestProjection=api;
})(globalThis);
