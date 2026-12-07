# LF2 full-coverage observer cost and inherited blit

Run: `scratch/runs/lf2-full-coverage-qualification-cost-and-blit-20261207T0252/`.
Original-game inspection and ordinary guest input serve Windows 98 emulator
compatibility and performance engineering only. This task changes the
qualification observer. The inherited equal-width blit and sprite-test hunks
remain uncommitted; neither their code nor unrelated shared WIP is edited.

## Cost and equivalent encoding

The published 0128 short proof has 2616 crossing events, 536870912 memory
bytes and 4412 mutable globals per instance. The full authentic 8000 ms LF2
window has 2434 export calls plus 60991 import calls: 126850 call/return
events. The original observer fed 1404454305792 bytes (1.27734375 TiB) into
its transcript SHA per short observation, and 68102075187200 bytes
(61.9384765625 TiB) per full observation. Two sides double those quantities.
These are counts from retained evidence, not CPU measurements or elapsed-time
projections. `Buffer.from(ArrayBuffer)` already creates a zero-copy view;
there was no full-memory copy to remove there. It also repeatedly resolved
4412 exported-global names and serialized all their values at each event.

The new `full-state-chunks-sha256-v1` transcript uses an ordered SHA-256 digest
for every 65536-byte memory block, with explicit memory length and block size.
Each event still reads every memory byte. Equal blocks are compared in full
against private immutable/prior-state shadows. When comparison finds a
change (and may short-circuit), a full block copy followed by SHA-256 reads
all bytes of that block. Initial zero blocks are compared against a shared
private zero block and use its known SHA-256. No cache refers to guest
storage. Previously changed shadows are reused rather than allocated on each
crossing. Memory growth or an unsupported block layout fails closed.

Inductively, each cached block digest equals SHA-256 of that block at the
current crossing: equality retains a valid digest; inequality recomputes it
from a complete private copy. Thus the ordered vector is byte-identical to
an independent eager encoder which hashes every complete block each time.
A different memory state changes a block digest unless SHA-256 collides;
this retains the existing cryptographic collision assumption. Every crossing
identity, argument, result/throw and every mutable-global value remains in
the transcript. The global objects are resolved once per new instance, but
their live `.value` fields are read and serialized at every crossing. Both
initial and final snapshot comparisons and the original WARP full hash are
unchanged. Nested calls use the same synchronous observer and are included.

At 512 MiB the ordered digest vector is 262144 bytes per event, a 2048-fold
reduction in memory payload fed to the transcript SHA: 685768704 bytes for
the short observation and 33252966400 for the full one, plus the hashes of
changed blocks, metadata and globals. Native full-byte comparisons remain
mandatory; this is not a claim that full qualification now fits a deadline.
No sampling, dirty-page hints, missing crossings, omitted bytes or omitted
globals are used. The digest version is explicit and consumers reject a
missing or different encoding. The new transcript is deliberately different
from the historical flat encoding and cannot replace a historical proof.
Producer changes continue to invalidate old proofs without repinning them.

## Verification

The maintained focused suite passes all 18 tests. A separately implemented
eager encoder matches the cache for unchanged, sparse, dense, boundary-byte,
reverted and deterministic scattered changes. A real synthetic recorder
fixture reenters an export through a host import, then calls another import.
Its eight crossings match the eager complete transcript. Transient changes
to one byte at a block boundary, an i64 mutable global, and both together
all produce different crossing digests despite identical complete initial
and final states, recorded full WARP hash, clocks and presentations.

The first eager-reference test loaded the tool into a separate JavaScript
realm; its strict array comparison rejected a valid getter signature. That
ordinary test-fixture failure is retained in `focused-initial.log`. The
corrected same-realm reference passes in `offline-fixture-v2/`; no original
was launched by the failed fixture.

The locked full build passes with absolute Node v24.18.1 first on PATH.
Broader regression checks have 270 passes and two stale expected-object
assertions in unchanged `test/test-perf-receipt.cjs`: the production result
now also returns explicit `cpuMetric`, user and system CPU fields. A fresh
task-local fixture in `offline-receipt-fixture-v2/` asserts the exact current
fields (900 user, 100 system, 1000 combined) and passes all 56 receipt tests.
The maintained receipt test, production CPU code and initial failing log
are preserved. This observer change does not alter those return fields.

