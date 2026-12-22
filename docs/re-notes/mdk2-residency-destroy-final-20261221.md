# MDK2 residency and helper startup cleanup, 2026-12-21

P0 completes the released MDK2 residency proposal's previously unrun active-reader
destroy assertion. P2 fixes a real failure-unwind gap uncovered during that check.
Evidence: `scratch/runs/P0-mdk2-residency-destroy-final-20261221/`.

The final public-stream residency test passes, including exact sampled pixels,
generation invalidation, default 64 MiB accounting, queued readers, cancellation,
and destroying an active reader before releasing its pinned texture allocation.
This supplements [the original proposal](mdk2-live-residency-pressure-20261220.md).

The first diagnostic launcher used a direct Node heap flag that the source
reader propagated into helper Workers. Node rejected Worker construction.
That launcher error exposed a separate renderer bug: `flush()` removed queued
draws before starting helpers outside its cleanup block. A synchronous startup
exception stranded texture pins; later teardown threw and hid the first error.
The test now preserves both errors with `AggregateError`. The normal launcher
uses the heap environment option instead; no source-reader custody was changed.

The renderer starts helpers inside the queued draws' resumed arena scope and
failure cleanup. Partial startup retires every successfully constructed helper
using the existing bounded exit handshake before freeing its job/clone slabs.
The existing refusal to free memory a helper might still write remains intact.
No volume, shader, guest instruction, input, or allocation-budget change is made.

`test-raster-tiles-start-failure.js` queues a real native textured draw and makes
the first or second Worker constructor throw. It requires the original error,
zero remaining reader pins, no leaked native scopes/transients, joined actual
Workers, and complete persistent allocation release. It fails on the original
renderer (native-5), then both cases pass with the fix (native-6). The full
residency test passes again (native-7), and the existing tiled renderer suite's
exact colour/depth/sample, partitioning, parallel helper, and quiesce cases pass
(native-8). The callback census reports 497 unchanged source boundaries.

These authored runtime checks compile the exact published c54390e0 source,
with individually declared actual Git blobs for the host libraries and tests
under evaluation. Every raw WASM byte matches the canonical published artifact
except the build-only layout stamp, whose value is separately verified.
The raw module is not a game or production runtime. Earlier launcher/module
format failures remain retained, as does the expected renderer regression RED.

The full locked shared-tree build passed at 04:31:05 UTC. The final strict pull
still exits 2 because held `src/07d-uop-engine.wat` and
`src/07e-uop-compiler.wat` would be overwritten. All 14 protected file hashes
remained unchanged; the index is empty. This tested work stays uncommitted in
the shared tree, with its patches retained in the run. No stash, reset, merge
bypass, commit, or push was attempted. Shared-tree build scope includes existing WIP; it does not establish
gameplay from held instructions. This work supplies no fresh MDK2 game run,
performance number, accepted fixed-work replay, or perf-suite entry.

## 2026-12-22 publication follow-up

The repaired synchronized main is now `8327172ed`. Review preserves the released
residency, reader-pin and partial-helper-startup candidates unchanged, including
the active-reader destroy and first/second constructor-failure assertions.
Node 24.18.1 syntax and unit-tier discovery checks pass. The source-reader's
existing authored locked-artifact and registry/Worker controls also pass.
Evidence: `scratch/runs/P0-host-ready-20261222/`.

Current free disk, 8,570,105,856 bytes, is below the unchanged 8 GiB native guard.
No renderer runtime, canonical compile or full locked build starts. Historical
native passes above are not relabeled as current-main acceptance. No code,
volume/shader work or held WAT is changed; no stage, commit, push or game
performance claim occurs. This group remains uncommitted until the required
native suites and full build can run within the existing guard.


## 2026-12-22 actual publication gate

