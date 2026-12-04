# Rejected live DirectSound frequency — 2026-12-04

Status: existing fixture adopted unchanged and freshly validated at 17:30 UTC.
Canonical and compatibility focused runs, adjacent tests and the mandatory
locked build passed. This worker kept production read-only; no defect in
rejected-frequency playback was reproduced. The earlier disk stop below is
historical, not validation.

This is Windows 98 emulator guest API compatibility engineering. The authored
x86 caller invokes public COM vtable entries; calc.exe only initializes the
process and is never executed as an application. No Windows or Wine reference
run was made.

Inspected `test/test-directsound-frequency.js` first: it already rejects
1, 99, 100001 and unsigned negative values after Play, retaining GetFrequency
and emitting no mocked host setter. It does not consume PCM or measure cursor
progress through rejection. The frequency-original, Stop/replay, live combined
pan/frequency, recording-frequency, rate-clock and recording-rate coverage was
also inspected. No equivalent public rejected-rate production-worklet sequence
was found; the new test avoids repeating their valid-transition scenarios.

The legacy [SetFrequency contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708937(v=vs.85))
defines 100..100000 Hz and lists DSERR_INVALIDPARAM. The existing handler in
`src/09a8-handlers-directx.wat` validates the range before changing buffer state
or calling the host. Preservation is the regression invariant under test,
not an invented Windows capture or an error-precedence claim.

The test uses one looping mono16 buffer, sixteen authored samples
0, 2048, …, 30720, and a frozen 8000 Hz inert AudioContext adapter. Public
SetFrequency selects 16000, rejects 99, then accepts explicit 8000. Only three
manual two-frame production worklet quanta advance playback:

| Stage | Expected complete left and right PCM | Expected byte cursor |
|---|---|---|
| 16000 Hz before rejection | `[0, .125]` | 8 |
| 99 Hz rejected, retaining 16000 | `[.25, .375]` | 16 |
| Later valid 8000 Hz | `[.5, .5625]` | 20 |

The test asserts HRESULT, frequency, both cursor DWORDs, status, unchanged full
PCM/format/input bytes and guards, unchanged worklet descriptor on rejection,
processor identity, output perimeters, stdcall ESP, nonvolatile registers,
stack/code guards, guest-span retirement, Stop silence and object/voice/slot/
notification/disconnection cleanup. These assertions passed in the fresh runs.
It checks pre-gain worklet samples, not hardware-mixed or audible browser output.

Historical 15:00 attempt: `node --check` only. Runtime, focused existing tests and
`flock /tmp/wine-build.lock bash tools/build.sh` were not started. Free disk was
6110756864 bytes before editing and 5853487104 afterward; the required floor
was not maintained by the shared host. No retry, commit, pull or push occurred.

Evidence: `scratch/runs/20261204-refill-1500-directsound-invalid-frequency-preserves-playback/`.
The exact Git identity, relevant foreign diffs, new-file patches, syntax check
and resource limits are recorded there, with `result.json` published last.
No emulator slot, browser, worker or Boat box was created.

## Fresh completion — 17:30 UTC

No equivalent published successor was found in the board or path history.
The released test and its independent literal oracle are byte-identical to
the adopted fixture; no matrix expansion or duplicate test was added.

`flock /tmp/wine-build.lock bash tools/build.sh` passed. The focused test
passed on both `build/wine-assembly.wasm` and
`build/wine-assembly.compat.wasm`: 34 public x86 calls each, all three literal
PCM pairs and byte cursors, rejection HRESULT and descriptor preservation,
frequency/status, guards, ABI, span retirement and cleanup.

Fresh adjacent tests passed: `test-directsound-frequency.js`,
`test-directsound-frequency-original.js` (20 calls),
`test-directsound-recording-frequency.js`, `test-audio-voice-worklet.js`, and
`test-directsound-stop-replay-frequency-state-1430.js` (37 calls).
All eight supervised scopes, including build, exited zero with `leaked:false`.
Emulator scopes used one global slot each, sequentially; no emulator lock was
held during build. Disk sampling used a 6,000,000,000-byte stop threshold;
samples do not prove the free space between samples.

These are shared working-tree results, not clean-HEAD isolation. In particular,
the stop/replay owner concurrently repaired the initial worklet cursor in
`lib/audio-worklet-host.js`; that edit preceded these focused runs and is
recorded separately in the evidence. This worker did not edit or commit it.
All 152 compiler input hashes matched the build facts at validation start.
Relevant foreign diffs, source/module hashes and unchanged module checks are
retained for recovery without source, module or media copies.

Evidence: `scratch/runs/20261204-refill-1730-directsound-invalid-frequency/`.
The run records publication and closure, with `result.json` written last.
No hardware-mixed/audible, performance or Windows-reference claim is made.
No browser, worker or Boat box was created; box ID/state/expiry/stop receipt
are all null.
