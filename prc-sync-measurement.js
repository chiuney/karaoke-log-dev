// Formal score calculation from independently supplied observations only.
// No audio, lyrics, network, UI, or persistent storage.
const MAX_OBSERVATION_UNCERTAINTY_SEC=0.1;
// Roundoff only, not a measurement tolerance. With trace media clocks <=3600 s
// and elapsed clocks <=900000 ms, two full-interval differences and the
// bounded sum can overshoot the exact 100 ms boundary by <1e-12 s.
const UNCERTAINTY_ROUNDOFF_SEC=1e-12;
export function assessSyncMeasurement({rows=[],observationUncertaintySec,independentVocalObservation=false,displayObservation=false,measurementMethodVerified=false,manualCorrectionUsed,perSongPreparationUsed}={}){
 const insufficient=reason=>({state:'not_measured',reason,rows:[],meanAbsoluteError:null,maxAbsoluteError:null,lineMismatchCount:null});
 if(!independentVocalObservation||!displayObservation||!measurementMethodVerified||
    !Number.isFinite(observationUncertaintySec)||observationUncertaintySec<0||observationUncertaintySec-MAX_OBSERVATION_UNCERTAINTY_SEC>UNCERTAINTY_ROUNDOFF_SEC||
    typeof manualCorrectionUsed!=='boolean'||typeof perSongPreparationUsed!=='boolean')return insufficient('METHOD_UNVERIFIED');
 // Normalize an accepted roundoff-only overshoot before scoring or reporting.
 observationUncertaintySec=Math.min(observationUncertaintySec,MAX_OBSERVATION_UNCERTAINTY_SEC);
 const groups=['early','middle','late'];
 if(!Array.isArray(rows)||rows.length<15||rows.some(r=>!groups.includes(r?.section))||groups.some(section=>rows.filter(r=>r?.section===section).length<5))return insufficient('INVALID_SAMPLE');
 const seen=new Set();
 for(const row of rows){
  if(typeof row?.lineId!=='string'||!row.lineId.trim()||seen.has(row.lineId)||
   !Number.isFinite(row.vocalStartSec)||row.vocalStartSec<0||
   !Number.isFinite(row.displayStartSec)||row.displayStartSec<0||typeof row.lineMatched!=='boolean')return insufficient('INVALID_OBSERVATION');
  seen.add(row.lineId);
 }
 const measured=rows.map(({lineId,section,vocalStartSec,displayStartSec,lineMatched})=>{
  const signedErrorSec=displayStartSec-vocalStartSec;
  return {lineId,section,vocalStartSec,displayStartSec,lineMatched,signedErrorSec,absoluteErrorSec:Math.abs(signedErrorSec)};
 });
 const meanAbsoluteError=measured.reduce((n,r)=>n+r.absoluteErrorSec,0)/measured.length;
 const maxAbsoluteError=Math.max(...measured.map(r=>r.absoluteErrorSec));
 const maxDisplayLead=Math.max(0,...measured.map(r=>-r.signedErrorSec));
 const maxDisplayLag=Math.max(0,...measured.map(r=>r.signedErrorSec));
 const lineMismatchCount=measured.filter(r=>!r.lineMatched).length;
 // Conservative bound on timing-observation error; an ambiguous boundary is not a pass.
 const upperMean=meanAbsoluteError+observationUncertaintySec,upperMax=maxAbsoluteError+observationUncertaintySec;
 const lowerMean=Math.max(0,meanAbsoluteError-observationUncertaintySec),lowerMax=Math.max(0,maxAbsoluteError-observationUncertaintySec);
 const tolerance=1e-9;
 const fail=manualCorrectionUsed||perSongPreparationUsed||lineMismatchCount>0||lowerMean>0.3+tolerance||lowerMax>0.7+tolerance||maxDisplayLead-observationUncertaintySec>0.7+tolerance||maxDisplayLag-observationUncertaintySec>0.5+tolerance;
 const pass=!fail&&upperMean<=0.3+tolerance&&upperMax<=0.7+tolerance&&maxDisplayLead+observationUncertaintySec<=0.7+tolerance&&maxDisplayLag+observationUncertaintySec<=0.5+tolerance;
 return {state:fail?'fail':pass?'pass':'inconclusive',rows:measured,meanAbsoluteError,maxAbsoluteError,maxDisplayLead,maxDisplayLag,lineMismatchCount,observationUncertaintySec,manualCorrectionUsed,perSongPreparationUsed};
}
