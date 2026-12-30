// The owner trial no longer needs a separate enable button. A stable, matching
// observed media clock is necessary, but is NOT proof that an ad is absent.
// Never initiate a seek/rate/loop without a deliberate practice action.
import {createOwnerTrialPolicy} from "./prc-practice-owner-trial.js";
export function createPracticeControlPolicy({videoId,now=()=>performance.now()}={}){
 const gate=createOwnerTrialPolicy({videoId,now});let previous=null,stableSince=null,advances=0,progressAt=null;
 function clear(){gate.stop();previous=null;stableSince=null;advances=0;progressAt=null;}
 function observe(s){
  const t=now();
  if(!s||s.videoId!==videoId||!Number.isFinite(s.time)||!Number.isFinite(s.duration)||s.duration<=0||s.time<0||s.time>s.duration||!Number.isFinite(t)){clear();return false;}
  if(gate.active()){
   const old=previous;
   if(!gate.observe(s)){clear();return false;}
   if(s.state===1&&old?.state===1){
    if(s.time>old.time)progressAt=t;
    else if(progressAt!==null&&t-progressAt>1500){clear();return false;}
   }else progressAt=t;
   previous=s;return true;
  }
  if(![1,2].includes(s.state)){clear();return false;}
  if(!previous||previous.duration!==s.duration||s.time+0.05<previous.time||t<stableSince){
   previous=s;stableSince=t;advances=0;progressAt=t;return false;
  }
  if(s.state===1&&s.time>previous.time){advances++;progressAt=t;}
  previous=s;
  if(advances>=2&&s.state===1&&t-stableSince>=750&&t-progressAt<=500&&s.time>0){
   gate.activate(s);return gate.active();
  }
  return false;
 }
 return Object.freeze({observe,allows:s=>gate.allows(s),command:(op,value)=>gate.command(op,value),stop:clear,active:gate.active});
}
