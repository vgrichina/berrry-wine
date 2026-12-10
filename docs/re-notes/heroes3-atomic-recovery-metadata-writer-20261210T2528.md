# Heroes III atomic recovery metadata writer: partial integration

Run: `scratch/runs/heroes3-atomic-recovery-metadata-writer-and-sealed-checkpoint-20261210T2528/`.

`tools/recovery-metadata.cjs` implements bounded, deduplicated transitive pin
traversal and atomic metadata generations. It checks expected hash and length
before memoizing a validated filesystem identity or immutable Git origin,
rejects conflicting declarations, checks origins again before publication,
and refuses reuse after a traversal failure. JSON files expand once; large
files use an 8 MiB hash buffer. File, reference, JSON size, node, depth, total
byte and time limits remain finite. There is no guest or network operation.

Publication writes private files with exclusive creation, verifies SHA and
length, fsyncs each file, performs semantic validation, checks the bytes again,
then writes and fsyncs a generation manifest. A directory rename seals that
generation; an atomic, fsynced `CURRENT.json` replacement selects it. Readers
resolve the pointer once and validate the manifest and all metadata files.
Interrupted private directories or unselected generations cannot mix a prior
resume, suite and map. Prior generations remain available.

Static analysis of the retained first2524 map and exact certificate JSON
models 63,550 old `add` calls for 846 unique paths, including 57,024 `git show`
calls for only 297 unique Git paths. Reading before the visited check implies
17,588,185,589 bytes read; hashing new entries twice implies 20,857,874,615
bytes hashed. Unique file reads would be 3,269,689,026 bytes. These are counts
from the old algorithm, not new performance measurements. The retained log
proves its 900000 ms timeout; it has no per-file elapsed diagnostics. Repeated
Git process launches and file hashing precede deduplication. Sequential
resume/suite writes before closure validation and map replacement explain the
mixed generation after interruption. The failed writer/finalizer was never run.

Fixture tests cover repeated references and hardlinks, hash/length conflicts,
invalid-cache rejection, failed-closure reuse, changed origins, traversal
bounds, semantic validation failures, metadata tampering, and real SIGKILL
at five publication boundaries. Every interrupted replacement leaves the prior
coherent generation selected. The focused test and locked build pass.

The single actual2528 integration attempt CLOSED nonzero before publication.
Its generated resume correctly classified the historical2524 timeout diagnostic
as evidence, but its generated suite still contained an ordinary traversable
pin to that diagnostic. Traversal therefore encountered two historical versions
of the same2524 resume: expected 49478 bytes /
`13ef95e5bd9844b054100ba4f3569a5c66cfcba6011b858f77d40dff3106cc4d`,
and actual-at-timeout 49718 bytes /
`715d22488c6568cb5fe2ba2b62fe1067de872d1ecb2a2af0b40b981548f73caa`.
The new writer rejected the conflict. This is a run-specific builder error;
the exact drafts, source and failure log are preserved without a retry.
No2528 `CURRENT.json`, generation, suite, resume, recovery map or recovery
command was published. Full file staging and executable recovery verification
were not attempted. The drafts' readiness fields have no published authority;
the2528 partial status and final result explicitly say continuationReady=false.

Original2524 result/resume/map/diagnostics and prearchive copies remain
unchanged. Sealed2201 ORIGINAL plus independent RECORD remain at their exact
permanent retained paths; new2528 recoverability is **not proved**. Their prior
35 publications / 374430 crossings / 10078758 abstract guest milliseconds per
phase remain sealed evidence, with all512 MiB zeros, eight instances,
live4469 versus saved4468 globals plus zero depth, 19 HOST parts / 23 chunks,
all joins, crossings, input coverage, pixels, genuine canonical and layer-copy
receipts, and exact held mouse1 / queues unchanged. No check was weakened.

Frozen3c265875b / canonicalad3073dd / twin4841 / map0004 / Node24.22.1 and
136-publication / five USER timing, source and abstract-clock caveats,
40-change diagnostic FAIL and prior watchdog continuity GAP remain unchanged.
The build checks current main separately; it is not the capture module.
Full2993, native5d8+5SM and corpus remain incomplete. No prefix rerun,
guest/native replay, new timing, worker, box creation or archived-box contact
occurred. New box ID/state/expiry/stop receipt are all null. This bounded task
stops with integration incomplete.