Evidence: `scratch/runs/P0-host-tests-publish-20261222/`. The latest owner floor
is 8,000,000,000 bytes, superseding the earlier task's 8 GiB guard. Node 24.18.1
passes the normal full locked shared-tree build under all three emulator locks
and finite supervised disk monitoring. Five actual caller/fixture/CUE/source-reader
suites pass, including source-owned data/mixed/audio remount and Worker controls.
A separate canonical compile uses published `8327172ed` compiler/WAT sources
with exact owned host/test candidates declared separately. Held WIP supplies
no native acceptance. Root's subsequent corpus publication is `626edec72`.

The actual native control stops in its first `positive` case:
`test/test-perf-production-cli-quit.cjs:59` rejects `spawnSync ... ETIMEDOUT`
from the unchanged 60,000 ms subprocess bound. Original/record scalar closures
contain batch-3 acknowledgments, released inputs and null signals; the record
child reports code 0 and joined streams. These partial observations do not
override the failed assertion or prove all eight cases. No timing cause or
emulator defect is inferred. The scope closes with exit 1, null signal,
`leaked:false`, and no disk trigger. It is not retried.

The remaining CLI cases, MDK2 residency/active-reader destroy/helper-startup
failure suites and maintained renderer checks are **NOT RUN in this task**.
Historical passes remain historical. No host files are staged, committed or
pushed after this actual failed publication gate. Existing code/tests and
held14 hashes stay unchanged; only the four owned follow-up notes change.
No stale endpoint, original game, performance claim, public deployment or box
is involved. Ownership is released; all box fields remain null.

## 2026-12-22 renderer publication qualification

Evidence: `scratch/runs/P0-mdk2-renderer-publish-20261222/`. Node 24.18.1
passes the actual native residency and first/second helper-constructor failure
regressions, maintained `test-d3d-raster-tiles.js`, maintained
`test-gpu-stream-software.js`, and the normal full locked build. Every accepted
scope exits 0 without a signal or tracked leak, with the live owner
8,000,000,000-byte disk guard. The two new regression files are discovered in
the unit tier.

The constructor test now observes the actual helper retirement acknowledgment
at each job/clone free, before shared storage release. The second constructor
failure follows a real started Worker whose exit is joined. Both cases retain
the exact original exception, release texture pins, close the native scope,
and leave no transient or persistent arena allocation. Residency exercises the
unchanged default 64 MiB with actual live images, exact queued-reader pixels,
current-generation reconstruction (including BGRA), invalidation, cancellation
and destroy of an active pinned reader. The published volume representation
and shader support are preserved; reclamation applies only to reconstructible
2D/cube backing and never reclaims a pinned entry or a volume entry.

Three suites freshly compile published `81d97353c` WAT/compiler inputs with
only the five owned renderer/test JavaScript blobs overlaid. Their raw module
SHA-256 is `2e9ef866f66432645d9b48a2ded156818ca1350f281ba6720700848fc52d0844`.
Every code/data byte equals the earlier canonical published `8327172ed` module
`e7a40f19847154d498d3b90bb15c37b0453c61db1bb173af18b67561d9a90400`,
excluding its separately verified build-only layout stamp. Equality of every
published source fragment and the 188 audited compiler reads is independently
recorded against current HEAD before canonical-module reuse.

The initial maintained stream harness passes assertions but is **not accepted**:
its sealed compiler reads use file descriptors outside the source reader and
therefore include shared-tree WAT. The separate accepted stream scope uses the
existing public `bootRenderHarness` `prebuiltModule` option with the verified
canonical module and unchanged test assertions: D1 60/60 and 9.4a 24911/24911
pass. The unrelated initial launcher ENOENT after a failed configuration
preflight is also retained; it never loads a renderer test. No failed scope is
relabeled or reused.

The CLI owner's separately tested, frozen source-reader bridge
`5c7ab59e06b36919b88d3e5c2563906236e3579732893d3ac38beca827ee2866`
is explicitly reviewed and pinned solely as read-only test infrastructure.
It is not edited, adopted or committed by this renderer task. The prior CLI
timeout is not retried. No held WAT proposal supplies accepted runtime proof,
and the full shared-tree build is recorded separately from that proof. There
is no original MDK2 gameplay, performance, deployment or benchmark-box claim;
all box fields are null.
