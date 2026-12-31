"use strict";
// Diagnostic metadata only: uploader declarations are not verified identity.
function extractRecordingDeclarations(description) {
 const empty={source:"uploader_description",artist:null,album:null,distributor:null,version:null,conflict:false};
 if(typeof description!=="string"||description.length>10000)return empty;
 const lines=description.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const values={artist:new Set(),album:new Set(),distributor:new Set(),version:new Set()};
 function add(key,value){value=value.trim();if(value.length&&value.length<=300&&!/[\x00-\x1f<>]/.test(value))values[key].add(value);}
 for(const line of lines){
  let m=line.match(/^Provided to YouTube by\s+(.+)$/i);
  if(m)add("distributor",m[1]);
  m=line.match(/^(Artist|Album|アーティスト|アルバム)\s*[:：]\s*(.+)$/i);
  if(m)add(/^(artist|アーティスト)$/i.test(m[1])?"artist":"album",m[2]);
  m=line.match(/^(Version|Recording version|音源版|バージョン)\s*[:：]\s*(.+)$/i);
  if(m)add("version",m[2]);
 }
 // Unlabelled lines are not assumed to be album or artist names.
 const result={...empty};
 for(const key of Object.keys(values)){
  if(values[key].size===1)result[key]=[...values[key]][0];
  if(values[key].size>1)result.conflict=true;
 }
 return result;
}
module.exports={extractRecordingDeclarations};
