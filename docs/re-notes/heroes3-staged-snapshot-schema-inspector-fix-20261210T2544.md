# Heroes III staged snapshot schema inspection (20261210T2544)

This task fixes file-only inspection of retained Windows 98 emulator snapshots.
It performs no gameplay, guest/native replay, performance measurement, endpoint
contact, or box operation. The capture runtime remains frozen at
`3c265875b259b815b294e4b8f1385f46d04c211b` with its original 419 source pins,
module `ad3073dd…`, snapshot twin `4841eeee…`, region map `0004cd25…`, and
Node 24.22.1. The maintained build is separate from that runtime.

The maintained `tools/snapshot-state-inspector.cjs` reads `MEMM` through the
production format reader. It uses the production `wasm-state.PAGE` (4096),
checks the bitmap, payload length and page count, and hashes every page,
including absent zero pages. A single `GLOB` JSON matrix follows the ordinal
order of `META.instances`; retired instances may share a TID. HOST identifiers
are chunk IDs, followed by a NUL-terminated integer version header, production
`decodeHost`, and the graph codec. The inspector validates the complete part
set and schema digest, and exposes explicit HOST decoding options. Unsupported
parallel-worker/tree states fail closed. No guest module is instantiated.

Small fixtures use the real serializer and a tiny real module. They cover
zero/nonzero pages, two instances with i32/i64/f32/f64 globals, typed arrays,
Map/cycles/resource tokens/file paths, missing/duplicate/invalid chunks, HOST
framing, matrix/value errors and container corruption. Node 20 and retained
Node 24 fixtures and the locked build passed. The fix is published in
`f5733c7bd`.

Before integration, the complete new inspector was audited against all 16
retained endpoint files for indices 28–31 in ORIGINAL and independent RECORD,
and the complete chain path graph. It compares all eight instance vectors,
every typed word of 4469 live globals against 4468 saved globals plus separately identified
zero run depth, full 512 MiB memory, 19 HOST parts and 23 chunks, exact
recorded queues and actual layer-copy receipts. Recorded JSON omits
codec-preserved `undefined` queue fields; canonical chunk comparisons retain
the complete codec representation. The new stage creates all hardlinks before
identity fingerprinting and uses one temporary alias directly into its mapped
tree. The closed 2540 inspector and all other failed sources remain immutable
and are never executed.

Evidence is in
`scratch/runs/heroes3-staged-snapshot-schema-inspector-fix-20261210T2544/`.
`schema-audit.json` and `complete-inspector-audit.json` retain the schema and
whole-inspector audit. Recovery uses the published atomic metadata builder,
with the exact 2524 `suite-before-archive` source and permanent 2201 endpoints.
All 986 original pins, 721 installed 2504 inputs and 988 exactly reconstructable
gzip objects remain required. The 53 disposable container declarations retain
the explicit caveat that absent tar bytes are **unverified**. Ordinary runtime
pin rejection and unknown-role rejection remain unchanged.

The new immutable generation is selected only after executable candidate
recovery and staged full-state inspection succeed. `CURRENT.json` binds one
versioned generation and SHA-256 manifest; the published builder fsyncs its
files and directories. The `recover.cjs verify`, `stage NEW_ABSOLUTE_DIR`, and
`resume` commands are file-only. Resume reports index 32 at batch 2201 and
requires review of new continuation helpers before any later gameplay scope.

The original 136 publications, five USER windows, abstract-clock/source
caveats, 40-change diagnostic FAIL and prior watchdog GAP remain unchanged.
The paired capture remains a partial 32-segment chain through 2201, not the
full 2993 window, native 5+5 measurements, or a completed corpus entry.

NEWunique2544 successfully selected
`scratch/perf-suite/heroes3_demo/unique2544/generations/v1-proved-sealed2201`
after the staged proof. Its recovery map contains 1417 exact file pins. All
986 original entries and all original suite/resume criterion values were
checked before selection. `candidate-recovery-proof.json`,
`stage-atomic-selection-proof.json`, and `integration.json` retain the proof
and publication ordering. The original 502 protected files plus the entire
2540 partial scope (559 files total) remain unchanged.

The selected executable `verify` and file-only `resume` commands passed.
Cleanup verified all 1422 staged files against permanent origins, selected
metadata or exact Git objects before removing the owned stage. Necessary
saves remain in their original permanent locations. No box was created;
box ID, state, expiry and stop receipt are all null.
