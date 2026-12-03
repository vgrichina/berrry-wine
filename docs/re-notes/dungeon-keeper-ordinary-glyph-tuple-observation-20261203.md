# Dungeon Keeper ordinary glyph tuple attempt — 2026-12-03

**UNKNOWN: the single fresh launch failed before guest execution.** No ordinary
glyph tuple, callback observation or post-callback image was obtained. My audit
guard expected the snapshot-export module twin for an ordinary CLI run without
snapshot flags. It rejected the canonical bytes before calling the real
`WebAssembly.compile`, reporting `actual prepared module drift`. This is an
authored harness error, not evidence of an emulator rendering defect. There was
no second launch, inventory repair, deadline extension or stale-endpoint contact.

This is Windows 98 WebAssembly emulator compatibility work. Original guest
instruction and passive memory inspection would identify what rendering the
emulator must support; no guest writes, forced calls, patches or save edits
occurred. Only this note changes. Evidence is in
`scratch/runs/20261203-dungeon-keeper-ordinary-glyph-tuple-observation/`.

## Positive evidence and exact missing boundary

`actual-reads.jsonl` positively records the original `KEEPER95.EXE`, 1,389,056
bytes, SHA-256 `4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`,
and the canonical module read, 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The maintained `cli-mounted` inventory includes 27 standard files, and the
actual CLI successfully reads **`fonts/System.fon`**, 13,456 bytes, SHA-256
`2f41afc0ea1d2ac4361fea4bfe4cd4eac5cb99627f1e7ee185ec9f5d1980f94b`.
The predecessor's omitted-font startup boundary was therefore passed; no media
substitution was used. All 168 original-media/installer/manifest pins and all
admitted runtime input hashes matched postflight. There are 166 host-read
records for 152 unique files; this is not complete game-dependency coverage.

Pinned CLI source calls `WebAssembly.compile(snap.prepareBytes(wasmBytes))`.
Pinned session source returns the input unchanged when no snapshot mode is
active. My preparation instead unconditionally used `prepareModuleBytes`,
expecting 2,680,309 bytes with SHA-256
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
`failure-analysis.json` verifies the source pins and a pure inactive-preparation
control returning the same input buffer, without compiling or instantiating it.
The rejected compile argument's hash was not directly logged; its canonical
identity follows from the actual input read and pinned inactive preparation
branch. No successful compile record exists.

**The missing boundary is correct ordinary-module admission, then successful
compile/instance creation and loaded-image identity verification before route
advance or glyph attribution.** The first `step(20)` request received no ACK.
No instance reached the batch loop, so the ordered observer was never created
or armed; generation and loss counters are unavailable, not zero coverage.
Live formatted text, record/data pointer, dimensions, flags, clip geometry,
destination, selected store execution and publication are all UNKNOWN.

The intended route preserved the maintained menu/input/batch sequence through
288→290. It would arm only at288: the existing ordinary-entry 16-field tuple at
`0x783c10`, objective callback entry and tinted call edge, with a process-wide
256-event cap and one bounded passive snapshot at a qualifying initial `M`.
Static original-byte anchors and all three control expressions parsed; loaded
anchors and actual branch selection were never observed. No invocation pairing,
absence, cross-instance coverage or store execution is inferred from this plan.

The [earlier callback evidence](dungeon-keeper-panel-callback-observation-20261203.md)
remains unchanged: capture288 preceded the two observed callbacks by cleanup290.
The [static glyph discriminator](dungeon-keeper-glyph-destination-static-20261203.md)
still applies: initial `M` has blank leading rows, so an unchanged glyph-origin
pixel would prove nothing. No new PNG exists for personal review; none was
copied or relabeled from a predecessor. The blank panel remains unexplained.

## Build, finite scope and closure

The full ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed
(wall-budget warning only); the actual command additionally bounded lock wait
to600 seconds. Its process exited and released the build lock **before** the
game. Strict provenance verified152 compiler inputs on Git
`25bc5d90dd8700db5384e65958bcebb93d20961a`. The CLI used the canonical build
path, with no module override. Same-device hard links retain the module/facts;
Git plus relevant binary diff/new-file patches provide source recovery.

Qualified Node24.18.1/uv1.52.1 launched one route under weighted slot1. The
queue allowed any free slot with a finite600-second wait; the first attempt
acquired one. Bounds fixed before launch: CLI360s/300 batches, step≤20,
230 commands, total ACK30s, action cutoff330s, independent native termination380s
and cleanup390s, free disk≥6GB plus300MB forecast reserve, retained evidence≤60MB.
Actual native scope was about1.2 seconds. No guard was extended.

**CLI close1, stdout/stderr EOF; native exit1, no leaks, termination or poll
error. Quit ACK UNREACHED.** The terminal catch requested stdin end; no finish
event was observed. The tutorial assertion was NOT EVALUATED. All recorded
owned controller/CLI/supervisor/route/launcher/run-watcher PIDs were absent;
the slot holder closed, and the run watcher joined with SIGTERM. Native minimum
sampled free disk was7,799,615,488 bytes. These failure/closure statuses are
distinct from the predecessor's assertion failure and clean CLI0.

Evidence hash/size/containment readbacks and the own-note patch precede
`result.json`, written last after publication receipts. There is no matching
corpus candidate, so `candidateId:null` is intentional. No shared source/test
fix was warranted. No browser, download, snapshot execution, WARP/replay,
performance measurements, boxes, workers, deployment or automatic-review
rejection/retry occurred. Box ID/state/expiry/create/delete/stop receipt are
all null. Ownership is released after publication, then this worker stops.
