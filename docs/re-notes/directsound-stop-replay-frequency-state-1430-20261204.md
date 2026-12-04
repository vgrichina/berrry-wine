# DirectSound Stop/replay frequency state — 2026-12-04

Bounded emulator compatibility investigation; production remained read-only.
Run: `20261204-refill-1430-directsound-stop-replay-frequency-state`.

## Coverage and contract

Inspected frequency, frequency-original, play-transitions, completion-cursor,
loop-replay-transition-1346, duplicate-sharing, recording-frequency, and host
cursor coverage before editing. Existing tests separately cover setter state,
live DSP rate changes, Stop/replay, and recording rate boundaries. None inspected
combines a live nondefault SetFrequency with Stop and same-buffer replay using
literal DSP samples and independent public cursor/status checks. The new test
contains one sequence, with no format/rate/backend matrix.

Microsoft's legacy [SetFrequency contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708937(v=vs.85))
sets playback rate without changing PCM format. Its [Stop contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708940(v=vs.85))
specifies that secondary-buffer playback resumes after the last played sample;
[Play](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708933(v=vs.85))
starts at the current position. These were inspected directly; no Wine or native
Windows reference was used.

## Authored case and observed failures

The test uses the normal built module, production x86 factory/COM thunks, real
host imports/router and WineVoiceProcessor. A 94,208-byte existing calculator PE
initializes process state only; no application instructions are executed. No
module/media/source copies were made. Sixteen authored mono16 frames at 8000 Hz
contain exact amplitudes 0, 1/16, …, 15/16. An inert AudioContext adapter supplies
an 8000 Hz output rate; only finite manual DSP quanta advance playback.

Frozen sequence: original-rate output `[0, .0625]` reaches byte 4; live
SetFrequency(16000) emits `[.125, .25]` and reaches byte 12; Stop preserves byte
12 and GetFrequency=16000 with status=0. Replay should emit
`[.375, .5, .625]` and reach byte 24 without a setter or seek.

Two process scopes were run against module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`:

- `focused.log`: test-authoring error at the stopped processor callback. Stop
  correctly retires the node and returns false. The test originally expected a
  persistent processor. This assumption was corrected using the existing node
  lifetime contract; no production defect is claimed from this failure.
- `focused-corrected.log`: public GetCurrentPosition immediately after replay
  returned play/write `[0, 0]`, expected `[12, 12]`. Prior live PCM, frequency,
  stopped cursor and status assertions passed. Replay PCM and later assertions
  were **not reached**. No full test PASS or reproduced frequency-loss claim.

Read-only inspection explains the cursor mismatch: `route` in
`lib/audio-worklet-host.js` seeds a new node's CURSOR=0 while START_BYTE is the
nonzero replay offset; `cursorOf` returns CURSOR without waiting for its first
processor acknowledgement. The public looping cursor reads that value. No
repair was attempted and no production ownership was claimed.

## Stop condition and retained work

An actual `/home` sample fell to **5,998,055,424 bytes**, below the owner's
6,000,000,000-byte floor. Runtime/build work stopped at that prerequisite failure.
Later space recovered to 6,163,415,040 bytes; no additional runtime was started.
The failing test remains **uncommitted shared WIP**; only this note is published.
No locked build, adjacent test run, production fix, browser/device audio,
performance result, Windows conformance result, or full ABI/cleanup PASS is
claimed. Both native supervision receipts report exit 1 and `leaked:false`.
Finally blocks released voices, worklet slots, notification state and guest
allocations without a cleanup assertion masking the recorded primary failures.

The authored test guards complete output regions, descriptor/format inputs,
PCM/perimeters, x86 code and stack, stdcall ESP, nonvolatile registers and borrowed
guest spans. Assertions after the replay cursor failure remain unexecuted.
Evidence retains exact initial HEAD, relevant binary diff, source/module/fixture
hashes, both logs/receipts and an owned new-file patch. Shared provenance is not
atomic. No boxes were created: box ID/state/expiry/create/stop receipt are null.
