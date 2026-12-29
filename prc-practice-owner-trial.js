// Explicit owner trial, not an advertisement detector. No private player API.
// A fresh matching content observation and user's confirmation are required.
// Any unexpected buffering, identity/duration change or stale clock disarms.
export function createOwnerTrialPolicy({videoId,now=()=>performance.now()}={}){
 let duration=null,recovery=null;
 const valid=s=>s&&s.videoId===videoId&&Number.isFinite(s.duration)&&s.duration>0&&Number.isFinite(s.time)&&s.time>=0&&s.time<=s.duration;
 const content=s=>valid(s)&&[1,2].includes(s.state);
 function stop(){duration=null;recovery=null;}
 function activate(s){if(!content(s))return false;duration=s.duration;recovery=null;return true;}
 const active=()=>duration!==null;
 const canRecover=()=>recovery!==null&&now()>=recovery.at&&now()-recovery.at<=2000;
 function allows(s){return active()&&valid(s)&&s.duration===duration&&(content(s)||s.state===3&&canRecover());}
 function observe(s){
  if(!active())return false;
  if(!allows(s)){stop();return false;}
  if(recovery&&content(s)&&s.time>=recovery.target&&s.time<=Math.min(recovery.target+.35,s.duration))recovery=null;
  return true;
 }
 function command(op,value){if(active()&&op==="seek")recovery={at:now(),target:value};}
 return Object.freeze({canActivate:content,activate,active,allows,observe,command,stop});
}
