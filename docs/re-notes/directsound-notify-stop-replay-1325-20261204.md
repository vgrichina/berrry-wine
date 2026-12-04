# DirectSound Stop notification and same-buffer replay

No production defect reproduced. One previously uncovered combined public guest
case now lives in `test/test-directsound-notify-stop-replay-1325.js`. This is
Windows 98 game sound compatibility engineering inside the emulator.

Before authoring it, inspected `test-directsound-public-natural-stop.js`,
`test-directsound-notify.js`, `test-directsound-notify-host.js`,
`test-directsound-play-transitions.js`, `test-directsound-replay-playing.js`,
and `test-directsound-seek-consumption.js`, plus the notification-order,
natural-stop and playing-seek review notes. Existing controls cover natural
completion, explicit Stop, registration order, seek epochs, retired descriptor
slots, and Stop/replay PCM separately. None links public guest stop-event waits
to the same buffer's replay while the retired processor is invoked again.

The contract comes from Microsoft's [DSBPOSITIONNOTIFY documentation](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416819(v=vs.85)):
STOP is signaled for explicit Stop or finite completion. The
[secondary-buffer Stop contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708940(v=vs.85))
retains the next sample position. An already signaled event belongs to the
application until consumed/reset; replay need not erase it. This case consumes
the old event with a public zero-timeout wait **before** replay and asserts that
retired activity cannot signal it again. It does not impose event reset on Play.

One 64-byte mono8 buffer contains bytes 128..191 at 1000 Hz. Public x86 thunk
and COM calls create the buffer, lock/write/unlock it, QueryInterface the Notify
face, register position24 and STOP using two real auto-reset guest event
handles, and Play looping. An ordinary public Unlock promotes the initial
source to the production worklet once its module promise resolves. The actual
WineVoiceProcessor renders literal samples0..7 divided by128. Stop freezes
cursor8 and sends one STOP; two public waits observe signaled then timeout.

Replay uses the same buffer, registration and host voice, reuses the descriptor
slot with a changed epoch and distinct node progress storage, and resumes at8.
Invoking the retired processor for128 frames returns false and emits silence;
the new descriptor, cursor8, playing status5 and both event states remain
unchanged. Rendering16 frames on the new processor emits literal samples8..23
divided by128, crosses position24 exactly once, and leaves STOP unsignaled.
Only the second public Stop signals STOP again. Release of Notify, buffer and
root returns1/0/0; late callbacks on both retired processors remain silent,
public waits time out, and public CloseHandle succeeds for both events. No
voice, notification timer or connected processor remains.

All39 public calls check stdcall cleanup, EBX/EBP/ESI/EDI preservation, code
immutability, result perimeter and unused stack guards. Full output allocations
include untouched trailing bytes; complete descriptor/format/GUID/notification
input allocations and their perimeters remain unchanged. Authored PCM and its
perimeter are unchanged. The active call stack area is excluded from stack
guards. Fixture scratch allocations belong to the finite harness process.

Production inspection explains the passing lifetime: public Stop saves the
cursor and calls host stop; `notifyStop` closes the active notification interval;
the worklet router invalidates the old node's progress lifetime before recycling
its slot. Replay starts a fresh interval. The processor checks its node lifetime
before descriptor access; host progress reads require the current epoch.
No source functions were claimed or edited, including foreign audio WIP.

Validation: new case PASS (39 public calls,24 authored frames,256 retired silent
frames); existing public natural-stop case PASS (26 calls,64 PCM bytes).
Both used built module SHA256
`cd05f63d3207f7acdad67fba08e4569dc59fff53ab6252014ddfd68bf647d578`.
Required locked full build PASS. The initial fixture attempt failed stdcall
cleanup; reusing an authored code address risked stale decoded instructions and
was corrected to allocate distinct code. That attempt also used an older module;
its precise failure cause is not established, and it is not a production defect.

Evidence: `scratch/runs/20261204-refill-1325-directsound-notify-stop-replay/`.
It records logs, Git/source pins, relevant foreign binary diffs and owned-file
patches. No module, source tree, game media or screenshots were copied. The
retained old module is identified by its log hash only. Build metadata and input
hashes identify the successful module; exact recovery of unrelated foreign WIP
is not claimed. The existing calc.exe initializes the guest process only; no
application code runs.

All clocks are frozen; only explicit worklet process calls consume frames.
The production audio host, router, DSP, notification pump and single-thread
event table execute with deterministic platform node/context plumbing. Real
browser AudioWorklet scheduling, device audio, audibility, original game behavior,
threaded RPC and native Windows behavior remain untested. No wall-time/audio
benchmark, Wine reference, browser, download, worker or Boat box was used.
Box ID/state/expiry/create/stop receipt are all null. Own emulator slots are
released after each finite run; production remains read-only.
