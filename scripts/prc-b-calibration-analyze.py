#!/usr/bin/env python3
"""Offline diagnostic extraction, not independent AV calibration or formal scoring."""
import argparse, hashlib, json, math, subprocess
from fractions import Fraction
from pathlib import Path
from array import array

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

def analyze(file, roi, audio_threshold, video_threshold):
    vs,vf,vpts=probe(file,'v:0'); au,af,apts=probe(file,'a:0')
    rate=int(au['sample_rate'])
    # Reject discontinuous audio PTS; do not invent a continuous audio clock.
    if any(abs(b-a-Fraction(int(f['nb_samples']),rate))>Fraction(1,rate) for a,b,f in zip(apts,apts[1:],af)): raise ValueError('AUDIO_PTS_DISCONTINUITY')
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
    return {'schema':'prc-b-recording-diagnostic-v1','recordingSha256':hashlib.file_digest(open(file,'rb'),'sha256').hexdigest(),'videoFrameCount':len(vpts),'audioSampleCount':len(samples),'audioSampleRate':rate,'roi':roi,'audioThreshold':audio_threshold,'videoThreshold':video_threshold,'events':comparisons,'maxVideoBracketSec':max(e['videoOnsetSec'][1]-e['videoOnsetSec'][0] for e in comparisons),'maxAudioBracketSec':max(e['audioOnsetSec'][1]-e['audioOnsetSec'][0] for e in comparisons),'captureIdentityVerified':False,'avSkewVerified':False,'formalMeasurement':False,'note':'Ordinal diagnostic only; verify visible trial marker, event IDs, thresholds and independent AV bounds before any formal use.'}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('file',type=Path);p.add_argument('--roi',nargs=4,type=int,required=True,metavar=('W','H','X','Y'));p.add_argument('--audio-threshold',type=float,required=True);p.add_argument('--video-threshold',type=int,required=True)
    a=p.parse_args()
    if not 0<a.audio_threshold<1 or not 0<a.video_threshold<256 or min(a.roi)<0 or min(a.roi[:2])<1: p.error('invalid threshold or ROI')
    print(json.dumps(analyze(a.file,a.roi,a.audio_threshold,a.video_threshold),indent=2))
