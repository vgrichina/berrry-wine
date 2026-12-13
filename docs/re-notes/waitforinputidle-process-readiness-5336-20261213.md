# WaitForInputIdle — 5336, 2026-12-13

This is Windows 98 emulator compatibility engineering. Process handles, guest
queues and input-idle state belong solely to authored guest APIs in this emulator.
There was no original game, Wine/Windows oracle, real-system process discovery,
interception, remote box, deployment or performance benchmark. Evidence is in
`scratch/runs/waitforinputidle-process-readiness-20261213T5336/` (ignored).

## Contract and independent RED

[Microsoft's WaitForInputIdle documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-waitforinputidle)
defines immediate return for console/no-queue processes; otherwise the target
must reach an input wait with no pending input. Any target thread can establish
the first idle. The result remains latched for subsequent calls even if busy.
The documented results are zero, WAIT_TIMEOUT (258), and WAIT_FAILED (-1).
A finite timeout bounds an actual wait, rather than authorizing an immediate
synthetic timeout. These are modern Microsoft statements, not measured Win98
parity: the current page lists Windows XP as its minimum supported client.
Historical API-specific access/error details are not established by this task.

Before source edits, `baseline-self` ran a public authored PE in an actual
browser ROOT Worker. PeekMessage created its queue, then a finite self wait
returned zero instead of 258 (`FAIL:self-queue-real-timeout`). Independently,
`baseline-child2` used real ROOT and child Workers and a public child-ready
event. The original E4 console-child reference returned WAIT_FAILED instead of
zero (`FAIL:original-child-first-idle`). Both scopes closed their Workers,
retirement links, memory, Chrome, server and profiles, with actual outer waits.
An earlier admission WAIT started no runtime.

## Repair

WaitForInputIdle now asks the owning host to resolve the existing typed process
reference family: pseudo/real self, original E4 child, independent OpenProcess
and supported same-process duplicate E6 references. Closed, invalid and wrong
types fail with ERROR_INVALID_HANDLE. The emulator's existing SYNCHRONIZE
process-wait right is required; a query-only reference fails access denied.
That is an explicit supported emulator policy, not a claim that Microsoft's
page establishes the exact historical right for this API. No ACL, NT, global
handle, cross-process duplication, inheritance or suspended-start expansion
was made. The published TerminateProcess function is unchanged.

A four-byte process-shared memory region records queue creation, first actual
idle and the PE console subsystem. GetMessage/PeekMessage, GetQueueStatus,
CreateWindowEx, WaitMessage and MsgWait entry paths mark queue creation. Only
an actual empty GetMessage/WaitMessage or supported finite MsgWait park can
latch first idle. The check includes existing posted/shared queues, pending
input, sends, paint, timers and window work; a retained or filtered-out message
prevents the latch. A window, message observation, ordinary Sleep, process
birth, a host readiness observer or CPU silence cannot establish it. An
existing immediate MsgWait fallback does not establish it either. State is
shared across target guest threads, without an instance initializer that could
reset it when a secondary Worker starts.

A pending finite wait retries the same thunk with its stdcall frame intact,
using monotonic host milliseconds; zero polls and INFINITE waits retain their
separate behavior. Snapshot sessions use their saved clock. The memory state
and retry globals use existing snapshot capture; process-load lifecycle reset
clears them. Browser retirement retains only the final scalar before memory
release for still-open references. It creates no async readiness reply,
watchdog, generic manager, or observer mutation.

Native IPC console children return immediate success based on their actual PE
subsystem, including the existing VFS and explicit pipe launch paths. That
metadata follows the existing live/exited/retained process-tree snapshot
records. Native GUI queue waits are not transported by WinExec readiness and
return WAIT_FAILED/ERROR_NOT_SUPPORTED instead of fabricated idle. A browser
GUI process that exits before establishing idle and a nested synchronous
callback that would need to yield also fail explicitly as unsupported. These
failure choices, queue creation by other USER/GDI entry points, broader native
GUI behavior, and untested historical edges remain unqualified.

## Verification and identity

The replacement `test-wait-for-input-idle.js` executes public imported thunks
in the whole canonical module. It checks invalid/closed references, last error,
stdcall frame and nonvolatile registers, an elapsed finite timeout with a live
retry frame, observed/filtered pending messages, actual queue waits, sticky
first idle, reload and snapshot restoration of a durable real reference and a
busy queue. It replaces the former source-regex/JavaScript-mirror oracle.

Actual browser fixtures cover console, GUI, hidden-window-before-idle, a
secondary thread reaching idle, and self, through CreateProcessA/W where
applicable. They use actual guest TIDs 1 and 2, public event gates and local
PostThreadMessage to wake queues. A parent cannot address a child-local TID;
an earlier fixture attempt exposed that unsupported assumption and is retained.
Observers only record public markers, API traces, Worker and retirement receipts.
Native fixtures cover A/W console children in both VFS and pipe paths plus
self. Both transports exercise original/open/duplicate references, source close,
wrong types, invalid/closed handles, denied rights, finite waits, first idle,
busy-after-idle, query, process completion and retained references.

Tracing-on/off runs use identical authored PE bytes and compare public outcomes.
Exact WaitForInputIdle function reversion and validation, false-queue-idle,
immediate-timeout, lifetime-reset and once-idle mutants fail their intended
public assertions; the function reversion also fails the actual browser child
fixture. CheckedLoadPEEntry covers 24 fixture variants. The 58 passing focused message,
readiness, process-reference, snapshot and lifecycle checks accompany the
published 5232/5252/5280/5312/5324 actual runtime regressions. The final matrix
also passes three 5292 browser cases and CLI completion, finite-wait and memory
child cases. An obsolete focused filename was missing; it was not counted as
a runtime failure or pass. Initial Stop/retirement checks exposed an unguarded
new scalar capture during partial startup; the guard repair passes both fresh
checks. Initial review-order, trace-observer and manual queue-driver failures
remain in evidence, rather than being represented as successful qualification.

The baseline module is `8791eeeb20190ec9af7cf797b9095bb89ace930a26a8c8d02de64ed7fb2c8ea2`.
The qualified candidate is
`786854dd0259909854a0081eaeaa36cd497234a7a3cff757b6c5756b4f003d81`.
Compiler facts, Git bases, per-input hashes, binary diffs, served-source hashes,
failed attempts, build logs, closure receipts and final publication identities
are pinned in the run. The physical build includes preserved foreign/frozen
WIP; it is not represented as a clean published-tree module. There is no
Windows CI, Win98 empirical, original-gameplay, fairness or performance claim.
