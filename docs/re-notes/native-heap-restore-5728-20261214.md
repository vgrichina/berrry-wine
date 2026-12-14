# One native heap Worker restore (5728)

This implements the bounded Windows 98 emulator heap/thread case: main TID1
owns a global critical section recursively twice and one live native CPU
Worker, public TID2, is queued on it. There are no child processes or external
heap participants in the captured process. This is compatibility work with an
authored PE, not security work or host input capture.

Evidence: `scratch/runs/native-heap-restore-20261214T5728/`, with `result.json`
written last. The initial source was
`55994805042c687770c20ec7db725e3cbc199ddf`; exact consumed file/module hashes
are retained. The module is
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`.

## Implementation

The heap participant checks the saved native descriptor against the prepared
thread graph, source namespace and participant births. It stages the existing
authority transaction with fresh process/session/thread incarnations. Before
commit, it asks the newly owned WorkerLink for its actual instance exports and
checks public TID/process, physical CPU row, custody, endpoint and slot against
the restored manager record. The 5716 issuing-import mailbox and validation
remain in force; optional generic `callExport` fields grant no authority.

The fresh Worker's existing init mailbox closes over its new actual instance.
Adoption restores logical CPU globals, rebinds the writer row to that physical
endpoint and announces registration on its owned transport. Old sockets,
Workers and links are never restored from serialized heap state.

On a failed transaction, the session first stops and joins the links created
by restore, then undoes authority participants and restores boot memory,
globals, host parts and session state. The generic skipped-root state checkpoint
also removes serialized fields introduced by a failed restore. The later-commit
control exposed `_runningThreadHandle` surviving rollback as `0` when it had
been absent at boot; the retained causal failure and fix establish this need.
Construction wiring remains preserved.

## Validation

`postbuild-serial` and `postbuild-parallel` each use one case. Capture has one
live WRKR chunk, an owned heap namespace with TID1/TID2 births, owner recursion
2, and queued native TID2. The original process completes and every observed
Worker exits and joins before the fresh process starts. Both continuations
return guest 37. HeapSize/Validate, allocation contents, free/reuse, recursive
CS ownership, sole-waiter FIFO, public thread IDs and DWORD completion agree.
Final public memory and API-suffix SHA-256 values are retained, together with
an exact logical comparison of every heap byte, allocator field and CS actor.
Process/session/thread incarnations are fresh.

Raw memory is compared separately without masks. Both final cases retain a
one-byte difference at `THREAD_RPC + 300`, `02` to `03`, in
`raw-memory-diff.json`; raw sparse images and source snapshots are retained.
The endpoint counter is process-local: its numeric value happens to be `1`
in both these boots, while PID/start-token/Worker transport identities differ.
No endpoint value is forced. The separate no-heap native reuse regression also
retains its unequal raw memory hashes and binaries without claiming raw
equivalence. Logical/public equivalence does not imply physical equality.

Seven controls run in each mode: omitted waiter, duplicate waiter, wrong
waiter incarnation, wrong holder birth, foreign actor namespace, missing host
part, and later participant commit failure. The last occurs after both heap
installation and another participant's commit; rollback undoes both. Controls
verify all memory, original globals, registry digests, loaded session state,
heap registration/authority, fresh Worker wiring and actual joins before guest
execution. An independently owned peer retains its allocation bytes and
recursive CS throughout every failure.

The focused suite passes 19 commands, including cooperative 5672
original/fresh/exact-state/rollback, heap/context, codec, refusal, CLI retirement
and checked load-PE callers. Actual native 5716 serial/parallel issuer tests
retain all 11 controls; ordinary 5700, no-heap native original/two fresh runs,
5708 QueueUserAPC and 5720 alertable wait serial/parallel pass. The required
Node 24 `flock /tmp/wine-build.lock bash tools/build.sh` passes. Exact reversion
of this task's heap-adoption hunk restores the old guard failure against the
current live-worker capture; the implementation is restored with exact SHA
verification.

## Retained failures and limits

Initial attempts are preserved: a relative EXE path failed fingerprint
validation; a readExports return-shape mistake failed commit; probe assertions
needed VFS boot canonicalization, process-local endpoint interpretation and
zero-authority handling for preflight failure. The genuine late-commit
registry rollback failure is retained, including the first field difference.
The first full build failed because two new transaction-local Sets lacked
snapshot coverage classification; those own entries are now transient by
construction and the full build passes. Earlier diagnostic memory-diff
addresses used the wrong sparse-page size; final comparisons use the codec's
PAGE constant and assert complete parsing. No earlier failed scope is relabeled
as passing or contacted after closure.

This qualifies one native TID2 and main TID1 in an owned process. Multiple
native heap participants, child trees and external-participant policy are not
qualified. ThreadManager and its APC seams, all foreign producer anchors/WIP,
and the five retained Win98 oracle texts are preserved. No new Windows oracle,
Wine run, browser, original game, remote box, deployment, performance result,
clean-module claim or CI result is asserted. Process discovery is sampled,
not a complete fork census; aggregate observer gaps remain explicit.
