# MCI paused seek and resume notification (2026-12-04)

Confirmed uncovered defect: public `mciSendCommandA` and `mciSendCommandW`
return success for `MCI_SEEK | MCI_TO` to 250 milliseconds while waveaudio is
paused at 125 milliseconds, but leave position 125 and mode `MCI_MODE_PAUSE`
(529). Microsoft specifies a seek changes position and stops the device:
the expected pair is 250 / `MCI_MODE_STOP` (525). Advancing the injected guest
clock by another 2000 milliseconds leaves the incorrect pair unchanged.

Evidence: `scratch/runs/20261204-refill-mci-paused-seek-notify/`.
The new `test/test-mci-paused-seek-notify.js` is deliberately uncommitted failing
WIP, with its exact new-file patch retained in that run. Production files were
read-only: the task explicitly excludes editing shared `lib/host-audio.js`,
owned by the deferred-cone worker. No repair is claimed or hidden by accepting
the observed incorrect behavior. No failing code is committed to main.

## Documented contract and existing coverage

- [MCI_SEEK](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-seek)
  and [seek](https://learn.microsoft.com/en-us/windows/win32/multimedia/seek)
  specify repositioning followed by stopped state, including waveaudio.
- [MCI_RESUME](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-resume)
  resumes a paused operation without changing its position.
- [MM_MCINOTIFY](https://learn.microsoft.com/en-us/windows/win32/multimedia/mm-mcinotify)
  specifies that pause does not abort pending playback notification; resume
  allows playback to reach its completion condition.
- [MCI_SET](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-set)
  supports explicit `MCI_FORMAT_MILLISECONDS` for waveaudio;
  [MCI_STATUS](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-status)
  returns position, mode and current time format.

`test/test-midi-mci.js`'s waveaudio block opens a 500-ms mono PCM16 file,
checks advancing position, pause mode 529, a stable paused position, a resumed
Web Audio source offset and explicit stop. It does not issue seek or request
WAV notification. `test/test-mci-sequencer-notify.js` checks successful-once,
stop/close-aborted, superseded and no-notify behavior, including public A/W
guest ID delivery, using MIDI input despite its waveaudio header comment.
`test/test-mci-status-options.js` covers numeric/string status buffer writes
and quoted aliases using MIDI. `test/test-mci-compound-element.js` covers
waveaudio open/parsing. None asserts the selected paused-seek transition.
Host waveOut and mixer tests cover separate buffer/graph behavior.

## Public regression and result

The test authors one 4044-byte valid PCM8 mono WAV in memory: 8000 Hz, 4000
frames, exactly 500 milliseconds. It instantiates the ordinary production WASM
module and real host imports, initializes loader context with existing calc.exe
(no application code runs), then calls public Win32/MCI thunks from bounded
x86 code. Every call checks guest return and stdcall stack cleanup. No private
MCI state is mutated or used as an assertion oracle; notification is removed
from the real guest queue by `PeekMessageA` with exact HWND/message/status/ID.

For each A/W command path, an independent control passes:

1. Explicitly set milliseconds; status format is 0 and length is 500.
2. Play with notify; advance guest clock 125 ms: position 125, mode PLAY (526).
3. Pause and advance 2000 ms: position 125, mode PAUSE (529), no notification.
4. Resume without requesting a new notification: position 125, mode PLAY;
   advance 125 ms: position 250, no notification.
5. Advance well beyond media end: position 500, mode STOP, exactly one
   `MM_MCINOTIFY(MCI_NOTIFY_SUCCESSFUL, guestDeviceId)`. Repeated pumping and
   status queries produce no duplicate.

The second independent scenario plays without notify, pauses at 125 ms, then
seeks to 250 ms with `MCI_TO`. Both A/W calls return zero, but public status
returns `[125,529]` instead of `[250,525]`. The test exits 1 after reporting both
failures (69 public calls before final cleanup). Devices close in finally
blocks; the window is destroyed and host audio stopped. A seek is documented
to stop, so the test does **not** incorrectly issue resume after seek and demand
that the device remain paused. No notification outcome after a failed seek
transition is inferred.

Source inspection localizes the missing handling: WAT mciSendCommandA/W
forward ordinary commands to host `mci_command`; `_mciCommand` implements
play/pause/resume/status but has no `0x0807` seek case and its default returns
zero. The string dispatcher also lacks seek handling, but that route was only
inspected, not executed. A future host MCI-specific seek repair must preserve
position while stopping the current source, and define pending-notification
handling from the documented command conditions; this task authors no patch
to the shared host file.

Five original focused tests pass: midi-mci, mci-status-options,
mci-compound-element, waveout-audio and audio-mixer. The existing public MIDI
notification harness was inspected, not rerun. Mandatory locked full build
was attempted and failed on another active worker's GDI change, unknown global
`$GDI_DC_STATE_USED` in `$gdi_object_delete_full`; the board reports that failure
to its owner. This is separate from the MCI runtime failure.
After the owner repaired the foreign GDI build gates, a second supervised
`flock /tmp/wine-build.lock bash tools/build.sh` completed successfully;
`build-recheck.log` and its scope receipt retain that result. The failed
runtime remains an observation of the original retained module, not a claim
that the later build was rerun through this fixture.

## Evidence and limits

`transition.log` and the finite supervisor receipt retain the failed runtime
and successful controls. `focused.log` and `build.log` retain the original
checks. `initial.json`, relevant binary Git diffs, source hashes and owned
new-file patches record recovery inputs; `tested.wasm` retains the exact
executed module with SHA-256
`e75599743be98f2c16d2b48c24f4e74ce54c7e9e5e027614ae45531c739022a6`.
The foreign host file changed during this task; `mci-span-check.json` proves
the command switch and wave pause/schedule spans stayed identical between
the reconstructed initial source and the later source. Full-file initial
hashes are not represented as atomic runtime-load fingerprints.
The tiny WAV is regenerated from the test. The loader-context binary remains
at `test/binaries/calc.exe`, with its hash recorded in `initial.json`.

This verifies guest-clock state and queued message semantics, without audible
output, a browser or a real Windows reference. No wall-clock performance,
completion-latency, DirectSound natural-stop or metadata-layout claim follows.
No workers, game route, download, deployment or Boat box was used. The runtime
took one global weighted emulator slot under finite supervision; build ran
without an emulator slot. All box ID/state/expiry/stop-receipt fields are null.
