# Heroes III walk redraw call path, static investigation, 2026-12-03

The walk substep has separate **map-work and screen-publication boundaries**.
The original map controller contains repeated grid traversals; its subsequent
screen update passes one explicit rectangle into a surface-copy path. The
committed emulator can merge dirty uploads and presentation requests before
composition. None of this establishes which work executes on a current walk,
its CPU cost, repeated identical pixels, or visible updates per substep.
All actual counts, cost and visibility remain **UNKNOWN**. No path is called hot.

This is Windows 98 emulator compatibility/performance engineering, not security
work. No game, browser, emulator, build, snapshot, capsule, replay or timing run
was executed; no guest bytes were changed. Evidence is
`scratch/runs/20261203-heroes3-walk-redraw-callpath-static/`.
The [clock diagnosis](heroes3-walk-clock-dependency-diagnosis-20261203.md)
established the substep/deadline relation; this note does not redo that analysis,
MIDI lifecycle/timing implementation, or Worker clock correlation.

## Identity, bounds and evidence classes

Before inspecting spans, the installed original
`test/binaries/candidates/heroes-3-demo-installer/installed-extracted/Program_Files/h3demo.exe`
matched the prior note: **2,068,480 bytes**, SHA-256
`fd9e66162d6632abdcfa686188bde15a1fd2a0fba8324da92a25be6cbaf754e3`.
This is the installed March demo, not its distribution wrapper; matching a
previous identity is not a new distribution-authenticity claim. The input is
present. `test/binaries/tlbs/stdole32.tlb` remains absent; the existing laptop
request stands, without another search, download, recovery or prelaunch retry.

Seven named spans retain **3,244 original bytes**, their file offsets, exclusive
end VAs, SHA-256 and exact hex in `original-spans.json`, with bounded objdump
listings alongside. Addresses below are original image VAs, not emulator memory
region bases. `selected-imports.json` resolves only five relevant original IAT
entries. `collect.cjs` reproduces the reads after rechecking the full EXE hash.
An initial collection hit Node's output-buffer limit while reading a committed
WAT blob; increasing that read's finite buffer completed collection. No guest
execution was involved.

Source facts below use immutable committed revision
`aa0e726f1d5cc63d22dd75d0430e1bd4d1f49d89`. `source-identities.json` records
11 Git blobs, SHA-256 values and committed line anchors; `relevant-working.diff`
records the relevant concurrent working-tree differences. Sources remain
recoverable from Git, without source/media copies. Working-tree changes are
not treated as the committed implementation. The game note is concurrently
owned; this separate note is the only tracked file changed here.

**Byte facts** mean decoded instructions/arguments in those exact spans.
**Source inference** means behavior of the pinned emulator source or a semantic
interpretation of original fields. **Unresolved** means a callee or runtime
object/branch not established here. The bounded graph ends at rendering leaves,
service helpers, indirect object methods and the surface API boundary; it is
not a complete renderer call graph.

## Bounded original graph

