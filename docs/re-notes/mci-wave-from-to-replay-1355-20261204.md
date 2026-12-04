# Waveform string FROM/TO replay prerequisite inspection, 2026-12-04

Outcome: **STOP_PREREQUISITE_ABSENT**, from source inspection only. This is
Windows 98 multimedia compatibility work inside Wine Assembly. Production
remained read-only. No test, emulator run, build, repair or runtime pass is
claimed. The requested `test/test-mci-wave-from-to-replay-1355.js` was not
created: the owner's instruction requires stopping when prerequisites are
absent.

## Contract and existing coverage

Microsoft's [play string contract](https://learn.microsoft.com/en-us/windows/win32/multimedia/play)
lists FROM and TO for waveaudio, specifying the start and end positions;
omission selects current position and content end respectively. The
[stop string contract](https://learn.microsoft.com/en-us/windows/win32/multimedia/stop)
supports stopping waveform playback. The
[notification contract](https://learn.microsoft.com/en-us/windows/win32/multimedia/mm-mcinotify)
identifies successful completion at the requested endpoint, abortion when a
command prevents completion, and the initiating device ID in lParam.
No Wine or Windows execution supplied a reference.

Inspected before deciding whether to add a fixture:

- `test-mci-stop-seek-play-1335.js`: public command A WAV stop, seek to 250 ms,
  ordinary play without FROM, guest-clock positions 250/375/499/500, and one
  aborted old notification. It guards complete output/parameter allocations,
  MSG, stack and call code, checks stdcall/nonvolatile registers, and closes
  the device, window, DLLs, guest allocations, VFS and host audio in cleanup.
- `test-mci-paused-seek-notify.js`: public command A/W pause/resume notification
  and paused seek; `mci-paused-seek-repair-20261204.md` records later repair.
- `test-mci-sequencer-notify.js`: MIDI successful/aborted/superseded and
  no-notify cases, including guest versus host device identity after reopen.
- `test-midi-mci.js`: host-import WAV decoding, position, pause/resume/stop;
  `test-mci-status-options.js`: string status output and aliases;
  `test-mci-compound-element.js`: string open parsing;
  `test-mci-close-alias-reopen-1314.js`: public string alias lifetime and full
  output/ABI/resource guards.

No equivalent waveform string FROM/TO plus stop/replay route was found in
these suites. They were read, not rerun. Their passing results are not
asserted by this task.

## Missing prerequisites

At inspection, `lib/host-audio.js::_mciStringCommand` parses FROM and TO only
in its cdaudio-specific play branch. General play invokes
`_mciCommand(id, 0x0806, 0, 0)`: waveaudio receives neither endpoint flags nor
parameter storage, and no notification request. Stop and resume similarly
use the command backend with zero flags and null parameters.

The public A/W thunks do accept hCallback and pass it to `$mci_send_string`
in `src/09a7-handlers-dispatch.wat`. That function passes the callback to
MCIAVI, but its audio fallback calls `$host_mci_string` with only command,
return-buffer and character-count arguments. The matching import in
`src/01-header.wat` and host `_mciStringCommand` signature also take only
those three arguments. Thus the waveform string backend has no callback HWND
with which to fulfill the requested notification route. This conclusion is
an inference from the inspected source, not a reproduced runtime failure.

The requested combined route depends on missing endpoint handling and
callback transport across the host ABI. It cannot be qualified by extending
the existing command tests, and a repair would exceed the two allowed files.
No production function ownership was claimed, and no shared source WIP was
changed or committed. No duplicate test matrix or failing test was added.

## Evidence and limits

Evidence: `scratch/runs/20261204-refill-1355-mci-wave-from-to-replay/`.
`inspection.json` records exact HEAD, relevant source/test hashes and tracked
status, Node version and free space. `relevant-uncommitted.patch` records the
relevant binary Git diff; untracked foreign tests are identified by hash and
existing workspace path, not copied or claimed as recoverable from that diff.
`contract-links.json` records the consulted Microsoft pages. The owned note
patch and publication receipt are retained; `result.json` is written last.

No module, media or source-tree copy was made. There is no authored WAV or
runtime evidence for endpoints, stop/replay, notification count/device ID,
output guards, ABI or cleanup in this task. There is no audible, browser,
game, Windows-reference or performance claim. Documentation-only publication
does not require a code build; no build was run. Free-space samples exceeded
6000000000 bytes; they do not prove free space between samples. Task evidence
stays below 8 MiB; fleet reservation is 80 MiB. No emulator slots, workers,
remote boxes or endpoints were used. Boat ID/state/expiry/create/stop receipt
are all null. Ownership is released after publication and the board watcher
is stopped.
