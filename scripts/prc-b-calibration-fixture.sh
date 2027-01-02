#!/usr/bin/env bash
set -euo pipefail
out="${1:-artifacts/prc-b-recording}"
mkdir -p "$out"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ffmpeg -hide_banner -loglevel error -y -f lavfi -i "color=c=black:s=64x64:r=100:d=6,drawbox=x=0:y=0:w=64:h=64:color=white:t=fill:enable='between(t,1.03,1.17)+between(t,2.03,2.17)+between(t,3.03,3.17)+between(t,4.03,4.17)+between(t,5.03,5.17)'" -f lavfi -i "aevalsrc=0.2*sin(2*PI*1000*t)*between(mod(t\,1)\,0\,0.08)*gte(t\,1):s=48000:d=6" -c:v ffv1 -c:a pcm_s16le -shortest -f nut "$out/synthetic.nut"
python3 "$here/prc-b-calibration-analyze.py" "$out/synthetic.nut" --roi 64 64 0 0 --audio-threshold .03 --video-threshold 180 > "$out/recording-diagnostic.json"
python3 - "$out/recording-diagnostic.json" <<'PY'
import json,sys
r=json.load(open(sys.argv[1]))
assert len(r['events'])==5 and r['videoFrameCount']==600 and r['audioSampleCount']==288000
for e in r['events']:
    lo,hi=e['observedVideoMinusAudioSec']
    assert lo<=.030<=hi,(lo,hi)
assert r['maxVideoBracketSec']<=.010000001 and r['maxAudioBracketSec']<=.002000001
assert not r['captureIdentityVerified'] and not r['avSkewVerified'] and not r['formalMeasurement']
print('PASS: 5/5 known +30 ms offsets within observed bounds; no formal credit')
PY
