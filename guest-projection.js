// Experimental guest response. Never serialize the internal computation directly.
(function(root){
'use strict';
const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));
const songKeys=['artist','song','count','max','avg'];
const rankKeys=['artist','count','max','avg','unique'];
function guestProjection(model){
 const {home,songs,artists}=model;
 return {
  home:{best:home.best.map(s=>pick(s,[...songKeys,'old','now','delta'])),all:home.all.map(s=>pick(s,songKeys)),growth:home.growth.map(s=>({...pick(s,[...songKeys,'recent','before','delta']),scores:s.ten.map(r=>r.score)})),stable:home.stable.map(s=>pick(s,[...songKeys,'min','max5','recent','range']))},
  songs:songs.map(s=>({...pick(s,songKeys),scores:s.records.map(r=>r.score),analysis:{...pick(s.analysisModel,['excluded','k','recordCount','label']),items:s.analysisModel.items.map(m=>({...pick(m,['key','name','max','now','trend']),before:s.analysisModel.k>=2?m.before:null,after:s.analysisModel.k>=2?m.after:null,delta:s.analysisModel.k>=2?m.delta:null,referenceComparison:s.analysisModel.k>=2&&m.referenceComparison,sameDay:false}))}})),
  artists:artists.map(a=>pick(a,rankKeys))
 };
}
const api={guestProjection};
if(typeof module!=='undefined')module.exports=api;else root.KaraokeGuestProjection=api;
})(globalThis);
