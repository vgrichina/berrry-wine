# waveOutGetID bounded prerequisite review — 2026-12-04

Stopped: the existing lifecycle does not supply an unopened public HWAVEOUT
for the requested actual HEAP_SHARED versus linear DWORD comparison. No test
fixture was authored, no production file was edited, and no defect was reproduced.

The public [waveOutGetID contract](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutgetid)
requires a device handle and a UINT output pointer. The repository API table
registers two stdcall arguments (output labelled LPDWORD, also four bytes).
The handler checks NULL output first (11), then NULL/stale handle (5), and on
success writes device ID zero with `gs32`; all exits advance ESP by 12.
This describes inspected code, not a fresh runtime pass or a Windows 98 oracle.

Existing tests inspected first:

- `test/test-wave-out-get-id.js` seeds WAVE_OUT_SHARED directly, tests linear
  output zero, stale handle with unchanged output, and NULL output. It does not
  establish a public device lifecycle or actual allocated HEAP_SHARED output.
- `test/test-waveout-format-input-mapping.cjs` resolves WinMM thunks, checks
  stdcall/frame/register behavior, and covers GetID with a distinct worker-local
  handle, invalid/NULL handles, NULL output, and close invalidation. Its mapping
  section overrides host open; its real-host controls submit PCM playback.
- `test/test-waveout-volume-shared-output.js` compares actual HEAP_SHARED and
  linear DWORDs without opening a device, using Get/SetVolume's device-ID form.
  That form does not establish a valid GetID handle.
- `test/test-waveout-invalid-lifecycle.js` covers host lifecycle validation;
  host voice allocation does not provide an unopened public HWAVEOUT route.

In `src/09a3-handlers-audio.wat`, WAVE_FORMAT_QUERY returns before calling the
host or populating either handle store. This matches the documented
[query-only behavior](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutopen).
An ordinary open calls `wave_out_open`. In `lib/host-audio.js` that calls
`_voices.open` (which calls `_ensureCtx`) and unconditionally `_markWaveOutHot`,
which reads `_audioWallMs` and may call `wakeAudio`. Thus even an open with no
submitted buffers exceeds this task's no-host-clock boundary. A synthetic host
override or manually seeded shared handle would bypass the missing prerequisite.

No emulator, audio pump, microphone, playback, host clock, game, browser, Wine,
worker, or benchmark box was run. No emulator slots were acquired. Full output
guards, shared allocation authority, ABI execution, and runtime resource cleanup
for the proposed new comparison remain untested. Build and focused runtime
tests were not attempted because the task explicitly stops at this prerequisite.
The only tracked change is this documentation note; foreign WIP remains intact.

Evidence: `scratch/runs/20261204-refill-1244-waveout-device-id/`, with source
revision/diffs and final `result.json`. No source/module/media copies retained.
