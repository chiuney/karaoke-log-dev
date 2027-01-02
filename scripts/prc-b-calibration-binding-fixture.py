#!/usr/bin/env python3
"""Generated, lossless, tagged five-event recording with known offsets."""
import importlib.util, json, subprocess, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('analyze',ROOT/'prc-b-calibration-analyze.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
out=Path(sys.argv[1] if len(sys.argv)>1 else 'artifacts/prc-b-binding');out.mkdir(parents=True,exist_ok=True)
tag='12345678-1234-4123-8123-123456789abc'
recording=out/'tagged.nut';trace_file=out/'trace.json';review_file=out/'review.json'
enable='+'.join(f'between(t,{i}.03,{i}.17)' for i in range(1,6))
filters=f"color=c=black:s=384x96:r=100:d=6,drawbox=x=0:y=0:w=64:h=64:color=white:t=fill:enable='{enable}',drawtext=text='{tag}':fontcolor=white:fontsize=14:x=72:y=8"
for i in range(1,6): filters+=f",drawtext=text='Event {i}':fontcolor=white:fontsize=18:x=72:y=35:enable='between(t,{i}.03,{i}.17)'"
audio=r"aevalsrc=0.2*sin(2*PI*(800+100*floor(t))*t)*between(mod(t\,1)\,0\,0.08)*gte(t\,1):s=48000:d=6"
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','lavfi','-i',filters,'-f','lavfi','-i',audio,'-c:v','ffv1','-c:a','pcm_s16le','-shortest','-f','nut',str(recording)],check=True)
trace={'schema':'prc-b-calibration-diagnostic-v1','tag':tag,'reason':'completed','stopped':True,'formalMeasurement':False,'avSkewVerified':False,'events':[{'id':i,'plannedPerformanceMs':i*1000,'scheduledAudioSec':i,'visualCallbackMs':i*1000+30,'visualOffCallbackMs':i*1000+180} for i in range(1,6)]}
trace_file.write_text(json.dumps(trace))
_,frames,pts=m.probe(recording,'v:0')
# Fixture-defined labels are known by construction, not OCR or a human review of real data.
review={'schema':'prc-b-calibration-frame-review-v1','recordingSha256':m.sha256(recording),'traceSha256':m.sha256(trace_file),'observedTag':tag,'tagFramePts':int(frames[105]['pts']),'events':[{'id':i,'framePts':int(frames[i*100+5]['pts'])} for i in range(1,6)]}
def analyze():
    review_file.write_text(json.dumps(review))
    return m.analyze(recording,[64,64,0,0],.03,180,trace_file,review_file)
r=analyze();assert r['traceCorrespondence']['state']=='correspondence_checked'
assert all(e['observedVideoMinusAudioSec'][0]<=.03<=e['observedVideoMinusAudioSec'][1] for e in r['events'])
assert not r['formalMeasurement'] and not r['traceCorrespondence']['captureIdentityVerified']
(out/'binding-result.json').write_text(json.dumps(r,indent=2))
print('PASS valid tagged recording and exact five audio frequency IDs, PTS and hashes; no formal credit')
from copy import deepcopy
for name,change,expected in [
    ('wrong recording hash',lambda d:d.update(recordingSha256='0'*64),'REVIEW_FILE_IDENTITY_MISMATCH'),
    ('wrong full tag',lambda d:d.update(observedTag='00000000-0000-4000-8000-000000000000'),'TRACE_TAG_MISMATCH'),
    ('duplicated event ID',lambda d:d['events'][1].update(id=1),'TRACE_OR_REVIEW_EVENT_IDS'),
    ('real frame outside event',lambda d:d['events'][0].update(framePts=int(frames[20]['pts'])),'REVIEW_FRAME_OUTSIDE_VISIBLE_EVENT'),
    ('wrong tag frame',lambda d:d.update(tagFramePts=int(frames[20]['pts'])),'TAG_FRAME_NOT_BOUND_TO_EVENT'),
]:
    original=deepcopy(review);change(review)
    try: analyze()
    except ValueError as e: assert str(e)==expected,(name,str(e));print('PASS reject '+name)
    else: raise AssertionError('accepted '+name)
    review=original
review_file.write_text(json.dumps(review))
# Same tagged picture and event count, but all five audio bursts have the same
# frequency. The ordinal-only diagnostic must not be accepted as a bound trace.
wrong=out/'duplicate-tone.nut'
wrong_audio=r"aevalsrc=0.2*sin(2*PI*1000*t)*between(mod(t\,1)\,0\,0.08)*gte(t\,1):s=48000:d=6"
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(recording),'-f','lavfi','-i',wrong_audio,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','pcm_s16le','-shortest','-f','nut',str(wrong)],check=True)
bad_review=deepcopy(review);bad_review['recordingSha256']=m.sha256(wrong)
wrong_review=out/'duplicate-tone-review.json';wrong_review.write_text(json.dumps(bad_review))
try: m.analyze(wrong,[64,64,0,0],.03,180,trace_file,wrong_review)
except ValueError as e: assert str(e)=='AUDIO_EVENT_FREQUENCY_AMBIGUOUS',str(e);print('PASS reject repeated tone with correct event count and visual tags')
else: raise AssertionError('accepted repeated tone')