| Byte-backed edge or boundary | What it establishes; what it does not |
| --- | --- |
| `0x4748ce..4748ef` | Calls `0x40e4e0` with ECX=ESI and stack argument 0; then loads ECX from `[0x5fc83c]` and calls `0x5903d0` with `(0,8,0x260,0x220)`. The latter tuple is x,y,width,height = `(0,8,608,544)`, as established by its callee. This is one request per reached call site, not a measured frequency. |
| `0x40e4e0..40e521` → `0x40e090` at `0x40e51a` | Unpacks coordinates from WORD fields +`0xe4`/+`0xe6`, forwards five arguments and returns. There is no surface API or deferred-damage queue in this wrapper. |
| `0x40e090..40e4d8` | After early global/object gates, resets `[esi+0x200]` and traverses candidate coordinates. First pass calls `0x411740` at `0x40e142`; later common passes call `0x4102f0` and `0x40f8f0`. Each shown nested pass ranges inner -1..19 and outer -1..17: **399 candidate calls if that complete pass is reached**, not 399 rendered cells or live call counts. Three additional passes (`0x410940`, `0x410b30`, `0x411270`) require `[0x5fc05c]==0`; other passes (`0x410d30`, `0x410ea0`, `0x411010`) have further gates. This is wider traversal than a single hero sprite call. Actual stores and their full coverage remain unresolved. |
| `0x411740..411921`, first cell branch only | Uses the same +`0xf4`/+`0xf8` visual offsets noted by the clock task, combines coordinates in 32-pixel units, clips nominal cell dimensions against x=8..600 and y=0..544, then adds 8 to destination y on the shown render branch. Reads destination descriptor fields +`0x24`/+`0x28`/+`0x2c`/+`0x30` from the object reached through `[0x5fc83c]+0x40`; calls `0x470040` at `0x411913`. This supports a map-raster interpretation. The descriptor's precise format, pixel writes and alternate branches are not resolved here. Stop at `0x470040`; no pixel-loop census or speed claim. |
| Late `0x40e090` exits | Contains direct `0x40df90`, conditionally `0x473fb0`, object/UI work through `0x5041c0` and `0x403520`, and a final flag-controlled `0x414e20`. These are graph leaves here. The wrapper's final forwarded flag is 1. No assertion that these leaves are pure or cannot present. |
| `0x403520..40355b` | Calls an object vtable slot +`0x14` at `0x40352b`, then conditionally calls `0x5903d0` when its byte argument is nonzero. The controller passes 0 at `0x40e4b9`, so this direct conditional screen update is skipped on that edge. **The virtual call remains unresolved**: identical slot +`0x14` does not make it the DirectDraw Blt method. No runtime vtable identity was read. |
| `0x5903d0..590451` → `0x58d9b0` at `0x590441` | Nonzero byte `[ecx+0x48]` skips the body. Otherwise calls `0x4c8650`, clamps x/y to nonnegative, bounds x+width to 800 and y+height to 600, rejects nonpositive width/height, constructs `(left,top,right,bottom)` and forwards it. For the walk tuple the rectangle is `(0,8,608,552)`. Calls `0x4c8650` again afterward. Those service calls are unresolved dependencies, not certified no-op boundaries. |
| `0x58d9b0..58dd19` | `IsIconic([0x5fcbb8])`, `[0x60948c]` and positive rectangle extents gate work. Calls a method at surface vtable +`0x80` through `[0x609494]`; computes window translation using ClientToScreen/OffsetRect. When the request intersects an auxiliary rectangle at `[0x5fc838]+0x3c`, uses IntersectRect and may copy/save, lock and call `0x46fdb0`, then restore. Calls `0x58dd20` with destination `[0x609490]`, source `[0x609494]`, translated destination rectangle and original source rectangle at `0x58dc1b` or `0x58dc72`. Auxiliary save/restore uses `[0x60949c]`; later descriptor/overlay work calls `0x44a150`. Auxiliary semantics (cursor/overlay is plausible) are not proven names. |
| `0x58dd20..58df0e` | Rejects an empty source rectangle using IsRectEmpty. Compares destination then source to `[0x609490]`. Destination match reaches `0x58dd89`: calls `[vtable+0x14]` on that surface, returning at **`0x58dd8c`**. Source-match and other cases call the same slot at `0x58de4b`/`0x58dedf`. HRESULT `0x887601c2` enters restore/retry paths with methods +`0x60`/+`0x6c` and `0x58ee20`/`0x58df10` dependencies. A wrapper entry is not one successful Blt; retries can multiply calls. |

