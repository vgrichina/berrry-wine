# GPU backend drawable retirement: bounded production trace

2026-12-04; evidence: `scratch/runs/20261204-gpu-backend-drawable-retirement/`.
This investigates the emulator's graphics API implementation for original games.
No concrete reachable drawable retirement defect was established. No production
source or tracked test was changed. Original rendering compatibility is unknown.

## Production reachability

Scoped references in `lib/`, `host.js`, and `index.html` show that
`createDrawable`, `resizeDrawable`, `bindDrawable`, and `createContextBackend`
have no production callers. `releaseDrawable` is called internally by resize
and backend destruction. Those methods return raw storage records, but no
current production caller retains such a record across replacement. Calling
them directly and then invoking backend methods would not establish a reachable
game rendering defect under this task's constraints.

The active GL, Glide, D3DIM and D3D8/9 stream route constructs `WebGLBackend`
through `gpu-stream-host.js` or `gpu-stream-render-worker.js`, then uses
`gpu-stream-webgl.js`'s executor-owned resource map. Executor `_create` and
`_release` allocate/retire their own RT framebuffer and backend texture, without
enabling backend drawable buffers. Canvas resize in `_create` / `_present`
also does not call `resizeDrawable`.

One reachable destruction sequence is render endpoint `execute(gps-kick,
KICK_CLOSE)` -> `drainOnce` -> `destroy` -> executor `close` -> backend
`destroy`. Endpoint destruction clears its executor/backend/ring references
before teardown. Retained old executor objects reject records after `close`;
repeated ordinary backend destruction has empty ownership sets. A subsequent
kick on the still-open endpoint creates a new backend/executor and can reuse
guest resource ID 1. This was exercised with the actual endpoint, decoder,
executor and backend; only canvas/GL were inert interface objects.

## Readback and retained presentation

Backend `readPixels` does not itself enforce terminal destruction. The stream
executor reads through its own GL reference, however, and record dispatch checks
terminal context loss / close before processing. A synthetic direct call to a
retired backend's `readPixels` would bypass the inspected production callers.

Executor `_present` creates a lazy `frame.pixels` getter. The production local
Presenter retains a canvas layer; it consumes any required pixel fallback
synchronously. The render endpoint transfers an ImageBitmap synchronously,
without retaining that getter. GL/Glide/D3D9 host callbacks receive/use the
layer. The renderer composites `_gpuFrameLayer` / `_dxFrameLayer` canvases.
No deferred production callback that reads this getter after retirement was
identified. This does not claim that arbitrary embedder callbacks are safe to
retain frames beyond their documented next-present lifetime.

## Finite checks and limits

- Existing `node test/test-gpu-backend.js`: PASS, including failed shader/program
  allocation retirement.
- Existing `node test/test-gpu-stream-context-retirement.js`: PASS, eight
  owned/borrowed context-loss controls, delayed teardown, restored-owner and
  unrelated-owner preservation.
- Existing `node test/test-gpu-stream-shader-retirement.js`: PASS, 64 cycles,
  259 program deletions, cross-owner and fresh-lifecycle controls.
- Run-local `endpoint-probe.cjs`: PASS, production CREATE -> KICK_CLOSE -> CREATE
  with reused guest ID, retained closed-object teardown preserving replacement
  texture/framebuffer, all fixture resources retired. No timers, waitAsync
  subscriptions, Workers or listeners were created; global OffscreenCanvas was
  restored in `finally`.

The first probe assertion incorrectly selected the second constructed canvas
as the replacement context; the backend also constructs a presentation canvas.
It failed with zero live objects at that wrong index. The corrected probe selects
the actual context returned by endpoint identity. Both logs are retained; this
was a harness indexing error, not a backend defect.

The existing context/shader changes in the shared tree remain untouched, and
their relevant uncommitted diffs and source hashes are retained. There is no
baseline-failure/candidate-pass claim. No new tracked test, full build, WASM
execution, emulator, browser, original-game run, download, benchmark or box was
needed. Box ID/state/expiry/stop receipt are all null. These finite interface
models establish lifecycle observations, not GPU pixels or original rendering.
