# Solitaire current-runtime compressed recording prerequisite

Evidence: `scratch/runs/solitaire-current-runtime-compressed-gameplay-20261206T063554/`.
This task concerns compatibility/performance engineering on the Windows 98
emulator; planned card input is guest Windows API behavior.

The retained base module has SHA-256
`a69b473b7275e862b29bd5d1c3876b1e00fba81aab31f38bb9b2acd2ee79b81c`.
Strict build provenance verified all 153 compiler inputs under the shared
build lock before retention. Matching facts and the derived snapshot twin
are retained with hashes in `preflight.json`. Offline prepared-source loading
reproduces the twin exactly and confirms current `heap_oom_trace` has four
i32 parameters and the twin has 4,412 mutable globals. This establishes a
current recording prerequisite, not compatibility with the frozen captures.
No historical snapshot was loaded and no ABI or qualifier was changed.

Explicit Node 24.18.1 has SHA-256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`;
its native zstd roundtrip passes. The prepared JS/JSON dependency graph has
217 pins, including the recorder scanner and gzip transport. Thirty-nine
media/system/font/input identities were checked before any proposed fixture.
The eight existing startup-loader tests pass. No actual emulator-load or
control-shape qualification follows from these offline checks.

The single bounded resource queue requires 1,518,000,000 free bytes:
the unchanged 1,500,000,000-byte floor plus an 18 MB compressed capture,
fixture/output and concurrent-write allowance after retained files were
allocated. Compression does not guarantee fit. Heroes III priority was
observed. Before any slot or emulator, the preparation controller was stopped
to add the required native supervisor; continuation kept the original queue
deadline instead of starting a new 300-second allowance. The controller and
eval query remain unqualified for original use until the harmless fixture
actually completes. Admission and final process counts are recorded in the
run, not inferred from prepared commands.

No new Solitaire board, legal move, score/card change, WARP manifest, segment
chain or original memory/global endpoint exists. Recording completeness is
ABSENT and strict V8/SpiderMonkey full-endpoint replay is PENDING. No local
expansion, timing, FPS or canonical acceptance is claimed. Logical GDI
publications would not alone establish FPS. No benchmark box was created;
box ID/state/expiry/stop receipt are null.

`retention-recipe.json` preserves the proposed fresh-boot options with direct
`--replay-compression=gzip` and a 64..2064 batch window at 5 guest ms/batch.
These are unexecuted preparation, not a qualified capture recipe. Any later
attempt needs fresh admission and provenance, an awaited harmless fixture,
a personally reviewed fresh board and an actual legal move. If a complete
capture is obtained, recover it on a roomy filesystem and independently
verify both full-memory/every-instance/every-mutable-global endpoints on
both engines, using original sidecars. Keep the historical six captures
and their immutable acceptance bindings unchanged.

Final admission outcome: timeout at the original 300-second deadline, no
weighted slots acquired, zero fixtures and zero originals. Continuation
samples ranged from 1,471,639,552 to 1,512,812,544 free bytes, below the
1,518,000,000-byte admission threshold throughout that interval. The sampled
shared-disk minimum crossed the owner's floor; that breach is disclosed,
not waived or described as a successful floor gate. No peer files were
removed. All 217 runtime pins, 39 input pins and three retained identities
matched at postflight. No recorder defect was encountered.
