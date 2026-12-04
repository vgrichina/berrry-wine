# Live PCM frequency transitions, 2026-12-04

Found and fixed a reachable consumed-byte/cursor defect following phase fix
`7110f64dc`. This is emulated DirectSound compatibility work for original game
audio. Evidence: `scratch/runs/20261204-pcm-live-frequency-transition/`.

A looping mono8 voice at 16000 Hz in a 48000 Hz context renders one output,
then changes to 8000 Hz and renders ten outputs. Its source advance is exactly
`1/3 + 10/6 = 2` frames/bytes. The predecessor starts the changed-rate segment
from an already divided carry and computes `1.9999999999999998`; its public
cursor and consumed bytes are both **1**, expected **2**. The actual router
and processor reproduce this with both `[1] -> [10]` and
`[1] -> [2,3,5]`. Stereo16 also loses one consumed byte; a stereo8 change near
wrap can publish the preceding frame's aligned cursor.

The fix keeps segment origins, advance and consumed carry in context-rate
units, dividing when deriving sample coordinates or returning frame progress.
A step change reuses those units rather than multiplying a divided carry back
up. Play/seek resets still invalidate phase; ring wrapping still leaves the
last advance deferred until the next sample. No epsilon snapping or descriptor
format change is involved. Production arithmetic remains ordinary Numbers;
BigInt is used only in the test oracle.

## Actual producer and prior coverage

- The requested `lib/audio-router.js` does not exist. The production router is
  `lib/audio-worklet-host.js`, used by `lib/host-audio.js`.
- `src/09a8-handlers-directx.wat` accepts SetFrequency 100..100000 Hz or zero
  (original rate), with the frequency-control capability on a secondary
  DirectSound buffer. The buffer retains its immutable PCM format and forwards
  the override to its existing host voice, or applies it on lazy creation.
- Host `setFreq` resolves zero to the original rate and publishes through
  router `setFrequency`. The router writes a **float32** Hz/nominal-rate ratio
  under its descriptor seqlock. It preserves node, epoch and start byte.
  The processor sees a stable descriptor before each quantum. There is no
  timestamp, sample offset, or guarantee that intermediate rapid publications
  are observed. Tests place publications between process calls and make no
  stronger timing assertion.
- Only looping, shared-memory rings qualify for this worklet. No one-shot
  route or unsupported PCM format is used in the new cases.
- The predecessor's maintained transition case changes frequency after twelve
  outputs at 1/3 step: a whole-frame carry. It covers refresh and seek too, but
  does not establish changed-rate partial-frame carry. Existing
  `test-directsound-frequency.js` covers validation, retained frequency,
  original restore, live host forwarding and ABI through WASM. The ring-wrap
  and ring-refresh-seam tests cover whole-ring offsets/fallback scheduling;
  the worklet ring-boundary test covers seqlock publication and fixed half-step
  wrap. These were inspected, not rerun.

## Focused validation

`node test/test-audio-voice-worklet.js --live-frequency-only` executes only the
new transition suite. The normal entry point also includes it. Five tiny PCM
sequences use the real router and WineVoiceProcessor with SharedArrayBuffer
memory and an inert graph node; each runs with whole and split intervals:

| Sequence | Rates (Hz) | Purpose |
|---|---|---|
| mono8 | 16000 -> 8000 -> original | exact two-byte boundary after fractional carry |
| stereo16, start frame 3 | 16000 -> 8000 -> original | partial carry across wrap, independent channels |
| mono16, start frame 1 | 16000 -> 32000 -> original | faster segment and fractional continuation |
| stereo8 | 16000 -> 24000 -> original | change immediately before wrap |
| stereo16, nominal 48000 | 48000 -> 16000 -> 24000 | actual float32 publication rather than ideal Hz |

An independent piecewise integer-rational timeline locates every sample and
ring lap. Left/right logical amplitudes supply interpolation expectations.
The first four sequences use denominator 6; the last uses denominator
33554432, with the published 16000/48000 ratio exactly
11184811/33554432. It deliberately does not demand ideal 1/3 semantics from
that rounded descriptor.

Fractional consumption is retained internally in source frames (multiplied
by frame bytes for the oracle). Public progress floors **bytes**, which can
fall inside a stereo frame. Public cursor floors **frames**, then multiplies
by frame bytes, so it remains channel aligned. Tests assert both separately;
cursor and unwrapped consumption are not interchangeable. The deferred-wrap
cursor convention can expose the ring length; host consumers reduce modulo
the whole ring. Sample/internal fractional comparisons allow 1e-7 error;
public cursor/progress comparisons are exact. Partition comparisons preserve
the same frequency publication boundaries.

Baseline DSP loaded directly from Git `7110f64dc` by a run-local CommonJS hook:
**10 failures / 542 checks**, exit 1. Candidate: **542/542**, exit 0. Baseline
and candidate logs are retained, including all rational prefix observations.
Required `flock /tmp/wine-build.lock bash tools/build.sh`: **exit 0**. No broad
constant-rate, lifecycle, save/release, MIDI or EOT suite was rerun.

## Limits and preservation

This establishes production Node DSP/publication behavior, not device sound,
audibility, original-game execution or performance. Guest producers were read
only; no guest WASM, emulator, browser, game, capture, download, worker,
benchmark or Boat was run. Long-duration Number precision, concurrent ring
rewrites, unaligned seeks and arbitrary publication schedules remain outside
this bounded result. Fractional rounded descriptor rates remain rounded.

Only the DSP, focused test and this note are owned tracked changes. Foreign
host-audio/MIDI WIP is preserved, with relevant binary diffs and source pins
in the run. Recovery uses the exact owned commit and `own-recovery.patch`;
no source snapshot or media copy is retained. Router slots are released in
finally blocks, the global Node fixture is restored, and no fixture timers or
child processes are created. The board watcher is absent at closure. Disk
remained above 6 GB. Box ID/state/expiry/create/stop receipt are all null.
