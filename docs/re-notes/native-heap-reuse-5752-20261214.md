# Restored native heap participant retirement and replacement (5752)

This adds public lifecycle coverage for Windows 98 emulator guest heap/thread
compatibility. The authored PE uses no game binary, host input, Wine reference
or security workflow. Production behavior was already correct; this task makes
no production change and has no production reversion claim.

Evidence is `scratch/runs/native-heap-reuse-20261214T5752/`; `result.json` is
written last. Run with Node 24 and a built module:

```sh
HEAP5752_OUT=/absolute/evidence/destination node test/test-native-heap-reuse-5752.cjs
```

The fixture creates a shared system heap, retains a 64-byte allocation and a
freed 24-byte hole, and makes its critical section global. Main TID1 owns it
twice; actual native TID2 is queued when the batch-8 snapshot is saved. The
original continuation and a fresh process loading that exact authored PE and
pending-CS snapshot both complete the same path, in serial and parallel modes.

The old native thread enters/leaves the retained CS recursively and exits
normally with DWORD `0x57520002`. A save-only checkpoint at fixed batch 48
settles its actual Worker retirement before the next public `CreateThread`.
This is the released-slot selection used by the existing 5680 native reuse
fixture. The checkpoint is never restored, and no private ID, allocator
counter, scheduler state or transport credential is edited. Passive observations
require actual Worker exit and terminate-Promise join before replacement
`CreateThread`, and the checkpoint has no live WRKR chunk.

The public allocator selects TID2 again. The replacement has a new thread
handle, heap birth, Worker and endpoint. It reads the retained bytes, uses
HeapSize/HeapValidate, allocates/frees/reuses the original hole twice, enters
and leaves the same CS, writes its own sentinel and returns DWORD
`0x57523702` through the normal ThreadProc return. The old public handle remains
queryable before, during and after replacement completion; its internal alias
keeps the original DWORD and closes successfully. The new handle first reports
STILL_ACTIVE, then its distinct completion DWORD and successful close. Final
HeapValidate succeeds with no orphan owner, grant or waiter; the allocation
and CS are then released, with another successful whole-heap validation.

Read-only authority exports retain the actual old and replacement identities,
allocator fields, all heap bytes, and CS state. A completed scheduler record
retains its birth until normal slot reclamation. After reclamation the current
authority census contains the replacement birth and excludes the old one.
Neither retired participant owns a CS or remains queued. Using the current
owned client and the existing sharedHeap actor field, an actual old birth is
rejected with ESHAREDHEAP_IDENTITY after replacement registration. This never
calls a retired Worker, old mailbox or stale endpoint, and adds no API.

Four independently checksummed snapshot controls alter guest-owned expected
old completion, expected new completion, expected byte checksum, or the public
replacement branch. Each reaches guest FAIL/254 in each mode. The early old
completion control omits the later save-only checkpoint because it exits
before that batch; the other controls retain the ordinary checkpoint.

Every observed original physical Worker exits and joins before the fresh
process starts. Adoption compares all main globals, adopted Worker globals and
Worker JS state, plus every logical heap byte/field. Fresh process/session and
thread incarnations differ. Raw sparse memory is scanned byte for byte with
no masks: the retained one-byte difference is the RPC sequence byte at
THREAD_RPC + 300 (`02` to `03`). Binary images, complete globals and differences
are retained separately from physical endpoint metadata. Raw memory equality
is not claimed. A read-only post-adoption Worker SNAP also advances its normal
mailbox sequence; that command and the saved Worker state are observations,
not an alternate guest continuation or authorization mechanism.

The focused checks cover 5728 single-native heap restore and all seven rollback
controls in both modes, 5716 issuing actors and eleven validation controls in
both modes, cooperative 5672 original/fresh/rollback, shared heap/state transfer,
CS/worker imports, codec/refusal/preflight, named-event lifecycle, CLI retirement,
native-primary state/checked PE loading and caller checks. Native 5708 serial
and parallel runs additionally check normal native TID reuse and old Worker
exit/join ordering. The required Node 24 PATH locked build is recorded with
its actual source and module hashes. These are local results, not CI or Windows
parity claims.

Earlier closed scopes are retained honestly. Two initial public guest37 runs
created TID3 while old Worker retirement was still pending: Sleep and synchronous
HeapValidate calls on a batch clock do not certify physical Node event delivery.
The initial observer incorrectly required old-birth removal in that legitimate
nonreuse case. The save-only checkpoint correction follows the existing 5680
fixture; it is not a production fix. Another observer incorrectly counted the
restored thread as a new public CreateThread call; fresh restore has only the
replacement call. An early old-completion control correctly reached guest254
but returned CLI3 for its unsatisfied future save request; the final control
does not request that unreachable checkpoint. Admission75 attempts launched
no runtime. No earlier failure is relabeled or contacted after closure.

All runtime scopes use finite primary and cleanup deadlines, process-group
supervision, nonblocking acquisition of all three weighted emulator slots,
RAM/disk admission, actual process close/both EOF, and observed physical Worker
exit/terminate joins. Process discovery remains sampled, not a complete fork
census. Five Win98 oracle families and all foreign WIP/frozen/rejected paths
remain untouched. No remote box was created: box ID/state/expiry/stop receipt
and remote watchdog are null. No browser, original game, deployment,
performance, clean-module or external-publication result is inferred.
