#!/usr/bin/env python3
"""Offline diagnostic extraction, not independent AV calibration or formal scoring."""
import argparse, hashlib, json, math, subprocess
from fractions import Fraction
from pathlib import Path
from array import array
import re

def run(*args):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout

def probe(file, selector):
    data=json.loads(run('ffprobe','-v','error','-select_streams',selector,'-show_streams','-show_frames','-show_entries','stream=time_base,sample_rate:frame=pts,nb_samples','-of','json',str(file)))
    if len(data.get('streams',[]))!=1 or not data.get('frames'): raise ValueError('STREAM_OR_FRAMES_MISSING')
    stream=data['streams'][0]; tb=Fraction(stream['time_base'])
    frames=data['frames']
    pts=[Fraction(int(f['pts']))*tb for f in frames]
    if any(b<=a for a,b in zip(pts,pts[1:])): raise ValueError('NON_MONOTONIC_PTS')
    return stream,frames,pts

def intervals(states, bounds):
    # A transition is bracketed between adjacent actual observations.
    events=[]; active=None
    if states[0]: raise ValueError('EVENT_ALREADY_ACTIVE')
    for i in range(1,len(states)):
        if states[i] and not states[i-1]: active={'onsetSec':[float(bounds[i-1][0]),float(bounds[i][1])]}
        if not states[i] and states[i-1]:
            if active is None: raise ValueError('UNPAIRED_EVENT')
            active['offsetSec']=[float(bounds[i-1][0]),float(bounds[i][1])];events.append(active);active=None
    if active is not None: raise ValueError('EVENT_NOT_ENDED')
    return events

