// B-19: diagnostic-only same-recording relative interval arithmetic.
export function compare(m) {
 const base={formalMeasurement:false,avSkewVerified:false,state:"not_measured"};
 const valid=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
 const interval=x=>Array.isArray(x)&&x.length===2&&x.every(valid)&&x[0]<=x[1];
 if(!m||!interval(m.audio)||!interval(m.display)||!valid(m.avUpper)||!valid(m.residual)||!Array.isArray(m.legacyTerms)||m.legacyTerms.length!==6||!m.legacyTerms.every(valid))return {...base,reason:"INVALID_OR_MISSING_BOUND"};
 const w=x=>x[1]-x[0], pad=m.avUpper+m.residual;
 const lo=m.display[0]-m.audio[1]-pad,hi=m.display[1]-m.audio[0]+pad;
 const relativeBudget=w(m.audio)+w(m.display)+pad;
 const conservativeWidth=w(m.audio)+w(m.display)+2*pad;
 const legacyBudget=m.legacyTerms.reduce((a,b)=>a+b,0)+2*m.avUpper;
 if(![lo,hi,relativeBudget,conservativeWidth,legacyBudget].every(Number.isFinite))return {...base,reason:"OVERFLOW"};
 return {...base,state:"diagnostic_only",relativeBudget,legacyBudget,conservativeWidth,relativeWithin100:conservativeWidth<=100,comparisonWithin100:relativeBudget<=100,legacyWithin100:legacyBudget<=100,signedBounds:[lo,hi],absoluteUpper:Math.max(Math.abs(lo),Math.abs(hi)),reason:"INDEPENDENT_AV_AND_ROW_IDENTITY_REVIEW_REQUIRED"};
}
