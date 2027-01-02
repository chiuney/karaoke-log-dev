#!/usr/bin/env python3
"""B-17: offline interval/budget arithmetic only, never certifies hardware."""
import argparse
import json
import math

def number(x, nonnegative=False):
    if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) or (nonnegative and x < 0):
        raise ValueError("invalid number")
    return x

def interval(x):
    if not isinstance(x, list) or len(x) != 2:
        raise ValueError("invalid interval")
    a, b = map(number, x)
    if a > b:
        raise ValueError("reversed interval")
    return a, b

def assess(m):
    # All quantities in milliseconds; signed difference = video minus audio.
    result = {"formalMeasurement": False, "avSkewVerified": False, "state": "not_measured"}
    try:
        start, end = interval(m["protectedIntervalMs"])
        if start == end:
            raise ValueError("empty protected interval")
        refs = m["references"]
        if len(refs) < 2:
            raise ValueError("missing reference coverage")
        times, bounds = [], []
        for r in refs:
            times.append(number(r["recordingPositionMs"], True))
            vl, vu = interval(r["videoEventMs"])
            al, au = interval(r["audioEventMs"])
            tl, tu = interval(r["physicalVideoMinusAudioMs"])
            if not min(vl, al) <= times[-1] <= max(vu, au):
                raise ValueError("reference position inconsistent")
            bounds.append([vl-au-tu, vu-al-tl])
        if start < 0 or times != sorted(set(times)) or times[0] > start or times[-1] < end:
            raise ValueError("missing reference coverage")
        result["observedReferenceSkewIntervalsMs"] = bounds
        result["referenceOnlyUpperMs"] = max(abs(v) for pair in bounds for v in pair)
        # Finite reference samples alone cannot bound unobserved excursions.
        excursion = m.get("independentlyBoundedExcursionMs")
        if excursion is None:
            result["reason"] = "UNBOUNDED_BETWEEN_REFERENCE_EVENTS"
            return result
        excursion = number(excursion, True)
        av = result["referenceOnlyUpperMs"] + excursion
        # The existing B-16 adapter applies the same upper bound twice.
        terms = [number(m[k], True) for k in ("vocalClockBracketMs", "displayClockBracketMs",
                 "vocalClockMappingMs", "displayClockMappingMs", "vocalEventResolutionMs",
                 "displayEventResolutionMs")]
        other = sum(terms)
        total = other + 2*av
        if not math.isfinite(total):
            raise ValueError("overflow")
        result.update(state="diagnostic_only", conditionalAvUpperMs=av,
                      otherBudgetMs=other, totalConditionalBudgetMs=total,
                      maximumAllowableAvUpperMs=(100-other)/2,
                      arithmeticWithin100ms=total<=100,
                      reason="EXTERNAL_PHYSICAL_EVIDENCE_AND_REVIEW_REQUIRED")
        return result
    except (KeyError, TypeError, ValueError, OverflowError) as e:
        result["reason"] = "INVALID_INCOMPLETE_INPUT"
        result["detail"] = str(e)
        return result

def self_test():
    # Artificial scalar intervals, no recording or device evidence.
    m=dict(protectedIntervalMs=[20, 90], references=[
        dict(recordingPositionMs=10, videoEventMs=[8,12], audioEventMs=[9,10], physicalVideoMinusAudioMs=[-1,1]),
        dict(recordingPositionMs=100, videoEventMs=[98,102], audioEventMs=[99,100], physicalVideoMinusAudioMs=[-1,1])],
        independentlyBoundedExcursionMs=1, vocalClockBracketMs=30, displayClockBracketMs=30,
        vocalClockMappingMs=3, displayClockMappingMs=3, vocalEventResolutionMs=3, displayEventResolutionMs=3)
    cases = [
        ("signed interval", lambda: assess(m)["observedReferenceSkewIntervalsMs"]==[[-3,4],[-3,4]]),
        ("conditional budget", lambda: assess(m)["totalConditionalBudgetMs"]==82),
        ("exact boundary", lambda: assess(dict(m,vocalClockBracketMs=48))["arithmeticWithin100ms"]),
        ("over budget", lambda: not assess(dict(m,vocalClockBracketMs=49))["arithmeticWithin100ms"]),
        ("missing excursion", lambda: assess(dict(m,independentlyBoundedExcursionMs=None))["reason"]=="UNBOUNDED_BETWEEN_REFERENCE_EVENTS"),
        ("uncovered end", lambda: assess(dict(m,protectedIntervalMs=[20,101]))["state"]=="not_measured"),
        ("invalid finite bound", lambda: assess(dict(m,independentlyBoundedExcursionMs=float("nan")))["state"]=="not_measured"),
        ("negative component", lambda: assess(dict(m,vocalClockMappingMs=-1))["state"]=="not_measured"),
        ("never formal", lambda: not assess(m)["formalMeasurement"] and not assess(m)["avSkewVerified"]),
    ]
    for name,test in cases:
        assert test(), name
        print("PASS",name)
    print(f"{len(cases)}/{len(cases)} arithmetic checks; formal measurements 0")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("manifest",nargs="?")
    p.add_argument("--self-test",action="store_true")
    args=p.parse_args()
    if args.self_test:
        self_test()
    elif args.manifest:
        with open(args.manifest,encoding="utf-8") as f:
            result=assess(json.load(f))
        print(json.dumps(result,indent=2,allow_nan=False))
    else:
        p.error("manifest or --self-test required")
