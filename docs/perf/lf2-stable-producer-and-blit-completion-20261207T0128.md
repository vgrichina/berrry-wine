# LF2 stable producer and inherited equal-width blit

Run: `scratch/runs/lf2-stable-producer-and-blit-completion-20261207T0128/`.
Original-game state inspection serves Windows 98 emulator compatibility and
performance engineering. The equal-width optimization remains uncommitted WIP;
this task publishes only a concrete qualifier dependency correction.

## Historical proof and current dependencies

The 0024 result, emitted comparison and `producer-drift.json` are preserved
byte-for-byte. Its two observations matched all 512 MiB, all 4412 globals,
2616 import/export call/return events, both endpoints and three presentations.
Original host publications advanced exactly 200 ms; guest globals advanced
exactly 170 ms. Current consumption of that historical artifact remains UNKNOWN
because its recorder pin changed after emission. It is not repinned or relabeled.

The new task retains published clock correction `f7c4f81b1` and gzip budget
change `b4a1604a0`. The existing producer list omitted
`lib/cli-child-observation.js`, which `native-proc.cjs` unconditionally loads
when the supervisor imports it. Its exported `processIdentity` delegates to
that module; this Linux supervisor uses separate token/stat routines rather
than calling that export. The module's initialization still executes during
supervisor loading and was absent from the source pins. The correction adds
that one file to the existing list. A focused generated fixture requires its exact pin, rejects
missing and altered pins, and verifies the restored proof. No alternate
provenance framework or recorder edit is introduced.

`producer-dependencies.json` records actual loaded local modules after original
preflight and supervisor loading. None lies outside the corrected producer list.
The qualifier pins recorder source but does not execute recorder/gzip/scanner
paths during replay. Those conditional sources are separately frozen in the
task evidence. Board coordination requested a reader freeze from AoE0136;
it closed with unchanged sources, and successor AoE0208 explicitly acknowledged
the read-only recorder/qualifier freeze.

## Authorized new comparison

The new descriptor references the authentic COMPLETE2320 S4765..4766 capture
in place, including the original start/end snapshots and source manifests.
Its control and candidate snapshot twins remain respectively
`d85f1d97f8665ccee33272eff032e9cec720c7e4123c22b4abf1063c3d4817b0` and
`2411c31872ba635cfd8e8774f1311aec15b255a478fd2a98ebaffebfc12e1fda`.
It uses the corrected current immutable producer identities; no historical
capture or module is changed.

One finite 900-second queue admits two weighted emulator slots. The generated
focused fixtures finish before the original baseline starts; candidate follows
baseline, each with a separate 1800-second limit. Every import/export call and
return hashes complete memory and all mutable globals. Both actual snapshot
endpoints, full original WARP hash, source identities and independent clock
axes remain mandatory. No synthetic clock, loose replay or reduced guard is
used. Isolated replay has no live input or game control endpoint; it naturally
returns at END. No new game recording or heavy capture/profile is written here.

All 16 focused tests and 136 benchmark regression tests pass. The locked full
build passes under absolute Node v24.18.1, with Node24 first on the build PATH.
The inherited DirectDraw file remains at SHA-256
`27a09b047fdcf44741340b1ffec8001f4baa87f32ec106f365d8a2751683d5a7` and
the sprite test at
`6eea51efa4ffcce0b66662f8a9850d47e1c9f4cd1a866f04906a22fe85f71a9b`.
Only their inherited expression/test addition is adopted; no other hunk is
owned or published.

## Recovery

Use the retained exact modules and inputs in place. The original source is Git
`a605de0a3d22e6815c23b1b54f6c0bf545aefd3c` plus COMPLETE2320
`little_fighter_2/source.patch.gz`; the candidate uses its separately retained
`candidate-source.diff.gz`. Their hashes and original paths are in the new
descriptor. `owned-source-edit.json` and `owned-test.patch` in run2248 identify
only the inherited optimization and sprite-test addition. Do not apply a
whole shared-tree patch over this checkout.

