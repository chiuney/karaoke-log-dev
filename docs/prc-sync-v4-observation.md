# SYNC-N15–N18 v4.0 — isolated observation and comparison protocol

Status: observation preparation only. No actual-song precision result; no production selection or deployment.

## Reuse and boundary

Reuse PR #75's existing candidate metadata, parser (`parseSyncedLyrics`), metadata selector, and independent-display score calculator (`assessSyncMeasurement`). The existing real-access page is metadata-only: it has no player and cannot establish vocal timing. Do not repeat the candidate search to obtain timing evidence. Candidate bodies and a reference observation are not in the v3 evidence.

Use only supplied/authorized local observation and candidate materials. The comparison module has no external requests or player, and no rights/authorization bypass. Do not commit actual audio, recordings, lyric body, raw input files, tokens, or record IDs. No production behavior changes.

## One shared observation

Obtain one continuous authorized recording or local audio/video of the exact target recording, with a verifiable mapping to the player's media timeline. Keep the original intact. Record source/version identity, actual player duration, playback speed, playback interruptions, media-time origin, capture timebase, and audio/visual skew where discernible. If using a screen recording, start before playback, include the playback clock, use 1x and do not seek; do not assume a whole-second UI clock, capture frame rate, or audio/video sync is sufficiently accurate. Ads/buffering/seeks must be separately identified; unresolved mapping or uncertainty means inconclusive. A recording of a different version is not a substitute.

Independently annotate the chronological sung-line sequence (including repeated occurrences) from this material without looking at candidate timestamps. Mark each observed line with an opaque unique lineId, the independently observed line text, and vocalStartSec on the media timeline. Do not infer missing vocals from candidate lyrics. The locally supplied reference text is only used for comparison, not exported in results.

Before opening candidate timing files, call `planIndependentSample({reference,duration})` and retain the resulting ordered IDs and time thirds as the immutable sampling record. Select the first five sung-line starts in each actual media-time third (early/middle/late), not the first five most favorable errors. Fewer than five observable lines in a third blocks this protocol and requires PM review before opening/tuning against candidate timings. If a sample cannot be identified, preserve the blocker, not a revised favorable sample.

## Compare supplied candidate records once

Input to `compareIndependentCandidates`:
- duration: verified real player duration in seconds;
- trackName, artistName: expected identity;
- reference: full chronological independently observed lines: `{lineId,text,vocalStartSec}`;
- sampleIds: the 15 precommitted IDs in their order;
- candidates: local, authorized record objects `{id,trackName,artistName,albumName,duration,instrumental,syncedLyrics,plainLyrics}` (LRCLIB-shaped; plainLyrics may be null). Preserve supplied LRC text, timestamps and metadata; do not insert missing lyrics or adjust timestamps.

The module checks the existing metadata rules, parses the supplied LRC, reports all candidate states, counts matched/missing/extra/ambiguous line occurrences, groups only records whose parsed row text/order and millisecond timing including empty boundaries are equal (NFC/trim normalization), and compares groups against the same independent reference. Exact-text monotone alignment conservatively flags repeated/ambiguous matches; it does not guess by closeness of times. Candidate-to-candidate timing differences are derived for independently aligned rows only. Results contain identifiers, timestamps, counts and aggregates, not lyric text. A partial MAE is descriptive only; no missing/ambiguous line is counted as zero. A malformed or unsupported-offset candidate is unusable, not silently corrected. This code does not establish provider trust, recording identity, search completeness, exact match success or formal alignment.

## Actual display timing is separate

After the comparison and an independently justified product candidate, test the actual mounted product rendering on the target device. Retain the same sample IDs; measure displayed line transitions on media time, rather than using LRC times as the actual display results. Use `assessSyncMeasurement` only with independent vocal/display observations, verified method, quantified conservative uncertainty, a complete 15-row sample and explicit adjustment flags. Include data versus actual-display errors separately. Do not treat the candidate comparison's data MAE as product precision.

The existing calculator has MAE <= 0.5 s, maximum <= 1.0 s and zero mismatches, no manual correction/preparation; uncertainty bounds are conservative. Approval evidence for these thresholds must be established before formal adjudication. Missing/ambiguous observations or incomplete mapping cannot be declared pass. No threshold change after seeing results.

## Handoff

One shared observation for all candidate records is preferred. If observation or candidate evidence is unavailable, leave N15–N18 incomplete. The revised device workflow below reduces user operations; no prior source files are assumed. Confirm the threshold before scoring. No music, lyric substance, source-specific IDs or per-song settings in the comparison implementation or synthetic tests.

## Revised device workflow — no source files required in advance

The user does not possess candidate LRC or audio source files. Do not ask the user to obtain them individually. In an authorized isolated browser session, the user explicitly starts a one-time inspection of at most eight already identified candidate IDs, using the existing text-only lyrics client with its access gate intact. Failed/denied/rate-limited requests stop the sequence, never retry or search for substitutes. parsed row text stays in memory only; export SHA-256 of NFC/trim-normalized lines, millisecond timings, empty boundaries and metadata/group IDs, no lyric body. `compareOpaqueCandidateGroups` reuses the independent alignment with identically hashed reference text; an incomplete inspection cannot prove all candidates were evaluated.

An isolated view reuses the existing separate-origin player bridge for a user-initiated native playback. It records received media-clock snapshots (state, rate, discontinuities, elapsed time) and displays the clock, never downloads or records audio, never sends playback/seek/rate commands or registers videos. The test fixture is isolated from product selection. The participant may provide one screen recording of their authorized playback (with audible audio and displayed clock) and the resulting small JSON trace/opaque candidate export; no candidate-specific listening or manual line timestamps. Screen recording audio availability, audiovisual clock mapping, actual player duration, capture timebase and uncertainty must be confirmed from that supplied evidence. Missing or unusable audio, hidden/buffered/discontinuous media, or inability to verify timing is inconclusive. The clock trace by itself cannot establish a sung-line start. No formal pass until the frozen independent vocal observation and separately observed product display are compared.

## Ad / temporarily unverified clock handling (2027-01-01)

An isolated participant reported observation stopping when advertising appeared. The previous view stopped immediately on duration mismatch, accepted any ENDED following PLAYING, and inherited the production bridge's short clock timeouts. The isolated observation view now excludes unverified-duration/identity or premature end samples, labels gaps and waits for a corroborating target clock. It marks even small backwards clock steps and explicit interruption boundaries. Only the isolated bridge copy extends initial/stale observation waiting to 180 s; production bridge, origin/session/message validation and playback restrictions remain unchanged. Total observation is capped at 15 minutes, no re-search/retry or ad suppression. A participant with previously saved candidate evidence can choose clock-only, avoiding all provider reads. The presence of an ad is not guaranteed to be machine-identifiable, and a trace with uncertain audiovisual mapping remains inconclusive.

Participant's subsequently supplied JSON indicates a complete candidate inspection (8/8, 2 exact duplicate/timing groups) and one clock trace from target start to near 323 s, all 1x, 3528 snapshots. No raw lyrics, input files, or trace are committed. This is clock evidence only, not proof of actual song audibility or synchronization. Reuse the supplied data without repeat queries or full replays solely to validate this isolated UI fix. Formal vocal/display observations remain missing.
