# Native heap snapshot 5700: prerequisite before Worker adoption

This bounded investigation did **not implement native heap snapshot restore**.
It found an earlier reproducible source-execution failure, using one independently
authored public-API Windows 98 emulator guest and actual Node CPU Workers. There
are no operating-system game binaries, host input hooks, Wine or Windows oracle
claims. Evidence: `scratch/runs/native-shared-heap-snapshot-20261214T5700/`.

## Actual public-API RED

The new fixture uses HeapCreate(HEAP_SHARED), HeapAlloc/Free/Size/Validate,
InitializeCriticalSection, MakeCriticalSectionGlobal, Enter/Leave/Delete,
CreateThread, WaitForSingleObject and GetExitCodeThread. Main TID1 takes the
section twice. Native TID2 queues for it; the first main release preserves
recursion one, the final release allows TID2 to acquire and recurse. The guest
checks thread return DWORD `0x57000002`, exactly one entry/completion and free-list
reuse, then exits 37.

`baseline-serial/` and `baseline-parallel/` both pass. The observer asks the
actual initialized Worker for get_current_thread_id, writer_cpu_id,
writer_cpu_row and writer_session_base, and records the unmodified physical row.
Both runs have TID2, CPU1, endpoint1, slot1. These are observations through the
current owned link, not authorization inferred from a snapshot or a public TID.
The original Worker, authority and client actual exits and fulfilled terminate
Promises are retained, including the actual nonzero terminate results.

The same PE and module in `capture-serial-red/`, with `--snapshot-save=8:...`,
fails before a native waiter can be captured:

```
host import shared_heap threw: CS TID differs from its owned import instance
worker thread 1 trapped ...
[Exit] code=254
```

The stack goes through shared-heap-part.operation, run-wiring's per-context
accessor, host-imports.shared_heap, guest-rpc.invoke/serveRpc and the genuine
WorkerLink._onMessage. In the CLI, makeWorkerImports's workerExportsProxy uses
the main instance while workerInstance is absent; native CPU Workers have no
cooperative instance installed in this closure. Thus the participant sees main
TID1 while the native CS call supplies TID2. Replacing that comparison with the
argument's numeric TID would lose actual-CPU ownership authentication.

The CLI still saves at batch 8 after the Worker trapped. Read-only inspection
of that exact file finds **zero WRKR chunks**, no META workers, a manager thread
record in `exited` state, a recursive TID1 owner and **zero waiters**. The heap's
holder metadata still lists TIDs1/2. This file is not a successful live native
waiter checkpoint. The failed scope ended; its endpoints were never contacted
again. The evidence retains the whole raw snapshot and log, not just the error.

## Separate actual native restore guard

A separately authored dormant variant delays the native thread's CS entry.
`dormant-source/` stops immediately after saving batch 8, with a heap-bearing
process, recursive main owner, **one actual native Worker and one WRKR chunk**.
There is deliberately no waiter claim for this boundary.

`dormant-fresh-guard/` boots a fresh process against this exact PE and snapshot.
It fails with `ESHAREDHEAP_IDENTITY`: "Heap restore needs cooperative
single-process identity preparation; Worker/tree adoption is not implemented".
No replacement CPU Worker is created and no restored guest suffix executes.
This confirms the existing guard on a real native source, independently of the
earlier active-waiter failure. It does not qualify late-failure Worker rollback.

## Required implementation boundary

Native heap imports first need an owned physical-Worker/endpoint/CPU-row binding
to the manager's logical process/session/thread incarnation, carried by the
actual broker lifecycle. Numeric guest TID, host PID, copied snapshot identity
or extra unchecked callExport fields cannot establish that binding. Preserve
RestoredWriter5696's separate admission test/helper and its reported unsupported
callExport admission contract; none of those files is changed here.

Then the restore transaction must validate all saved parts and the complete CPU,
retired-actor and CS owner/waiter/grant census, create dormant fresh Workers,
authenticate their registrations, prepare the explicit identity bijection and
install identity plus heap before guest execution. Later-part/digest/commit
failure must undo the fresh authority and new Worker links, with actual joins,
while leaving old peers and retired Workers untouched. The current prepare
phase runs before snapshotCreate, and rollback has no Worker-creation undo hook;
removing the guard alone cannot supply this ordering or cleanup.

No runtime source, refusal allowlist, coverage classification or producer review
was changed. The new helper and test remain **uncommitted WIP**, with recoverable
new-file patches in the evidence directory; `--capture` remains RED. Only this
prerequisite note is intended for commit. No old source anchor is rewritten.

Focused validation includes the existing 5672 cooperative runtime/rollback and
external-peer test, 5656 strict core, allocator/REP, global/threaded CS,
codec/refusal/session preflight, authority/caller/retirement and 5664 resident
APC checks. All those runtime commands pass. An initial harness run used a Unix
socket path that was too long and failed with ECONNECTION; its scope is closed.
The subsequent 5672 runtime passed, but the outer artifact rename failed with
EXDEV. The already-closed run's artifacts were compressed losslessly, copied,
verified and collected without rerunning that runtime. These are retained
harness failures, not native restore successes or hidden regression passes.

The existing 5680 no-heap native serial ExitThread scenario also completes its
original and both fresh runs at guest37, with its normal old-Worker retirement
and actual joins. Its public fields, callback destination/order, main globals
and Worker globals pass. The retired-boundary continuation still differs in
exact raw MEMM: one byte in WRITER_SESSION at offset `0x44`, original 2 versus
fresh 1. The pending-boundary continuation's raw MEMM is exact. The complete
byte differences and raw hashes are retained in
`noheap-exact-raw-memory-diff.json`; there is no mask or all-MEMM parity claim.
Two earlier inner-admission attempts launched no guest runtime.

The final Node24 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
passes. All runtime sources and the supplied base module are byte unchanged
against the task's initial pins. All five retained real-Win98 oracle text files
remain byte identical to Git. No own producer review needs updating because no
runtime producer changed. This does not claim a clean shared checkout or CI.

Live queued-waiter restore, all-TID3..16 incarnation/reuse controls, forged CPU
or endpoint census, reserved grant restore and native late-failure rollback
remain unqualified. There is no restored public-heap/callback/destination
comparison, all-MEMM/GLOB equality claim, mask, normalization or fingerprint
weakening. The existing physical writer endpoint raw-memory difference remains
open. Child-tree support and external-heap refusal policy remain open. No CI,
performance, browser or Windows parity claim is made; no remote box was created.