The task's `relevant-before.diff.gz` records the relevant Git delta before the
new comparison. The publication patch records only this task's tool/test/note.
`actual-argv.json`, supervisor receipts and closure records retain the exact
finite execution commands. After a successful comparison, verify its retained
artifact without executing another guest:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/perf-crossbuild-qualify.cjs verify-correctness scratch/runs/lf2-stable-producer-and-blit-completion-20261207T0128/comparison/correctness.json
```

A later producer change may make that consumer refuse; do not repin the proof.
The failed historical full-runtime scope stays closed and must not be retried.
Any future runtime requires its own explicit authorization and finite scope.

## Completed outcome and optimization blocker

The sole new comparison and its maintained consumer **PASS**. Baseline and
candidate observations are identical: crossing digest
`83580f0837df0528b5e027dc2ad7d63cb1057385e8ffb1e9bac0c99c76a484a9`,
2616 events, all 536870912 memory bytes and 4412 mutable globals at every
import/export call/return, both exact snapshot endpoints, original full hash
`2488280751:2133694876`, one run and three presentations. Guest globals are
952842 → 953012 (170 ms); validated original host publications are
952800 → 953000 (200 ms). Producer drift is empty. The historical 0024
artifact/result remain unchanged and UNKNOWN.

Each observer exited zero, reached both pipe EOFs, joined and fsynced its
observation/logs. The outer driver was awaited with exit zero and no leaks;
its watcher was also awaited. All tracked child PIDs are absent and both
weighted slots were released. No failed runtime was retried or closed endpoint
contacted. Reused transport files remain unchanged; the task's small evidence
gzip writes complete synchronously and are fsynced before final metadata.

The retained matching x64 native captures are V8 15.7.57 TurboFan and
SpiderMonkey C158.0 Ion for these exact modules. In V8, candidate offset
0x2956 compares widths and branches at 0x295a to subtraction at 0x2994,
skipping horizontal multiply/divide at 0x296d/0x2989. In SpiderMonkey,
0x4ad/0x4b0 selects subtraction at 0x4b6..0x4bf or the original ratio ending
at 0x4e5. Vertical division, pixel-helper calls and stack traffic remain.
V8 size stays 12096 bytes; SpiderMonkey grows 1868 → 1888 bytes. These static
facts establish the intended path, without establishing a performance gain.
Historical 11700-case / 26515-call pixel coverage remains inherited evidence,
with its original attribution; it is not presented as a fresh test here.

Offline admission/audit of the full authentic named LF2 replay preserves
S4756..4796, 40 runs, 8000 original guest milliseconds, 142 presentations,
2434 exports, 60991 imports and 126850 call/return crossing events. Its
retained strict control/candidate V8/SM endpoint results still match. They
are inherited endpoint checks, not a new full-crossings qualification. The
historical full baseline hit its 300-second deadline with SIGTERM and emitted
no proof; that process scope remains closed. The new short artifact is
explicitly rejected by the benchmark consumer as wrong-purpose. It cannot
qualify this longer window, and the 8000..12000 ms guards remain unchanged.

The second corpus inspected is the authentic Solitaire1656 recipe: 2000 runs,
10000 ms and one presentation, module
`c162e2845afeded3715f42741f7d843d02279e55214fd460c2f0fb8dad0c0add`.
It has no compiler identity name section, and substituting the LF2 candidate
refuses on section order/set mismatch. No matching second-game optimization
variant or full cross-build proof exists; no synthetic variant is supplied.
This is offline recipe/module inspection, not new second-game execution.

The optimization therefore remains **unqualified and unpublished**. Required
full LF2 and second-game correctness/performance evidence is missing. There
is no qualified two-game A/B batch for quiet-box measurement, so no benchmark
box is created. CPU/FPS and box ID/state/expiry/create/delete/stop receipt are
null. The per-game supplement is excluded from timing aggregation. This
worker publishes the tested missing-loaded-dependency correction and stops;
it creates no separate acceptance/publication task. `result.json` is written
last after ownership release and publication checks.
