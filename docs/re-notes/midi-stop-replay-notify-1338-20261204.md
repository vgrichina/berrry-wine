# MIDI stop then replay notification lifetime

One bounded Windows 98 emulator compatibility test:
`test/test-midi-stop-replay-notify-1338.js`. Production stayed read-only.
Evidence: `scratch/runs/20261204-refill-1338-midi-stop-replay-notify/`.

## Coverage decision

Inspected `test-midi-stream-stop-independent.js`,
`test-midi-stream-stop-host-owned.js`, `test-midi-stream-lifecycle.js`,
`test-midi-mci.js`, `test-midi-valid-score-timing.cjs`,
`test-mci-sequencer-notify.js`, `test-mci-paused-seek-notify.js`,
`test-mci-close-alias-reopen-1314.js`, `test-mci-stop-seek-play-1335.js`,
and the audio snapshot tests. Existing public MIDI notification coverage
stops and waits, or supersedes play directly. The new transition stops,
replays the same open MIDI device, and crosses the old completion window
while the replacement is still progressing. No A/W or format matrix added.

## Contract and fixture

[MCI_STOP](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-stop)
is supported by MIDI sequencers. The
[MM_MCINOTIFY contract](https://learn.microsoft.com/en-us/windows/win32/multimedia/mm-mcinotify)
defines an aborted notification when a command prevents the pending operation
from completing, and successful notification when playback finishes; lParam
identifies the device. All tested public commands must return zero.

The fixture uses the existing `audioClockMs`/`guestNowMs` injection and
`pumpAudioCompletions`, with no AudioContext. Its authored format-0 SMF has
96 ticks per quarter, one note lasting 96 ticks at the default 500000 us per
quarter, and a correctly sized twelve-byte track: exactly 500 ms.
The existing authored PE loader fixture supplies public DLL lookup and real
x86 stdcall execution; no external game/media binary is needed.

At guest time 1000, play with notify. Stop at 1250 and consume exactly one
ABORTED message. Replay immediately with notify. At 1650 and 1675, position
must be 400 and 425 ms, mode playing, and the notification queue empty.
Those times cross the original play's existing 600 ms completion horizon,
including its implementation's 100 ms grace, while remaining inside the
replacement score. Advance well beyond the replacement end: one SUCCESSFUL
message, position 500 ms, mode stopped; another advance produces no message.
This checks retirement of the old guest-clock completion obligation without
asserting a native completion latency or deriving expectations from production
timing helpers.

## Verification and limits

The public test passed with 42 calls and 15 status queries. It checks full
96-byte parameter/output allocations (including all 28 MSG bytes), all string
inputs, score immutability, complete 4096-byte call stack and 128-byte code
guards, ESP, EBX/EBP/ESI/EDI, and span counters. Cleanup closes the MCI device,
destroys its window, checks empty device/alias maps, removes the VFS file,
unloads DLLs, frees guest allocations, closes VFS disk handles and stops audio.
The valid-score parser regression also passed. The required
`flock /tmp/wine-build.lock bash tools/build.sh` passed, then the focused test
passed again on the resulting canonical module. Publication details are
recorded in the run metadata. A nonblocking slot-1 acquisition before the
post-build test returned busy without starting an emulator; slot 2 ran it.

No defect reproduced and no production patch was necessary. This covers
public `mciSendCommandA` and actual `PeekMessageA` delivery on the guest-clock
route. It does not force a cancelled browser timer to execute, cover browser
timer callback races, dispatch an x86 WndProc, test audio hardware, claim
audibility/gameplay, or use Windows/Wine reference behavior. The exact initial
prebuilt module hash appears in `focused-initial.log`; its source provenance was not
inferred from current HEAD. No benchmark or wall-clock timing oracle was used.
No Boat box was created (ID, state, expiry, stop receipt all null).
