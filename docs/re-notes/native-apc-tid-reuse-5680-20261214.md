# Native ReadFileEx completion lifetime and TID reuse (5680)

Native completion isolation works in four authored public-API lifecycle cases.
Full native snapshot compatibility remains unqualified. No production code was
changed, and the strict regression is retained as uncommitted WIP rather than
committing a failing test to main.

This task concerns Windows 98 emulator guest file I/O, APC callbacks, and
thread retirement. All executables were independently authored PE32 fixtures
built with MiniPe, using 5664 as a fixture-building reference. No original game,
Wine/Windows oracle, host hook, input capture, browser, remote box, worker agent,
or security workflow was used.

## Proven native lifecycle

The fixture creates a normal resident private VFS file containing bytes 31–38.
An old public TID 2 issues ReadFileEx for three bytes at offset 1 into retained
old destination/OVERLAPPED storage, then normally exits without an alertable
wait. Its ThreadProc either returns DWORD 0x56800001 or calls ExitThread with
that DWORD. Parent WaitForSingleObject/GetExitCodeThread observe normal
completion, then close the handle.

A documented snapshot at batch 5 settles actual pending Worker retirement.
The saved boundary has no guest CPU Worker and precedes the replacement
CreateThread. Passive observation records actual labeled Worker exit and
terminate-Promise settlement before the guest's `before-new` marker, then a
distinct host Worker initialization using the same cache slot. Both public
CreateThread TID output and guest GetCurrentThreadId report TID 2. There is
no allocator edit, forced TID, fake join, direct host callback invocation,
TerminateThread, or abnormal-exit control.

The new thread's first alertable SleepEx returns zero and cannot deliver the
old completion. The new thread submits its own ReadFileEx into separate
buffers at offset 3; nonalertable sleeps defer it, then SleepEx delivers exactly
one callback on TID 2 with error 0, count 3, and its own OVERLAPPED pointer.
The callback checks its ESP and returns void using ret 12 with arbitrary EAX;
SleepEx returns WAIT_IO_COMPLETION. A second alertable call delivers nothing.
The sequential file cursor remains 6, and ReadFile returns the final two bytes.
The old destination, all five OVERLAPPED DWORDs, and four callback
counter/argument fields remain unchanged throughout. The new thread's exact
DWORD 0x56800002 is observed by the parent, followed by PASS/ExitProcess(37).

| Actual native mode | Old normal exit | Result |
| --- | --- | --- |
| Serial CPU Workers | ExitThread | PASS/37 |
| Serial CPU Workers | ThreadProc return | PASS/37 |
| Parallel CPU Workers | ExitThread | PASS/37 |
| Parallel CPU Workers | ThreadProc return | PASS/37 |

Each original also saves batch 30 with exactly one new queued completion and
batch 50 with one completed callback and a still-live replacement Worker.

## Exact snapshot limitations retained

The initial no-snapshot serial probe reached the old normal DWORD, but twenty
batch-clock Sleep(1) calls did not let host retirement finish. Immediate
CreateThread therefore allocated public TID 3 and the fixture returned
FAIL/254. A signaled thread handle alone does not certify reusable native
storage. The retirement snapshot's documented settle path supplies the
requested quiet boundary; no runtime bypass was added.

Before the concurrent 5672 heap integration changed restore admission, a
serial ExitThread original and its fresh batch-5 continuation both reached
PASS/37. Exact public suffix, every named private field, destination,
OVERLAPPED, all main GLOB, and all actual replacement Worker GLOB matched.
The strict all-MEMM assertion failed at precisely one DWORD:
`WRITER_SESSION + 0x44`, original 2 versus fresh 1. This is the first writer
registration row's endpoint identity (`src/03-registers.wat`,
`writer_cpu_register`), not an APC node or the THREAD_RPC MAIL counter.
`WorkerLink` assigns a process-local endpoint sequence; the original creates
old and new links while the fresh retired-boundary process creates only the
new link. The transport snapshot does not retain that historical sequence.
No bytes, globals, sequence counters, fingerprints, refusals or digests were
masked, reset, weakened or rewritten. This run is not called exact.

A subsequent fresh continuation, against active 5672 source, failed before
public guest continuation with ESHAREDHEAP_IDENTITY:
“Heap restore needs cooperative single-process identity preparation;
Worker/tree adoption is not implemented”. The failed native scope closed;
there was no stale endpoint contact or retry/bypass. The owning producer was
notified on the message board. This additional integration blocker prevented
the planned four-case fresh matrix and eight checksummed native snapshot
negative controls from running. They are **not qualified**. The batch-30
queued checkpoint is saved, but its fresh native continuation is unqualified.

There is no demonstrated cross-incarnation ReadFileEx delivery defect and no
causal production fix/reversion claim. General writer endpoint snapshot
history and the active foreign heap adoption seam were not rewritten as an
APC fix. The 5664 trace-on MAIL 1-versus-2 limitation also remains unchanged.

## Evidence and retained work

Eleven focused checks passed: ReadFileEx (with an authored carrier replacing
the calc dependency), QueueUserAPC, overlapped sync, overlapped lazy park,
native ReadFile retry, native primary state/incarnation, snapshot codec,
refusal allowlist, session preflight, checked-load callers, and CLI Stop
authority/Worker retirement. The current 5664 cooperative resident regression
also passed both fresh continuations with exact final memory/globals and all
nine public FAIL/254 controls. The 19-case matrix was not repeated.

The Node 24 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
attempt failed at callback-census: active foreign producer hashes for
`lib/thread-manager.js:host-file` and `lib/worker-imports.js:host-file`
needed their owner's review. Compilation was cancelled. This was reported
on the board; no foreign review anchor was repaired. A passing full build is
not claimed.

Evidence is in `scratch/runs/native-apc-tid-reuse-20261214T5680/`; result.json
is written last and records the exact final validation/publication/closure
results. `native-originals.json` and the four per-case event logs prove host
identity and join ordering. Earlier failed probes, exact memory differences,
consumption hashes, snapshot inventories and native receipts are retained.

The two new `test/*native-apc-tid-reuse-5680.cjs` files are uncommitted WIP.
They preserve a strict all-MEMM failure rather than accepting a mask; their
native snapshot controls have not executed under the foreign restore blocker.
Own-file patches and fixture recovery instructions are retained with the run.
No existing production files or oracle files were edited. Only this note is
eligible for a notes-only commit; ordinary publication may remain blocked by
foreign host/src13/test-run WIP. No clean-module, Windows parity, CI, or
performance claim is made. Box ID/state/expiry/stop receipt are all null.
