import {importReviewedMaterial} from './prc-uni35-local-material.js';
import {CANDIDATE_IDS} from './prc-uni35-comparison-trial.js';
// UNI-40: direct browser acquisition only after explicit private-use consent.
export function createLimitedMaterialLoader({fetcher,authorized=()=>false}={}){
 const attempted=new Set();let busy=false,halted=false,complete=false;
 return Object.freeze({async get(id){
  if(!authorized()||halted||complete||busy||!CANDIDATE_IDS.includes(id)||attempted.has(id))throw Error('ACQUISITION_BLOCKED');
  attempted.add(id);busy=true;
  try{
   const response=await fetcher('https://lrclib.net/api/get/'+id,{method:'GET',headers:{'Lrclib-Client':'KaraokeLog UNI-39 (https://github.com/chiuney/karaoke-log-dev)'},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
   if(response.status===404)throw Error('NOT_FOUND');
   if(!response.ok){halted=true;throw Error(response.status===429?'RATE_LIMIT_STOP':'HTTP_STOP');}
   if(!response.headers.get('content-type')?.includes('application/json'))throw Error('INVALID_RESPONSE');
   const raw=await response.text();
   if(!authorized())throw Error('ACQUISITION_BLOCKED');
   const m=importReviewedMaterial(raw,{reuseAuthorized:true,sourceVerified:true});
   if(m.id!==id)throw Error('RESPONSE_ID_MISMATCH');
   if(Math.abs(m.sourceDuration-323)>2)throw Error('DURATION_MISMATCH');
   complete=true;return m;
  }catch(e){if(e.message!=='NOT_FOUND')halted=true;throw e;}finally{busy=false;}
 }});
}
