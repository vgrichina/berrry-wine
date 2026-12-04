# PCM phase and consumed-byte continuity, 2026-12-04

Fixed a reachable fractional-phase accounting defect in the production audio
worklet. This is Windows 98 emulator PCM compatibility work for original game
sound and guest playback progress. Evidence is in
`scratch/runs/20261204-audio-pcm-quantum-continuity/`.

At 16000 Hz into a 48000 Hz context, six output frames advance exactly two
source frames. Previously, a mono8 ring rendered as `[6]` published consumed
bytes **2**, while `[2,3,1]` published **1**. Both published cursor **1** instead
of **2**. The interpolation cursor repeatedly added `1/3`; consumption added
`frames * step` once per quantum. Rounding just below an integer became a real
whole-byte/frame discrepancy when the processor floored its publications.

An ordinary 128-frame quantum reproduces the consumption defect too: after
six quanta, **768** outputs should consume **256** mono8 bytes, but the old
processor published **255**. A single block of 768 published 256. The first
three 128-frame quanta passed; the six-quantum control is retained explicitly.
Stereo16 at 32000/48000 similarly reported **15** consumed bytes instead of
**16** after `[2,3,1]`, with cursor **12** instead of **16**.

`renderVoice` now counts integer output frames within a constant-rate segment
and derives both interpolation phase and cumulative consumption from that
count. It starts another segment when the rate or ring shape changes or the
caller resets state. Play/seek explicitly discards the old phase. Ring wraps
still affect the sample cursor independently of unwrapped consumption. The
existing deferred-wrap cursor convention is preserved: a quantum can publish
the ring length, which host readers reduce modulo the ring size. There is no
epsilon snap, frequency quantization change, or output-policy change.

## Reachability and prior coverage

- `src/09a8-handlers-directx.wat`: `dsbuf_ensure_voice` forwards the buffer's
  PCM rate/channels/bits; Play forwards the entire ring and stored start byte.
  SetCurrentPosition accepts a position inside that ring and replays a live
  buffer from that byte. SetFrequency forwards a supported frequency, with
  zero meaning original. These producers were inspected, never executed.
- `lib/host-audio.js`: `playRing` retains the full looping ring, passes the
  start byte to `route`, and uses `refresh=true` for a worklet ring rewrite.
  Refresh leaves the epoch and fractional phase alone. `getPos` reads the
  published cursor; `notifyProgress` consumes the unwrapped byte report.
- `lib/audio-worklet-host.js`: the actual router writes RATE, CHANNELS, BITS,
  float32 FREQ_RATIO, START_BYTE, and EPOCH. A new Play/seek bumps the epoch;
  refresh and SetFrequency do not. Only looping shared-memory rings route.
- Existing `test-audio-voice-worklet.js` covers PCM decoding, integer quantum
  continuation, half-speed interpolation, rewrites, stereo, one-shot silence,
  epoch seek, and lifecycle progress. Existing ring-boundary coverage tests a
  half-step wrap and descriptor publication interleaving. Neither established
  fractional consumed-byte equivalence across unequal quantum splits.
- `test-audio-promotion-cursor.cjs` covers actual host/router/processor start
  byte meaning and whole-ring promotion. `test-audio-saved-carry.js` concerns
  callback CPU carry preservation and executes compiled WASM; it was read
  only. The ring-boundary test starts a Node worker and was also read only,
  respecting this assignment's execution restrictions.

## Bounded checks

Eleven authored four-frame PCM streams exercise the actual router and
`WineVoiceProcessor` in Node, with SharedArrayBuffer memory and an inert graph
node. The focused regression is appended to maintained
`test/test-audio-voice-worklet.js`; it does not depend on scratch evidence.
Logical amplitudes and integer/rational timelines independently supply sample,
cursor, and consumed-byte expectations. Output samples allow `1e-7` numerical
error; cursor and consumed-byte assertions are exact.

The streams cover mono/stereo unsigned8 and signed little-endian16; fractional
rate/frequency steps 1/3, 1/2, 2/3, 3/4, 3/2, and 7/4; nonzero aligned start
bytes; repeated ring-end interpolation and many wraps; and unequal block
splits. One stream also checks refresh, a frequency change, and epoch seek.
Two one-shot final-sample/silence controls directly clear LOOPING after the
real router publishes a descriptor: these are defensive DSP checks, **not**
reachable worklet routes or claimed production defects.

Validation:

- Baseline DSP from Git `e42fbc17e619c7aac48eee8ded8517ee7e4d3004`, loaded
  by a run-local CommonJS hook against the final maintained test: exit 1,
  **14 failures / 309 new checks**. Existing 30 DSP and 27 lifecycle checks
  pass. No checkout or tracked source rollback was needed.
- Candidate: exit 0, **309/309** new checks plus the same existing suites.
- Routing: **36/36**; promotion/cursor: **8/8**; DirectSound ring-wrap: pass.
- Required `flock /tmp/wine-build.lock bash tools/build.sh`: exit 0.
  This compiles and checks the project; no produced emulator module was run.

The final baseline/candidate JSON and logs are named `baseline-final.json`,
`candidate-final.json`, and `maintained-{baseline,candidate}-final.log`.
Earlier ten-stream and three-quantum observations remain as preliminary
evidence. Source pins, relevant foreign-WIP binary diffs, and the owned change
patch document recovery from Git. The fix and focused test use clean, tracked
DSP/router dependencies and can be published independently of foreign host WIP.

## Limits

No audible sample discontinuity was demonstrated at the chosen tolerance;
the demonstrated failures concern published playback progress. These checks
establish neither real device sound nor original-game execution. PCM outside
8/16-bit mono/stereo, unaligned seeks, concurrent ring rewrites, long-duration
numeric precision, and arbitrary frequency-change schedules are outside this
bounded result. No emulator, WASM execution, browser, game, download, worker,
benchmark, or Boat box was used. No real-time or performance claim is made.
Box ID/state/expiry/create/stop receipt are all null; fixtures have no timers
or asynchronous work remaining after the native Promise settlements and slot
release assertions. Foreign WIP remains untouched.