The [game note's qualified historical trace](heroes3-demo.md#adventure-map-control-and-a-qualified-present-counter-2026-10-10) identified
return `0x58dd8c` as `IDirectDrawSurface_Blt` to the primary, with other
Lock/Unlock/Blt work offscreen and no Flip in that historical window. The
current bytes agree with that return site and a six-argument COM call at slot
+`0x14`, consistent with the surface Blt ABI. Slot +`0x64`/`0x80` similarly
fits Lock/Unlock. **These method names and the primary role are ABI/source plus
historical-trace interpretation, not a freshly resolved live vtable.** The
runtime targets, actual caps, HRESULTs, allocation identities and whether Flip
occurs now remain UNKNOWN.

No dirty-list accumulator is established in the inspected original rectangle
path: `0x5903d0` forwards an explicit rectangle immediately when its gates pass.
The historical phrase “dirty rectangles” must not be expanded into an invented
original damage-union mechanism. Nor is the 608×544 request an 800×600 redraw.
The candidate-cell traversals may be broad map reconstruction while screen
copying remains regional; their leaves may cull, skip or reuse pixels.

## Committed emulator boundaries and minimal discriminators

Use distinct denominators: reached substep call, completed map controller,
original screen request, successful primary Blt, WAT publication request,
actual decoded canvas copy, and ordinary renderer publication. Keep the
instance/thread, surface slot **and allocation/DIB identity**, HWND, rectangle,
return status and bounded window where available. None is physical scanout.
These are proposed observations only; no instrumentation was added.

1. **Map work versus merely asking to redraw.** Existing bounded guest EIP
   counts/ValueProbe or trace-entry sites at `0x40e090`, its return continuation
   `0x40e51f`, first-pass call continuation `0x40e147`, and `0x5903d0` distinguish
   reaching broad traversal from only requesting an update. Use original
   `0x4748d7`/`0x4748f0` continuations as the already-known substep anchors.
   These continuations are candidates subject to emitted-block validation;
   an interior-instruction counter must not be assumed observable. Pair API
   `IDirectDrawSurface_Lock/Unlock/Blt` with args, caps and return site/status
   using existing API/stack tracing. **Falsifier:** missing map completion or
   skipped passes refutes “every substep completes all map passes”; small or
   absent actual write regions refute full-map writes even if candidate counts
   are large. A candidate count alone cannot prove full redraw or CPU cost.
   CPU attribution would require separate profiles, not this task.

2. **Primary API work versus publication requests.** `host.dx_trace` kind 5
   (pinned `lib/host-imports.js`) is emitted inside WAT `$dx_present` after an
   early scroll-hold gate. It identifies the surface, bpp and DIB; kind 3/API
   arguments separate copies to primary from offscreen preparation. The WAT
   primary Blt tail invokes `$dx_present`; its direct-attach branch asks
   `gdi_surface_upload` for **the whole surface**, regardless of the original
   Blt rectangle. Shared-window/offset cases use a different blit path.
   **Falsifier:** primary Blts without kind 5 or a different surface/branch
   invalidate a one-Blt/one-request assumption. More than one kind 5 per
   substep refutes one guest publication per substep, without proving extra
   visible frames. `get_present_frame_ends` is secondary: it increments at
   `$present_frame_end`; `$present_pace_full_blit` qualifies area greater than
   half the effective primary/client area. It is not a universal dirty-rect
   count, and pump-bounded frames are another denominator.

3. **Upload requests versus actual pixel decoding.** Observe existing
   `gdi.surfacePresentations` entries (id, version, dirty rect, `flushCount`,
   `flushedPixels`) and `[dx] Flush` at `_flushGdiSurfacePresentation`.
   `gdi_surface_upload` increments version and marks damage; `GdiSurface.markDirty`
   unions rectangles into one bounding box until `takeDirtyRect`. Several full
   requests can therefore yield one decode. Do not call exposed
   `flushSurfacePresentation` to measure this: that forces work. Also observe
   the separate fallback path through existing `gdi.fallbackObservation.copy`
   (`copyGeneration`, allocation generation, slot, DIB, HWND, `copied`, policy)
   and `[dx] Upload`. It runs after the selected memory copy; it does not
   cover canonical flushes or every fallback exit. **Falsifier:** many requests
   but one natural flush/copy refute repeated actual uploads; repeated
   successful decodes/copies for unchanged content and identity support that
   narrower hypothesis. Unchanged content needs exact bounded pixel evidence;
   current `[dx] Present hash` scans a fixed 640×480-sized region, and sampled
   fallback signatures cannot certify equality of an 800×600 H3 surface.

4. **Decoded copies versus map images actually published.** Use existing
   renderer `observePresentationTransfer` and `observePresentationPublication`
   for ordinary canvas transfers and publication sequence/display, scoped to
   the selected H3 window/source. Join the canonical canvas or fallback layer
   through these transfers; a callback alone does not establish that the map
   source reached the displayed composite. Host `_presentDxIfDirty`,
   `_presentAtBoundary`, `_queuePresentFrame`, `_presentNow` are the smallest
   existing decision sites if reasons are needed: local/shared dirty state,
   lock deferral, publication hold, pending rAF and due-frame state. Repeated
   `_queuePresentFrame` calls reuse one rAF; `_dxDirty` is Boolean; Worker-held
   rAF defers to a later safe boundary. `_presentDxIfDirty(true)` forces the
   selected fallback path past signature equality, but ownership/hold gates
   still apply. **Falsifier:** one source transfer and ordinary publication
   per observed request with no pending/held merging refutes coalescing for
   that window; several requests followed by only the newest source in one
   publication support it. Intermediate publications containing no H3 map
   source do not falsify map coalescing. A failed/incomplete join is UNKNOWN.

WinePerf `frameUpload(ms,uploaded)` helps cross-check host flush totals, but
`uploaded` is `(dx || composited)`, so it includes composition-only work and
is not an exact DirectDraw decoding count. Its duration includes upload plus
composite; it is neither guest redraw CPU nor RPC cost. Existing trace-dx adds
pixel scans and changes Worker transport filtering: with `dxTraceLocal`,
Lock/Unlock counts travel via shared DX_DIRTY/DX_LOCKS and most ordinary trace
records are suppressed, while kind 5/6 are forwarded. Page-only Lock traces
cannot prove absence. Existing EIP/ValueProbe coverage and unordered histograms
do not by themselves pair an owning browser Worker substep with a publication;
this note does not implement that missing join or duplicate the clock task.
A future authorized observation must preserve overflow/missing coverage and
must not turn instrumentation overhead into a performance result.

## Closure

Static conclusions are limited to the seven original spans and pinned committed
publication source. Full-map actual writes/substep, primary Blts/substep,
uploads/substep, coalescing ratio, CPU cost, route speed and player-visible map
updates are **UNKNOWN / NOT MEASURED**. No optimization is proposed without
those discriminators. Missing stdole32 blocks a fresh runtime as already
recorded elsewhere; it did not prevent this original-byte investigation.

Validation here checks original identity and span readback, source blob pins,
note links and whitespace, evidence hashes/containment, and publication of this
note only. Prose-only: no build or runtime tests needed. No box was created:
box id/state/expiry/create/delete/stop receipt are all null. Only this note and
its ignored evidence directory were owned; board watcher is closed and
ownership released at completion.
