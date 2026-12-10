# Heroes III diagnostic-reference builder fix; partial integration

Run: `scratch/runs/heroes3-diagnostic-reference-builder-fix-and-sealed-checkpoint-20261210T2536/`.

Published code fix: `f5c4ca953110f9bafcd27169402f8aefec202400`, followed by
strict pull/push (published merge `2b3759a4f`). This is file-only Windows98
emulator capture-pipeline engineering. No guest or native replay, new CPU
measurement, box operation, prefix rerun or worker launch occurred.

`tools/recovery-document-builder.cjs` builds suite and resume together. Named
diagnostic inputs become identical `kind: immutable-diagnostic`, `evidenceFile`,
`bytes`, `sha256` references in both outputs. Their own bytes go through the
published closure's hash, length, origin identity, bounds, fsync and later
unchanged checks. Historical expected/actual comparisons inside a diagnostic
are retained verbatim rather than interpreted as simultaneous runtime inputs.
No diagnostic is rewritten. Field collisions and malformed references fail.

The published atomic writer and its runtime-pin scanner are unchanged. An
ordinary path pin still scans its JSON even if that file was already retained
as diagnostic evidence. Labels or field names cannot suppress a normal pin;
contradictory live declarations still fail and poison their closure. No
runtime/state pin criteria or filter was weakened.

`test/test-recovery-document-builder.js` uses small temporary fixtures to prove
exact diagnostic preservation, matching suite/resume classification, unchanged
criteria, atomic selection of matching documents and diagnostic bytes,
tamper rejection, collision rejection, and conflicting live pins in both
documents. Ordinary references to a diagnostic still fail on contradictory
contents, whether explicitly retained first or not. Both this test and
`test/test-recovery-metadata.js` pass on Node20.20.2 and the permanent retained
Node24.22.1 executable. The latter also tests five SIGKILL boundaries and prior
generation coherence. `flock /tmp/wine-build.lock bash tools/build.sh` passes.
The current-main build is separate from the frozen capture module. The absent
historical nvm executable path was observed locally; tests used the retained
artifact with the exact engine SHA instead. No guest was started.

The single new2536 integration used the exact2524 `suite-before-archive`
resume/suite/map and permanent sealed2201 endpoints. Its new builder correctly
classified both prior failure scopes in both documents. It retained every
original map declaration and used exact frozen Git origins, with the old2524
resume identity resolving to the preserved successful prearchive copy rather
than the mixed failed current document. The intended publication required an
exact staged full-state proof before atomic generation selection.

That attempt exited1 at 2026-12-10T05:09:38.378Z while scanning its candidate
closure, before any candidate map, staging or inspector execution. Strict
traversal reached the ordinary historical transport pin:

| Field | Expected value |
|---|---|
| Path | `scratch/runs/heroes3-exact-capture-suffix-through2105-20261209T2504/part-052.tar` |
| Bytes | 7659520 |
| SHA256 | `d58f817e5e96aff65198ff98ded301d3bc406a7467812de3c1db342ad0e7a6bc` |
| Declarer | historical2504 `transport-batches.json` |
| Actual | absent; `stat` returned `ENOENT` |

This NEW2536 scope is CLOSED and was never retried. No pin was removed,
reclassified, reconstructed or bypassed after the failure. The exact attempted
builder, candidate resume/suite and log are retained. The planned recovery and
inspection helpers were not executed. No `CURRENT.json`, generation, recovery
map or authoritative suite/resume was published in `unique2536`.
`unique2536/PARTIAL.json`, the run's `partial-integration.json` and final result
all explicitly say continuationReady=false. Candidate draft readiness flags
have no published authority. Full exact file-only recoverability and staging
remain unproved. This task does not claim integration success.

All460 files /508121175 bytes in prior2524 and2528 run/suite scopes were
inventoried before editing, then verified unchanged twice by SHA/length and
fsynced after the failure. Their failed writers, finalizers and drafts were
never executed or modified. Their continuationReady=false results remain
unchanged. No historical or shared evidence was edited. No proof-stage,
temporary closure alias or large copies were created; all necessary saves and
unique evidence remain retained.

The prior actual ORIGINAL and independent RECORD pair through2201 remains
sealed as before: 32 segments /35 genuine publications /374430 crossings /
10078758 abstract guest milliseconds per phase. Own28–31 contain four
publications /44992 crossings /1390257 abstract guestms per phase, with all
eight actual guest closures native0/null/no leaks. All512MiB zeros, eight
instances, live4469 versus canonical4468 globals plus separate depth0,
19 HOST parts /23 chunks, all joins/crossings/input coverage, pixels, genuine
canonical and layer-copy receipts, held mouse1 and exact queues remain pinned
unchanged. This task did not perform a new full-state inspection.

Frozen source `3c265875b259b815b294e4b8f1385f46d04c211b`,419 runtime pins,
canonical `ad3073dd…`, twin `4841eeee…`, map `0004cd25…` and Node24.22.1
are unchanged. Inherited136-publication/five USER timings, prepared-source and
abstract-clock caveats,40-change diagnostic FAIL and prior watchdog continuity
GAP remain unchanged. No capture CPU is presented as prepared performance.
Full2993 /native5d8+5SM /corpus remain incomplete;792 batches /99 segments per
phase remain after2201. New box ID/state/expiry/stop receipt are all null.
Diablo2532 and shared historical evidence were untouched.