def sha256(file):
    with open(file,'rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def bind_trace(*, file, trace_file, review_file, frames, pts, video, audio, samples, rate, audio_origin):
    # A reviewer transcribes exactly what is visible on the selected actual frames.
    # The file hashes bind that annotation to a particular recording/trace.
    # This checks correspondence, not the truth of the human observation or AV skew.
    trace=json.loads(trace_file.read_text()); review=json.loads(review_file.read_text())
    if review.get('schema')!='prc-b-calibration-frame-review-v1' or review.get('recordingSha256')!=sha256(file) or review.get('traceSha256')!=sha256(trace_file):
        raise ValueError('REVIEW_FILE_IDENTITY_MISMATCH')
    tag=trace.get('tag')
    if not isinstance(tag,str) or not re.fullmatch(r'[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}',tag) or review.get('observedTag')!=tag:
        raise ValueError('TRACE_TAG_MISMATCH')
    if trace.get('schema')!='prc-b-calibration-diagnostic-v1' or trace.get('reason')!='completed' or trace.get('stopped') is not True or trace.get('formalMeasurement') is not False or trace.get('avSkewVerified') is not False:
        raise ValueError('TRACE_NOT_COMPLETED_DIAGNOSTIC')
    events=trace.get('events'); observed=review.get('events')
    if not isinstance(events,list) or not isinstance(observed,list) or [e.get('id') for e in events]!=list(range(1,6)) or [e.get('id') for e in observed]!=list(range(1,6)):
        raise ValueError('TRACE_OR_REVIEW_EVENT_IDS')
    def finite(n): return isinstance(n,(int,float)) and not isinstance(n,bool) and math.isfinite(n)
    known_pts={int(f['pts']):p for f,p in zip(frames,pts)}
    previous=-math.inf
    for e,o,v,a in zip(events,observed,video,audio):
        schedule,callback,off=e.get('plannedPerformanceMs'),e.get('visualCallbackMs'),e.get('visualOffCallbackMs')
        if not all(finite(t) for t in [schedule,callback,off,e.get('scheduledAudioSec')]) or not 0<=callback-schedule<=100 or off-callback<150 or schedule<=previous:
            raise ValueError('TRACE_VISUAL_CALLBACK_INVALID')
        previous=schedule
        frame=o.get('framePts')
        if type(frame) is not int or frame not in known_pts or not v['onsetSec'][1]<=float(known_pts[frame])<=v['offsetSec'][0]:
            raise ValueError('REVIEW_FRAME_OUTSIDE_VISIBLE_EVENT')
        # Distinct expected tone, not merely a detected burst or its ordinal.
        lo=max(0,math.ceil((a['onsetSec'][1]-float(audio_origin))*rate))
        hi=min(len(samples),math.floor((a['offsetSec'][0]-float(audio_origin))*rate))
        if hi-lo<rate*.020: raise ValueError('TONE_WINDOW_TOO_SHORT')
        chunk=samples[lo:hi]
        powers=[]
        for hz in range(900,1400,100):
            re_part=sum(value*math.cos(2*math.pi*hz*j/rate) for j,value in enumerate(chunk))
            im_part=sum(value*math.sin(2*math.pi*hz*j/rate) for j,value in enumerate(chunk))
            powers.append(re_part**2+im_part**2)
        expected=e['id']-1
        if powers[expected]<=0 or powers[expected]<4*max(p for i,p in enumerate(powers) if i!=expected):
            raise ValueError('AUDIO_EVENT_FREQUENCY_AMBIGUOUS')
    tag_frame=review.get('tagFramePts')
    if type(tag_frame) is not int or tag_frame not in {e['framePts'] for e in observed}:
        raise ValueError('TAG_FRAME_NOT_BOUND_TO_EVENT')
    return {'state':'correspondence_checked','recordingSha256':sha256(file),'traceSha256':sha256(trace_file),'reviewSha256':sha256(review_file),'tag':tag,'eventCount':5,'audioFrequencyIdsChecked':True,'humanReviewRequired':True,'captureIdentityVerified':False,'avSkewVerified':False,'formalMeasurement':False}

def analyze(file, roi, audio_threshold, video_threshold, trace_file=None, review_file=None):
    vs,vf,vpts=probe(file,'v:0'); au,af,apts=probe(file,'a:0')
    rate=int(au['sample_rate'])
    # Reject discontinuous audio PTS; do not invent a continuous audio clock.
    offset=0
    for f,p in zip(af,apts):
        if abs(p-apts[0]-Fraction(offset,rate))>Fraction(1,rate): raise ValueError('AUDIO_PTS_DISCONTINUITY')
        offset+=int(f['nb_samples'])
    w,h,x,y=roi
    raw=run('ffmpeg','-v','error','-i',str(file),'-map','0:v:0','-vf',f'crop={w}:{h}:{x}:{y},scale=1:1,format=gray','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','gray','-')
    if len(raw)!=len(vpts): raise ValueError('VIDEO_FRAME_COUNT_MISMATCH')
    video=intervals([v>=video_threshold for v in raw],[(p,p) for p in vpts])
    pcm=run('ffmpeg','-v','error','-i',str(file),'-map','0:a:0','-ac','1','-c:a','pcm_s16le','-f','s16le','-')
    samples=array('h');samples.frombytes(pcm)
    if __import__('sys').byteorder!='little': samples.byteswap()
    if len(samples)!=sum(int(f['nb_samples']) for f in af): raise ValueError('AUDIO_SAMPLE_COUNT_MISMATCH')
    window=max(1,rate//1000); states=[]; bounds=[]
    for i in range(0,len(samples)-window+1,window):
        chunk=samples[i:i+window]; rms=math.sqrt(sum(s*s for s in chunk)/window)/32768
        states.append(rms>=audio_threshold);bounds.append((apts[0]+Fraction(i,rate),apts[0]+Fraction(i+window,rate)))
    audio=intervals(states,bounds)
    if len(audio)!=5 or len(video)!=5: raise ValueError(f'EVENT_COUNT audio={len(audio)} video={len(video)}')
    comparisons=[]
    for i,(a,v) in enumerate(zip(audio,video),1):
        al,ah=a['onsetSec']; vl,vh=v['onsetSec']
        comparisons.append({'ordinal':i,'audioOnsetSec':a['onsetSec'],'videoOnsetSec':v['onsetSec'],'observedVideoMinusAudioSec':[vl-ah,vh-al]})
    binding=bind_trace(file=file,trace_file=trace_file,review_file=review_file,frames=vf,pts=vpts,video=video,audio=audio,samples=samples,rate=rate,audio_origin=apts[0]) if trace_file and review_file else None
    return {'schema':'prc-b-recording-diagnostic-v1','recordingSha256':sha256(file),'traceCorrespondence':binding,'videoTimeBase':vs['time_base'],'videoFrameCount':len(vpts),'audioSampleCount':len(samples),'audioSampleRate':rate,'roi':roi,'audioThreshold':audio_threshold,'videoThreshold':video_threshold,'events':comparisons,'maxVideoBracketSec':max(e['videoOnsetSec'][1]-e['videoOnsetSec'][0] for e in comparisons),'maxAudioBracketSec':max(e['audioOnsetSec'][1]-e['audioOnsetSec'][0] for e in comparisons),'captureIdentityVerified':False,'avSkewVerified':False,'formalMeasurement':False,'note':'Ordinal diagnostic only; verify visible trial marker, event IDs, thresholds and independent AV bounds before any formal use.'}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('file',type=Path);p.add_argument('--roi',nargs=4,type=int,required=True,metavar=('W','H','X','Y'));p.add_argument('--audio-threshold',type=float,required=True);p.add_argument('--video-threshold',type=int,required=True)
    p.add_argument('--trace',type=Path);p.add_argument('--review',type=Path)
    a=p.parse_args()
    if bool(a.trace)!=bool(a.review): p.error('--trace and --review are required together')
    if not 0<a.audio_threshold<1 or not 0<a.video_threshold<256 or min(a.roi)<0 or min(a.roi[:2])<1: p.error('invalid threshold or ROI')
    print(json.dumps(analyze(a.file,a.roi,a.audio_threshold,a.video_threshold,a.trace,a.review),indent=2))
