# Public software GL texture ordering through an actual Node render Worker

Task 5788, 2026-12-14. Windows 98 emulator rendering engineering, using an
authored fixture and resolved public GL calls. No original game, host input,
Wine, Windows VM, browser, GPU, remote box or deployment was used.

The production behavior is already correct for this bounded scene. Only
`test/test-gl-texture-worker-order-5788.cjs` and this note are new. No production
texture, lifetime, fence, upload or render transport implementation changed.

## Contract and scene

Reference: [OpenGL 1.1 specification, 4 March 1997](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf).
Section 2.1 (printed pp4–5) requires command order. Section 3.8 (pp92–93)
defines subimage replacement of a rectangular region while retaining other
texels and image properties. Section 3.8.4 (pp99–101) defines texture names,
deletion and rebinding; deletion removes contents and resets an affected
binding. Section 3.8.5, table 3.10, supplies RGBA REPLACE and MODULATE, and
section 5.5 (p143) defines Flush/Finish. These are specification-derived literal
expectations, not reference pixels inferred from the emulator.

The 8×4 framebuffer contains two separated 2×2 tiles with black opaque guards
on every outside edge and between the tiles. The RGBA texture has four distinct
texels, including four distinct alpha values. Public `glTexImage2D` uploads it,
the first public draw writes the left tile, `glTexSubImage2D` replaces only its
right column (including alpha), and the second draw writes the right tile.
Whole-frame `glReadPixels` must match every literal channel and retain 16-byte
output canaries on both sides. A repeat read protects the prior frame.

A second bounded phase draws the old texture at left, deletes the bound name,
checks that binding became zero, binds the same numeric name again and uploads
different contents before drawing at right. MODULATE uses vertex RGBA
(0.5, 0.25, 0.5, 0.5), with independent literal results. This proves public
name reuse with new contents; it does not inspect a private generation counter.
A second unshared GL context has binding zero and no texture with the first
context's name. Its clear affects the shared drawable, while the first
context retains its own binding and texture. All calls use checked stdcall
execution, resolved export identities, caller/input guards and checked load_pe
status. The ABI boilerplate follows 5744; scene and expected pixels are new.

## Actual endpoint and causal observations

