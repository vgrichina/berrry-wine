# waveOutReset queued-buffer completion, 2026-12-04

The public active-playback contract passes. Two distinct WAVEHDR buffers,
prepared and queued through WinMM, each become WHDR_DONE with exactly one
WOM_DONE on reset. Reusing both prepared headers produces one new completion
per submission; delayed old timer callbacks and source endings neither finish
them early nor duplicate notifications. No compatibility repair was needed.
This is Windows 98 emulator game-audio compatibility work, using authored PCM
and public emulated APIs, without a game, browser route or physical device.

## Windows contract

Microsoft's [waveOutReset documentation](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutreset)
requires stopping playback, resetting position to zero and returning all pending
buffers marked WHDR_DONE. It permits new waveOutWrite calls after reset returns.
[WOM_DONE](https://learn.microsoft.com/en-us/windows/win32/multimedia/wom-done)
identifies the returned WAVEHDR, including buffers returned by reset.
[Managing Data Blocks by Polling](https://learn.microsoft.com/en-us/windows/win32/multimedia/managing-data-blocks-by-polling)
also explains that DONE means the driver has finished with the data block.
Exactly one notification per returned submission, and isolation from subsequent
reuse, follow from that buffer-return ownership contract; the documentation does
not promise a particular callback thread, delivery order or synchronous callback
timing. The regression uses CALLBACK_WINDOW and inspects the guest message queue.

## Existing coverage and the missing combination

Read `CLAUDE.md`, the linked workflow/build/concepts/JS-library guidance,
`ops/README.md` evidence guidance, the host-snapshot audio state inventory,
host audio completion/scheduling/reset code and the maintained waveOut tests.

- `test-waveout-audio.js` resets two active queued host buffers, checks both
  flags and exact window messages, cancels timers/sources and restarts playback.
  It invokes host imports and constructs PREPARED/INQUEUE flags itself.
- `test-waveout-paused-context-resume.js` prepares and writes buffers through
  public x86 thunks, resets two remaining buffers **while paused**, and reuses a
  header. Its active-playback setup first completes another header naturally.
- `test-waveout-header-pipeline-mapping.cjs` covers public mapped headers,
  two aliased queue entries and reset, and submission identity under reuse.
  It seeds prepared flags and does not combine public preparation, partial
  active playback and reset/reuse with explicit late timer delivery.
- Callback-function, invalid-lifecycle, pause-handler and format/position
  mapping tests address other boundaries, rather than this combination.

These are useful partial checks, but no equivalent maintained public fixture
proved the requested combination. Added only
`test/test-waveout-reset-completion.js`; no production span was claimed or edited.
DirectSound3D and MCI remained outside the investigation.

## Finite public regression

The existing authored PE fixture loads winmm.dll with LoadLibraryA and resolves
seven public APIs with GetProcAddress. Calls execute through the real compiled
x86 dispatcher with bounded instruction budgets and stdcall stack checks.
There are 21 public calls including loader/resolver calls.

The test uses 32 literal unsigned mono8 PCM bytes at 8192 Hz, a deterministic
running AudioContext graph stub and manually controlled timers. Binary-exact
sample deadlines avoid rounding-dependent expectations. Two distinct headers
are prepared with waveOutPrepareHeader, written with length eight, and remain
PREPARED|INQUEUE after position advances two bytes. Scheduled PCM samples are
checked independently against the literal bytes. Reset returns both headers
as PREPARED|DONE, posts exactly their two WOM_DONE messages, stops old sources,
cancels both completion polls and returns byte position zero.

Both prepared headers are then submitted again with length sixteen. Saved old
timer callbacks and old source onended functions are explicitly delivered at
multiple points, including after the first old deadline but before the new
first deadline, and before the new second deadline. No early DONE or message
appears. New completion happens once per header at its own deadline; another
late delivery after completion cannot duplicate it. Both headers are publicly
unprepared and the device closed; fake timers and modified globals are restored.

## Validation and evidence

Evidence: `scratch/runs/20261204-refill-waveout-reset-completion/`.

- New public regression: PASS, two reset buffers, two reused buffers and two
  explicitly stale completion polls; no runtime failure.
- Same regression with committed `lib/host-audio.js` from
  `fd6cd8be3bc7c3b115421378421e1763f8c221e1`, evaluated in memory: PASS.
  This confirms the result does not depend on concurrent host-audio WIP.
- Existing `test-waveout-audio.js`: PASS.
- Existing `test-waveout-paused-context-resume.js`: PASS, both partial-playback
  and zero-progress scenarios, using the same retained module.
- Required `flock /tmp/wine-build.lock bash tools/build.sh`: PASS; terminal
  status and log identity are retained in `result.json`.

The retained test module SHA-256 is
`2ab4b06b3002f969ee4ab1907ec9122385e0d96173e96450be5544ae7e2ff6fb`.
Its complete compiler input hashes are in `fixture.wasm.json`; relevant Git
diffs, owned new-file patches, command logs and native-supervisor receipts are
retained alongside it. An initial preparation attempt failed on an invalid WAT
form during concurrent source editing; preparation then succeeded in a fresh
scope. That failed preparation ran no emulator or assertions and is preserved
as `prepare.log`.

Each runtime used one free weighted emulator flock and a finite native
supervisor with disk guard; all runtime receipts show exit zero and no leaked
tracked process. No slot was held while waiting for the build lock. Disk stayed
above 6 GiB and retained task evidence below 200 MiB. No worker, download,
benchmark, Windows/Wine reference or Boat box was used. Box ID/state/expiry/
create/stop receipt are all null. Audible output, actual devices, function/event
callback modes and concurrent guest threads are not established by this test.
