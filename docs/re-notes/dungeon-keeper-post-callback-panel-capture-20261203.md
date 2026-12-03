# Dungeon Keeper post-callback panel capture — 2026-12-03

**UNKNOWN: no batch290 image was obtained.** The one authorized fresh launch
failed during host startup because my task-owned actual-input inventory omitted
`fonts/System.fon`. The read guard rejected that unadmitted input before the
first control ACK, module compilation, guest advance or capture. This is an
authored harness error, not evidence of a game or renderer failure. No inventory
repair, second launch, deadline extension or alternate route followed.

This is original guest rendering/input compatibility diagnosis inside the
Windows 98 WebAssembly emulator. It does not capture real-user input. No shared
source, tests, media, configuration or Dashboard content was changed.

Evidence: `scratch/runs/20261203-dungeon-keeper-post-callback-panel-capture/`.
`failure-analysis.json` verifies the failed attempt and closure;
`diagnostics/stderr.log` retains the exact startup error. The copied prospective
`analyze.cjs` was **not run**: its successful-route premises were never reached.

## Earlier evidence remains unchanged

The predecessor
[callback observation](dungeon-keeper-panel-callback-observation-20261203.md)
(`3dd11d50f`) retains its original batch288 capture and assertion failure.
I personally inspected that retained image: the dungeon heart and left HUD are
visible, and the bottom panel contains no objective text. Its SHA-256 remains
`281836a9b3d30a67434e202fac175969bf09dd68e27111cdc35e6e8b8258429c`.
The original `bottomOrange=262 > 3000` assertion remains **failed**, with
original controller/native exit **1** distinct from its clean CLI exit **0**.
Those are inherited statuses; this attempt's CLI and native exits were both 1
from the startup failure, and it never evaluated the tutorial assertion.

Inherited cumulative main callback counts were 0 at288 and 2 at cleanup290,
both tuples `(0x6e51dd, 0x0d, 0xc223a4, 0xc223a4)`. At288 the turn was45,
and objective/handoff/display each matched the original244 Latin-1 bytes plus
NUL. This attempt adds **no** counts, text bytes, turn or image at either
boundary. Its 288→290 callback interval is UNKNOWN. No image after the earlier
positive entries exists, and no renderer defect has been established.

Current main/cooperative wiring was reviewed and retained in
`coverage-capture-excerpts.txt`: the existing four-field ValueProbe observes
main only. Cooperative instances, real Workers and children are outside that
probe's coverage. Zero main counts cannot establish global absence. Histogram
keys are unordered; only cumulative-count differences bound the earlier
interval. Entry fields do not establish later glyph/layout/clipping/publication.
The [static panel analysis](dungeon-keeper-objective-panel-text-static-20261202.md)
remains applicable without promotion to a live finding.

## Intended capture boundary and actual execution

The task controller called the maintained `runGameplay`, preserving its
ordinary tutorial request/input/batch sequence110/136/139/280/288/290 and its
assertions. It reused only the original main-entry four-field probe:
`0x4b85d0@[[esp+4]+0x33]|b[[esp+4]]|[0x5521f4]|[0x51b514]`.
Original PE bytes `5356578b7c2410` were checked statically; fresh loaded-PE
relocation/byte verification was requested first but **never ACKed**, so probe
arming and loaded identity are unverified in this attempt.

The supplemental PNG was to be requested at the already-maintained cleanup290,
before quit, with bounded read-only histogram/text/turn reports around it.
It requested no extra guest step, input, forced callback or memory write.
Maintained `controlPng` calls `canvasToPng`, whose `presentForRead` invokes the
existing DirectDraw publication hook. Capture can therefore publish pending
guest-drawn surfaces; it does not fabricate guest drawing or run the panel
callback. No capture request reached that code in this attempt. Neither new
image exists to inspect; the predecessor image was not copied or relabeled.

## Build identity, bounds and closure

The snapshot-host-frame-bounds-fix SOURCE-LEASE RELEASE at00:44:16Z was observed
before acquiring `wine-build.lock`. The ordinary full build passed under the
continuous lock through actual native closure, postflight and watcher join.
Strict provenance verified152 compiler inputs on Git
`d6e78e56cc7fb835cc2dafc5bf6aae7c64b5ed4b`.
Module SHA-256: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts: `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
Same-device hard links retain the admitted module/facts without duplicate
physical copies; they are not a replacement for the held full-build lease.
Git plus relevant binary diff/new-file patches provide source recovery.

Before launch: CLI360s/300 batches, max230 commands, maintained step cap20,
30s total ACK deadline, independent330s action cutoff, native termination380s
and **390s total including cleanup**, one ordinary weighted slot, free disk
at least6GB and evidence at most60MB. No guard was extended. Actual native
scope lasted under one second. There was one CLI launch and one unanswered
identity-eval request; the maintained first step was never dispatched.

All7975 source pins and168 original-media/installer/manifest pins matched
postflight; admitted runtime inputs had zero drift. The actual host observer
verified107 read files, then refused the omitted font before opening it.
Prepared module identity was computed only: zero actual WASM compilations.

**Quit ACK: UNREACHED. Stdin END: terminal catch called `end`, with no finish
event observed. Fresh CLI close:1, both EOFs. Native:1, no leaks, termination
or poll error. All nine recorded owned PIDs: ABSENT. Watchers: JOINED.
Owned build/slot locks: CLOSED**, with both immediate free probes passing.
The prior cleanCLI0/original-assertion-native1 pair is preserved separately.
Minimum sampled runtime free disk was8,100,814,848 bytes.

Only this note is committed. Artifact size/SHA/physical-containment readbacks
precede `result.json`, written last. Global evidence validation reports97
unrelated errors,63 missing references and296 invalid historical records;
no matching corpus candidate exists, so standalone `candidateId:null` is
intentional. No browser, snapshot execution, WARP/replay, performance work,
downloads, boxes, workers, rejected-action retries or deployment occurred.
Box ID/state/expiry/create/delete/stop receipt are all null. Ownership is
released on the board after evidence sealing; this single-task worker stops.
