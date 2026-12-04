# MCI stopped WAV seek then play, 2026-12-04

Run: `scratch/runs/20261204-refill-1335-mci-stop-seek-play/`.
This is guest Windows 98 multimedia compatibility work inside Wine Assembly.

One uncovered public `mciSendCommandA` transition reproduced a defect: after
stopping a notified WAV play, seeking to 250 ms correctly reported stopped
position 250, but play without `MCI_FROM` restarted at 0. The isolated repair
changes only `_waveSchedule`'s unspecified-position fallback from paused-only
position retention to `dev.playPositionMs`. The existing end-position
normalization, source lifecycle and notification code are unchanged.

The [MCI_PLAY contract](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-play)
defaults an omitted `MCI_FROM` to current position and omitted `MCI_TO` to
media end. [MCI_SEEK](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-seek)
uses the current time format and finishes stopped.
[MM_MCINOTIFY](https://learn.microsoft.com/en-us/windows/win32/multimedia/mm-mcinotify)
defines abort for a command that prevents a pending operation's completion.
No Wine or Windows execution supplied an oracle.

Existing `test-mci-paused-seek-notify.js` covers paused seek and A/W pause/resume;
`test-mci-sequencer-notify.js` covers MIDI stop/close/supersession. The WAV block
in `test-midi-mci.js` covers pause/resume/stop but not seek then ordinary play.
The alias lifetime fixture covers close/reopen, not this transition. The new
fixture therefore selects only command A, one valid interior seek and one
authored WAV, without expanding an API or format matrix.

The authored PE loads public DLL exports via `LoadLibraryA`/`GetProcAddress`.
The 4044-byte PCM8 mono WAV has 4000 frames at 8000 Hz, exactly 500 ms. A
deterministic guest clock drives actual completion pumping. The first play
requests notification, advances 125 ms and stops. A real guest window receives
exactly one `MM_MCINOTIFY(ABORTED, guestDeviceId)` through `PeekMessageA`.
Seek sets 250 ms, remains stopped across another 37 ms, then ordinary play
without FROM or NOTIFY reports 250 immediately, 375 after 125 ms, 499 after
another 124 ms, and 500 after one more ms. Length stays 500. Later pumping
reports stopped at 500 and never delivers the retired play's success or a
duplicate abort. The second play deliberately requests no notification so a
stale completion cannot hide behind an identical new request.

The new fixture passes 47 public calls and 20 status queries, checking complete
96-byte parameter/output allocations (including all 28 MSG bytes), all 4096
call-stack bytes, 128 call-code bytes, stdcall cleanup, nonvolatile registers,
unchanged authored media and zero retained/overflowed guest spans. Public MCI
close, window destruction and DLL frees run with guest allocation/VFS/audio
cleanup even on failure. Private MCI maps are inspected only for cleanup.

All focused checks pass: the new fixture, unchanged paused-seek fixture (69
calls), alias close/reopen (16 calls), sequencer notifications and MIDI/WAV
controls. Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes.
The build and focused tests use module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
The callback census passes with a separate hash-chain companion reviewing only
the scalar fallback change; no asynchronous producer or owner was added.

Earlier failed scopes are retained: the initial fixture omitted MSG timestamp
and point writes in its expected buffer; pinning the guest tick clock and
checking the full structure corrected that harness error. The subsequent
reproduction fails at expected 250 versus actual 0. The first repaired run
then reached exact end position but still reported playing, reflecting the
existing 100 ms completion grace. The final fixture asserts position at the
exact remaining media duration and stopped mode well beyond that grace. It
does not qualify completion latency or change the grace policy.

The shared host audio file already contains foreign unpublished fixes. The
repair, dependent test and hash review remain **uncommitted**, preserving that
WIP. Only this note is published. `own-function.patch` is a reverse-checked
one-line patch; removing it reproduces the initial full host-file hash
`174fe4133c6e98b443862e7748f62f3ea1b23127301e34e2c83fdd47ccef7688`,
proving all foreign bytes, including alias and paused-seek fixes, are preserved.
Evidence retains exact HEADs, relevant binary Git diffs, new-file patches,
logs, supervisor receipts and build provenance. Recovery of the host change
uses Git plus those diffs; no module, media or source-tree copy was made.
The tested module is identified by hash, but this task's limited patch set
does not independently reconstruct every unrelated foreign compiler input.

Limits: synthetic command A waveaudio with default milliseconds and no live
AudioContext; no audible output, browser/game run, new A/W/string/format/seek
boundary qualification, wall-clock benchmark or Windows reference. Processes
use one global emulator slot, none while waiting for the build lock. Disk
guards enforce the 6000000000-byte floor at sampled intervals; samples do not
prove free space between samples. No workers or Boat boxes were created;
box ID/state/expiry/create/stop receipt are all null.
