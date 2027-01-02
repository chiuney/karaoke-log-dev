// UNI-37: local, memory-only material import. No network or persistence.
// Review authorization is supplied by the isolated operator, not inferred from JSON.
import {parseSyncedLyrics} from './prc-practice-core.js';
import {VIDEO_ID,CANDIDATE_IDS} from './prc-uni35-comparison-trial.js';
export function importReviewedMaterial(raw,{reuseAuthorized=false,sourceVerified=false}={}){
 if(!reuseAuthorized||!sourceVerified||typeof raw!=='string'||raw.length>500000)throw Error('MATERIAL_NOT_AUTHORIZED');
 const x=JSON.parse(raw);
 if(!x||!CANDIDATE_IDS.includes(x.id)||x.trackName!=='ミュージック'||x.artistName!=='サカナクション'||x.instrumental!==false||
 !Number.isFinite(x.duration)||x.duration<=0||typeof x.syncedLyrics!=='string')throw Error('INVALID_MATERIAL');
 const rows=parseSyncedLyrics(x.syncedLyrics);
 if(rows.some(r=>r.timeMs>=x.duration*1000))throw Error('INVALID_MATERIAL_TIMING');
 return Object.freeze({id:x.id,videoId:VIDEO_ID,mode:'comparison_only',canMeasure:false,selectedId:null,productSelectionAllowed:false,sourceVerified:true,rowsVerified:true,reuseAuthorized:true,lrc:x.syncedLyrics,rowCount:rows.length,sourceDuration:x.duration});
}
