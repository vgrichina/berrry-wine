# DirectSound looping Stop to finite replay

One bounded public guest regression in
`test/test-directsound-loop-replay-transition-1346.js` exercises a single
secondary buffer from looping Play through explicit Stop, a chosen cursor,
and nonlooping natural completion. This is Windows 98 emulator game audio
compatibility engineering. Production files remain read-only; no defect was
reproduced and no source function was claimed.

Before writing the case, inspected the worklet DSP/epoch suite, public natural
stop, completion-cursor, Play transitions, replay-playing, notification-host,
Stop/replay-1325, duplicate-sharing and duplicate-initial-state suites, plus
their relevant natural-stop, notification and seek notes. Play transitions
already tests loop/finite flags and Stop/replay PCM; 1325 combines real
processor retirement with public notifications but replays looping and ends
with another explicit Stop. Natural-stop starts a fresh finite buffer.
Notification-host has epoch/reused-slot controls without public x86 queries.
Duplicate suites establish separate controls on shared PCM. None combines the
chosen-cursor finite replay with public old/new notification waits and exact
samples through natural completion. No existing matrix was copied into the
new case.

The public [Play contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708933(v=vs.85))
starts at the current cursor and gives the latest flags effect; the looping
flag repeats until explicitly stopped. Secondary-buffer
[Stop](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708940(v=vs.85))
retains the next sample. The
[notification contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416819(v=vs.85))
signals STOP on explicit Stop or finite completion. Old signaled events are
consumed by public waits before replay; Play is not required to reset them.
Final play/write cursor 0/15 is the existing emulator completion-cursor
regression contract, not an independently measured native Windows oracle.

The fixture initializes the process with existing `calc.exe` but executes no
application code. It authors 64 mono8 frames (bytes128..191) at1000Hz through
public Lock/Unlock. Public QueryInterface obtains Notify and registers offsets
8 and56 plus STOP with three real auto-reset guest event handles. All factory,
COM and event operations execute authored x86 through normal public thunks;
there are no extra WAT exports or transformed production sources.

Looping Play emits exactly bytes128..191 then128..135 after72 guest-clock
milliseconds. Status is5 and cursor8/write23; offsets8 and56 signal, STOP
does not. Public Stop sends one STOP and retains cursor8. All old signals are
consumed;128 stopped milliseconds produce nothing. SetCurrentPosition40 while
stopped produces no crossings. Nonlooping Play keeps the same host voice and
notification registration, reports status1, and emits bytes168..182 after15ms
(cursor55), then183 after1ms (cursor56 and the forward event once). Seven more
milliseconds reach cursor63 without STOP; the last millisecond emits191 and
signals natural STOP before any subsequent status/cursor queries. Total
finite PCM is exactly bytes168..191. Status becomes0, play/write0/15. Offset8
never signals during replay. Another128ms and three pumps leave samples,
signals, status and cursors unchanged. Exactly one explicit host Stop occurs
before release, so the second STOP cannot have been manufactured by Stop.

Every public call checks stdcall ESP cleanup, EBX/EBP/ESI/EDI, immutable guarded
code, complete result allocation and untouched stack guards. Full caller output
allocations include unchanged tails and perimeters. Descriptor, format, GUID,
notification entries and PCM plus their perimeters remain unchanged. Public
Release returns1/0/0 for Notify/buffer/root; post-release pumps are silent and
all three CloseHandle calls succeed. No voice, live notification or timer
remains; finally always stops audio. Harness guest allocations are reclaimed
with the finite process.

The first attempt failed a fixture expectation of completed cursor40/write55;
the existing completion-cursor suite already establishes0/15. Correcting that
expectation produced a pass, with no production repair. Its failed runtime
scope exited1 and closed before the corrected fresh scope started. Evidence
retains both logs and supervisor receipts; no failure is relabeled a pass.

Validation: new case PASS92 public calls,72 loop frames and24 finite frames;
existing public natural-stop control PASS26 calls/64frames; existing public
Stop/replay-1325 worklet epoch control PASS39 calls/24authored frames and
256retired silent frames. Required locked full build PASS. Final focused and
both controls used module SHA256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
All supervised scopes reported no tracked process leaks. The build's wall
time warning is not a failure or a performance result.

Validation and publication details are recorded in
`scratch/runs/20261204-refill-1346-directsound-loop-replay-transition/` with
`result.json` written last. Evidence pins Git, relevant foreign working-tree
binary diffs, hashes and owned patches. No module, media or source-tree copy
is retained. Exact recovery of unrelated foreign WIP is not claimed.

This headless deterministic PCM-tap route asserts no AudioContext exists.
Only explicit guest-clock changes advance samples or notifications. It does
not execute the worklet processor, browser scheduling, hardware output,
threaded RPC, a game, or native Windows. Those epoch controls remain in the
existing suites. No audibility, performance, Windows reference or browser
claim is made. No worker or Boat box was created: box ID/state/expiry/create
and stop receipt are null. Tests take one global emulator lock per finite
process; build runs without holding an emulator slot. Task evidence stays
under8MiB and uses no `/dev/shm`.