## Original comparison and publication

The fresh descriptor references the authentic short COMPLETE2320 capture
and exact original named snapshot twins in place. It does not create a new
game recording, source-tree copy, heavy capture or profile. All existing
qualifier producer pins and recorder conditional sources are frozen through
postflight. AoE0244 explicitly owns only its replay consumer/gzip-reader
files, outside this producer set, and declares recorder/transport/scanner/
qualifier read-only; board entries record the coordination.

One finite 900-second queue admits two weighted emulator slots. The focused
fixture runs first, followed by baseline and candidate sequentially, each
with its own 1800-second cap. The observer reads every byte and global at
every original call and return, checks both original snapshot endpoints,
full original WARP hash, and separate host-loop-top and guest-global clocks.
The isolated replay consumes no live input and naturally completes at END.
No failed runtime or closed endpoint is retried.

The sole comparison and maintained consumer **PASS**. Both observations have
digest `d253eced192bf0e42ab768b870828e56e7082c8ddefe5cf4d52d070ee8adeb18`,
2616 events, all 536870912 memory bytes and 4412 globals. Both endpoints and
the original full WARP hash `2488280751:2133694876` match. There are three
presentations, host publications 952800 to 953000 (200 ms), and guest globals
952842 to 953012 (170 ms). All non-transcript observation fields also match
the retained 0128 observations exactly. Its older flat digest is unchanged
and deliberately differs from the new version. Producer drift is empty.

Each observer exits zero, reaches both pipe EOFs, joins and fsyncs its logs
and observation. The outer driver exits zero and is awaited; the board watcher
is awaited. Every tracked PID is absent and both weighted slots are released.
No live input is held. The original naturally reaches END; there is no live
game control/quit endpoint in this isolated replay. No full 8-second
original is launched in this scope. The historical 300-second timeout stays
closed. The 8000..12000 ms benchmark guards remain unchanged, and the short
correctness artifact must still be rejected by all benchmark consumers.

## Recovery and remaining blit requirements

Use `descriptor.json`, `actual-argv.json`, `producer-dependencies.json`,
`immutable-pins.json` and the retained closure receipts in this run. The
immutable modules and capture remain at their original absolute paths and
SHA-256 identities. The exact base source is Git
`a605de0a3d22e6815c23b1b54f6c0bf545aefd3c` plus COMPLETE2320's retained
`little_fighter_2/source.patch.gz`; the candidate uses its separately
retained `candidate-source.diff.gz`. Do not apply a shared-tree patch over
other workers' files. This task's publication patch contains only its tool,
test and note; `relevant-before.diff.gz` preserves relevant inherited WIP.

The inherited blit source remains SHA-256
`27a09b047fdcf44741340b1ffec8001f4baa87f32ec106f365d8a2751683d5a7`
and the sprite test remains
`6eea51efa4ffcce0b66662f8a9850d47e1c9f4cd1a866f04906a22fe85f71a9b`.
Their exact adopted hunk/test recovery remains run2248's
`owned-source-edit.json` and `owned-test.patch`, as described in the 0128
note. Matching exact-twin native V8 TurboFan and SpiderMonkey Ion captures
remain retained. They establish the equal-width arithmetic shortcut, not a
performance result. Full 8000 ms LF2 all-crossing qualification and a
matching second-game optimization variant/proof still do not exist.
Solitaire1656 has an unnamed incompatible module; substituting the LF2
candidate is refused. No qualified two-game A/B batch exists.

The inherited optimization remains unqualified and unpublished. Only a
future explicitly authorized fresh full proof and matching second-game
proof can prepare a worthwhile quiet-box A/B batch. This task creates no
benchmark box. CPU, FPS and box ID/state/expiry/create/delete/stop receipt
are null. Its per-game investigation supplement is excluded from timing
aggregation. Historical 0024 UNKNOWN artifacts, 0128 proof and all failed
scopes remain byte-for-byte unchanged. Final `result.json` is written last.
