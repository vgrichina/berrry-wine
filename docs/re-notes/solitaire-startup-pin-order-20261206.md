# Solitaire prepared startup ordering, 2026-12-06

Run: `scratch/runs/solitaire-startup-pin-order-and-gameplay-20261206T072954/`.
The closed predecessor `solitaire-compressed-current-gameplay-20261206T071633`
prepared the startup helper itself, then executed `require(helper).install(records)`.
That caches a prepared module before installation and correctly raises
`SOLITAIRE_ALREADY_LOADED`. Keep this refusal; do not remove the helper pin.

The corrected caller verifies every source record's size and SHA-256 first,
creates `new Module(helper)` without adding it to `Module._cache`, compiles
its already admitted helper bytes with `_compile`, and calls its exported
`install(records)` before importing desktop/guest modules. The helper remains
in the prepared source set for subsequent parent and native Worker loads.
The retained `entry.cjs` and `setup.cjs` implement that caller correction.
The generated regression in `test/test-solitaire-runtime-startup.cjs` reproduces
the old order's refusal and tests the corrected order with poisoned live entry
and Worker files, audit identity, Worker message delivery and hook restoration.
All nine focused tests and the locked build pass.

Exactly one harmless fixture completed all planned control shapes and a direct
gzip recording before exactly one original fresh boot. Both use explicit Node
24.18.1, the predecessor's retained a69b473b base, c161b6be facts and c162e284
twin in place, and the original media/font/input paths. No historical snapshot
was loaded. I inspected game #19264 and moved 6 diamonds from column six onto
7 clubs in column one, exposing a facedown card. Score remained zero.

The direct-gzip window 40..180 completed 140 run calls / 700 guest milliseconds.
Streaming validation checks compressed and decoded hashes, END, exact twin
module header fingerprint and both original 512 MiB memory hashes with all
4,412 mutable globals of the sole instance. No raw WARP was staged. The runtime
then closed on the native disk guard: sampled free space 1,498,255,360 bytes,
below the unchanged 1.5 GB floor. The concurrent locked build is part of the
resource context; attribution of the transient filesystem usage is unknown.
The post-END PNG request was locally refused by the CLOSED guard before any
request file or transport send. No old endpoint was contacted or retried.
Guest exit was zero; the supervisor returned one for the disk guard. Both
streams drained, all owned native PIDs are absent and the slot was released.

This is a complete retained fixed-work capture, not a qualified measurement.
Strict V8/SpiderMonkey replay has not run, no host restore was attempted, and
CPU/FPS are null. The supplemental perf entry explicitly excludes measurement
qualification. No box or worker was created. Historical failed and rejected
scopes remain unchanged. Actual pins, source recovery patches, exact arguments,
ACKs, original endpoints and process receipts live in the run.
