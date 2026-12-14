# Authored native TLS deadline state (5652)

This task adds passive, opt-in diagnostics for authored Windows 98 emulator
guest TLS/thread state. It makes no production TLS, readiness or scheduling fix.
Evidence: `scratch/runs/native-tls-deadline-state-20261214T5652/` (ignored).

The retained 5640 `final-native5548-parallel-2-true` log reaches its existing
30-second limit after creating the reused public TID 2. Its final scheduler
record is active and sleeping. The old log has no readiness/wait/TCB memory
capture, so its cause remains unknown. Historical 5592 is also unresolved.
The proven 5624 fixture lost update does not explain either timeout.

## Diagnostic boundary

`--authored-tls-deadline-state=/absolute/config.json` is default off. The
maintained 5548 harness creates the config only with
`TLS_DEADLINE_STATE_5652=1 TLS_CASE=parallel-2-true`. It preserves the authored
PEs, 30-second CLI limit and 40/50-second native deadlines. No control server,
eval interface, Worker request, guest barrier, guest execution, snapshot settle,
clock advance or change of parallelism is introduced.

At the existing limit check, before retirement, the CLI captures at most 64 KiB
once and keeps a nonzero exit. The metadata is limited to 8 KiB and accepts only
byte-exact regenerated authored fixtures with pinned consumed EXE/module bytes
and source file hashes. Callers cannot supply memory ranges. Fixed ranges come
from the authored fixture: rows, readiness flags, failure/done/gate/summary,
dynamic slot, latest handles/public TIDs and last queried DWORD result.

The capture uses the raw local instance's read-only exports. The ordinary CLI
export facade synchronizes service-clock accounting, so it is deliberately not
used. Service ledger words are loaded atomically without flushing instances.
The main PC/ESP/yield/wait fields and main scheduler record are included, with
Worker ownership, lifecycle, cached PC/yield, sleep deadlines and parked waits.
Wait-object inspection reads existing local records/table words without polling
or consuming a wait. Private current Worker PC/ESP/TCB, unpublished owner/ref
counts and per-TID guest results are explicitly unavailable. Scheduler TIDs are
distinct from public guest TIDs; only authored handle/TID observations associate
them. Older handles overwritten by a later fixture round remain unassociated.

Two independent fixed-range reads report changes. Equal reads do not establish
an atomic process snapshot; Workers continue running. Cached completed replies
are explicitly distinguished from current state. No Promise, function, buffer
graph or whole thread object is serialized.

An optional preload hashes reads of a fixed source allowlist plus at most the
declared authored input/module files. Final helper receipts distinguish CJS
source consumption from other file reads. The earlier controlled-case observer
records file-read hashes without that phase distinction; those receipts must not
be represented as a complete loaded-source attestation. File hashes checked by
the capture itself are labelled separately from actual source-read receipts.

## Verification and one controlled case

The independent small never-ready PE has a fixed 2-second CLI limit. Its real
Worker writes `56520002`, sleeps forever, and the main writes `56520001` then
waits on that thread. The capture retains `[56520001,56520002,0,0]`, a real main
thread waiter and the still-owned sleeping Worker. Capture ordering precedes
that Worker's actual exit; exit status remains 1, both pipes reach EOF, and
actual Worker exit plus terminate-Promise joins are retained. Exact in-memory
removal of the limit seam fails specifically for the missing diagnostic.

The successful small PE exits 37 with diagnostics enabled and disabled; neither
emits a deadline capture. Final diagnostics controls, the CLI Stop boundary,
legacy CLI exit diagnostics, checked load-PE callers and the locked Node 24
build are recorded in the result. Initial forced-fixture verification failed
because an unset `_stopping` property was incorrectly required to equal false;
the corrected assertion uses the actual stopped state and preserves unknowns.
That failed scope and an evidence-patch writer's normal git-diff exit-1 handling
error remain retained; neither is a guest timeout cause.

Exactly one NEW native 5548 `parallel-2-true` case ran. It consumed the same
authored PE (`714baff308b87382f8cd3cedf0f9a7e1ea86e2ad0c6bf2aecd0b12b3df919712`)
and final 5640 module
(`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`).
It passed with `5548:PASS`, guest exit 37, 16 labelled guest Worker exits and
terminate-Promise joins, actual process close and both pipe EOFs. The diagnostic
failure branch did not execute. Subsequent helper-only passive-read refinements
were tested with the short fixture; the native case was not repeated.

This positive observation does not fix or erase the retained 5640/5592 failures.
Cause investigation stops here. No production/fixture repair or all-regressions
green claim is justified, and inherited 5592/5624/5640 WIP remains byte unchanged
and uncommitted. Only this diagnostic's own paths are eligible for a local
commit; normal publication status is recorded separately in `result.json`.
No CI, performance, clean-module or Windows-parity claim is made. No browser,
original game, remote box or deployment was used. Box ID/state/expiry/stop
receipt are all null.

## Final build disposition

The first Node 24 locked build passed. A later wrapper invocation mistakenly
reused its receipt directory and was refused before launching a build; its
wrapper logs replaced the first wrapper logs, while the original successful
native receipt remains. A fresh final-source locked build then failed the
snapshot-coverage gate on concurrently owned HeapState5656 edits in
`lib/shared-heap.js` (`processes`, `tids`, `destinations`, `remap`, `threads`,
`waiters`). This task did not edit or review that implementation. The failure
was reported on the board. Own final focused gates pass, but the failed required
build prevents an own code commit. Diagnostics remain uncommitted WIP; no stage,
commit, pull or push is performed on that failing gate. Inherited feature WIP
remains separate. The final result records any subsequent owner resolution.

## Author continuation (5864)

The released fixture readiness, diagnostic and deterministic TID-reuse repair
are adopted together by 5864. The earlier WIP/publication disposition above is
historical. Current staged-source checks, fixture cleanup implementation and
remaining limits are recorded in [the completion note](tls-fixture-completion-5864-20261214.md).
