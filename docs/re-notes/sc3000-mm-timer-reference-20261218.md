# SC3000 native multimedia timer reference

2026-12-18. **Native Windows 98 result pending.** This authored probe supports
the reference requested in Telegram 6010. It is emulator compatibility work;
it neither diagnoses nor repairs SC3000's earlier callback return failure.
See [8408's actual ordering](simcity3000-audio-8408-20261218.md).

Run `MMREF.EXE` once in a writable **real Windows 98** directory without an
existing `MMREF.TXT`. Return that report, the Windows edition/build, WINMM.DLL
file version, and audio-driver identity. No Wine reference is accepted.
CREATE_NEW preserves earlier reports. There is a 12-second watchdog which
writes an incomplete report and terminates this authored probe if it hangs.

The [source](../../tools/v86-reference/probes/mm-timer-cancel.c) creates two
100 ms periodic function timers, resolution zero, flags exactly **1**, matching
the original Audio timer. Case 0 is an unblocked callback control. In case 1,
a helper owns an ordinary critical section before timer creation. The callback
signals its entry and attempts to enter that section. Main then calls
timeKillEvent. Independently of whether kill returns, the helper releases its
own section after its release signal and a 250 ms delay. No other thread
steals section ownership. Timer objects, events and sections remain allocated
until process exit; the probe does not assume cancellation proves quiescence.

Callbacks store bounded records in static memory, without file I/O or allocation.
Each record includes timeGetTime, native thread ID, GetThreadPriority,
process priority class and event value; its ready marker is published last.
Sequence is record-slot reservation order, not a global instruction trace.
Report writes happen only at the end or on watchdog termination. Missing
records, unpublished records, native errors, overflow or timeout prevent a
complete report. Timing and priorities are observations of this VM and driver,
not guarantees about every Windows 98 machine.

| Event | Meaning |
| --- | --- |
| 1 | Case start, value is flags 1 |
| 2–5 | Helper owns CS; release wait returns; about to leave; leave returned |
| 6–9 | Callback entry; about to enter CS; enter returned; callback body ending |
| 10 | timeSetEvent returned timer ID |
| 11 | Main's callback-entry wait returned |
| 12–13 | Main about to call timeKillEvent; call returned with MMRESULT |
| 14–15 | Callback completion wait; helper join wait returned |
| 16 | Callback count at end of observation window |
| 99 | Probe error; no complete success claim |

Event 9 precedes callback return and SetEvent(done); event 13 cannot alone prove
that the callback's final RET has executed. Likewise event 7 precedes entering
the native API and cannot prove that the thread is already parked inside it.
Use the whole order, timestamps and helper release when interpreting a report.

Multimedia callbacks have restricted documented API usage. This probe
deliberately exercises the game's CS usage plus priority queries to measure
that scenario; it does not assert those calls are a recommended callback
contract. Microsoft's [legacy timeKillEvent page](https://learn.microsoft.com/en-us/previous-versions/ms713419%28v%3Dvs.85%29)
lists Windows 95/98 support but does not settle this entered-callback ordering.
The [timeSetEvent documentation](https://learn.microsoft.com/en-us/previous-versions/dd757634%28v%3Dvs.85%29)
describes the separate synchronous-cancellation flag. This probe never adds
that flag or treats its guarantee as the flags-1 contract.

Recovery inputs live in
`scratch/runs/coordinator-mm-timer-reference-20261218T2044Z/`: source,
`build.cjs`, import definitions, executable, decoder, synthetic fixtures and
README. Build from the repository root with clang, llvm-dlltool and lld-link;
it is i386 GUI PE, OS/subsystem 4.0, with no CRT, SSE or MMX dependency.
`node verify.cjs` checks PE/import properties, both synthetic cancellation
orders and five malformed-report negatives. `node decode.cjs MMREF.TXT`
retains raw rows and summarizes ordering; it does not decide Windows behavior.

Native compilation with warnings as errors, PE/report checks and the locked
canonical emulator build pass. **No native Windows run, emulator execution of
this probe, cancellation repair or clean SC3000 Quit is claimed.** The active
game worker still owns diagnosis of the first unexpected return; the native
reference becomes relevant only if that cause depends on timer scheduling.
