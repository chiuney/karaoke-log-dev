import "./analysis-search.js?v=eiyomi1";
import {loadEiyomi} from "./vendor/eiyomi/js/src/eiyomi.js";

// Model assets are served from the same GitHub Pages site. No external API.
self.onmessage=async ({data:labels})=>{
 try{
  const reader=await loadEiyomi();
  self.postMessage([...self.KaraokeAnalysisSearch.buildReadings(labels,reader)]);
 }catch{
  self.postMessage([]);
 }
};