Both routes consume the same freshly compiled module, SHA-256
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`.
The compile facts record all 160 source inputs. This is the physical shared
checkout, including recorded foreign WIP; it is not claimed to be a clean
committed module. The evidence retains the source commit, relevant binary
diff, source pins, compiler facts and compressed module for recovery.

The Worker route uses the unchanged `RenderWorker.Manager`, its real Node
`lib/d3d-render-worker.js` entry, a production `legacy`/`software` endpoint and
`D3DCommandStream.Encoder`. Producer and consumer instantiate the same module
over the real shared 536870912-byte WebAssembly.Memory. There is no fake
Worker, callback replay, queue-flag forcing, synthetic completion ACK, private
pixel write, injected ordering barrier or added sleep. SHA records precede
source/helper execution, including the actual Worker entry. The GPS endpoint
was inspected but is not this software-GL draw route.

The final successful Worker scene records four accepted/replayed draws,
eight Worker triangles, zero fallbacks, four real batches and four explicit
transport fences. On entry to public TexSubImage2D, submission 1 was observed
with completion 0; its return followed real fence sequence/completion 2.
The deletion phase fenced through sequence 6 before rebinding. All nine
accepted endpoint transport messages have actual ordered `render-done` replies.
No assertion depends on scheduling a particular pending duration, and no
deterministic held-consumer race or pending-at-delete claim is made.

The current public path is `gl_2d_upload` → `gl_2d_store` in
`src/09a8b-handlers-opengl.wat`. `gl_2d_store` calls `d3dim_worker_fence` before
writing shared storage. `gl_texture_storage_free` fences before releasing
texture storage. The historical `gl_sw_worker_tex`/0x20006 queued-upload
optimization is not reached by this public scene and is not qualified here.

The first actual Worker scene passed all pixels, then failed an overstrong
harness assertion requiring `glTexQueued === 1` (actual undefined). That raw
failure is preserved. The assertion was corrected to observe the real public
mutation/deletion completion fences. It was not a production pixel failure,
so there is no production fix or producer-hunk reversion.

Actual direct and Worker readbacks are byte-identical (512 bytes per route).
Subimage/prior-frame SHA-256:
`52562ccf41828b7642f5b1779d18e01e3edd58a610c303009d63f392fdc6fb01`.
Deletion/rebind SHA-256:
`3aca28723b56e621ad4c89b504be93f09a70b7a9eaa978625c2143787e7551bc`.
Five public negative controls—wrong old color, new color, alpha, replacement
generation contents and omitted update—each fail the exact whole-frame pixel
assertion on both routes (ten expected failures). Every negative Worker scope
still performs public cleanup and joins its actual Worker.

## Validation and retirement

Evidence: `scratch/runs/gl-texture-worker-order-20261214T5788/`.
Each completed test uses native supervision with fixed primary/cleanup epochs,
actual process exit/close, both output EOFs and PID/start-token receipts.
Emulator tests acquire an appropriate free pair of weighted slots together
using nonblocking flock attempts; free RAM and /home space are checked before
admission. The two GL contexts share one guest Memory and one render consumer.

The main scene publicly releases textures, contexts, DC, window, libraries and
guest allocations. Manager Stop drains accepted work, receives `render-stopped`,
adopts the renderer heap and joins the real terminate promise. Actual Worker
exit (code 1 from intentional terminate), stdout/stderr EOF and empty endpoint
and pending maps are checked separately. All packet slots are consumed before
retirement; the retired endpoint rejects later admission without sending it.
This covers render-manager teardown, not a full WineAssembly host Stop or
browser memory-release/audio lifecycle. Memory stays referenced until joins.

Focused passes: render Worker lifecycle/shared queue/lock identity, GL command
stream, texture allocation/state/copy-readback, public pixel raster,
unpack/environment/filter/wrap/border/alpha, software mipmap and multitexture,
texture-matrix snapshot, checked load_pe callers, and 5744 direct plus its
separate-instance queued luminance coverage.

The existing CLI software Worker parity test would launch original Quake II,
so it was not run. The new authored scene provides direct/actual-Worker literal
pixel parity. A checks-orchestrator authoring mistake initially scheduled that
original-only test; the orchestrator was terminated before reaching it. Its
then-running packet-only `test-opengl-wat-worker.js` is INCOMPLETE: two Worker
joins are logged, the third is not, and its native terminal receipt is absent.
The observed process is absent. This ancillary scope is not retried or counted
as passing; its raw partial logs and missing-receipt limitation remain.

The first Node24 PATH, locked physical full build failed callback-census on
foreign `lib/thread-manager.js:host-file` during task 5792's active edit. No
foreign review hash or source was repaired here. After that owner announced
the manager and its review companion stable, the ordinary Node24 PATH locked
physical full build passed. Its output module is byte-identical to the scene
module above. Publication state and the complete artifact/closure inventory
are recorded in result.json.

All retained Win98 oracle fixture files are checked unchanged. There is no
Windows parity, original-game, CI, browser/GPU or performance claim. No Boat
box was created: box ID/state/expiry/stop receipt are all null.

Run the new bounded test with Node24 and a built module:

```
node test/test-gl-texture-worker-order-5788.cjs build/wine-assembly.wasm
GL5788_DIRECT=1 node test/test-gl-texture-worker-order-5788.cjs build/wine-assembly.wasm
```

`GL5788_CONTROL` selects one of the five named public negative controls;
`GL5788_PIXELS` optionally writes the four actual RGBA readbacks as raw bytes.
The tracked test never reads retained run artifacts.
