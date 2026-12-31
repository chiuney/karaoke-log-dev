// Frozen synthetic calibration and held-out cases. All titles/IDs are invented.
// Truth defined by case construction, not by either selector's ranking.
const videoId='abcdefghijk',trackName='架空曲A',artistName='架空歌手A';
export const context={videoId,generation:1,duration:200,trackName,artistName};
export const candidate=(id,extra={})=>({id,trackName,artistName,albumName:'架空盤 '+id,duration:200,instrumental:false,hasSyncedLyrics:true,hasPlainLyrics:true,...extra});
const video=(suffix='(Original Version) (Official Audio)',duration='PT3M20S')=>({state:'ok',generation:1,videoId,video:{id:videoId,contentDetails:{duration},status:{privacyStatus:'public',embeddable:true},snippet:{title:artistName+' - '+trackName+' '+suffix,channelId:'fixture-channel',liveBroadcastContent:'none'}}});
const channels=[{channelId:'fixture-channel',artistName,reviewed:true}];
const sample=(id,items,truth,{sufficient=false,response=video(),verifiedChannels=channels,...rest}={})=>({id,items,truth,sufficient,context,response,verifiedChannels,...rest});
export const calibration=[
 sample('B01',[candidate(1)],[1],{sufficient:true}),
 sample('B02',[candidate(1,{artistName:'別歌手'}),candidate(2)],[2],{sufficient:true}),
 sample('B03',[candidate(1,{albumName:'架空 Remix'})],[]),
 sample('B04',[candidate(1,{duration:245})],[]),
 sample('B05',[candidate(1,{albumName:'架空 Live'}),candidate(2,{duration:201})],[2],{sufficient:true}),
 sample('B06',[candidate(1,{trackName:'Kakoukyoku A'})],[1]),
 sample('B07',[candidate(1),candidate(1,{duration:201})],null),
 sample('B08',Array.from({length:20},(_,i)=>candidate(i+1)),[7]),
 sample('B09',[candidate(1)],[1],{response:undefined,verifiedChannels:[]}),
 sample('B10',[candidate(1,{albumName:'同じ架空盤'}),candidate(2,{albumName:'同じ架空盤'})],[2]),
 sample('B11',[candidate(1,{albumName:'架空 Live'}),candidate(2)],[1],{response:video('(Live) (Official Audio)')}),
 sample('B12',[candidate(1,{hasSyncedLyrics:false}),candidate(2,{instrumental:true})],[])
];
// Held-out cases: not used in calibration; execute only after PM approval.
export const heldOut=[
 sample('V01',[candidate(11,{trackName:'ＡＲＣ',artistName:'ＢＡＮＤ'}),candidate(12,{trackName:'ARC',artistName:'different'})],[11],{sufficient:true,context:{...context,trackName:'arc',artistName:'band'},response:{...video(),video:{...video().video,snippet:{...video().video.snippet,title:'band - arc (Original Version) (Official Audio)'}}},verifiedChannels:[{channelId:'fixture-channel',artistName:'band',reviewed:true}]}),
 sample('V02',[candidate(11,{albumName:'架空 Movie Version'}),candidate(12,{duration:201.2})],[12],{sufficient:true}),
 sample('V03',[candidate(11,{trackName:trackName+' (Remix) (Live)'})],[]),
 sample('V04',[candidate(11,{albumName:'架空 Remaster 2019'})],[]),
 sample('V05',[candidate(11,{albumName:'同じ架空盤'}),candidate(12,{albumName:'同じ架空盤'})],[12]),
 sample('V06',[candidate(11),candidate(12,{artistName:'違う歌手'})],[11],{sufficient:true}),
 sample('V07',Array.from({length:20},(_,i)=>candidate(i+1,{duration:200+i/10})),[9]),
 sample('V08',[candidate(11,{hasSyncedLyrics:false})],[]),
 sample('V09',[candidate(11,{trackName:'Kakoukyoku A'})],[11],{reviewedAliases:[{trackName,artistName,aliasTitle:'Kakoukyoku A',reviewed:true,source:'synthetic independent evidence'}]}),
 sample('V10',[candidate(11,{albumName:'架空 Live'}),candidate(12)],[11],{response:video('(Live) (Official Audio)')}),
 sample('V11',[candidate(11),candidate(11,{albumName:'矛盾する架空盤'})],null),
 sample('V12',[candidate(11)],[11],{response:video('(Music Video)'),verifiedChannels:[]})
];
export function score(cases,select){
 let pos=0,retrieved=0,retained=0,auto=0,adjudicatedAuto=0,wrong=0,correct=0,known=0,unknown=0,positiveAuto=0,sufficient=0,sufficientCorrect=0,hold=0,unavailable=0;
 const details=[];
 for(const c of cases){const output=select(c),id=output.selectedId??null;const truth=c.truth;
  if(truth!==null){known++;if(truth.length){pos++;if(c.items.some(m=>truth.includes(m.id)))retrieved++;if(output.candidates.some(m=>truth.includes(m.id)||m.duplicateIds?.some(id=>truth.includes(id))))retained++;if(id!==null&&truth.includes(id))positiveAuto++;}}
  else unknown++;
  if(c.sufficient){sufficient++;if(id!==null&&truth?.includes(id))sufficientCorrect++;}
  if(id!==null){auto++;if(truth!==null){adjudicatedAuto++;if(truth.includes(id))correct++;else wrong++;}}
  else if(output.state==='needs_review'||output.state==='awaiting_metadata')hold++;else unavailable++;
  details.push({case:c.id,state:output.state,id,truth,candidateCount:output.candidates.length});
 }
 return {total:cases.length,known,unknown,positiveCases:pos,retrieved,retained,auto,adjudicatedAuto,correct,wrong,positiveAuto,sufficient,sufficientCorrect,hold,unavailable,details};
}
