# Populous frontend consumption before release, 6112 — 2026-12-14

The maintained controller now has a default-off `requireFrontendAck` option.
When enabled, ordinary up requires authenticated same-instance/same-down
sequence type5/action1 consumption and an ordered callback entry/return pair,
with the literal branch result: BYTE flag0x40 clear means DWORD screen2 and
index unchanged; set means screen20/index2. Physical DirectInput down alone
cannot authorize release. A bounded acknowledgement timeout reports failure
and attempts exactly one ordinary up for neutral cleanup. Close is idempotent;
it restores only its own publication hook. No emulator API policy changes.

This is emulator guest-input compatibility. Guest inspection only learns
emulator requirements, never real-user capture. Read with
[6108](populous-frontend-queue-cause-6108-20261214.md),
[6088](populous-frontend-activation-6088-20261214.md),
[6080](populous-activation-cause-6080-20261214.md) and
[6064](populous-byte-mode-menu-6064-20261214.md).
The 6108 local commit is `d58fed44c282c30d9599448a88bae166ea66ef23`;
its one native scope was publication only. The actual historical second raw
record, mouse-up return, poll-return and activation check remain UNKNOWN.
This task does not relabel that history.

The new independently authored checked PE has an actual DI producer and a
separately scheduled frontend. Renderer relative motion is consumed to320,143
and the frontend stores its current hit before down. With frontend scheduling
withheld, the DI worker acknowledges down and enqueues it. The same maintained
controller then sees a publication of that physical state. The old release
predicate sends up, allowing both raw records into an N=2 snapshot; completed
mouse returns set then clear bit1, and the callback count is literally zero.
With the acknowledgement option, no up is sent at that boundary. The frontend
captures N=1, consumes down through latch0x20/hover/enabled type5/hit/action1,
calls its indirect callback and returns before ordinary up. Physical up,
frontend up and neutral input follow. No fixed extra hold authorizes release.
The withheld-boundary publication is deliberately supplied through the real
renderer observer; it is labeled synthetic, not an actual CLI publication.

A separate executable snapshot-count control admits up after capturing N=1.
The first poll consumes only down, leaves head1/tail2, and activates once;
the next poll consumes up. The budget never extends to the newly queued record.
The new snapshot matrix runs on actual initialized public TIDs1–16, with
checked `load_pe`, both flag branches, both-before-poll and concurrent-arrival
controls. Nonzero neighboring BYTEs remain unchanged. The unchanged6088 test
supplies its22×16 type/readiness/geometry/stale-latch/width cases and literal
nonzero unchanged-index branch. New disabled-input OFF/ON/default runs include
the controller and observer and compare the entire512MiB, all16 register banks,
API counters and ordinary production service clock after exact hook/count-slot
retirement. No guest-state writes after setup, forced calls or clock override
are used by the observers/controller.

Repeated read-only fixture receipts retain eight sites and at most32 records,
with overflow failure, actual TID/PC/ESP/order/cycle/publication, checked code
bytes and the correct callback argument/return stack. Callback return is a
completed call landing; its top stack item is the tile, not a return PC.
Consumed action clears held mask5, so a clear post-action mask is not evidence
of failed down delivery. These fixture receipts do not certify original-site
coverage. The original plan uses the eight actual sites specified by6108:
4f66a0,4f68a0,4f67c4,49a922,49d487,49d996,428c60,49d9aa, with repeated
ordered records and the same cap. Generic stack workspace is never a caller PC.

`test/test-populous-frontend-release-6112.cjs`, unchanged6088 and6048 focused
controls, the checked LoadPE caller gate and flocked full build passed locally.
Evidence is only `scratch/runs/populous-frontend-release-20261214T6112/`.
Early authored failures (missing COM-thunk initialization, missing host input
bridge, and wrong synthetic exclusive-source publication) remain retained.
They are harness authoring failures, not emulator API defects.

No original is admitted at this code commit. The authorized maximum is one,
after the corrected actual CLI gate and eight-site receipt binding qualify,
using immutable LOCAL committed main bytes and a separately recorded module.
The final admission, destination review, publication and native closure results
belong to this run's `result.json`. A callback branch and balanced release are
separate from a fresh interactive destination; screen20/index10 or a white
NEW GAME label cannot qualify one. Stop at the first destination review.

All rejected5348/5216/5248/4696/2928/SlaveZero continuations and exact cleanup
paths, especially `/tmp/tls5624-board-read.txt`, remain untouched, as do
physicalzzz1a/zzz2, Caesar's unknown exec-service143, PocketTanks and all parks.
No agents/workers, Python, Wine, Telegram, Chrome, remote box or deployment.
Box ID/state/expiry/create/delete/stop receipt/watchdog are null. No CI,
performance, Windows, clean-module, audio, gameplay or ordinary-pacing claim.
